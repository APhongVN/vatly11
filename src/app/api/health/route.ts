import { NextResponse } from "next/server";
import { geminiKeyPoolStatus } from "@/lib/gemini-keys";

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

export async function GET() {
  const [supabase] = await Promise.all([probeSupabase()]);
  const dependencies = [supabase, checkGemini()];
  const healthy = dependencies.every((dep) => dep.status === "ok" || dep.status === "configured");
  const status = healthy ? "ok" : "degraded";
  return NextResponse.json({
    status,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    dependencies,
  });
}
