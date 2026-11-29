"use client";

import { ChevronRight, CheckCircle2, Clock, Target, Trophy } from "lucide-react";
import Link from "next/link";

type Quiz = { id: number; title: string; time_limit: number; activity_id: number | null };
type QuizAttempt = { quiz_id: number; score: number; created_at: string };

/**
 * Tab "Trắc nghiệm tự luyện" của học sinh.
 *
 * Tách thành hai nhóm rõ ràng: chưa làm và đã làm. Mỗi bài chỉ được nộp một lần
 * (chặn ở API), nên nhóm "đã làm" hiển thị điểm và thời điểm nộp để học sinh đối
 * chiếu thay vì bấm lại vào bài đã nộp.
 */
export default function StudentQuizzesTab({
  quizzes,
  attempts,
}: {
  quizzes: Quiz[];
  attempts: QuizAttempt[];
}) {
  const doneIds = new Set(attempts.map((attempt) => String(attempt.quiz_id)));
  const pending = quizzes.filter((quiz) => !doneIds.has(String(quiz.id)));
  const done = quizzes.filter((quiz) => doneIds.has(String(quiz.id)));

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 md:text-3xl">Bài tập Trắc nghiệm Tự luyện</h1>
        <p className="mt-1 text-xs text-slate-500">Luyện tập câu hỏi trắc nghiệm khách quan có tính giờ và giải thích chi tiết.</p>
      </div>

      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
        Mỗi bài trắc nghiệm chỉ được làm <strong>duy nhất 1 lần</strong>. Em hãy chắc chắn đã sẵn sàng trước khi bấm bắt đầu và không thoát ra giữa buổi làm bài.
      </p>

      <section>
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Target className="h-4 w-4 text-emerald-600" /> Chưa làm ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Em đã hoàn thành toàn bộ bài trắc nghiệm. Tuyệt vời!
          </p>
        ) : (
          <div className="ui-stagger mt-3 grid gap-5 md:grid-cols-2">
            {pending.map((quiz) => (
              <div key={quiz.id} className="ui-hover-lift flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <h3 className="text-base font-bold text-slate-900">{quiz.title}</h3>
                    <span className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                      <Clock className="h-3 w-3" /> {quiz.time_limit} phút
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">Gắn với bài học số {quiz.activity_id ?? "—"}</p>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-500">Chỉ làm 1 lần</span>
                </div>
                <Link href={`/lam-bai?quiz=${quiz.id}`} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-center text-xs font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:bg-emerald-700">
                  Bắt đầu làm bài thi <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-blue-600" /> Đã làm ({done.length})
        </h2>
        {done.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">Chưa có bài nào được nộp.</p>
        ) : (
          <div className="mt-3 grid gap-5 md:grid-cols-2">
            {done.map((quiz) => {
              const attempt = attempts.find((item) => String(item.quiz_id) === String(quiz.id));
              return (
                <div key={quiz.id} className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between">
                      <h3 className="text-base font-bold text-slate-900">{quiz.title}</h3>
                      <span className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        <Trophy className="h-3 w-3" /> {attempt?.score ?? "—"} / 10
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">Nộp lúc {attempt?.created_at ? new Date(attempt.created_at).toLocaleString("vi-VN") : "—"}</p>
                  </div>
                  <Link href={`/lam-bai?quiz=${quiz.id}`} className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-center text-xs font-bold text-slate-600">
                    Đã nộp — xem lại kết quả
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
