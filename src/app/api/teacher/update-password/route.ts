import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { readBoundedRequestText } from "@/lib/read-bounded-request.mjs";
import { createSupabaseAdminClient, hasSupabaseAdminKey } from "@/lib/supabase-admin";

type Access = Awaited<ReturnType<typeof authorizeApi>>;

/**
 * Ghi dấu vết đổi mật khẩu phía máy chủ sau khi Supabase Auth đã đổi thành công.
 *
 * Việc này tách khỏi POST để luồng chính dễ đọc: cập nhật profiles (mốc thời
 * gian, người đổi, số lần), ghi nhật ký và thu hồi refresh token thiết bị khác.
 */
async function recordPasswordChange(access: Extract<Access, { user: unknown }>, email: string) {
  const admin = createSupabaseAdminClient();
  const changedAt = new Date().toISOString();
  const { data: currentProfile } = await admin.from("profiles")
    .select("password_change_count").eq("id", access.user.id).maybeSingle();
  const previousCount = Number(currentProfile?.password_change_count ?? 0);

  const { error: profileError } = await admin.from("profiles").update({
    password_changed_at: changedAt,
    password_changed_by: access.user.id,
    password_change_count: previousCount + 1,
    must_change_password: false,
  }).eq("id", access.user.id);

  if (profileError) {
    console.error("Password audit update failed", { code: profileError.code });
    return NextResponse.json({
      success: true,
      changedAt,
      changeCount: previousCount + 1,
      auditRecorded: false,
      warning: "Mật khẩu đã đổi nhưng máy chủ chưa ghi nhận được nhật ký. Hãy áp dụng migration 20261107000100_password_audit_log.sql.",
    });
  }

  await admin.from("password_audit_log").insert({
    user_id: access.user.id,
    role: "teacher",
    reason: `self-service (${email})`,
    changed_by: access.user.id,
  });

  // Thu hồi refresh token của các thiết bị khác: máy khác phải đăng nhập lại
  // bằng mật khẩu mới, nhờ vậy đổi mật khẩu thực sự có hiệu lực tức thì.
  let otherSessionsRevoked = true;
  try {
    const { error: revokeError } = await access.supabase.auth.signOut({ scope: "others" });
    if (revokeError) otherSessionsRevoked = false;
  } catch {
    otherSessionsRevoked = false;
  }

  return NextResponse.json({
    success: true,
    changedAt,
    changeCount: previousCount + 1,
    auditRecorded: true,
    otherSessionsRevoked,
  });
}

/**
 * Xem trạng thái bảo mật của tài khoản giáo viên đang đăng nhập:
 * lần đổi mật khẩu gần nhất (do máy chủ ghi), số lần đổi và gợi ý hành động.
 */
export async function GET() {
  const access = await authorizeApi(["teacher"], 30, "account-password");
  if ("response" in access) return access.response;

  const noStore = { "Cache-Control": "no-store, max-age=0" };
  const { data: profile, error } = await access.supabase.from("profiles")
    .select("password_changed_at,password_change_count,must_change_password")
    .eq("id", access.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({
      available: false,
      message: "Chưa bật nhật ký đổi mật khẩu. Hãy áp dụng migration 20261107000100_password_audit_log.sql.",
    }, { headers: noStore });
  }

  const changedAt = profile?.password_changed_at ? new Date(profile.password_changed_at) : null;
  const daysSince = changedAt ? Math.floor((Date.now() - changedAt.getTime()) / 86_400_000) : null;

  return NextResponse.json({
    available: true,
    changedAt: changedAt ? changedAt.toISOString() : null,
    changeCount: Number(profile?.password_change_count ?? 0),
    mustChangePassword: Boolean(profile?.must_change_password),
    daysSinceChange: daysSince,
    // Gợi ý định kỳ 180 ngày: đủ dài để không phiền, đủ ngắn để giảm rủi ro.
    recommendChange: daysSince === null || daysSince >= 180,
  }, { headers: noStore });
}


/**
 * Đổi mật khẩu tài khoản giáo viên (đã đăng nhập).
 *
 * Máy chủ là nơi xác nhận duy nhất: kiểm tra mật khẩu hiện tại, đổi mật khẩu
 * qua Supabase Auth, rồi ghi dấu vết để (1) giáo viên thấy lần đổi gần nhất,
 * (2) buộc các phiên khác đăng nhập lại bằng mật khẩu mới, (3) giáo viên khác
 * dùng chung hệ thống biết tài khoản nào đã được bảo vệ. Trước đây việc đổi chỉ
 * xảy ra ở trình duyệt nên máy chủ hoàn toàn không biết.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(["teacher"], 6, "account-password");
  if ("response" in access) return access.response;
  if (!hasSupabaseAdminKey()) {
    return NextResponse.json({ error: "Máy chủ chưa cấu hình khóa quản trị Supabase; không thể ghi nhận đổi mật khẩu an toàn." }, { status: 503 });
  }

  try {
    const rawBody = await readBoundedRequestText(request, 4_000);
    const body = JSON.parse(rawBody) as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!currentPassword) {
      return NextResponse.json({ error: "Hãy nhập mật khẩu hiện tại." }, { status: 400 });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json({ error: "Mật khẩu mới cần dài từ 8 đến 128 ký tự để bảo vệ tài khoản giáo viên." }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: "Mật khẩu mới phải khác mật khẩu hiện tại." }, { status: 400 });
    }
    if (/^(?:12345678|password|matkhau|abcdefgh)$/i.test(newPassword)) {
      return NextResponse.json({ error: "Mật khẩu này quá dễ đoán. Hãy chọn mật khẩu khác." }, { status: 400 });
    }

    // Xác minh mật khẩu hiện tại bằng cách đăng nhập lại với email của giáo viên.
    const { data: userData } = await access.supabase.auth.getUser();
    const email = userData.user?.email;
    if (!email) {
      return NextResponse.json({ error: "Không xác định được email tài khoản." }, { status: 400 });
    }
    const { error: verifyError } = await access.supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (verifyError) {
      return NextResponse.json({ error: "Mật khẩu hiện tại chưa đúng." }, { status: 401 });
    }

    const { error: passwordError } = await access.supabase.auth.updateUser({ password: newPassword });
    if (passwordError) {
      return NextResponse.json({ error: "Không đổi được mật khẩu. Hãy thử lại." }, { status: 400 });
    }
    return await recordPasswordChange(access, email);
  } catch (error) {
    const tooLarge = error instanceof Error && error.name === "RequestBodyTooLargeError";
    return NextResponse.json(
      { error: tooLarge ? "Dữ liệu vượt quá dung lượng." : "Không thể đổi mật khẩu lúc này." },
      { status: tooLarge ? 413 : 503 },
    );
  }
}
