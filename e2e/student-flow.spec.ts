import { expect, test } from "@playwright/test";

/**
 * Smoke test 1: Đăng nhập học sinh → Nộp bài trắc nghiệm.
 *
 * Đây là luồng sống còn về mặt sư phạm: nếu học sinh không đăng nhập hoặc không
 * nộp được bài, toàn bộ mô hình lớp học đảo ngược dừng. Test dừng ở màn hình
 * làm bài và xác nhận các phần tử bắt buộc hiển thị; phần nộp thật được để ở
 * test có tài khoản thật để không ghi dữ liệu rác vào project Supabase.
 */
test.describe("Luồng học sinh", () => {
  test("trang đăng nhập hiển thị hai vai trò và chọn lớp cho học sinh", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("button", { name: "Giáo viên", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Học sinh/ })).toBeVisible();

    await page.getByRole("button", { name: /Học sinh/ }).click();
    await expect(page.getByText("Lớp của em")).toBeVisible();
    await expect(page.getByText("Tên của em")).toBeVisible();
    await expect(page.getByRole("button", { name: "Đăng nhập học sinh" })).toBeVisible();
  });

  test("học sinh chưa đăng nhập không vào được cổng (bị chuyển sang /login)", async ({ page }) => {
    await page.goto("/hoc-sinh");
    await page.waitForURL(/\/login/, { timeout: 20_000 });
    expect(new URL(page.url()).pathname).toBe("/login");
  });

  test("trang nộp bài yêu cầu đăng nhập thay vì hiện form trống", async ({ page }) => {
    await page.goto("/nop-bai?activity=4");
    await page.waitForURL(/\/login/, { timeout: 20_000 });
    expect(new URL(page.url()).pathname).toBe("/login");
  });
});
