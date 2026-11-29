import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/api-security";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Tổng hợp số liệu cho trang chủ cổng giáo viên bằng MỘT request.
 *
 * Trước đây `TeacherHome` gọi 6 truy vấn `count: 'exact'` tuần tự cộng thêm 1
 * truy vấn danh sách, nên mở cổng phải chờ 7 vòng round-trip Supabase. Endpoint
 * này gom tất cả vào một chỗ, chạy song song và trả về đúng cấu trúc màn hình
 * cần. Chỉ giáo viên đã đăng nhập mới gọi được (authorizeApi kiểm tra role +
 * rate limit).
 */
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

type CountResult = { count: number | null; error: { message: string } | null };
type CountQuery = PromiseLike<CountResult>;

export async function GET() {
  const access = await authorizeApi(["teacher"], 60, "class-catalog");
  if ("response" in access) return access.response;

  try {
    const supabase = access.supabase;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      activities,
      pendingSubmissions,
      gradedSubmissions,
      students,
      messages,
      groupAssignments,
      recentSubmissions,
      quizzes,
      groupSubmissions,
      activityEvidence,
      studentQuestions,
    ] = await Promise.all([
      supabase.from("activities").select("id", { count: "exact", head: true }) as unknown as CountQuery,
      supabase.from("submissions").select("id", { count: "exact", head: true }).is("final_score", null) as unknown as CountQuery,
      supabase.from("submissions").select("id", { count: "exact", head: true }).not("final_score", "is", null) as unknown as CountQuery,
      supabase.from("students").select("id", { count: "exact", head: true }).eq("is_active", true) as unknown as CountQuery,
      supabase.from("messages").select("id", { count: "exact", head: true }) as unknown as CountQuery,
      supabase.from("group_assignments").select("id", { count: "exact", head: true }).is("archived_at", null) as unknown as CountQuery,
      supabase.from("submissions")
        .select("id,student_id,student_name,activity_id,ai_score,final_score,status,submitted_at")
        .order("submitted_at", { ascending: false })
        .limit(6),
      supabase.from("quizzes").select("id", { count: "exact", head: true }).is("archived_at", null) as unknown as CountQuery,
      supabase.from("group_submissions").select("id", { count: "exact", head: true }) as unknown as CountQuery,
      supabase.from("activity_evidence").select("id", { count: "exact", head: true }).not("completed_at", "is", null) as unknown as CountQuery,
      supabase.from("student_questions").select("id", { count: "exact", head: true }).eq("status", "unanswered") as unknown as CountQuery,
    ]);

    const firstError = [
      activities, pendingSubmissions, gradedSubmissions, students, messages, groupAssignments,
      recentSubmissions, quizzes, groupSubmissions, activityEvidence, studentQuestions,
    ].find((result) => "error" in result && result.error)?.error;

    // Đếm số lượt nộp trong hôm nay để giáo viên thấy nhịp hoạt động của lớp.
    const todaySubmissions = await supabase.from("submissions")
      .select("id", { count: "exact", head: true })
      .gte("submitted_at", todayStart.toISOString()) as unknown as CountQuery & CountResult;

    // Tên học sinh cho danh sách bài nộp gần đây (submissions chỉ lưu student_id).
    const recentRows = recentSubmissions.data || [];
    const studentIds = Array.from(new Set(recentRows.map((row: any) => row.student_id).filter(Boolean)));
    const nameById = new Map<string, string>();
    const activityTitleById = new Map<number, string>();
    if (studentIds.length) {
      const [{ data: studentRows }, { data: activityRows }] = await Promise.all([
        supabase.from("students").select("id,full_name,class_name").in("id", studentIds),
        supabase.from("activities").select("id,title").limit(200),
      ]);
      for (const student of studentRows || []) nameById.set(String((student as any).id), (student as any).full_name || "");
      for (const activity of activityRows || []) activityTitleById.set(Number((activity as any).id), (activity as any).title || "");
    }

    return NextResponse.json({
      stats: {
        activities: activities.count ?? 0,
        pendingGrading: pendingSubmissions.count ?? 0,
        graded: gradedSubmissions.count ?? 0,
        students: students.count ?? 0,
        messages: messages.count ?? 0,
        groupAssignments: groupAssignments.count ?? 0,
        quizzes: quizzes.count ?? 0,
        groupSubmissions: groupSubmissions.count ?? 0,
        submittedEvidence: activityEvidence.count ?? 0,
        pendingQuestions: studentQuestions.count ?? 0,
        todaySubmissions: todaySubmissions.count ?? 0,
      },
      recentSubmissions: recentRows.map((row: any) => ({
        id: row.id,
        studentName: nameById.get(String(row.student_id)) || row.student_name || "Học sinh",
        activityId: row.activity_id,
        activityTitle: activityTitleById.get(Number(row.activity_id)) || `Bài ${row.activity_id}`,
        aiScore: row.ai_score,
        finalScore: row.final_score,
        status: row.status,
        submittedAt: row.submitted_at,
      })),
      degraded: Boolean(firstError),
      degradedReason: firstError?.message || null,
      generatedAt: new Date().toISOString(),
    }, { headers: noStore });
  } catch (error) {
    console.error("Teacher summary failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Chưa tải được số liệu tổng quan. Hãy thử lại." }, { status: 503 });
  }
}
