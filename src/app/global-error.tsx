"use client";

import { useEffect } from "react";

/**
 * Boundary cho lỗi xảy ra ngay ở root layout (file này thay toàn bộ layout).
 *
 * Next 16 yêu cầu `global-error` tự khai báo `<html>`/`<body>` và không có
 * metadata; vì vậy style viết inline để không phụ thuộc Tailwind đã tải hay chưa.
 * Nhờ file này, lỗi ở tầng gốc không còn trả về trang trắng hoàn toàn.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error("Global error boundary:", error.message, error.digest || "");
  }, [error]);

  return (
    <html lang="vi">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f8fafc", fontFamily: "system-ui, sans-serif", color: "#0f172a" }}>
        <main style={{ maxWidth: 460, padding: 28, borderRadius: 24, background: "#fff", border: "1px solid #e2e8f0", boxShadow: "0 20px 50px -20px rgba(15,23,42,.25)" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>Ứng dụng cần tải lại</h1>
          <p style={{ margin: "0 0 20px", fontSize: 14, lineHeight: 1.6, color: "#475569" }}>
            Đã xảy ra lỗi ở tầng gốc. Dữ liệu học tập vẫn an toàn trên máy chủ.
          </p>
          {error.digest && <p style={{ margin: "0 0 16px", fontSize: 11, color: "#64748b", fontFamily: "monospace" }}>Mã lỗi: {error.digest}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => retry()} style={{ flex: 1, padding: "10px 16px", borderRadius: 12, border: 0, background: "#1d4ed8", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              Thử lại
            </button>
            <a href="/login" style={{ flex: 1, padding: "10px 16px", borderRadius: 12, border: "1px solid #cbd5e1", color: "#334155", fontWeight: 700, textAlign: "center", textDecoration: "none" }}>
              Về đăng nhập
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
