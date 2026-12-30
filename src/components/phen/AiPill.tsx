"use client";

import { useEffect, useState } from "react";

type HealthPayload = { dependencies?: Array<{ name: string; status: string; detail?: string }> };

/**
 * Pill trạng thái AI ở chân sidebar (giống ai-pill của PHILOSOPHY-LAB):
 * đọc /api/health — endpoint không tốn quota, không bao giờ lộ key.
 * "configured" = máy chủ đã cấu hình key; lỗi mạng thì báo chưa rõ.
 */
export default function AiPill() {
  const [state, setState] = useState<"loading" | "on" | "off" | "unknown">("loading");
  const [detail, setDetail] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/health", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() as Promise<HealthPayload> : Promise.reject(new Error(String(response.status)))))
        .then((payload) => {
          if (cancelled) return;
          const gemini = payload.dependencies?.find((dependency) => dependency.name === "gemini");
          if (gemini?.status === "configured") { setState("on"); setDetail(gemini.detail || ""); }
          else { setState("off"); setDetail(gemini?.detail || ""); }
        })
        .catch(() => { if (!cancelled) setState("unknown"); });
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  const text =
    state === "loading" ? "AI: đang kiểm tra…"
    : state === "on" ? `AI: đang trực tuyến${detail ? ` (${detail})` : ""}`
    : state === "off" ? "AI: chưa cấu hình key"
    : "AI: chưa rõ trạng thái";

  return (
    <span className={"vl-pill" + (state === "on" ? " on" : "")} title={text}>
      <span className="dot" aria-hidden />
      <span>{state === "on" ? "AI: đang trực tuyến" : text}</span>
    </span>
  );
}
