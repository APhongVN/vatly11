"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { confirmAction, notify, type ConfirmOptions, type ToastVariant } from "@/lib/notify";
import ToastViewport from "@/components/ui/ToastViewport";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

type FeedbackApi = {
  show: (message: string, variant?: ToastVariant) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

const FeedbackContext = createContext<FeedbackApi | null>(null);

/**
 * Bọc toàn bộ ứng dụng để có thông báo (toast) và hộp thoại xác nhận chuẩn
 * giao diện, thay cho `alert()`/`confirm()` của trình duyệt.
 *
 * Hai thành phần con giữ phần "vẽ": `ToastViewport` (toast tự ẩn, aria-live) và
 * `ConfirmDialog` (modal có tiêu đề, nút an toàn/nguy hiểm). Provider chỉ dựng
 * API cho component qua `useFeedback()`.
 */
export default function FeedbackProvider({ children }: { children: ReactNode }) {
  const api = useMemo<FeedbackApi>(() => ({
    show: (message, variant) => notify(message, variant),
    success: (message) => notify(message, "success"),
    error: (message) => notify(message, "error"),
    warning: (message) => notify(message, "warning"),
    info: (message) => notify(message, "info"),
    confirm: (options) => confirmAction(options),
  }), []);

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      <ToastViewport />
      <ConfirmDialog />
    </FeedbackContext.Provider>
  );
}

/** Hook truy cập toast/confirm; báo lỗi rõ ràng nếu thiếu provider. */
export function useFeedback(): FeedbackApi {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error("useFeedback phải dùng bên trong <FeedbackProvider>.");
  return context;
}
