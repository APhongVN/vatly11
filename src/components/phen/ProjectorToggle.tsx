"use client";

import { useEffect, useState } from "react";
import { Projector } from "lucide-react";

const PROJECTOR_KEY = "vl-projector-mode";

/**
 * CHẾ ĐỘ MÁY CHIẾU (ưu tiên #6):
 * Giáo viên chiếu lớp — chữ to 18–20px, tương phản cao, ẩn chi tiết phụ để
 * cả lớp đọc được từ hàng cuối. Nhớ trạng thái trong localStorage, áp class
 * `vl-projector` lên <html> ngay khi render.
 */
export default function ProjectorToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    setOn(document.documentElement.classList.contains("vl-projector"));
  }, []);

  const toggle = () => {
    const next = !on;
    document.documentElement.classList.toggle("vl-projector", next);
    try { localStorage.setItem(PROJECTOR_KEY, next ? "1" : "0"); } catch { /* bỏ qua */ }
    setOn(next);
  };

  return (
    <button type="button" onClick={toggle} aria-pressed={on}
      title={on ? "Tắt chế độ máy chiếu" : "Bật chế độ máy chiếu (chữ to, tương phản cao)"}
      aria-label={on ? "Tắt chế độ máy chiếu" : "Bật chế độ máy chiếu"}
      className={"vl-side-tool-btn" + (on ? " !border-[var(--vl-accent)] !text-[var(--vl-accent)]" : "") + (className ? " " + className : "")}>
      <Projector className="h-4 w-4" />
    </button>
  );
}

/** Đọc cờ projector khi tải trang (gọi trong ThemeScript root hoặc thử trong effect). */
export const PROJECTOR_STORAGE_KEY = PROJECTOR_KEY;
