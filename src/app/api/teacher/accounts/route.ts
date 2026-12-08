import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { readBoundedRequestText } from "@/lib/read-bounded-request.mjs";
import { createSupabaseAdminClient, hasSupabaseAdminKey } from "@/lib/supabase-admin";

function generateTempPassword(length = 14): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$";
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * Trả mật khẩu tạm qua HEADER thay vì trong JSON body.
 *
 * Lý do bảo mật: body JSON thường bị ghi vào log của proxy/devtools/APM và có thể
 * bị `console.log` vô tình. Header ít bị ghi hơn, và ta set `no-store` để không
 * bị cache. UI đọc `X-Temporary-Password` đúng một lần rồi bỏ.
 */
function withTempPassword(payload: Record<string, unknown>, tempPassword: string, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Temporary-Password": tempPassword,
    },
  });
}

/** Ghi nhật ký đổi mật khẩu do giáo viên chủ quản thực hiện (không chặn nếu lỗi). */
async function recordAudit(admin: ReturnType<typeof createSupabaseAdminClient>, targetId: string, actorId: string, reason: string) {
  try {
    await admin.from("password_audit_log").insert({
      user_id: targetId,
      role: "teacher",
      reason,
      changed_by: actorId,
    });
  } catch {
    // Bảng chưa có (migration chưa áp): không chặn việc cấp tài khoản.
  }
}

export async function GET() {
  const access = await authorizeApi(["teacher"], 20, "student-account");
  if ("response" in access) return access.response;
  if (!hasSupabaseAdminKey()) {
    return NextResponse.json({ error: "Chưa cấu hình SUPABASE_SECRET_KEY trên máy chủ." }, { status: 503 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id,full_name,role,must_change_password,created_at")
      .eq("role", "teacher")
      .order("created_at", { ascending: true });

    if (profilesError) {
      return NextResponse.json({ error: "Không tải được danh sách giáo viên." }, { status: 500 });
    }

    const { data: usersPage } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const usersById = new Map((usersPage?.users || []).map((user) => [user.id, user]));

    const teachers = (profiles || []).map((profile) => {
      const authUser = usersById.get(profile.id);
      return {
        id: profile.id,
        fullName: profile.full_name || "Giáo viên",
        email: authUser?.email || "(chưa rõ email)",
        mustChangePassword: Boolean(profile.must_change_password),
        lastSignInAt: authUser?.last_sign_in_at || null,
        createdAt: profile.created_at,
        isCurrentUser: profile.id === access.user.id,
      };
    });

    return NextResponse.json({ teachers });
  } catch {
    return NextResponse.json({ error: "Không tải được danh sách tài khoản giáo viên." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const access = await authorizeApi(["teacher"], 10, "student-account");
  if ("response" in access) return access.response;
  if (!hasSupabaseAdminKey()) {
    return NextResponse.json({ error: "Chưa cấu hình SUPABASE_SECRET_KEY trên máy chủ." }, { status: 503 });
  }

  try {
    const rawBody = await readBoundedRequestText(request, 8_000);
    const body = JSON.parse(rawBody) as { action?: unknown; email?: unknown; fullName?: unknown; teacherId?: unknown };
    const admin = createSupabaseAdminClient();

    if (body.action === "reset_password") {
      const teacherId = typeof body.teacherId === "string" ? body.teacherId.trim() : "";
      if (!/^[0-9a-f-]{36}$/i.test(teacherId)) {
        return NextResponse.json({ error: "Mã tài khoản giáo viên không hợp lệ." }, { status: 400 });
      }
      const { data: targetProfile } = await admin
        .from("profiles")
        .select("id,role,full_name")
        .eq("id", teacherId)
        .maybeSingle();
      if (!targetProfile || targetProfile.role !== "teacher") {
        return NextResponse.json({ error: "Không tìm thấy tài khoản giáo viên." }, { status: 404 });
      }
      const tempPassword = generateTempPassword();
      const { error: updateErr } = await admin.auth.admin.updateUserById(teacherId, { password: tempPassword });
      if (updateErr) {
        return NextResponse.json({ error: "Không đặt lại được mật khẩu giáo viên. Hãy thử lại." }, { status: 500 });
      }
      // Ghi dấu vết đầy đủ ngay cả khi MÌNH đặt lại cho người khác:
      // mốc thời gian + ai thực hiện + đếm số lần, để chủ web tra cứu được.
      const { data: currentTarget } = await admin
        .from("profiles")
        .select("password_change_count")
        .eq("id", teacherId)
        .maybeSingle();
      const targetCount = Number(currentTarget?.password_change_count ?? 0);
      await admin.from("profiles").update({
        must_change_password: false,
        password_changed_at: new Date().toISOString(),
        password_changed_by: access.user.id,
        password_change_count: targetCount + 1,
      }).eq("id", teacherId);
      await recordAudit(admin, teacherId, access.user.id, "reset-by-teacher-admin");
      return withTempPassword({
        success: true,
        teacherId,
        fullName: targetProfile.full_name || "Giáo viên",
      }, tempPassword);
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, 120) : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || fullName.length < 2) {
      return NextResponse.json({ error: "Hãy nhập email hợp lệ và họ tên giáo viên (tối thiểu 2 ký tự)." }, { status: 400 });
    }

    const tempPassword = generateTempPassword();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: "teacher" },
    });
    if (createErr || !created.user) {
      // Không trả message thô của Supabase ra client (có thể lộ chi tiết hệ thống).
      const exists = /already|exists|registered|duplicate/i.test(createErr?.message || "");
      return NextResponse.json({
        error: exists
          ? "Email này đã có tài khoản. Hãy dùng email khác hoặc đặt lại mật khẩu cho tài khoản cũ."
          : "Không tạo được tài khoản giáo viên. Kiểm tra lại email rồi thử lại.",
      }, { status: exists ? 409 : 400 });
    }

    const { error: profileErr } = await admin.from("profiles").upsert({
      id: created.user.id,
      full_name: fullName,
      role: "teacher",
      // Giáo viên mới nhận mật khẩu tạm qua UI một lần → phải tự đổi ở lần đầu.
      must_change_password: true,
      // Dấu vết tạo tài khoản: chủ web phân biệt được "mới tạo" với "bị đổi lén".
      password_changed_at: new Date().toISOString(),
      password_changed_by: access.user.id,
      password_change_count: 1,
    });
    if (profileErr) {
      return NextResponse.json({ error: "Đã tạo Auth user nhưng chưa gán được quyền giáo viên." }, { status: 500 });
    }
    await recordAudit(admin, created.user.id, access.user.id, "created-by-teacher-admin");

    return withTempPassword({
      success: true,
      teacher: {
        id: created.user.id,
        fullName,
        email,
        mustChangePassword: true,
      },
    }, tempPassword, 201);
  } catch (error) {
    const tooLarge = error instanceof Error && error.name === "RequestBodyTooLargeError";
    return NextResponse.json(
      { error: tooLarge ? "Dữ liệu vượt quá dung lượng." : "Không thể xử lý tài khoản giáo viên." },
      { status: tooLarge ? 413 : 400 },
    );
  }
}
