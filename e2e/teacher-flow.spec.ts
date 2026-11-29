import { expect, test } from "@playwright/test";

/**
 * Smoke test 2 + 3: giáo viên đăng nhập, mở cổng, chuyển tab và kiểm tra màn
 * hình chấm điểm / xuất Excel.
 *
 * Cần tài khoản giáo viên thật (E2E_TEACHER_EMAIL, E2E_TEACHER_PASSWORD). Khi
 * thiếu biến môi trường, test tự `skip` để CI không đỏ vì lý do cấu hình.
 */
const teacherEmail = process.env.E2E_TEACHER_EMAIL;
const teacherPassword = process.env.E2E_TEACHER_PASSWORD;

test.describe("Luồng giáo viên", () => {
  test.skip(!teacherEmail || !teacherPassword, "Cần E2E_TEACHER_EMAIL và E2E_TEACHER_PASSWORD để chạy luồng giáo viên.");

  test("đăng nhập giáo viên, thấy dashboard và số liệu tổng quan", async ({ page }) => {
    await page.goto("/login");
    await page.getByPlaceholder(/giaovien@/).fill(teacherEmail!);
    await page.locator('input[type="password"]').fill(teacherPassword!);
    await page.getByRole("button", { name: /Vào Bảng Điều Khiển Giáo Viên/ }).click();

    await page.waitForURL(/\/giao-vien/, { timeout: 40_000 });
    await expect(page.getByRole("heading", { name: /Trung tâm Quản trị/ })).toBeVisible();
    await expect(page.getByText("Bài học cá nhân")).toBeVisible();
    await expect(page.getByText("Chờ chấm điểm")).toBeVisible();
    await expect(page.getByText(/Bài làm học sinh nộp gần đây/)).toBeVisible();
  });

  test("mở tab chấm điểm và thấy danh sách bài tập cần chấm", async ({ page }) => {
    await page.goto("/giao-vien");
    await page.waitForURL(/\/giao-vien/, { timeout: 40_000 });
    await page.getByRole("button", { name: /Chấm điểm cá nhân/ }).click();
    await expect(page.getByText("Chọn Bài tập cần chấm")).toBeVisible();
    await expect(page.getByRole("button", { name: /Xuất Excel|Xuất báo cáo/ }).first()).toBeVisible();
  });

  test("tab đổi mật khẩu hiển thị trạng thái bảo mật do máy chủ trả về", async ({ page }) => {
    await page.goto("/giao-vien");
    await page.waitForURL(/\/giao-vien/, { timeout: 40_000 });
    await page.getByRole("button", { name: /Đổi mật khẩu/ }).click();
    await expect(page.getByRole("heading", { name: /Đổi mật khẩu & bảo mật tài khoản/ })).toBeVisible();
    await expect(page.getByText(/Mật khẩu được máy chủ xác nhận/)).toBeVisible();
    await expect(page.locator('input[autocomplete="current-password"]')).toBeVisible();
  });
});
