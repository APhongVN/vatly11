import { describe, expect, it } from "vitest";
import { geminiKeyModelPlan } from "../src/lib/gemini-config";
import { coolDownGeminiKey, geminiKeyCount, geminiKeyPoolStatus, hasGeminiKey } from "../src/lib/gemini-keys";

/**
 * Kiểm thử bể API key Gemini.
 *
 * Mục tiêu thực tế: một key miễn phí hết hạn mức thì chatbot/OCR/chấm bài vẫn
 * chạy bằng key khác. Test dùng biến môi trường thật của tiến trình Vitest nên
 * cần dọn lại sau mỗi trường hợp.
 */
function setKeys(keys: string, legacy = "") {
  process.env.GEMINI_API_KEYS = keys;
  process.env.GEMINI_API_KEY = legacy;
}

describe("gemini key pool", () => {
  it("gộp GEMINI_API_KEYS và GEMINI_API_KEY, bỏ trùng và khoảng trắng thừa", () => {
    setKeys(" key-a , key-b\nkey-a ", "key-c");
    expect(geminiKeyCount()).toBe(3);
    expect(hasGeminiKey()).toBe(true);
    setKeys("", "");
    expect(geminiKeyCount()).toBe(0);
    expect(hasGeminiKey()).toBe(false);
  });

  it("kế hoạch gồm mọi tổ hợp model × key để còn đường dự phòng", () => {
    setKeys("key-a,key-b");
    const plan = geminiKeyModelPlan();
    // 2 model (gemini-3.8-flash, gemini-3.6-flash) × 2 key
    expect(plan).toHaveLength(4);
    expect(new Set(plan.map((entry) => entry.apiKey)).size).toBe(2);
    expect(new Set(plan.map((entry) => entry.model)).size).toBe(2);
  });

  it("key bị hết quota được đưa vào cooldown và xếp xuống cuối", () => {
    setKeys("key-a,key-b");
    coolDownGeminiKey({ apiKey: "key-a" });
    const status = geminiKeyPoolStatus();
    expect(status.total).toBe(2);
    expect(status.coolingDown).toBeGreaterThanOrEqual(1);
    // Key còn dùng được phải đứng trước trong kế hoạch.
    const first = geminiKeyModelPlan()[0];
    expect(first.apiKey).not.toBe("key-a");
    setKeys("", "");
  });

  it("không lộ giá trị key qua trạng thái công khai", () => {
    setKeys("super-secret-key");
    const status = geminiKeyPoolStatus();
    expect(JSON.stringify(status)).not.toContain("super-secret-key");
    expect(Object.keys(status).sort()).toEqual(["available", "coolingDown", "total"]);
    setKeys("", "");
  });
});
