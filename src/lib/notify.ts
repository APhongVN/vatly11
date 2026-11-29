/**
 * Trung tâm thông báo dùng chung cho toàn bộ giao diện.
 *
 * Trước đây mỗi màn hình gọi `alert()`/`confirm()` của trình duyệt: hộp thoại hệ
 * điều hành không đồng bộ giao diện, không đọc được bằng screen reader theo ngữ
 * cảnh, không ghi log và chặn toàn bộ luồng JS. Module này thay thế bằng một bus
 * nhỏ: mọi nơi có thể phát thông báo (`notify`, `notifySuccess`, ...) hoặc mở
 * hộp thoại xác nhận (`confirmAction`) mà không cần React hook.
 *
 * `FeedbackProvider` (src/components/ui/FeedbackProvider.tsx) đăng ký lắng nghe
 * bus này và vẽ toast/modal đúng chuẩn giao diện.
 */

export type ToastVariant = "success" | "error" | "warning" | "info";

export type ToastPayload = {
  id: number;
  variant: ToastVariant;
  message: string;
  /** Thời gian hiển thị (ms). Lỗi giữ lâu hơn để người dùng kịp đọc. */
  duration: number;
};

export type ConfirmOptions = {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Hành động không thể hoàn tác (xóa, xóa hẳn, hủy dữ liệu). */
  danger?: boolean;
};

type ToastListener = (payload: ToastPayload) => void;
type ConfirmHandler = (options: ConfirmOptions) => Promise<boolean>;

const toastListeners = new Set<ToastListener>();
let confirmHandler: ConfirmHandler | null = null;
let nextToastId = 1;

/** Đăng ký nhận toast; trả về hàm hủy đăng ký. */
export function subscribeToasts(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

/** `FeedbackProvider` gọi hàm này khi mount/unmount để bật hộp thoại xác nhận. */
export function registerConfirmHandler(handler: ConfirmHandler | null) {
  confirmHandler = handler;
}

/**
 * Phân loại nội dung thông báo để chọn đúng kiểu toast.
 *
 * Quy tắc chỉ dựa trên tiền tố/biểu tượng và từ khoá phủ định thường dùng trong
 * sản phẩm tiếng Việt, nhờ vậy chỗ gọi chỉ cần truyền câu chữ cho người dùng đọc.
 */
export function classifyNotification(message: string): ToastVariant {
  const text = message.trim();
  if (!text) return "info";
  if (text.startsWith("✅")) return "success";
  if (text.startsWith("⚠️") || text.startsWith("⚠")) return "warning";
  const lower = text.toLocaleLowerCase("vi");
  const failureMarkers = ["lỗi", "không ", "không thể", "chưa ", "cần ", "hãy ", "vui lòng", "thất bại", "quá ", "hết hạn", "bị chặn"];
  if (failureMarkers.some((marker) => lower.startsWith(marker) || lower.includes(marker))) return "error";
  const successMarkers = ["thành công", "đã lưu", "đã cấp", "đã tạo", "đã xóa", "đã cập nhật", "đã gửi", "đã sao chép", "đã khôi phục", "hoàn tất"];
  if (successMarkers.some((marker) => lower.includes(marker))) return "success";
  return "info";
}

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 3600,
  info: 4200,
  warning: 6000,
  error: 8000,
};

/**
 * Phát một thông báo. Không ném lỗi khi chưa có provider (ví dụ trong unit test)
 * để chỗ gọi không cần kiểm tra môi trường.
 */
export function notify(message: string, variant?: ToastVariant, duration?: number): void {
  const text = typeof message === "string" ? message.trim() : String(message ?? "").trim();
  if (!text) return;
  const resolvedVariant = variant ?? classifyNotification(text);
  const payload: ToastPayload = {
    id: nextToastId++,
    variant: resolvedVariant,
    message: text.replace(/^✅\s*/u, ""),
    duration: duration ?? DEFAULT_DURATION[resolvedVariant],
  };
  for (const listener of toastListeners) listener(payload);
}

export const notifySuccess = (message: string) => notify(message, "success");
export const notifyError = (message: string) => notify(message, "error");
export const notifyWarning = (message: string) => notify(message, "warning");
export const notifyInfo = (message: string) => notify(message, "info");

/**
 * Mở hộp thoại xác nhận chuẩn giao diện và chờ người dùng quyết định.
 *
 * Nếu chưa mount `FeedbackProvider` (ví dụ chạy trong môi trường không có DOM),
 * trả về `false` để thao tác phá hủy không bao giờ tự chạy khi chưa xác nhận.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  if (!confirmHandler) return Promise.resolve(false);
  return confirmHandler(options);
}
