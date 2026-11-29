import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { readBoundedRequestText } from "@/lib/read-bounded-request.mjs";

/**
 * Điểm trò chơi "Truy tìm phát biểu sai" (đặc tả 4.5).
 *
 * Bảng `game_scores` đã có migration + RLS (học sinh chỉ đọc/ghi dòng của mình,
 * giáo viên quản lý toàn bộ). Trước đây giao diện chỉ giữ số câu đúng trong
 * state nên giáo viên không thấy kết quả; route này là nơi duy nhất ghi/đọc
 * điểm để dữ liệu tồn tại thật và xuất được trong báo cáo Excel.
 */
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

type Row = {
  id: string;
  student_id: string | null;
  group_id: string | null;
  correct_count: number;
  attempt_count: number;
  score: number;
  completed_at: string | null;
  updated_at: string;
};

/** GET: giáo viên xem toàn bộ; học sinh chỉ xem điểm của mình. */
export async function GET(request: Request) {
  const access = await authorizeApi(["teacher", "student"], 60, "game-score-read");
  if ("response" in access) return access.response;

  const limitParam = Number(new URL(request.url).searchParams.get("limit"));
  const limit = Number.isInteger(limitParam) && limitParam > 0 && limitParam <= 1000 ? limitParam : 300;

  let query = access.supabase
    .from("game_scores")
    .select("id,student_id,group_id,correct_count,attempt_count,score,completed_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (access.profile.role === "student") {
    const { data: student } = await access.supabase.from("students")
      .select("id").eq("auth_user_id", access.user.id).maybeSingle();
    if (!student) return NextResponse.json({ scores: [] }, { headers: noStore });
    query = query.eq("student_id", student.id);
  }

  const { data, error } = await query;
  if (error) {
    console.error("game_scores read failed", { code: error.code });
    return NextResponse.json({ error: "Chưa đọc được điểm trò chơi." }, { status: 503 });
  }

  const rows = (data || []) as Row[];
  const studentIds = Array.from(new Set(rows.map((row) => row.student_id).filter(Boolean))) as string[];
  const nameById = new Map<string, { full_name: string; class_name: string | null }>();
  if (studentIds.length) {
    const { data: students } = await access.supabase.from("students").select("id,full_name,class_name").in("id", studentIds);
    for (const student of students || []) {
      nameById.set(String((student as any).id), { full_name: (student as any).full_name, class_name: (student as any).class_name });
    }
  }

  return NextResponse.json({
    scores: rows.map((row) => ({
      ...row,
      studentName: row.student_id ? nameById.get(row.student_id)?.full_name || "Học sinh" : null,
      className: row.student_id ? nameById.get(row.student_id)?.class_name || null : null,
    })),
  }, { headers: noStore });
}

/** POST: ghi nhận một lượt chơi, giữ kỷ lục tốt nhất, tuyệt đối không sinh dòng trùng. */
export async function POST(request: Request) {
  const access = await authorizeApi(["student"], 20, "game-score");
  if ("response" in access) return access.response;

  try {
    const rawBody = await readBoundedRequestText(request, 2_000);
    const body = JSON.parse(rawBody) as { correctCount?: unknown; attemptCount?: unknown };
    const correctCount = Number(body.correctCount);
    const attemptCount = Number(body.attemptCount);

    if (!Number.isInteger(correctCount) || correctCount < 0 || correctCount > 500) {
      return NextResponse.json({ error: "Số câu đúng không hợp lệ." }, { status: 400 });
    }
    if (!Number.isInteger(attemptCount) || attemptCount < 1 || attemptCount > 5_000) {
      return NextResponse.json({ error: "Số lần thử không hợp lệ." }, { status: 400 });
    }
    // Điểm do MÁY CHỦ tính, không nhận số client gửi lên: đây là dữ liệu dùng để
    // xếp hạng và xuất báo cáo nên không thể tin phép chia từ trình duyệt.
    const score = Math.round((correctCount / attemptCount) * 100 * 100) / 100;
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return NextResponse.json({ error: "Điểm trò chơi không hợp lệ." }, { status: 400 });
    }

    const { data: student } = await access.supabase.from("students")
      .select("id").eq("auth_user_id", access.user.id).maybeSingle();
    if (!student) return NextResponse.json({ error: "Tài khoản chưa gắn với hồ sơ học sinh." }, { status: 403 });

    // Đọc kỷ lục hiện tại để chỉ cập nhật khi có tiến bộ. Việc ghi bên dưới dùng
    // upsert + unique index (student_id) nên hai request đồng thời cũng chỉ còn
    // đúng một dòng, không thể sinh bản ghi trùng như trước.
    const { data: existing } = await access.supabase.from("game_scores")
      .select("id,correct_count,attempt_count,score").eq("student_id", student.id).maybeSingle();

    const existingScore = existing ? Number(existing.score) : -1;
    const existingCorrect = existing ? Number(existing.correct_count) : -1;
    if (existing && existingScore >= score && existingCorrect >= correctCount) {
      return NextResponse.json({
        saved: false,
        best: { correct_count: existingCorrect, attempt_count: Number(existing.attempt_count), score: existingScore },
      }, { headers: noStore });
    }

    const now = new Date().toISOString();
    const payload = {
      student_id: student.id,
      correct_count: correctCount,
      attempt_count: attemptCount,
      score,
      completed_at: now,
      updated_at: now,
    };

    const { error } = await access.supabase
      .from("game_scores")
      .upsert(payload, { onConflict: "student_id" });

    if (error) {
      // 42P01 = bảng chưa có; 23505/42P10 = thiếu unique index cho ON CONFLICT.
      // Cả hai đều là lỗi cấu hình cần migration, không phải lỗi người dùng.
      const migrationNeeded = error.code === "42P01" || error.code === "42P10" || error.code === "23505";
      console.error("game_scores save failed", { code: error.code });
      return NextResponse.json(
        migrationNeeded
          ? { error: "Máy chủ chưa cấu hình bảng điểm trò chơi. Cần áp migration 20261107000200_game_scores_upsert_hardening.sql." }
          : { error: "Chưa lưu được điểm trò chơi." },
        { status: 503 },
      );
    }
    return NextResponse.json({ saved: true, best: payload }, { headers: noStore });
  } catch (error) {
    const tooLarge = error instanceof Error && error.name === "RequestBodyTooLargeError";
    return NextResponse.json({ error: tooLarge ? "Dữ liệu vượt quá dung lượng." : "Không lưu được điểm trò chơi." }, { status: tooLarge ? 413 : 500 });
  }
}
