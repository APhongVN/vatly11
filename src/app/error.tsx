"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

/**
 * Error boundary cấp route (Next 16 dùng prop `retry`).
 *
 * Trước đây dự án không có file này, nên bất kỳ lỗi runtime nào trong lúc render
 * đều làm cả trang trắng — giáo viên đang chấm điểm hay học sinh đang làm bài sẽ
 * mất toàn bộ ngữ cảnh. Boundary này giữ lại khung trang, hiển thị thông tin an
 * toàn (không lộ stack) và cho phép thử lại ngay mà không phải tải lại.
 */
export default function RouteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error("Route error boundary:", error.message, error.digest || "");
  }, [error]);

  return (
    <main className="grid min-h-[70vh] place-items-center bg-slate-50 p-4">
      <section className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-7 shadow-xl">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-100 text-rose-700">
          <AlertTriangle className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="mt-4 text-2xl font-black text-slate-900">Trang này gặp sự cố</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Dữ liệu của bạn vẫn được giữ trên máy chủ. Hãy thử lại; nếu vẫn lỗi, tải lại trang hoặc về trang chủ.
        </p>
        {error.digest && (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-500">
            Mã lỗi: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => retry()}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800"
          >
            <RotateCcw className="h-4 w-4" /> Thử lại
          </button>
          <Link
            href="/"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Home className="h-4 w-4" /> Về trang chủ
          </Link>
        </div>
      </section>
    </main>
  );
}
