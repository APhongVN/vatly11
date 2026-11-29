"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { registerConfirmHandler, type ConfirmOptions } from "@/lib/notify";

type PendingConfirm = ConfirmOptions & { resolve: (value: boolean) => void };

/**
 * Hộp thoại xác nhận thay cho `window.confirm()`.
 *
 * Vì `confirmAction()` là hàm thường (không phải hook), handler được đăng ký qua
 * bus trong `@/lib/notify`: component này lắng nghe và vẽ modal, trả kết quả
 * bằng promise để luồng gọi chờ được như `confirm()` cũ.
 */
export default function ConfirmDialog() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    registerConfirmHandler((options) => new Promise<boolean>((resolve) => {
      setPending((current) => {
        // Hộp thoại cũ (nếu còn) phải được đóng bằng "hủy" để promise không treo.
        current?.resolve(false);
        return { ...options, resolve };
      });
    }));
    return () => registerConfirmHandler(null);
  }, []);

  const settle = (value: boolean) => {
    setPending((current) => {
      current?.resolve(value);
      return null;
    });
  };

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") settle(false);
      if (event.key === "Enter") settle(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-[210] flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-sm sm:items-center"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) settle(false); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-confirm-title"
        aria-describedby={pending.body ? "feedback-confirm-body" : undefined}
        className="feedback-modal-in w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${pending.danger ? "bg-rose-100 text-rose-700" : "bg-blue-100 text-blue-700"}`}>
            {pending.danger ? <AlertTriangle className="h-5 w-5" aria-hidden /> : <Info className="h-5 w-5" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="feedback-confirm-title" className="text-lg font-black text-slate-900">{pending.title}</h2>
            {pending.body && (
              <p id="feedback-confirm-body" className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{pending.body}</p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => settle(false)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            {pending.cancelLabel || "Hủy"}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => settle(true)}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition ${pending.danger ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-700 hover:bg-blue-800"}`}
          >
            {pending.confirmLabel || "Đồng ý"}
          </button>
        </div>
      </section>
    </div>
  );
}
