"use client";

import { BookOpen, FlaskConical, Home, ListChecks, MessageCircle } from "lucide-react";

type MobileTab = "personal" | "group" | "lab" | "quizzes" | "results" | "chat";

const ITEMS: Array<{ tab: MobileTab; label: string; icon: typeof Home }> = [
  { tab: "personal", label: "Bài học", icon: BookOpen },
  { tab: "lab", label: "Thí nghiệm", icon: FlaskConical },
  { tab: "quizzes", label: "Trắc nghiệm", icon: ListChecks },
  { tab: "results", label: "Kết quả", icon: Home },
  { tab: "chat", label: "Hỏi đáp", icon: MessageCircle },
];

/**
 * Bottom navigation cho điện thoại (ưu tiên #71):
 * 5 mục chính, cố định đáy màn hình, chỉ hiện dưới lg (<1024px) — desktop vẫn
 * dùng sidebar .vl-side. Chiều padding đáy 76px cho nội dung không bị che.
 */
export default function MobileBottomNav({
  activeTab,
  onChange,
}: {
  activeTab: string;
  onChange: (tab: MobileTab) => void;
}) {
  return (
    <nav
      aria-label="Điều hướng nhanh trên điện thoại"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--vl-border)] bg-[var(--vl-panel)]/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-5">
        {ITEMS.map(({ tab, label, icon: Icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onChange(tab)}
              aria-current={active ? "page" : undefined}
              className={"flex flex-col items-center justify-center gap-1 px-2 py-2.5 text-[11px] font-bold transition-colors " + (active ? "text-[var(--vl-accent)]" : "text-[var(--vl-dim)]")}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
