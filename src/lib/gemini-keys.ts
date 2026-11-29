/**
 * Bể API key cho Gemini.
 *
 * Vấn đề thực tế: mỗi key miễn phí có hạn mức riêng, hết là toàn bộ chatbot/OCR/
 * chấm bài ngừng hoạt động. Thay vì hard-code một key, module này:
 *  - đọc nhiều key từ `GEMINI_API_KEY` (cách nhau dấu phẩy, vẫn tương thích cũ)
 *    và biến bổ sung `GEMINI_API_KEYS`;
 *  - xoay vòng sang key kế tiếp khi key hiện tại bị 429/403/quota;
 *  - đưa key đang "nghỉ" vào cooldown để không thử lại liên tục (tiết kiệm thời
 *    gian phản hồi) và tự dùng lại sau khi hết thời gian chờ.
 *
 * Không log giá trị key; chỉ log chỉ số (key #1, #2...) để đối chiếu khi cần.
 */

const KEY_COOLDOWN_MS = 60_000;

type KeyState = {
  /** Chỉ số 1-based để log mà không lộ key. */
  index: number;
  /** Không đưa key vào thông báo/log ra ngoài module. */
  value: string;
  /** Thời điểm (ms) được phép dùng lại. 0 = dùng được ngay. */
  availableAt: number;
};

let cachedSignature = "";
let keys: KeyState[] = [];
/** Con trỏ xoay vòng: mỗi request bắt đầu từ key kế tiếp để chia đều tải. */
let cursor = 0;

function parseKeys(): string[] {
  // Hỗ trợ cả 2 biến và giá trị nhiều dòng (dán từ file .env rất dễ dính \n).
  const raw = `${process.env.GEMINI_API_KEYS || ""},${process.env.GEMINI_API_KEY || ""}`;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const piece of raw.split(/[,\s]+/)) {
    const value = piece.trim().replace(/^["']|["']$/g, "");
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

/** Đọc lại danh sách key khi biến môi trường thay đổi (ví dụ sau khi redeploy). */
function ensureKeys() {
  const current = parseKeys();
  const signature = current.join("|");
  if (signature === cachedSignature) return;
  cachedSignature = signature;
  keys = current.map((value, position) => ({ index: position + 1, value, availableAt: 0 }));
  cursor = 0;
}

export function hasGeminiKey() {
  ensureKeys();
  return keys.length > 0;
}

export function geminiKeyCount() {
  ensureKeys();
  return keys.length;
}

/** Trạng thái cho trang quản trị: chỉ trả số liệu, tuyệt đối không trả key. */
export function geminiKeyPoolStatus() {
  ensureKeys();
  const now = Date.now();
  return {
    total: keys.length,
    available: keys.filter((key) => key.availableAt <= now).length,
    coolingDown: keys.filter((key) => key.availableAt > now).length,
  };
}

function isQuotaError(error: unknown) {
  const status = Number((error as { status?: number })?.status ?? 0);
  const code = Number((error as { code?: number })?.code ?? 0);
  const message = String((error as { message?: string })?.message || "").toLowerCase();
  return (
    status === 429 || status === 403 || code === 429 || code === 403 ||
    message.includes("quota") || message.includes("rate limit") ||
    message.includes("resource_exhausted") || message.includes("exhausted") ||
    message.includes("permission") || message.includes("api key not valid") ||
    message.includes("api_key_invalid") || message.includes("billing")
  );
}

/** Đưa một key vào cooldown sau khi bị từ chối vì hạn mức/quyền. */
export function coolDownGeminiKey(client: { apiKey?: string }, reason: "quota" | "invalid" = "quota") {
  ensureKeys();
  const target = keys.find((key) => key.value === client.apiKey);
  if (!target) return;
  // Key sai/hết hiệu lực nghỉ lâu hơn key hết quota tạm thời.
  target.availableAt = Date.now() + (reason === "invalid" ? KEY_COOLDOWN_MS * 30 : KEY_COOLDOWN_MS);
}

/**
 * Danh sách key nên thử cho request này, đã xếp thứ tự xoay vòng.
 * Key đang cooldown được đẩy xuống cuối; nếu tất cả đều cooldown thì vẫn thử
 * lần lượt (thà thử còn hơn chắc chắn lỗi).
 */
export function orderedGeminiKeys(): KeyState[] {
  ensureKeys();
  if (keys.length === 0) return [];
  const start = cursor % keys.length;
  cursor = (cursor + 1) % keys.length;
  const rotated = [...keys.slice(start), ...keys.slice(0, start)];
  const now = Date.now();
  const ready = rotated.filter((key) => key.availableAt <= now);
  const cooling = rotated.filter((key) => key.availableAt > now);
  return [...ready, ...cooling];
}
