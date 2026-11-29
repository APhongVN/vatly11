import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./support/supabase-mock";

/**
 * Kiểm thử tích hợp cho `/api/auth/student-login`.
 *
 * Đây là cổng vào của học sinh. Route phải chặn sai định dạng, kiểm tra đúng
 * lớp, không phân biệt hoa/thường khi so lớp, và đồng bộ `auth_user_id` khi
 * giáo viên đã cấp lại tài khoản.
 */

const adminClientMock = vi.fn();
const serverClientMock = vi.fn();
vi.mock("@/lib/supabase-admin", () => ({ createSupabaseAdminClient: () => adminClientMock() }));
vi.mock("@/lib/supabase-server", () => ({ createServerSupabaseClient: () => serverClientMock() }));

function loginRequest(body: unknown) {
  return new Request("http://localhost/api/auth/student-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/student-login", () => {
  beforeEach(() => {
    vi.resetModules();
    adminClientMock.mockReset();
    serverClientMock.mockReset();
    process.env.STUDENT_AUTH_EMAIL_DOMAIN = "vatly.com";
  });

  it("yêu cầu chọn lớp trước khi đăng nhập", async () => {
    const mock = createSupabaseMock({});
    mock.client.rpc = async () => ({ data: true, error: null });
    adminClientMock.mockReturnValue(mock.client);
    const { POST } = await import("@/app/api/auth/student-login/route");
    const response = (await POST(loginRequest({ studentId: "abc", password: "matkhau123", className: "" }) as never))!;
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/chọn lớp/i);
  });

  it("từ chối mật khẩu sai định dạng", async () => {
    adminClientMock.mockReturnValue(createSupabaseMock({}).client);
    const { POST } = await import("@/app/api/auth/student-login/route");
    const response = (await POST(loginRequest({ studentId: "abc", password: "123", className: "11A1" }) as never))!;
    expect(response.status).toBe(401);
  });

  it("báo khi lớp chọn không đúng lớp của học sinh", async () => {
    const mock = createSupabaseMock({
      students: [{ data: { id: "st1", full_name: "Nguyễn An", class_name: "11A1", auth_user_id: "u-1", username: "nguyenan", login_email: null } }],
    });
    mock.client.rpc = async () => ({ data: true, error: null });
    adminClientMock.mockReturnValue(mock.client);
    const serverMock = createSupabaseMock({});
    serverMock.client.auth.signInWithPassword = async () => ({ data: { user: { id: "u-1" } }, error: null });
    serverClientMock.mockResolvedValue(serverMock.client);

    const { POST } = await import("@/app/api/auth/student-login/route");
    const response = (await POST(loginRequest({ studentId: "st1", password: "matkhau123", className: "11A2" }) as never))!;
    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/không thuộc lớp/i);
  });

  it("đăng nhập thành công và trả cờ phải đổi mật khẩu", async () => {
    const mock = createSupabaseMock({
      students: [{ data: { id: "st1", full_name: "Nguyễn An", class_name: "11A1", auth_user_id: "u-1", username: "nguyenan", login_email: null } }],
      profiles: [{ data: { role: "student", must_change_password: true } }],
    });
    mock.client.rpc = async () => ({ data: true, error: null });
    adminClientMock.mockReturnValue(mock.client);
    const serverMock = createSupabaseMock({});
    serverMock.client.auth.signInWithPassword = async () => ({ data: { user: { id: "u-1" } }, error: null });
    serverClientMock.mockResolvedValue(serverMock.client);

    const { POST } = await import("@/app/api/auth/student-login/route");
    const response = (await POST(loginRequest({ studentId: "st1", password: "matkhau123", className: "11a1" }) as never))!;
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.mustChangePassword).toBe(true);
    expect(payload.student.username).toBe("nguyenan");
  });

  it("trả 429 khi vượt giới hạn thử theo địa chỉ mạng", async () => {
    const mock = createSupabaseMock({});
    mock.client.rpc = async () => ({ data: false, error: null });
    adminClientMock.mockReturnValue(mock.client);
    const { POST } = await import("@/app/api/auth/student-login/route");
    const response = (await POST(loginRequest({ studentId: "st1", password: "matkhau123", className: "11A1" }) as never))!;
    expect(response.status).toBe(429);
  });
});
