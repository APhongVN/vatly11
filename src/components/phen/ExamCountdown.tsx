"use client";

import { useEffect, useState } from "react";

function pad(value: number) { return String(value).padStart(2, "0"); }

/**
 * Đồng hồ đếm ngược ngày thi ở sidebar (giống PHILOSOPHY-LAB exam-countdown):
 * tính lại từ Date.now() mỗi giây, màu cam khi còn dưới 3 ngày, "Đã thi xong"
 * khi qua mốc. Không có ngày thi thì không hiển thị gì.
 */
export default function ExamCountdown({ dateISO, label = "Thi kết thúc học phần" }: { dateISO: string; label?: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const onVisible = () => { if (document.visibilityState === "visible") setNow(Date.now()); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  const target = new Date(dateISO).getTime();
  if (!Number.isFinite(target)) return null;
  const diff = target - now;
  const over = diff <= 0;
  const urgent = !over && diff < 3 * 24 * 60 * 60 * 1000;
  const abs = Math.max(0, diff);
  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1000);
  const dateText = new Date(target).toLocaleDateString("vi-VN");

  return (
    <div className="vl-exam-cd" title={`Ngày thi: ${dateText}`}>
      <div className="vl-exam-cd-label">⏱ {label} · {dateText}</div>
      <div className={"vl-exam-cd-time" + (over ? " over" : urgent ? " urgent" : "")}>
        {over ? "Đã thi xong" : `${days} ngày ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`}
      </div>
    </div>
  );
}
