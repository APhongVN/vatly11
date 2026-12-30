"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, Clock, Sparkles } from "lucide-react";

type ActivityLite = {
  id: number;
  title: string;
  phase: string;
  type: string;
  duration: string;
  deadline: string | null;
  accepting_submissions?: boolean | null;
  description?: string | null;
  deliverable?: string | null;
};

type SubmissionLite = { activity_id: number | null; id: string };

function deadlineMeta(deadline: string | null, now: number) {
  if (!deadline) return { label: "Không có hạn", tone: "muted" as const, overdue: false };
  const diff = new Date(deadline).getTime() - now;
  if (Number.isNaN(diff)) return { label: "Không có hạn", tone: "muted" as const, overdue: false };
  if (diff <= 0) return { label: "Đã quá hạn", tone: "bad" as const, overdue: true };
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const label = days > 0 ? `Còn ${days} ngày` : hours > 0 ? `Còn ${hours} giờ` : `Còn ${Math.max(1, Math.floor(diff / 60_000))} phút`;
  return { label, tone: (diff < 3 * 86_400_000 ? "warn" : "good") as "warn" | "good", overdue: false };
}

/**
 * "HÔM NAY CẦN LÀM" (ưu tiên #4): hộp đầu trang học sinh, tự chọn tối đa 3
 * hoạt động đang mở + gần hạn nhất mà em CHƯA nộp — học sinh không phải tự
 * đoán xem hôm nay phải làm gì. Ưu tiên: quá hạn > gần hạn > mới mở.
 */
export default function StudentTodayTasks({
  activities,
  mySubmissions,
  className = "",
}: {
  activities: ActivityLite[];
  mySubmissions: SubmissionLite[];
  className?: string;
}) {
  const [nowTs, setNowTs] = useState<number | null>(null);
  useEffect(() => { setNowTs(Date.now()); }, []);

  const submittedActivities = useMemo(
    () => new Set(mySubmissions.map((submission) => submission.activity_id).filter((id): id is number => id != null)),
    [mySubmissions],
  );

  const tasks = useMemo(() => {
    // nowTs được set trong effect; render đầu chưa có thì coi như chưa có hạn.
    const now = nowTs ?? Number.MAX_SAFE_INTEGER;
    return activities
      .filter((activity) => activity.accepting_submissions !== false)
      .map((activity) => ({
        activity,
        meta: deadlineMeta(activity.deadline, now),
        done: submittedActivities.has(activity.id),
      }))
      .sort((left, right) => {
        if (left.done !== right.done) return left.done ? 1 : -1;
        const leftTime = left.activity.deadline ? new Date(left.activity.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        const rightTime = right.activity.deadline ? new Date(right.activity.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        return leftTime - rightTime;
      })
      .slice(0, 3);
  }, [activities, submittedActivities, nowTs]);

  const remaining = tasks.filter((task) => !task.done).length;
  if (tasks.length === 0) return null;

  return (
    <section
      className={"overflow-hidden rounded-3xl border border-[var(--vl-border)] bg-[var(--vl-panel)] shadow-sm " + className}
      aria-label="Hôm nay cần làm"
    >
      <div className="border-b border-[var(--vl-border)] bg-[var(--vl-soft-grad-55)] px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--vl-text)]">
            <CalendarClock className="h-5 w-5 text-[var(--vl-accent)]" /> Hôm nay cần làm
            <span className="vl-tag acc" style={{ marginLeft: 6 }}>
              <Sparkles className="h-3 w-3" /> cô đề xuất
            </span>
          </h2>
          <span className="text-xs font-bold text-[var(--vl-dim)]">
            {remaining === 0 ? "Em đã hoàn thành hết các mục đề xuất 🎉" : `Còn ${remaining}/${tasks.length} mục chưa nộp`}
          </span>
        </div>
      </div>
      <ol className="divide-y divide-[var(--vl-border)]">
        {tasks.map(({ activity, meta, done }, index) => (
          <li key={activity.id} className="flex flex-wrap items-center gap-3 px-6 py-3.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--vl-panel-2)] text-sm font-bold text-[var(--vl-text)]">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[var(--vl-text)]">
                {done && <CheckCircle2 className="mr-1 inline h-4 w-4 text-[var(--vl-good)]" />}
                {activity.title}
              </p>
              <p className="truncate text-xs text-[var(--vl-dim)]">
                {activity.phase} · {activity.type} · {activity.duration || "Theo hướng dẫn"}
              </p>
            </div>
            <span className={"vl-tag " + (meta.tone === "bad" ? "bad" : meta.tone === "warn" ? "warn" : meta.tone === "good" ? "good" : "")}>
              <Clock className="h-3 w-3" /> {meta.label}
            </span>
            {done ? (
              <span className="text-xs font-bold text-[var(--vl-good)]">Đã nộp</span>
            ) : (
              <Link href={`/hoat-dong/${activity.id}`} className="vl-btn xs primary">
                Làm ngay <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
