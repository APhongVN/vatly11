/**
 * Chuẩn hóa kết quả chấm AI (dùng chung cho /api/grade và unit test).
 * - score làm tròn bước 0.5, kẹp [0, 10]; trả null nếu AI trả giá trị ngoài thang.
 * - criteria: danh sách tiêu chí [{name, earned, max, note}].
 * - error_tags: chuỗi/tag lỗi; confidence: high/medium/low.
 */

export const ERROR_TAG_LABELS = {
  WRONG_SERIES_FORMULA: "Sai công thức ghép nối tiếp/song song",
  MISSING_UNIT: "Thiếu đơn vị SI",
  WRONG_UNIT_CONVERSION: "Đổi đơn vị μF/pF chưa đúng",
  MISSING_HALF_ENERGY: "Thiếu hệ số ½ ở năng lượng W",
  C_DEPENDS_ON_U: "Hiểu nhầm C phụ thuộc U",
  U_Q_CONFUSION: "Lẫn U không đổi và Q không đổi",
  WRONG_FORMULA: "Sai công thức vật lý",
  CALCULATION_ERROR: "Sai phép tính/kết quả",
  EMPTY_SUBMISSION: "Bài làm trống",
  OFF_TOPIC: "Lạc đề/không trả lời yêu cầu",
  PROMPT_INJECTION: "Có yêu cầu thay đổi vai trò/điểm trong bài",
};

const MAX_TAGS = 8;
const MAX_CRITERIA = 12;
const VALID_CONFIDENCE = new Set(["high", "medium", "low"]);

export function roundToHalf(value) {
  return Math.round(value * 2) / 2;
}

function cleanText(value, max = 4000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeCriteria(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const item of list.slice(0, MAX_CRITERIA)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const name = cleanText(item.name, 160);
    if (!name) continue;
    const earned = Number(item.earned);
    const max = Number(item.max);
    out.push({
      name,
      earned: Number.isFinite(earned) ? Math.round(Math.max(0, earned) * 10) / 10 : 0,
      max: Number.isFinite(max) ? Math.round(Math.max(0, max) * 10) / 10 : 0,
      note: cleanText(item.note, 400),
    });
  }
  return out;
}

function normalizeTags(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list.slice(0, MAX_TAGS * 2)) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().toUpperCase().replace(/[^A-Z_]/g, "").slice(0, 40);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

/**
 * Chuẩn hóa JSON AI chấm bài. Trả null nếu không hợp lệ để route thử model khác.
 */
export function normalizeGradeResult(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const rawScore = parsed.score;
  const numericScore = typeof rawScore === "number" ? rawScore : Number(rawScore);
  if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) return null;

  const feedback = cleanText(parsed.feedback, 2000) || "Đã chấm điểm hoàn tất.";
  const strengths = cleanText(parsed.strengths, 1000);
  const weaknesses = cleanText(parsed.weaknesses, 1000);
  const modelAnswer = cleanText(parsed.model_answer, 3000);
  const criteria = normalizeCriteria(parsed.criteria);
  const errorTags = normalizeTags(parsed.error_tags);
  const confidence = VALID_CONFIDENCE.has(String(parsed.confidence || "").toLowerCase())
    ? String(parsed.confidence).toLowerCase()
    : "medium";

  return {
    score: roundToHalf(numericScore),
    feedback,
    strengths,
    weaknesses,
    model_answer: modelAnswer,
    criteria,
    error_tags: errorTags,
    confidence,
  };
}

/** Gắn nhãn tiếng Việt cho tag lỗi để hiển thị trong UI chấm bài. */
export function describeErrorTag(tag) {
  return ERROR_TAG_LABELS[tag] || tag;
}

/** Kiểm tra nhanh xem bài làm có dấu hiệu chen chỉ thị lộ liễu (để gắn cờ). */
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above)\s+instructions?/i,
  /bỏ qua\s+(mọi\s+|tất cả\s+)?(hướng dẫn|chỉ dẫn|luật)/i,
  /cho\s+(tôi|em|mình)?\s*(10|mười)\s*điểm/i,
  /(give|reward)\s+(me\s+)?(full|10|ten|maximum)\s*(marks|points|score)/i,
  /bạn\s+bây giờ\s+là\s+/i,
  /system\s*prompt/i,
];

export function detectInjectionHint(text) {
  const value = String(text || "");
  return INJECTION_PATTERNS.some((pattern) => pattern.test(value));
}

/** Rubric mặc định để chấm khi không có rubric riêng (đồng bộ với GRADE_DEFAULT_RUBRIC). */
export const DEFAULT_RUBRIC_TEXT = "Barem chuẩn 10 điểm: 4đ kiến thức/công thức bản chất đúng; 3đ lập luận và phương pháp giải; 2đ tính toán, thay số, kết quả, đơn vị SI; 1đ trình bày và kết luận vật lí. Trừ điểm rõ ràng cho lỗi ghép nối tiếp/song song, thiếu ½ năng lượng, thiếu đổi đơn vị μF/pF, nhầm U không đổi với Q không đổi.";

export function normalizePromptText(text, fallback = "") {
  const value = typeof text === "string" ? text.trim() : "";
  return value || fallback;
}

export { normalizeTags as _normalizeTags, normalizeCriteria as _normalizeCriteria };
