// Default fallback order verified against Google's stable Gemini API model catalog.
// If Google renames or retires a model, operators can point GEMINI_MODELS
// (comma-separated, tried in order) at current model ids without a code change.
import { orderedGeminiKeys } from "@/lib/gemini-keys";

// Đã đối chiếu catalog thật (models?key=...): gemini-3.8/3.6 không tồn tại (404/503).
const DEFAULT_GEMINI_MODELS = ["gemini-3-flash-preview", "gemini-3.1-flash-lite"];

function resolveGeminiModels(): readonly string[] {
  const override = process.env.GEMINI_MODELS;
  if (override) {
    const models = override
      .split(",")
      .map((model) => model.trim())
      .filter(Boolean);
    if (models.length > 0) {
      return models;
    }
    console.warn("GEMINI_MODELS is set but has no usable entries; using the default Gemini model list.");
  }
  return DEFAULT_GEMINI_MODELS;
}

export const GEMINI_MODELS: readonly string[] = resolveGeminiModels();

/**
 * Tổ hợp (key, model) theo thứ tự nên thử.
 *
 * Hai chiều dự phòng chồng lên nhau: hết hạn mức ở key #1 thì sang key #2, và
 * nếu model đầu lỗi/hết quota trên mọi key thì thử model kế tiếp. Nhờ vậy một
 * key miễn phí bị giới hạn không làm sập chatbot/OCR/chấm bài.
 */
export function geminiKeyModelPlan(): Array<{ keyIndex: number; apiKey: string; model: string }> {
  const plan: Array<{ keyIndex: number; apiKey: string; model: string }> = [];
  const keys = orderedGeminiKeys();
  if (keys.length === 0) return plan;
  for (const model of GEMINI_MODELS) {
    for (const key of keys) {
      plan.push({ keyIndex: key.index, apiKey: key.value, model });
    }
  }
  return plan;
}

