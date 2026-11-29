"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { subscribeToasts, type ToastPayload, type ToastVariant } from "@/lib/notify";

const VARIANT_STYLES: Record<ToastVariant, { container: string; icon: React.ReactNode; label: string }> = {
  success: { container: "border-emerald-200 bg-emerald-50 text-emerald-950", icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />, label: "Thành công" },
  error: { container: "border-rose-200 bg-rose-50 text-rose-950", icon: <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden />, label: "Có lỗi" },
  warning: { container: "border-amber-200 bg-amber-50 text-amber-950", icon: <TriangleAlert className="h-5 w-5 text-amber-600" aria-hidden />, label: "Cần chú ý" },
  info: { container: "border-slate-200 bg-white text-slate-900", icon: <Info className="h-5 w-5 text-blue-600" aria-hidden />, label: "Thông báo" },
};

/**
 * Khung hiển thị toast góc màn hình.
 *
 * Lắng nghe bus `@/lib/notify` nên mọi chỗ trong ứng dụng (kể cả hàm thường
 * không phải React component) đều phát được thông báo. Giữ tối đa 4 toast, tự
 * ẩn theo thời lượng từng loại và có aria-live cho trình đọc màn hình.
 */
export default function ToastViewport() {
  const [toasts, setToasts] = useState<ToastPayload[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const activeTimers = timers.current;
    const unsubscribe = subscribeToasts((payload) => {
      setToasts((current) => {
        const withoutDuplicate = current.filter((toast) => toast.message !== payload.message || toast.variant !== payload.variant);
        return [...withoutDuplicate, payload].slice(-4);
      });
      const timer = setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== payload.id));
        activeTimers.delete(payload.id);
      }, payload.duration);
      activeTimers.set(payload.id, timer);
    });
    return () => {
      unsubscribe();
      for (const timer of activeTimers.values()) clearTimeout(timer);
      activeTimers.clear();
    };
  }, []);

  const dismissToast = (id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[200] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:pr-6"
    >
      {toasts.map((toast) => {
        const style = VARIANT_STYLES[toast.variant];
        return (
          <div
            key={toast.id}
            role={toast.variant === "error" ? "alert" : "status"}
            className={`feedback-toast-in pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-xl shadow-slate-950/10 ${style.container}`}
          >
            <span className="mt-0.5 shrink-0">{style.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{style.label}</p>
              <p className="mt-0.5 whitespace-pre-line break-words leading-6">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Đóng thông báo"
              className="shrink-0 rounded-lg p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
