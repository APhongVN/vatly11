import { NextResponse } from "next/server";
import { geminiKeyModelPlan } from "@/lib/gemini-config";
import { geminiKeyPoolStatus, orderedGeminiKeys } from "@/lib/gemini-keys";

// Liveness + dependency probe. Always returns HTTP 200 while the app itself is
// up (so a load balancer keeps the service attached); the `status` field and
// per-dependency `dependencies` objects carry the real signal for operators.
export const dynamic = "force-dynamic";

type DependencyStatus = "ok" | "configured" | "missing" | "unreachable";

type Dependency = {
  name: "supabase" | "gemini";
  status: DependencyStatus;
  detail?: string;
};

async function probeSupabase(): Promise<Dependency> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    return { name: "supabase", status: "missing", detail: "NEXT_PUBLIC_SUPABASE_URL or key not set" };
  }
  try {
    // Supabase's documented liveness endpoint. It still needs the apikey header,
    // otherwise it answers 401 and would look unhealthy. Mobile/office networks in
    // this project can be slow, so allow a generous timeout.
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return { name: "supabase", status: "unreachable", detail: `health endpoint returned ${res.status}` };
    }
    return { name: "supabase", status: "ok" };
  } catch (error) {
    return {
      name: "supabase",
      status: "unreachable",
      detail: error instanceof Error ? error.message : "probe failed",
    };
  }
}

function checkGemini(): Dependency {
  // Chỉ báo số lượng key + số key đang dùng được; tuyệt đối không trả giá trị key.
  const pool = geminiKeyPoolStatus();
  if (pool.total === 0) return { name: "gemini", status: "missing", detail: "Chưa cấu hình GEMINI_API_KEY / GEMINI_API_KEYS" };
  return {
    name: "gemini",
    status: "configured",
    detail: `${pool.available}/${pool.total} key sẵn sàng${pool.coolingDown ? `, ${pool.coolingDown} key đang cooldown do hết hạn mức` : ""}`,
  };
}

/**
 * Gọi thử Gemini thật (chỉ 1 key, 1 model, 16 token) để biết key có dùng được
 * không — điều mà việc đếm số key KHÔNG chứng minh được.
 *
 * Chỉ chạy khi gọi `?probe=gemini` để không tốn quota mỗi lần health check.
 * Không bao giờ trả giá trị key; chỉ trả mã HTTP và câu giải thích ngắn.
 */
async function probeGeminiLive(): Promise<{ ok: boolean; httpStatus: number; model: string; message: string }> {
  const keys = orderedGeminiKeys();
  const plan = geminiKeyModelPlan();
  if (keys.length === 0 || plan.length === 0) {
    return { ok: false, httpStatus: 0, model: "-", message: "Chưa cấu hình key Gemini." };
  }
  const { apiKey, model } = plan[0];
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Reply with the single word OK" }] }], generationConfig: { maxOutputTokens: 16 } }),
        signal: AbortSignal.timeout(25_000),
      },
    );
    if (response.ok) {
      return { ok: true, httpStatus: response.status, model, message: "Key hoạt động, model trả lời được." };
    }
    // Đọc thân lỗi để phân biệt: key sai (401/403) vs model không tồn tại (404) vs quá tải (503).
    const raw = await response.text().catch(() => "");
    let detail = raw.slice(0, 240);
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string; status?: string } };
      detail = parsed.error?.message || parsed.error?.status || detail;
    } catch {
      // Giữ nguyên đoạn text thô nếu không phải JSON.
    }
    return { ok: false, httpStatus: response.status, model, message: detail || `HTTP ${response.status}` };
  } catch (error) {
    return {
      ok: false,
      httpStatus: 0,
      model,
      message: error instanceof Error ? error.message : "Không gọi được Gemini.",
    };
  }
}

export async function GET(request: Request) {
  const probe = new URL(request.url).searchParams.get("probe");
  const [supabase] = await Promise.all([probeSupabase()]);
  const dependencies = [supabase, checkGemini()];
  const healthy = dependencies.every((dep) => dep.status === "ok" || dep.status === "configured");
  const status = healthy ? "ok" : "degraded";

  if (probe === "gemini") {
    const live = await probeGeminiLive();
    return NextResponse.json({
      status,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dependencies,
      geminiProbe: live,
    });
  }

  return NextResponse.json({
    status,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    dependencies,
    hint: "Thêm ?probe=gemini để gọi thử Gemini thật (tốn 1 lượt quota nhỏ).",
  });
}
