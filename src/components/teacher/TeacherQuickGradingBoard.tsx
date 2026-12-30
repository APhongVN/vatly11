"use client";

import { useMemo, useState } from "react";
import { CheckCircle, ChevronDown, ChevronUp, ClipboardList, RefreshCw, Search, Sparkles } from "lucide-react";
import { notify } from "@/lib/notify";

type SubmissionRow = {
  id: string;
  student_name: string;
  activity_id: number | null;
  answer: string;
  answer_text?: string | null;
  ai_score: number | null;
  final_score: number | null;
  ai_feedback: string | null;
  status: string;
  submitted_at: string;
  file_url?: string | null;
};

type ActivityLite = { id: number; title: string };

/**
 * BẢNG CHẤM NHANH (ưu tiên #3):
 * 1 trang duyệt TẤT CẢ bài nộp đang chờ của mọi hoạt động — không phải chọn
 * từng bài rồi mới thấy bài nộp. Mỗi hàng gập/mở, chấm AI 1 bấm, lưu điểm
 * trực tiếp. Dùng lại đúng hàm gradeWithAI / saveTeacherGrade của dashboard
 * nên preview mode và quyền vẫn chạy y như tab chấm thường.
 */
export default function TeacherQuickGradingBoard({
  submissions,
  activities,
  pendingCount,
  isGrading,
  onGradeWithAI,
  onSaveTeacherGrade,
  formatTime,
  getAvatar,
  privateFileHref,
}: {
  submissions: SubmissionRow[];
  activities: ActivityLite[];
  pendingCount: number;
  isGrading: string | null;
  onGradeWithAI: (id: string, answer: string) => void;
  onSaveTeacherGrade: (id: string, scoreInputId: string, feedbackInputId: string) => void;
  formatTime: (value: string | null | undefined) => string;
  getAvatar: (name: string) => string;
  privateFileHref: (value: string) => string;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"pending" | "ai-scored" | "graded" | "all">("pending");

  const activityTitle = useMemo(() => {
    const map = new Map<number, string>();
    for (const activity of activities) map.set(activity.id, activity.title);
    return (id: number | null) => (id != null ? map.get(id) || `Hoạt động ${id}` : "Không rõ hoạt động");
  }, [activities]);

  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("vi-VN");
    return submissions
      .filter((submission) => {
        const matchesFilter =
          filter === "all"
            ? true
            : filter === "graded"
              ? submission.final_score != null
              : filter === "ai-scored"
                ? submission.ai_score != null && submission.final_score == null
                : submission.final_score == null;
        const haystack = `${submission.student_name} ${activityTitle(submission.activity_id)}`.toLocaleLowerCase("vi-VN");
        return matchesFilter && (!needle || haystack.includes(needle));
      })
      .sort((left, right) => (left.final_score == null ? -1 : 1) - (right.final_score == null ? -1 : 1) || right.submitted_at.localeCompare(left.submitted_at));
  }, [submissions, filter, search, activityTitle]);

  if (pendingCount === 0 && filter === "pending") {
    return (
      <section className="space-y-4 animate-in fade-in" aria-label="Bảng chấm nhanh">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[var(--vl-text)]"><ClipboardList className="h-5 w-5 text-[var(--vl-accent)]" /> Bảng chấm nhanh</h2>
            <p className="text-sm text-[var(--vl-dim)]">Tất cả bài nộp đã được duyệt điểm. Cô chuyển sang bộ lọc khác để xem lại.</p>
          </div>
          <button type="button" onClick={() => setFilter("all")} className="vl-btn sm">Xem tất cả bài nộp</button>
        </header>
        <div className="vl-panel flex items-center gap-3" style={{ marginBottom: 0 }}>
          <CheckCircle className="h-8 w-8 text-[var(--vl-good)]" />
          <p className="text-sm font-semibold text-[var(--vl-text)]">Không còn bài nào chờ chấm. Tuyệt vời!</p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4 animate-in fade-in" aria-label="Bảng chấm nhanh">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[var(--vl-text)]"><ClipboardList className="h-5 w-5 text-[var(--vl-accent)]" /> Bảng chấm nhanh</h2>
          <p className="text-sm text-[var(--vl-dim)]">Duyệt mọi bài nộp đang chờ trong một trang — AI chấm 1 bấm, cô chốt điểm ngay tại hàng.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vl-dim-2)]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm học sinh hoặc hoạt động…"
              aria-label="Tìm bài nộp" className="vl-input !w-56 !py-2 !pl-9 !text-sm" />
          </div>
          {(["pending", "ai-scored", "graded", "all"] as const).map((option) => (
            <button key={option} type="button" onClick={() => setFilter(option)} aria-pressed={filter === option}
              className={"vl-btn sm" + (filter === option ? " primary" : "")}>
              {option === "pending" ? `Chờ chấm (${pendingCount})` : option === "ai-scored" ? "AI chấm xong" : option === "graded" ? "Đã chốt" : "Tất cả"}
            </button>
          ))}
        </div>
      </header>

      {rows.length === 0 ? (
        <div className="vl-panel" style={{ marginBottom: 0 }}>
          <p className="text-sm text-[var(--vl-dim)]">Không có bài nộp nào khớp bộ lọc hiện tại.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((submission) => {
            const isExpanded = expandedId === submission.id;
            const scoreInputId = `qg-score-${submission.id}`;
            const feedbackInputId = `qg-feedback-${submission.id}`;
            const defaultScore = submission.final_score ?? submission.ai_score ?? "";
            return (
              <article key={submission.id} className="rounded-2xl border border-[var(--vl-border)] bg-[var(--vl-panel)] shadow-sm transition-colors hover:border-[var(--vl-accent)]">
                <div className="flex flex-wrap items-center gap-3 p-3">
                  <button type="button" onClick={() => setExpandedId(isExpanded ? null : submission.id)}
                    aria-expanded={isExpanded} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-100 text-xs font-bold text-blue-700">{getAvatar(submission.student_name)}</span>
                    <span className="min-w-0">
                      <b className="block truncate text-sm text-[var(--vl-text)]">{submission.student_name || "Học sinh"}</b>
                      <span className="block truncate text-xs text-[var(--vl-dim)]">{activityTitle(submission.activity_id)} · {formatTime(submission.submitted_at)}</span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    {submission.final_score != null ? (
                      <span className="vl-score-pill good">{Number(submission.final_score).toFixed(1)}/10</span>
                    ) : submission.ai_score != null ? (
                      <span className="vl-score-pill warn">AI {Number(submission.ai_score).toFixed(1)}</span>
                    ) : (
                      <span className="vl-score-pill">Chờ chấm</span>
                    )}
                    <button type="button" onClick={() => onGradeWithAI(submission.id, submission.answer || submission.answer_text || "")}
                      disabled={isGrading === submission.id} className="vl-btn xs primary" title="Cho AI chấm gợi ý bài này">
                      {isGrading === submission.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {isGrading === submission.id ? "Đang chấm…" : "AI chấm"}
                    </button>
                    <button type="button" onClick={() => setExpandedId(isExpanded ? null : submission.id)} aria-expanded={isExpanded}
                      className="vl-btn xs" title={isExpanded ? "Thu gọn" : "Mở bài để chốt điểm"}>
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-3 border-t border-[var(--vl-border)] p-4">
                    <div className="rounded-xl bg-[var(--vl-bg-2)] p-3 text-sm leading-6 text-[var(--vl-text)]">
                      <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--vl-dim)]">Nội dung bài nộp</p>
                      <p className="whitespace-pre-line">{(submission.answer || submission.answer_text || "(bài nộp chỉ có tệp đính kèm)").slice(0, 2000)}</p>
                      {submission.file_url && (
                        <a href={privateFileHref(submission.file_url)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-bold text-[var(--vl-accent)] underline">Mở tệp đính kèm ↗</a>
                      )}
                    </div>
                    {submission.ai_feedback && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs leading-5 text-indigo-950">
                        <b className="block">Gợi ý của AI:</b>{submission.ai_feedback}
                      </div>
                    )}
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-xs font-semibold text-[var(--vl-dim)]">Điểm (0–10)
                        <input id={scoreInputId} type="number" min={0} max={10} step={0.1} defaultValue={defaultScore}
                          className="vl-input !w-24 !py-2 !text-sm" aria-label={`Điểm cho ${submission.student_name}`} />
                      </label>
                      <label className="min-w-52 flex-1 text-xs font-semibold text-[var(--vl-dim)]">Nhận xét của cô
                        <input id={feedbackInputId} type="text" defaultValue={submission.ai_feedback ?? ""} maxLength={500}
                          className="vl-input !py-2 !text-sm" aria-label={`Nhận xét cho ${submission.student_name}`} />
                      </label>
                      <button type="button"
                        onClick={() => {
                          const scoreValue = Number((document.getElementById(scoreInputId) as HTMLInputElement | null)?.value);
                          if (!Number.isFinite(scoreValue) || scoreValue < 0 || scoreValue > 10) { notify("Điểm giáo viên phải nằm trong khoảng từ 0 đến 10."); return; }
                          onSaveTeacherGrade(submission.id, scoreInputId, feedbackInputId);
                          notify(`Đã chốt điểm ${scoreValue.toFixed(1)} cho ${submission.student_name || "học sinh"}.`);
                        }}
                        className="vl-btn sm primary">
                        <CheckCircle className="h-3.5 w-3.5" /> Chốt điểm
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
