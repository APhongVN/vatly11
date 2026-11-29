"use client";

import { Award, BookOpen, Clock, Users } from "lucide-react";

export type TeacherHomeStats = {
  activities: number;
  pendingGrading: number;
  graded: number;
  students: number;
  messages: number;
  groupAssignments: number;
  quizzes: number;
};

/**
 * Bốn thẻ số liệu chính của trang chủ giáo viên.
 *
 * Mỗi thẻ là một nút dẫn thẳng tới tab tương ứng; thẻ "Chờ chấm điểm" có thanh
 * tiến độ để cô thấy ngay tỷ lệ bài đã chốt điểm thay vì chỉ một con số.
 */
export default function TeacherHomeStatCards({
  stats,
  reviewPercent,
  onNavigate,
}: {
  stats: TeacherHomeStats;
  reviewPercent: number;
  onNavigate: (tab: string) => void;
}) {
  return (
    <div className="ui-stagger grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
      <button type="button" onClick={() => onNavigate("activities")} className="ui-hover-lift group rounded-2xl border border-slate-100 bg-white p-6 text-left shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 transition-transform group-hover:scale-110">
            <BookOpen className="h-6 w-6" />
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600">{stats.groupAssignments} bài nhóm</span>
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Bài học cá nhân</p>
        <p className="mt-1 text-3xl font-extrabold text-slate-800">{stats.activities}</p>
      </button>

      <button type="button" onClick={() => onNavigate("grading")} className="ui-hover-lift group rounded-2xl border border-slate-100 bg-white p-6 text-left shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 transition-transform group-hover:scale-110">
            <Clock className="h-6 w-6" />
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600">Đã chấm {stats.graded}</span>
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Chờ chấm điểm</p>
        <p className="mt-1 text-3xl font-extrabold text-amber-600">{stats.pendingGrading}</p>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all duration-700" style={{ width: `${reviewPercent}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">{reviewPercent}% bài nộp đã được cô chốt điểm</p>
      </button>

      <button type="button" onClick={() => onNavigate("students")} className="ui-hover-lift group rounded-2xl border border-slate-100 bg-white p-6 text-left shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 transition-transform group-hover:scale-110">
            <Users className="h-6 w-6" />
          </div>
          <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-500">Đang học</span>
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Tổng sinh viên</p>
        <p className="mt-1 text-3xl font-extrabold text-slate-800">{stats.students}</p>
      </button>

      <button type="button" onClick={() => onNavigate("quizzes")} className="ui-hover-lift group rounded-2xl border border-slate-100 bg-white p-6 text-left shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 transition-transform group-hover:scale-110">
            <Award className="h-6 w-6" />
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600">{stats.quizzes} bài</span>
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Trắc nghiệm đang mở</p>
        <p className="mt-1 text-3xl font-extrabold text-slate-800">{stats.messages}</p>
        <p className="mt-1 text-[11px] text-slate-400">tin nhắn trong kênh lớp</p>
      </button>
    </div>
  );
}
