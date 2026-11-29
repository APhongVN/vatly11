import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./support/supabase-mock";

/**
 * Kiểm thử tích hợp cho `/api/game-scores`.
 *
 * Bảng `game_scores` ghi kết quả trò chơi "Truy tìm phát biểu sai". Route phải:
 * chỉ học sinh ghi điểm của mình, giữ kỷ lục tốt nhất (không bị ghi đè bởi lượt
 * kém hơn), và chặn dữ liệu vô lý từ client.
 */

const authorizeApiMock = vi.fn();
vi.mock("@/lib/api-security", () => ({ authorizeApi: (...args: unknown[]) => authorizeApiMock(...args) }));

function request(body: unknown, method = "POST") {
  return new Request("http://localhost/api/game-scores", {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
}

describe("POST /api/game-scores", () => {
  beforeEach(() => {
    vi.resetModules();
    authorizeApiMock.mockReset();
  });

  it("chỉ học sinh được ghi điểm (authorizeApi nhận role student)", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    await POST(request({ correctCount: 3, attemptCount: 4, score: 75 }));
    expect(authorizeApiMock.mock.calls[0][0]).toEqual(["student"]);
  });

  it("từ chối số câu đúng không hợp lệ", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    const response = (await POST(request({ correctCount: -1, attemptCount: 4, score: 75 }))) as Response;
    expect(response.status).toBe(400);
  });

  it("từ chối khi tài khoản chưa gắn hồ sơ học sinh", async () => {
    const access = createSupabaseMock({ students: [{ data: null }] });
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    const response = (await POST(request({ correctCount: 3, attemptCount: 4, score: 75 }))) as Response;
    expect(response.status).toBe(403);
  });

  it("lưu lượt chơi đầu tiên của học sinh", async () => {
    const access = createSupabaseMock({
      students: [{ data: { id: "student-1" } }],
      game_scores: [{ data: null }, { data: null, error: null }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    const response = (await POST(request({ correctCount: 3, attemptCount: 4, score: 75 }))) as Response;
    expect(response.status).toBe(200);
    expect((await response.json()).saved).toBe(true);
  });

  it("không ghi đè kỷ lục bằng lượt chơi kém hơn", async () => {
    const access = createSupabaseMock({
      students: [{ data: { id: "student-1" } }],
      game_scores: [{ data: { id: "g1", correct_count: 5, attempt_count: 5, score: 100 } }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    const response = (await POST(request({ correctCount: 2, attemptCount: 6 }))) as Response;
    const payload = await response.json();
    expect(payload.saved).toBe(false);
    expect(payload.best.score).toBe(100);
  });

  it("bỏ qua điểm do client tự khai và tính điểm từ số câu đúng", async () => {
    const access = createSupabaseMock({
      students: [{ data: { id: "student-1" } }],
      game_scores: [{ data: null }, { data: null, error: null }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    // Client cố gửi score: 100 dù chỉ đúng 1/4 câu — máy chủ phải tự tính lại.
    const response = (await POST(request({ correctCount: 1, attemptCount: 4, score: 100 }))) as Response;
    const payload = await response.json();
    expect(payload.saved).toBe(true);
    expect(payload.best.score).toBe(25);
  });

  it("từ chối số lần thử bằng 0 thay vì chia cho 0", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/game-scores/route");
    const response = (await POST(request({ correctCount: 1, attemptCount: 0 }))) as Response;
    expect(response.status).toBe(400);
  });
});
