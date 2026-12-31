const MAX_QUESTIONS = 20;
const MAX_QUESTION_CHARS = 1600;
const MAX_OPTION_CHARS = 500;
const MAX_EXPLANATION_CHARS = 3000;

/** Phương án "dở" không đại diện cho năng lực Vật lí — loại bỏ. */
const BAD_OPTION_PATTERN = /^(tất cả( các (đáp án|phương án))? đều (đúng|sai)|cả (a|b|c|d)( và [a-d])? (đúng|sai)|không có phương án nào|tất cả đều không đúng|all of the above|none of the above|both a and b)$/i;

/** Bỏ tiền tố "A." / "B)" / "C -" nếu AI lỡ kèm vào cả 4 phương án (theo đúng thứ tự A,B,C,D). */
function stripOptionPrefixes(options) {
  const letterPrefix = /^\s*[A-Da-d]\s*[.)\-:]\s+/;
  if (options.every((option) => letterPrefix.test(option))) {
    return options.map((option) => option.replace(letterPrefix, "").trim());
  }
  return options;
}

function normalizeQuestionKey(text) {
  return String(text || "")
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .replace(/\s+/g, " ")
    .replace(/[.,;:?!()]+$/g, "")
    .trim();
}

export function normalizeGeneratedQuiz(value, expectedCount) {
  if (!Number.isInteger(expectedCount) || expectedCount < 1 || expectedCount > MAX_QUESTIONS) return null;
  if (!Array.isArray(value) || value.length !== expectedCount) return null;

  const questions = [];
  const seenQuestions = new Set();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const question = typeof item.question === "string" ? item.question.trim() : "";
    const explanation = typeof item.explanation === "string" ? item.explanation.trim() : "";
    if (!question || question.length > MAX_QUESTION_CHARS || !explanation || explanation.length > MAX_EXPLANATION_CHARS) return null;

    // Chặn câu trùng nội dung trong cùng đề.
    const questionKey = normalizeQuestionKey(question);
    if (!questionKey || seenQuestions.has(questionKey)) return null;
    seenQuestions.add(questionKey);

    if (!Array.isArray(item.options) || item.options.length !== 4) return null;
    const rawOptions = item.options.map((option) => typeof option === "string" ? option.trim() : "");
    if (rawOptions.some((option) => !option || option.length > MAX_OPTION_CHARS)) return null;
    const options = stripOptionPrefixes(rawOptions);
    if (options.some((option) => !option || option.length > MAX_OPTION_CHARS)) return null;
    // Loại phương án "tất cả đều đúng/sai" — không phải câu hỏi chuẩn mực.
    if (options.some((option) => BAD_OPTION_PATTERN.test(option.replace(/[.]+$/g, "").trim()))) return null;

    const distinctOptions = new Set(options.map((option) => option.normalize("NFC").toLocaleLowerCase("vi")));
    if (distinctOptions.size !== 4) return null;
    if (!Number.isInteger(item.correct_option) || item.correct_option < 0 || item.correct_option > 3) return null;
    questions.push({ question, options, correct_option: item.correct_option, explanation });
  }
  return questions;
}

/**
 * Thống kê phân bố đáp án đúng để cảnh báo giáo viên khi AI dồn một vị trí.
 * Trả về null nếu không có dữ liệu.
 */
export function quizAnswerDistribution(questions) {
  if (!Array.isArray(questions) || questions.length === 0) return null;
  const counts = [0, 0, 0, 0];
  for (const q of questions) {
    if (q && Number.isInteger(q.correct_option) && q.correct_option >= 0 && q.correct_option <= 3) {
      counts[q.correct_option] += 1;
    }
  }
  const max = Math.max(...counts);
  return { counts, skewWarning: questions.length >= 3 && max > Math.ceil(questions.length * 0.6) };
}
