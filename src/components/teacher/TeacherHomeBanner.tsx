"use client";

import { CheckCircle2, PlusCircle, RefreshCw, Sparkles } from "lucide-react";

/**
 * Banner chào mừng của trang chủ giáo viên.
 *
 * Giữ các hành động chính (tạo bài, chấm bài, làm mới số liệu) ngay trên banner
 * để giáo viên thao tác được ngay khi mở cổng, kèm dấu thời gian cập nhật cuối.
 */
export default function TeacherHomeBanner({
  pendingGrading,
  todaySubmissions,
  lastLoadedAt,
  loading,
  onNavigate,
  onRefresh,
}: {
  pendingGrading: number;
  todaySubmissions: number;
  lastLoadedAt: Date | null;
  loading: boolean;
  onNavigate: (tab: string) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 p-8 text-white shadow-xl">
      <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
      <div className="physics-lines pointer-events-none absolute inset-0 opacity-30" />
      <div className="relative z-10 max-w-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100 backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Hệ thống Quản trị Lớp học Đảo ngược
        </div>
        <h1 className="mb-2 text-3xl font-extrabold tracking-tight md:text-4xl">
          Chào mừng Cô giáo đến với Trung tâm Quản trị!
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-blue-100">
          Theo dõi tiến độ học tập, giao nhiệm vụ cá nhân/nhóm, cập nhật ma trận chấm điểm và kích hoạt AI chấm bài thông minh.
        </p>

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => onNavigate("create_activity")} className="shine flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-blue-700 shadow-md transition-all hover:bg-blue-50">
            <PlusCircle className="h-4 w-4" /> Tạo bài tập mới
          </button>
          <button type="button" onClick={() => onNavigate("grading")} className="flex items-center gap-2 rounded-xl border border-blue-400/40 bg-blue-600/80 px-5 py-2.5 text-xs font-bold text-white transition-all hover:bg-blue-600">
            <CheckCircle2 className="h-4 w-4 text-emerald-300" /> Chấm bài học sinh ({pendingGrading})
          </button>
          <button type="button" onClick={onRefresh} disabled={loading} className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Làm mới số liệu
          </button>
        </div>
        {lastLoadedAt && (
          <p className="mt-3 text-[11px] text-blue-200">
            Cập nhật lúc {lastLoadedAt.toLocaleTimeString("vi-VN")} · {todaySubmissions} bài nộp hôm nay
          </p>
        )}
      </div>
    </div>
  );
}
