import { defineConfig, devices } from "@playwright/test";

/**
 * Cấu hình E2E smoke test cho 3 luồng sống còn.
 *
 * Chạy với một máy chủ Next.js thật (`npm run build && npm start`) vì đa số lỗi
 * nghiêm trọng của dự án nằm ở tích hợp Proxy/Cookie/API chứ không ở từng
 * component. Playwright không có trong dependencies mặc định, nên các test được
 * bỏ qua khi chưa cài (`npx playwright install --with-deps`).
 *
 * Biến môi trường:
 *  - E2E_BASE_URL: URL đang chạy (mặc định http://127.0.0.1:3000)
 *  - E2E_TEACHER_EMAIL / E2E_TEACHER_PASSWORD: tài khoản giáo viên thật
 */
const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: { NODE_ENV: "production" },
      },
});
