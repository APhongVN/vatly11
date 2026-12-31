import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { authorizeApi } from "@/lib/api-security";
import { readBoundedRequestText } from "@/lib/read-bounded-request.mjs";
import { geminiKeyModelPlan } from "@/lib/gemini-config";
import { coolDownGeminiKey, hasGeminiKey } from "@/lib/gemini-keys";
import { logGeminiUsage } from "@/lib/gemini-usage";
import { OCR_SYSTEM_INSTRUCTION } from "@/lib/ai-prompts";

export async function POST(req: Request) {
  // OCR (trích chữ từ ảnh) giờ chỉ còn ở tab giáo viên (tab Chấm từ ảnh).
  // Học sinh đã bỏ OCR ở trang nộp bài nên khóa với học sinh cho gọn.
  const access = await authorizeApi(["teacher"], 10, "ocr");
  if ("response" in access) return access.response;
  if (!hasGeminiKey()) return NextResponse.json({ error: "Dịch vụ OCR chưa được cấu hình." }, { status: 503 });
  try {
    if (Number(req.headers.get("content-length") || 0) > 12_500_000) {
      return NextResponse.json({ error: "Ảnh vượt quá dung lượng cho phép (tối đa khoảng 8 MB)." }, { status: 413 });
    }
    const rawBody = await readBoundedRequestText(req, 12_500_000);
    const payload = JSON.parse(rawBody);
    const imageData = payload?.imageData;
    const mimeType = payload?.mimeType;
    if (typeof imageData !== "string" || imageData.length > 12_000_000 || !/^image\/(jpeg|png|webp)$/.test(mimeType || "image/jpeg")) {
      return NextResponse.json({ error: "Thiếu dữ liệu ảnh" }, { status: 400 });
    }

    const cleanBase64 = imageData.replace(/^data:image\/\w+;base64,/, "");
    const ocrPrompt = "Trích xuất văn bản bài làm trong ảnh này.";

    let lastError: any = null;
    for (const attempt of geminiKeyModelPlan()) {
      const { model, apiKey, keyIndex } = attempt;
      const ai = new GoogleGenAI({ apiKey });
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                {
                  inlineData: {
                    data: cleanBase64,
                    mimeType: mimeType || "image/jpeg",
                  },
                },
                { text: ocrPrompt },
              ],
            },
          ],
          config: {
            systemInstruction: OCR_SYSTEM_INSTRUCTION,
            temperature: 0.1,
            maxOutputTokens: 2048,
          },
        });

        logGeminiUsage("ocr", `${model}#key${keyIndex}`, response.usageMetadata);
        const text = response.text || "";
        if (text) {
          return NextResponse.json({ text, model });
        }
      } catch (error: any) {
        lastError = error;
        coolDownGeminiKey({ apiKey });
        console.warn(`OCR ${model} (key ${keyIndex}) error:`, error?.message);
        continue;
      }
    }

    return NextResponse.json({ error: lastError?.message || "Không thể kết nối AI trích xuất ảnh", text: "" }, { status: 500 });
  } catch (error: any) {
    const tooLarge = error instanceof Error && error.name === "RequestBodyTooLargeError";
    return NextResponse.json({ error: tooLarge ? "Ảnh vượt quá dung lượng cho phép (tối đa khoảng 8 MB)." : error.message, text: "" }, { status: tooLarge ? 413 : 500 });
  }
}
