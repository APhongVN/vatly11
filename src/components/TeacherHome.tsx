"use client";

import { useState, useEffect, useCallback } from "react";
import { ShieldAlert } from "lucide-react";
import TeacherHomeBanner from "@/components/teacher/TeacherHomeBanner";
import TeacherHomeStatCards, { type TeacherHomeStats } from "@/components/teacher/TeacherHomeStatCards";
import TeacherHomeQuickActions from "@/components/teacher/TeacherHomeQuickActions";
import TeacherHomeRecentSubmissions, { type RecentSubmissionRow } from "@/components/teacher/TeacherHomeRecentSubmissions";

interface TeacherHomeProps {
  onNavigateTab?: (tab: string) => void;
  previewMode?: boolean;
}

type SummaryStats = TeacherHomeStats & {
  groupSubmissions: number;
  submittedEvidence: number;
  pendingQuestions: number;
  todaySubmissions: number;
};

const EMPTY_STATS: SummaryStats = {
  activities: 0, pendingGrading: 0, graded: 0, students: 0, messages: 0,
  groupAssignments: 0, quizzes: 0, groupSubmissions: 0, submittedEvidence: 0,
  pendingQuestions: 0, todaySubmissions: 0,
};

const PREVIEW_STATS: SummaryStats = {
  activities: 14, pendingGrading: 3, graded: 19, students: 28, messages: 12,
  groupAssignments: 2, quizzes: 5, groupSubmissions: 4, submittedEvidence: 41,
  pendingQuestions: 2, todaySubmissions: 6,
};

const PREVIEW_SUBMISSIONS: RecentSubmissionRow[] = [
  { id: "demo-1", studentName: "Nguyễn Minh Anh", activityTitle: "Phòng thí nghiệm ảo · Q và U", aiScore: null, finalScore: null, submittedAt: new Date().toISOString() },
  { id: "demo-2", studentName: "Trần Gia Bảo", activityTitle: "Các thí nghiệm liên quan đến tụ điện", aiScore: 8.5, finalScore: 8.5, submittedAt: new Date(Date.now() - 3_600_000).toISOString() },
];

/**
 * Trang chủ cổng giáo viên.
 *
 * Số liệu được tải bằng đúng MỘT request tới `/api/teacher/summary` thay vì 7
 * truy vấn `count: 'exact'` rời rạc như trước, nên mở cổng không còn phải chờ
 * từng vòng round-trip Supabase. Khi endpoint lỗi, màn hình vẫn hiển thị khung
 * và nút "Tải lại" để giáo viên không bị màn hình trắng.
 */
export default function TeacherHome({ onNavigateTab, previewMode = false }: TeacherHomeProps) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<SummaryStats>(EMPTY_STATS);
  const [recentSubmissions, setRecentSubmissions] = useState<RecentSubmissionRow[]>([]);
  const [loadError, setLoadError] = useState("");
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);

  const fetchTeacherDashboardData = useCallback(async () => {
    if (previewMode) {
      setStats(PREVIEW_STATS);
      setRecentSubmissions(PREVIEW_SUBMISSIONS);
      setLoading(false);
      setLastLoadedAt(new Date());
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/teacher/summary", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Chưa tải được số liệu tổng quan.");
      setStats({ ...EMPTY_STATS, ...(payload.stats || {}) });
      setRecentSubmissions(Array.isArray(payload.recentSubmissions) ? payload.recentSubmissions : []);
      if (payload.degraded) setLoadError("Một phần số liệu chưa đọc được. Hãy kiểm tra migration/quyền Supabase rồi tải lại.");
      setLastLoadedAt(new Date());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Chưa tải được số liệu tổng quan.");
    } finally {
      setLoading(false);
    }
  }, [previewMode]);

  useEffect(() => { void fetchTeacherDashboardData(); }, [fetchTeacherDashboardData]);

  const nav = (tab: string) => {
    if (onNavigateTab) onNavigateTab(tab);
  };

  const totalReviewed = stats.graded + stats.pendingGrading;
  const reviewPercent = totalReviewed ? Math.round((stats.graded / totalReviewed) * 100) : 0;

  return (
    <div className="space-y-8 animate-in fade-in">
      <TeacherHomeBanner
        pendingGrading={stats.pendingGrading}
        todaySubmissions={stats.todaySubmissions}
        lastLoadedAt={lastLoadedAt}
        loading={loading}
        onNavigate={nav}
        onRefresh={() => void fetchTeacherDashboardData()}
      />

      <TeacherHomeStatCards stats={stats} reviewPercent={reviewPercent} onNavigate={nav} />

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span className="flex items-center gap-2"><ShieldAlert className="h-4 w-4" /> {loadError}</span>
          <button type="button" onClick={() => void fetchTeacherDashboardData()} className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold hover:bg-amber-100">
            Tải lại
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <TeacherHomeQuickActions pendingQuestions={stats.pendingQuestions} onNavigate={nav} />
        <TeacherHomeRecentSubmissions submissions={recentSubmissions} loading={loading} stats={stats} onNavigate={nav} />
      </div>
    </div>
  );
}
