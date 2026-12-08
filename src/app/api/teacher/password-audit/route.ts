import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Tra cứu nhật ký đổi mật khẩu.
 *
 * Ai xem được:
 *  - chính chủ tài khoản (dòng của mình);
 *  - chủ web (`profiles.is_owner = true`) — toàn bộ, kèm email người thực hiện.
 *
 * Đây là cách chủ web biết tài khoản của mình đã bị ai đổi mật khẩu, khi nào và
 * bằng cách nào (tự đổi / giáo viên khác đặt lại / mới tạo tài khoản).
 */
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const access = await authorizeApi(["teacher"], 30, "account-password");
  if ("response" in access) return access.response;

  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit"));
  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 200 ? limitParam : 50;
  const onlyMine = url.searchParams.get("mine") === "1";

  // Xác định chủ web hay không từ profiles (không tin client tự khai).
  const { data: callerProfile } = await access.supabase
    .from("profiles")
    .select("is_owner")
    .eq("id", access.user.id)
    .maybeSingle();
  const isOwner = Boolean(callerProfile?.is_owner);

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("password_audit_log")
    .select("id,user_id,role,reason,changed_by,created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (!isOwner || onlyMine) query = query.eq("user_id", access.user.id);

  const { data: rows, error } = await query;
  if (error) {
    return NextResponse.json({
      available: false,
      message: "Chưa bật nhật ký đổi mật khẩu. Hãy áp dụng migration 20261107000100_password_audit_log.sql.",
    }, { headers: noStore });
  }

  const entries = rows || [];
  const userIds = Array.from(new Set(entries.flatMap((row: { user_id: string; changed_by: string | null }) => [row.user_id, row.changed_by]).filter(Boolean))) as string[];
  const nameById = new Map<string, { fullName: string; email: string }>();
  if (userIds.length) {
    const [{ data: profiles }, { data: usersPage }] = await Promise.all([
      admin.from("profiles").select("id,full_name").in("id", userIds),
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);
    const emailById = new Map((usersPage?.users || []).map((user) => [user.id, user.email || ""]));
    for (const profile of profiles || []) {
      nameById.set(String((profile as { id: string }).id), {
        fullName: (profile as { full_name?: string }).full_name || "Giáo viên",
        email: emailById.get(String((profile as { id: string }).id)) || "",
      });
    }
  }

  return NextResponse.json({
    available: true,
    isOwner,
    total: entries.length,
    entries: entries.map((row: { user_id: string; changed_by: string | null; reason: string; role: string; created_at: string; id: string }) => ({
      id: row.id,
      targetId: row.user_id,
      targetName: nameById.get(row.user_id)?.fullName || "Tài khoản",
      targetEmail: nameById.get(row.user_id)?.email || "",
      actorId: row.changed_by,
      actorName: row.changed_by ? nameById.get(row.changed_by)?.fullName || "Không rõ" : null,
      actorEmail: row.changed_by ? nameById.get(row.changed_by)?.email || "" : "",
      selfService: row.changed_by === row.user_id,
      reason: row.reason,
      role: row.role,
      at: row.created_at,
    })),
  }, { headers: noStore });
}
