"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Home, BrainCircuit, Video, BookOpen, FolderOpen, PlusCircle, Layers, Archive,
  FileText, ClipboardList, Camera, RefreshCw, Users, Sparkles, HelpCircle,
  ExternalLink, LogOut, KeyRound,
} from "lucide-react";
import ThemeToggle from "@/components/phen/ThemeToggle";
import ProjectorToggle from "@/components/phen/ProjectorToggle";
import AiPill from "@/components/phen/AiPill";
import SidebarCollapseButton, { useSidebarCollapsed } from "@/components/phen/SidebarCollapseButton";

export type TeacherNavItem = { tab: string; label: string; icon: React.ReactNode; badge?: number };

/**
 * Sidebar điều hướng cổng giáo viên theo shell PHILOSOPHY-LAB: logo Bách khoa,
 * tên hệ thống, nhóm mục có nhãn, pill trạng thái AI ở chân sidebar, thu gọn
 * được và nhớ trạng thái, chip tài khoản có menu đăng xuất.
 */
export default function TeacherSidebar({
  activeTab,
  navigateToTab,
  counts,
  previewMode,
  onLogout,
  classSummary = "Quản lý lớp học",
  teacherName = "Giáo viên",
  teacherEmail = "",
}: {
  activeTab: string;
  navigateToTab: (tab: string) => void;
  counts: { activities: number; groups: number; messages: number; pendingQuestions: number; regrade: number; students: number };
  previewMode: boolean;
  onLogout: () => void;
  classSummary?: string;
  teacherName?: string;
  teacherEmail?: string;
}) {
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { if (collapsed) setMenuOpen(false); }, [collapsed]);

  const initials = (() => {
    const parts = String(teacherName || "GV").trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || "G") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  })();

  const sections: Array<{ title: string; items: TeacherNavItem[] }> = [
    {
      title: "Tổng quan",
      items: [
        { tab: "home", label: "Trang chính", icon: <Home className="w-4 h-4 text-blue-500" /> },
        { tab: "analytics", label: "AI Phân tích & Báo cáo", icon: <BrainCircuit className="w-4 h-4 text-emerald-500" /> },
      ],
    },
    {
      title: "Quản lý bài tập",
      items: [
        { tab: "activities", label: "Bài học cá nhân", icon: <Video className="w-4 h-4 text-blue-500" />, badge: counts.activities },
        { tab: "curriculum", label: "Lộ trình môn & chương", icon: <BookOpen className="w-4 h-4 text-indigo-500" /> },
        { tab: "resources", label: "Kho học liệu", icon: <FolderOpen className="w-4 h-4 text-emerald-500" /> },
        { tab: "create_activity", label: "Tạo bài tập mới", icon: <PlusCircle className="w-4 h-4 text-emerald-500" /> },
        { tab: "group_assignments", label: "Bài tập nhóm", icon: <Layers className="w-4 h-4 text-orange-500" />, badge: counts.groups },
      ],
    },
    {
      title: "Chấm điểm & AI",
      items: [
        { tab: "quick-grading", label: "Bảng chấm nhanh", icon: <ClipboardList className="w-4 h-4 text-rose-500" /> },
        { tab: "grading", label: "Chấm điểm cá nhân", icon: <FileText className="w-4 h-4 text-blue-500" /> },
        { tab: "activity-evidence", label: "Sổ tay & bằng chứng", icon: <ClipboardList className="w-4 h-4 text-indigo-500" /> },
        { tab: "ocr", label: "Chấm từ ảnh (AI OCR)", icon: <Camera className="w-4 h-4 text-indigo-500" /> },
        { tab: "regrade", label: "Chấm lại bài lỗi", icon: <RefreshCw className="w-4 h-4 text-amber-500" />, badge: counts.regrade },
      ],
    },
    {
      title: "Lớp học",
      items: [
        { tab: "students", label: "Danh sách sinh viên", icon: <Users className="w-4 h-4 text-emerald-500" />, badge: counts.students },
        { tab: "quizzes", label: "Trắc nghiệm & AI Sinh Đề", icon: <Sparkles className="w-4 h-4 text-indigo-500" /> },
        { tab: "student_questions", label: "Góc hỏi đáp", icon: <HelpCircle className="w-4 h-4 text-indigo-500" />, badge: counts.pendingQuestions },
      ],
    },
  ];

  return (
    <aside className={"vl-side" + (collapsed ? " collapsed" : "")} aria-label="Điều hướng giáo viên">
      <div className="vl-side-top">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh trong public */}
        <img className="vl-logo-bk" src="/branding/logo-bk.svg" alt="Đại học Bách khoa – Đại học Đà Nẵng" />
        <div className="vl-logo-txt">
          <span className="vl-brand-main">CỔNG GIÁO VIÊN</span>
          <small>{teacherName} · {classSummary}</small>
        </div>
        {!collapsed && <SidebarCollapseButton collapsed={collapsed} onToggle={setCollapsed} />}
      </div>
      {collapsed && (
        <div className="flex justify-center pb-1">
          <SidebarCollapseButton collapsed={collapsed} onToggle={setCollapsed} />
        </div>
      )}

      {/* Chip tài khoản: avatar + tên + menu (Tài khoản / Đăng xuất) */}
      <div className="vl-acct-slot">
        <div className="relative">
          <button type="button" className="vl-acct-btn" onClick={() => setMenuOpen((open) => !open)}
            aria-haspopup="menu" aria-expanded={menuOpen} title={teacherName}>
            <span className="vl-acct-avatar">{initials}</span>
            <span className="vl-acct-meta">
              <span className="vl-acct-name">{teacherName}</span>
              <span className="vl-acct-email">{teacherEmail || "Giáo viên"}</span>
            </span>
          </button>
          {menuOpen && (
            <div role="menu" className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-[var(--vl-border)] bg-[var(--vl-panel)] shadow-lg">
              <button type="button" role="menuitem" className="vl-nav-link" onClick={() => { setMenuOpen(false); navigateToTab("account"); }}>
                <span className="vl-ico"><KeyRound className="w-4 h-4" /></span><span className="vl-side-label">Đổi mật khẩu</span>
              </button>
              <button type="button" role="menuitem" className="vl-nav-link" style={{ color: "var(--vl-bad)" }} onClick={() => { setMenuOpen(false); onLogout(); }}>
                <span className="vl-ico"><LogOut className="w-4 h-4" /></span><span className="vl-side-label">{previewMode ? "Về trang chủ" : "Đăng xuất"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <nav className="vl-nav">
        {sections.map((section) => (
          <div key={section.title}>
            {!collapsed && <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-wider text-[var(--vl-dim-2)]">{section.title}</p>}
            {collapsed && <div className="mx-3 my-2 border-t border-[var(--vl-border)]" />}
            {section.items.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => navigateToTab(item.tab)}
                aria-current={activeTab === item.tab ? "page" : undefined}
                title={item.label}
                className={"vl-nav-link" + (activeTab === item.tab ? " active" : "")}
              >
                <span className="vl-ico">{item.icon}</span>
                <span className="vl-side-label">{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && <span className="vl-nav-badge">{item.badge}</span>}
              </button>
            ))}
          </div>
        ))}
        <div className="vl-nav-sep" />
        <button type="button" onClick={() => navigateToTab("trash")} title="Thùng rác (khôi phục)" className={"vl-nav-link" + (activeTab === "trash" ? " active" : "")}>
          <span className="vl-ico"><Archive className="w-4 h-4" /></span>
          <span className="vl-side-label">Thùng rác (khôi phục)</span>
        </button>
      </nav>
      <div className="vl-side-foot">
        <div className="vl-side-tools">
          <Link href="/chapters" className="vl-side-tool-btn flex-1" title="Xem chương học công khai">
            <ExternalLink className="h-3.5 w-3.5" /> <span className="vl-side-label">Chương công khai</span>
          </Link>
          <ProjectorToggle />
          <ThemeToggle />
        </div>
        {!collapsed && (
          <div className="vl-side-tools" style={{ marginBottom: 0 }}>
            <AiPill />
          </div>
        )}
        {!collapsed && (
          <div className="mt-2 space-y-1">
            <Link href="/" className="vl-nav-link" style={{ padding: "6px 8px", fontSize: 12 }}>
              <span className="vl-ico"><Home className="w-4 h-4" /></span>
              <span className="vl-side-label">Về trang chủ</span>
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
