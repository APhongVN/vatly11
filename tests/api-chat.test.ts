import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseMock } from "./support/supabase-mock";

/**
 * Kiểm thử tích hợp cho `/api/chat`.
 *
 * Chat là nơi dễ lộ đáp án nhất: khi học sinh đang làm nhiệm vụ chưa nộp, hệ
 * thống phải chuyển sang chế độ chỉ gợi ý từng bước. Test kiểm tra chế độ này
 * được truyền vào `systemInstruction` và cả hai đường trả lời (JSON và stream).
 */

const authorizeApiMock = vi.fn();
vi.mock("@/lib/api-security", () => ({ authorizeApi: (...args: unknown[]) => authorizeApiMock(...args) }));
vi.mock("@/lib/gemini-usage", () => ({ logGeminiUsage: vi.fn() }));

const generateContentMock = vi.fn();
const generateContentStreamMock = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: (...args: unknown[]) => generateContentMock(...args),
      generateContentStream: (...args: unknown[]) => generateContentStreamMock(...args),
    };
  },
}));

function chatRequest(body: unknown) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/chat", () => {
  beforeEach(() => {
    vi.resetModules();
    authorizeApiMock.mockReset();
    generateContentMock.mockReset();
    generateContentStreamMock.mockReset();
    process.env.GEMINI_API_KEY = "test-key";
  });

  it("báo học sinh nhập câu hỏi khi thiếu nội dung", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    const { POST } = await import("@/app/api/chat/route");
    const response = (await POST(chatRequest({ messages: [] }))) as Response;
    expect(response.status).toBe(400);
  });

  it("trả JSON khi client không yêu cầu stream", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    generateContentMock.mockResolvedValue({ text: "Điện dung C = Q/U.", usageMetadata: {} });
    const { POST } = await import("@/app/api/chat/route");
    const response = (await POST(chatRequest({ messages: [{ role: "user", content: "Điện dung là gì?" }] }))) as Response;
    expect(response.status).toBe(200);
    expect((await response.json()).reply).toMatch(/Điện dung/);
  });

  it("khi học sinh đang làm bài chưa nộp thì chỉ gợi ý từng bước", async () => {
    const access = createSupabaseMock({
      students: [{ data: { id: "s1" } }],
      activities: [{ data: { title: "Bài ghép tụ", status: "available", accepting_submissions: true, deadline: null } }],
      activity_evidence: [{ data: null }],
    });
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    generateContentMock.mockResolvedValue({ text: "Em thử xác định dữ kiện trước.", usageMetadata: {} });
    const { POST } = await import("@/app/api/chat/route");
    await POST(chatRequest({
      messages: [{ role: "user", content: "Cho em đáp án" }],
      context: { pathname: "/hoat-dong/8", search: "" },
    })) as Response;
    const systemInstruction = generateContentMock.mock.calls[0][0].config.systemInstruction as string;
    expect(systemInstruction).toMatch(/không đưa đáp số/i);
  });

  it("stream SSE trả các sự kiện chunk rồi done", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    generateContentStreamMock.mockResolvedValue((async function* () {
      yield { text: "Điện dung ", usageMetadata: {} };
      yield { text: "C = Q/U.", usageMetadata: {} };
    })());
    const { POST } = await import("@/app/api/chat/route");
    const response = (await POST(chatRequest({
      messages: [{ role: "user", content: "Công thức?" }],
      stream: true,
    }))) as Response;

    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const body = await response.text();
    expect(body).toContain("\"type\":\"chunk\"");
    expect(body).toContain("Điện dung ");
    expect(body).toContain("\"type\":\"done\"");
  });

  it("báo lỗi qua stream khi mọi model đều thất bại", async () => {
    const access = createSupabaseMock({});
    authorizeApiMock.mockResolvedValue({ user: { id: "s1" }, profile: { role: "student" }, supabase: access.client });
    generateContentStreamMock.mockRejectedValue(new Error("boom"));
    const { POST } = await import("@/app/api/chat/route");
    const response = (await POST(chatRequest({ messages: [{ role: "user", content: "hỏi" }], stream: true }))) as Response;
    const body = await response.text();
    expect(body).toContain("\"type\":\"error\"");
  });
});
