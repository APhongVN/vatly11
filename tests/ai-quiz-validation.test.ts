import { describe, expect, it } from "vitest";
import { normalizeGeneratedQuiz, quizAnswerDistribution } from "../src/lib/ai-quiz-validation.mjs";

const baseQuestion = {
  question: "Tụ điện lưu trữ đại lượng nào?",
  options: ["Điện tích", "Khối lượng", "Công suất", "Tần số"],
  correct_option: 0,
  explanation: "Tụ điện tích trữ điện tích $Q$.",
};

describe("normalizeGeneratedQuiz — chuẩn hoá bộ câu hỏi AI", () => {
  it("chấp nhận câu hỏi hợp lệ", () => {
    expect(normalizeGeneratedQuiz([baseQuestion], 1)).toEqual([baseQuestion]);
  });

  it("loại câu trùng nội dung trong cùng đề", () => {
    expect(normalizeGeneratedQuiz([baseQuestion, { ...baseQuestion, correct_option: 1 }], 2)).toBeNull();
  });

  it("bỏ tiền tố A./B./C./D. nếu AI lỡ kèm vào cả 4 đáp án", () => {
    const prefixed = { ...baseQuestion, options: ["A. Điện tích", "B. Khối lượng", "C. Công suất", "D. Tần số"] };
    expect(normalizeGeneratedQuiz([prefixed], 1)?.[0].options).toEqual(["Điện tích", "Khối lượng", "Công suất", "Tần số"]);
  });

  it("từ chối phương án 'tất cả đều đúng/sai'", () => {
    const bad = { ...baseQuestion, options: ["Điện tích", "Khối lượng", "Tất cả đều đúng", "Tần số"] };
    expect(normalizeGeneratedQuiz([bad], 1)).toBeNull();
    const bad2 = { ...baseQuestion, options: ["A", "B", "C", "All of the above"] };
    expect(normalizeGeneratedQuiz([bad2], 1)).toBeNull();
  });

  it("phát hiện phân bố đáp án dồn về một vị trí", () => {
    const skewed = Array.from({ length: 5 }, (_, i) => ({
      question: `Câu ${i + 1}: đại lượng nào liên quan tụ điện?`,
      options: ["Điện tích", "Khối lượng", "Nhiệt độ", "Ánh sáng"],
      correct_option: 0,
      explanation: "Tụ tích điện.",
    }));
    const dist = quizAnswerDistribution(skewed);
    expect(dist?.counts[0]).toBe(5);
    expect(dist?.skewWarning).toBe(true);

    const balanced = skewed.map((q, i) => ({ ...q, correct_option: i % 4 }));
    expect(quizAnswerDistribution(balanced)?.skewWarning).toBe(false);
    expect(quizAnswerDistribution([])).toBeNull();
  });
});
