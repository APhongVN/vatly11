import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./support/supabase-mock";

/**
 * Kiểm thử tích hợp cho `/api/grade` (chấm tự luận bằng AI).
 *
 * Điểm AI chỉ là gợi ý, nhưng route vẫn phải: chỉ cho giáo viên, chặn đầu vào
 * sai, đọc rubric từ máy chủ khi client không gửi, và chịu được việc model đầu
 * tiên lỗi (thử model tiếp theo). Gemini được mock hoàn toàn — không gọi mạng.
 */

const authorizeApiMock = vi.fn();
vi.mock("@/lib/api-security", () => ({ authorizeApi: (...args: unknown[]) => authorizeApiMock(...args) }));

const adminClientMock = vi.fn();
vi.mock("@/lib/supabase-admin", () => ({
  createSupabaseAdminClient: () => adminClientMock(),
  hasSupabaseAdminKey: () => true,
}));

const generateContentMock = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: (...args: unknown[]) => generateContentMock(...args) };
  },
}));

vi.mock("@/lib/gemini-usage", () => ({ logGeminiUsage: vi.fn() }));

function gradeRequest(body: unknown) {
  return new Request("http://localhost/api/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/grade", () => {
  beforeEach(() => {
    vi.resetModules();
    authorizeApiMock.mockReset();
    adminClientMock.mockReset();
    generateContentMock.mockReset();
    process.env.GEMINI_API_KEY = "test-key";
  });

  it("chỉ giáo viên mới được chấm (authorizeApi nhận đúng role)", async () => {
    const { NextResponse } = await import("next/server");
    authorizeApiMock.mockResolvedValue({ response: NextResponse.json({ error: "Tài khoản không có quyền thực hiện thao tác này." }, { status: 403 }) });
    const { POST } = await import("@/app/api/grade/route");
    const response = (await POST(gradeRequest({ studentAnswer: "Bài làm" }) as never))!;
    expect(response.status).toBe(403);
    expect(authorizeApiMock.mock.calls[0][0]).toEqual(["teacher"]);
  });

  it("từ chối khi thiếu nội dung bài làm", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "t1" }, profile: { role: "teacher" }, supabase: access.client });
    const { POST } = await import("@/app/api/grade/route");
    const response = (await POST(gradeRequest({ studentAnswer: "   " }) as never))!;
    expect(response.status).toBe(400);
  });

  it("làm tròn điểm về bước 0.5 và trả nhận xét", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "t1" }, profile: { role: "teacher" }, supabase: access.client });
    generateContentMock.mockResolvedValue({
      text: JSON.stringify({ score: 7.8, feedback: "Lập luận tốt", strengths: "Công thức đúng", weaknesses: "Thiếu đơn vị", model_answer: "C = Q/U" }),
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    });
    const { POST } = await import("@/app/api/grade/route");
    const response = (await POST(gradeRequest({ studentAnswer: "C = Q/U = 2e-6/12" }) as never))!;
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.score).toBe(8);
    expect(payload.feedback).toBe("Lập luận tốt");
    expect(payload.weaknesses).toBe("Thiếu đơn vị");
  });

  it("từ chối khi AI trả điểm ngoài thang 0–10 (thử model kế tiếp)", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "t1" }, profile: { role: "teacher" }, supabase: access.client });
    generateContentMock
      .mockResolvedValueOnce({ text: JSON.stringify({ score: 42, feedback: "sai" }) })
      .mockResolvedValueOnce({ text: JSON.stringify({ score: 6, feedback: "ổn" }) });
    const { POST } = await import("@/app/api/grade/route");
    const response = (await POST(gradeRequest({ studentAnswer: "Bài làm hợp lệ" }) as never))!;
    expect(response.status).toBe(200);
    expect((await response.json()).score).toBe(6);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
  });

  it("trả 503 để bài nộp ở trạng thái chờ khi mọi model đều lỗi", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "t1" }, profile: { role: "teacher" }, supabase: access.client });
    generateContentMock.mockRejectedValue(new Error("quota exhausted"));
    const { POST } = await import("@/app/api/grade/route");
    const response = (await POST(gradeRequest({ studentAnswer: "Bài làm hợp lệ" }) as never))!;
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatch(/chờ giáo viên chấm/i);
  });
});
