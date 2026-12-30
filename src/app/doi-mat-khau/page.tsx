"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

/** Trang đổi mật khẩu lần đầu — dùng khung auth sáng của PHILOSOPHY-LAB. */
export default function ChangeTemporaryPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const verifyAccount = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) { router.replace("/login"); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("role,must_change_password").eq("id", user.id).maybeSingle();
      if (!active) return;
      if (profileError || profile?.role !== "student") { router.replace("/login?error=role"); return; }
      if (!profile.must_change_password) { router.replace("/hoc-sinh"); return; }
      setReady(true);
    };
    void verifyAccount();
    return () => { active = false; };
  }, [router]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 12 || password.length > 128) { setError("Mật khẩu mới cần dài từ 12 đến 128 ký tự."); return; }
    if (password !== confirmation) { setError("Hai mật khẩu chưa khớp nhau."); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/account/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không đổi được mật khẩu.");
      router.replace("/hoc-sinh");
      router.refresh();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Không đổi được mật khẩu. Hãy thử lại.");
    } finally {
      setSaving(false);
    }
  };

  if (!ready) return <main className="grid min-h-screen place-items-center bg-[var(--vl-bg)]"><LoaderCircle className="h-8 w-8 animate-spin text-[var(--vl-accent)]" aria-label="Đang kiểm tra tài khoản" /></main>;

  return (
    <main className="vl-auth-wrap">
      <div className="vl-auth-shell" style={{ gridTemplateColumns: "minmax(0, 1fr)", maxWidth: 520 }}>
        <section className="vl-auth-card" role="main">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: "var(--vl-grad)" }}>
              <ShieldCheck className="h-6 w-6" />
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh trong public */}
            <img className="vl-auth-logo-img !h-11 !w-11" src="/branding/logo-bk.svg" alt="Đại học Bách khoa – Đại học Đà Nẵng" width={44} height={44} />
          </div>
          <h1 className="vl-auth-title">Đổi mật khẩu lần đầu</h1>
          <p className="vl-auth-sub">Giáo viên đã cấp mật khẩu tạm. Hãy đặt mật khẩu riêng dài ít nhất 12 ký tự trước khi vào lớp.</p>
          {error && <p role="alert" className="vl-auth-form-error">{error}</p>}
          <form onSubmit={submit} noValidate>
            <label className="vl-auth-label" htmlFor="new-password">Mật khẩu mới</label>
            <input id="new-password" className="vl-auth-input" type="password" autoComplete="new-password"
              minLength={12} maxLength={128} required value={password}
              onChange={(event) => setPassword(event.target.value)} placeholder="Ít nhất 12 ký tự" />
            <label className="vl-auth-label" htmlFor="confirm-password">Nhập lại mật khẩu mới</label>
            <input id="confirm-password" className="vl-auth-input" type="password" autoComplete="new-password"
              minLength={12} maxLength={128} required value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)} placeholder="Gõ lại mật khẩu" />
            <button type="submit" disabled={saving} className="vl-btn primary vl-auth-submit">
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {saving ? "Đang cập nhật…" : "Lưu mật khẩu và vào lớp"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
