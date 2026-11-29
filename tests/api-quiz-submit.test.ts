import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./support/supabase-mock";

/**
 * Kiểm thử tích hợp cho `/api/quiz-submit`.
 *
 * Route này quyết định điểm trắc nghiệm của học sinh nên chỉ được phép dựa vào
 * đáp án đọc từ bảng `quiz_question_keys` phía máy chủ (admin client), không bao
 * giờ tin dữ liệu client gửi lên. Bộ test dưới đây mock Supabase + ranh giới
 * xác thực để kiểm tra đúng các nhánh đó.
 */

const authorizeApiMock = vi.fn();
vi.mock("@/lib/api-security", () => ({ authorizeApi: (...args: unknown[]) => authorizeApiMock(...args) }));

const adminClientMock = vi.fn();
const hasAdminKeyMock = vi.fn(() => true);
vi.mock("@/lib/supabase-admin", () => ({
  createSupabaseAdminClient: () => adminClientMock(),
  hasSupabaseAdminKey: () => hasAdminKeyMock(),
}));

function postRequest(body: unknown) {
  return new Request("http://localhost/api/quiz-submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/quiz-submit", () => {
  beforeEach(() => {
    vi.resetModules();
    authorizeApiMock.mockReset();
    adminClientMock.mockReset();
    hasAdminKeyMock.mockReturnValue(true);
  });

  it("chặn người chưa đăng nhập bằng response 401 từ authorizeApi", async () => {
    const { NextResponse } = await import("next/server");
    authorizeApiMock.mockResolvedValue({ response: NextResponse.json({ error: "Vui lòng đăng nhập để tiếp tục." }, { status: 401 }) });
    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({ quizId: 1, answers: {} }) as never))!;
    expect(response.status).toBe(401);
  });

  it("trả 503 khi máy chủ thiếu khóa quản trị (không chấm được đáp án an toàn)", async () => {
    authorizeApiMock.mockResolvedValue({ user: { id: "u1" }, profile: { role: "student" }, supabase: {} });
    hasAdminKeyMock.mockReturnValue(false);
    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({ quizId: 1, answers: { 10: 1 } }) as never))!;
    expect(response.status).toBe(503);
  });

  it("từ chối bài làm có lựa chọn không hợp lệ", async () => {
    const access = createSupabaseMock({
      quizzes: [{ data: { id: 7, activity_id: null } }],
      students: [{ data: { id: "s1" } }],
      quiz_submissions: [{ data: null }],
      quiz_questions: [{ data: [{ id: 10, options: [] }] }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "u1" }, profile: { role: "student" }, supabase: access.client });
    adminClientMock.mockReturnValue(access.client);
    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({ quizId: 7, answers: { 10: 9 } }) as never))!;
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/không hợp lệ/i);
  });

  it("chấm điểm từ đáp án phía máy chủ và trả review chi tiết", async () => {
    const access = createSupabaseMock({
      quizzes: [{ data: { id: 7, activity_id: null } }],
      students: [{ data: { id: "s1" } }],
      quiz_submissions: [{ data: null }, { data: null, error: null }],
      quiz_questions: [{ data: [{ id: 10, options: [] }, { id: 11, options: [] }, { id: 12, options: [] }, { id: 13, options: [] }] }],
      quiz_question_keys: [{ data: [
        { question_id: 10, correct_option: 1, explanation: "Q = CU" },
        { question_id: 11, correct_option: 2, explanation: "" },
        { question_id: 12, correct_option: 0, explanation: "" },
        { question_id: 13, correct_option: 3, explanation: "" },
      ] }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "u1" }, profile: { role: "student" }, supabase: access.client });
    adminClientMock.mockReturnValue(access.client);

    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({
      quizId: 7,
      answers: { 10: 1, 11: 2, 12: 1, 13: 3 },
      timeSpent: 240,
    }) as never))!;

    expect(response.status).toBe(200);
    const payload = await response.json();
    // 3/4 câu đúng => 7.5 điểm (thang 10) và giữ 2 chữ số thập phân
    expect(payload.score).toBe(7.5);
    expect(payload.review).toHaveLength(4);
    expect(payload.review[2]).toMatchObject({ questionId: "12", selected: 1, correct: 0 });
  });

  it("không cho nộp lại bài trắc nghiệm đã nộp", async () => {
    const access = createSupabaseMock({
      quizzes: [{ data: { id: 7, activity_id: null } }],
      students: [{ data: { id: "s1" } }],
      quiz_submissions: [{ data: { id: "existing" } }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "u1" }, profile: { role: "student" }, supabase: access.client });
    adminClientMock.mockReturnValue(access.client);
    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({ quizId: 7, answers: { 10: 1 } }) as never))!;
    expect(response.status).toBe(409);
  });

  it("chặn nộp khi hoạt động đã đóng nhận bài", async () => {
    const access = createSupabaseMock({
      quizzes: [{ data: { id: 7, activity_id: 3 } }],
      activities: [{ data: { status: "available", accepting_submissions: false, deadline: null } }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "u1" }, profile: { role: "student" }, supabase: access.client });
    adminClientMock.mockReturnValue(access.client);
    const { POST } = await import("@/app/api/quiz-submit/route");
    const response = (await POST(postRequest({ quizId: 7, answers: { 10: 1 } }) as never))!;
    expect(response.status).toBe(403);
  });
});
