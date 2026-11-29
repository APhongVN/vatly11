"use client";

import { Award, ClipboardList, Layers, MessageSquare } from "lucide-react";
import type { TeacherHomeStats } from "@/components/teacher/TeacherHomeStatCards";

export type RecentSubmissionRow = {
  id: string;
  studentName: string;
  activityTitle: string;
  aiScore: number | null;
  finalScore: number | null;
  submittedAt: string;
};

const relativeTime = (iso: string) => {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return "";
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString("vi-VN");
};

/**
 * Danh sách bài nộp gần đây kèm trạng thái chấm.
 *
 * Hiển thị rõ ba mức: điểm cô đã chốt (emerald), gợi ý AI chờ duyệt (indigo),
 * và chờ chấm (amber) để giáo viên biết việc gì cần làm trước.
 */
export default function TeacherHomeRecentSubmissions({
  submissions,
  loading,
  stats,
  onNavigate,
}: {
  submissions: RecentSubmissionRow[];
  loading: boolean;
  stats: TeacherHomeStats & { groupSubmissions: number; submittedEvidence: number; todaySubmissions: number; graded: number; pendingGrading: number };
  onNavigate: (tab: string) => void;
}) {
  return (
    <div className="flex flex-col rounded-3xl border border-slate-100 bg-white p-6 shadow-sm lg:col-span-2">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <ClipboardList className="h-4 w-4 text-blue-600" /> Bài làm học sinh nộp gần đây
        </h2>
        <button type="button" onClick={() => onNavigate("grading")} className="text-xs font-semibold text-blue-600 hover:underline">
          Xem tất cả ({stats.graded + stats.pendingGrading})
        </button>
      </div>

      <div className="flex-1 space-y-3">
        {submissions.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            {loading ? "Đang tải bài nộp…" : "Chưa có bài nộp nào từ học sinh."}
          </div>
        ) : (
          submissions.map((submission) => (
            <div key={submission.id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/50 p-3.5 transition-colors hover:bg-slate-50">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-xs font-bold text-blue-700">
                  {submission.studentName.split(" ").pop()?.charAt(0).toUpperCase() || "?"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-800">{submission.studentName}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {submission.activityTitle} · {relativeTime(submission.submittedAt)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {submission.finalScore !== null && submission.finalScore !== undefined ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">{submission.finalScore}/10</span>
                ) : submission.aiScore !== null && submission.aiScore !== undefined ? (
                  <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-700">AI {submission.aiScore}/10</span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">Chờ chấm</span>
                )}
                <button type="button" onClick={() => onNavigate("grading")} className="text-xs font-semibold text-blue-600 hover:text-blue-800">Chi tiết</button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500 sm:grid-cols-3">
        <p className="flex items-center gap-1.5"><Award className="h-3.5 w-3.5 text-emerald-600" /> {stats.submittedEvidence} hồ sơ hoạt động đã nộp</p>
        <p className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5 text-orange-600" /> {stats.groupSubmissions} bài nộp nhóm</p>
        <p className="flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5 text-indigo-600" /> {stats.todaySubmissions} bài nộp hôm nay</p>
      </div>
    </div>
  );
}
