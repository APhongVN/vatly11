"use client";

import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

const COLLAPSE_KEY = "vl-sidebar-collapsed";

/**
 * Nút thu gọn/mở rộng sidebar (giống nút « của PHILOSOPHY-LAB) — nhớ trạng
 * thái vào localStorage để lần sau mở web giữ nguyên lựa chọn.
 * Cách dùng: Sidebar nhận { collapsed, onToggle } từ component cha, hoặc bọc
 * component này trong .vl-side-top với hàm tự quản.
 */
export default function SidebarCollapseButton({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button type="button" onClick={() => { const next = !collapsed; try { localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0"); } catch { /* bỏ qua */ } onToggle(next); }}
      className="vl-collapse-btn" title={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"}
      aria-label={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"} aria-expanded={!collapsed}>
      {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Hook đọc trạng thái collapse đã lưu (mặc định mở rộng). */
export function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"); } catch { /* bỏ qua */ }
  }, []);
  const toggle = (next: boolean) => {
    setCollapsed(next);
    try { localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0"); } catch { /* bỏ qua */ }
  };
  return [collapsed, toggle];
}

export { COLLAPSE_KEY };
