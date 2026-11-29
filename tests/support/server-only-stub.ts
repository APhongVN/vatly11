/**
 * Stub cho package `server-only`.
 *
 * Next.js cấm import module server-only vào client bundle, nhưng môi trường chạy
 * Vitest không có alias đó nên phải trỏ về một module rỗng. Nhờ vậy test tích
 * hợp route API vẫn import được các helper dùng `server-only`.
 */
export {};
