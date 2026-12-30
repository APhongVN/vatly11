import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { createSupabaseAdminClient, hasSupabaseAdminKey } from "@/lib/supabase-admin";
import { readBoundedRequestText } from "@/lib/read-bounded-request.mjs";
import { randomBytes } from "node:crypto";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

function randomPassword() {
  // Mật khẩu tạm 6 chữ số như luồng cấp tài khoản ban đầu (student-accounts.ts).
  return String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

/**
 * RESET MẬT KHẨU HỌC SINH 1 CLICK (ưu tiên #7):
 * Giáo viên bấm "Cấp lại mật khẩu" ở danh sách lớp -> hệ thống đặt lại mật
 * khẩu Auth về 6 chữ số ngẫu nhiên + bật must_change_password để học sinh buộc
 * đổi mật khẩu riêng ở lần đăng nhập đầu. Mật khẩu mới chỉ trả về MỘT LẦN
 * trong phản hồi này, không lưu trong DB dưới dạng đọc được.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorizeApi(["teacher"], 10, "student-account");
  if ("response" in access) return access.response;
  if (!hasSupabaseAdminKey()) {
    return NextResponse.json({ error: "Máy chủ chưa cấu hình quyền quản lý học sinh." }, { status: 503, headers: noStore });
  }

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Mã học sinh chưa hợp lệ." }, { status: 400, headers: noStore });
  }

  try {
    // Body rỗng là đủ; chỉ đọc có giới hạn để thống nhất chuẩn route khác.
    await readBoundedRequestText(request, 2_000);
  } catch {
    return NextResponse.json({ error: "Không đọc được yêu cầu." }, { status: 400, headers: noStore });
  }

  const admin = createSupabaseAdminClient();
  const { data: student, error: lookupError } = await admin
    .from("students")
    .select("id,full_name,login_email,auth_user_id")
    .eq("id", id)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: "Không đọc được hồ sơ học sinh." }, { status: 503, headers: noStore });
  if (!student) return NextResponse.json({ error: "Không tìm thấy hồ sơ học sinh." }, { status: 404, headers: noStore });
  if (!student.login_email || !student.auth_user_id) {
    return NextResponse.json({ error: "Học sinh này chưa có tài khoản để cấp lại mật khẩu. Hãy dùng nút Cấp tài khoản." }, { status: 409, headers: noStore });
  }

  const temporaryPassword = randomPassword();
  const { error: authError } = await admin.auth.admin.updateUserById(student.auth_user_id, {
    password: temporaryPassword,
  });
  if (authError) {
    return NextResponse.json({ error: "Không đặt lại được mật khẩu trong hệ thống tài khoản: " + authError.message }, { status: 503, headers: noStore });
  }

  const { error: profileError } = await admin
    .from("students")
    .update({ password_changed: false })
    .eq("id", student.id);
  if (profileError) {
    return NextResponse.json({ error: "Đã đặt lại mật khẩu nhưng không bật được chế độ đổi mật khẩu lần đầu." }, { status: 503, headers: noStore });
  }

  return NextResponse.json(
    {
      ok: true,
      studentName: student.full_name,
      temporaryPassword,
      note: "Mật khẩu chỉ hiển thị một lần. Học sinh sẽ phải đặt mật khẩu riêng ở lần đăng nhập đầu.",
    },
    { headers: noStore },
  );
}
