"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, LoaderCircle, ShieldCheck, ShieldAlert, LogOut, CheckCircle2 } from "lucide-react";

type SecurityStatus = {
  available: boolean;
  message?: string;
  changedAt: string | null;
  changeCount: number;
  daysSinceChange: number | null;
  recommendChange: boolean;
};

/**
 * Tab "Đổi mật khẩu" của giáo viên.
 *
 * Điểm quan trọng: mật khẩu được đổi qua `/api/teacher/update-password`, nên
 * MÁY CHỦ xác nhận mật khẩu hiện tại, ghi mốc thời gian + nhật ký và thu hồi
 * phiên ở các thiết bị khác. Nhờ vậy máy chủ "biết" lần đổi mật khẩu, và giáo
 * viên khác dùng chung hệ thống vẫn được kiểm tra quyền đúng.
 */
export default function TeacherAccountTab({ previewMode = false }: { previewMode?: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [security, setSecurity] = useState<SecurityStatus | null>(null);
  const [loadingSecurity, setLoadingSecurity] = useState(true);

  const loadSecurity = useCallback(async () => {
    if (previewMode) {
      setSecurity({ available: true, changedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(), changeCount: 2, daysSinceChange: 40, recommendChange: false });
      setLoadingSecurity(false);
      return;
    }
    setLoadingSecurity(true);
    try {
      const response = await fetch("/api/teacher/update-password", { cache: "no-store" });
      const payload = await response.json();
      if (response.ok) setSecurity(payload as SecurityStatus);
    } catch {
      // Không chặn tab nếu chưa đọc được trạng thái bảo mật.
    } finally {
      setLoadingSecurity(false);
    }
  }, [previewMode]);

  useEffect(() => { void loadSecurity(); }, [loadSecurity]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (newPassword.length < 8) { setError("Mật khẩu mới cần dài ít nhất 8 ký tự."); return; }
    if (newPassword !== confirmPassword) { setError("Hai lần nhập mật khẩu mới chưa khớp nhau."); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/teacher/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không đổi được mật khẩu.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(
        result.otherSessionsRevoked
          ? "Đã đổi mật khẩu. Máy chủ đã ghi nhận và các thiết bị khác đã bị đăng xuất."
          : "Đã đổi mật khẩu và máy chủ đã ghi nhận. Hãy đăng xuất thủ công trên các thiết bị khác.",
      );
      void loadSecurity();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Không đổi được mật khẩu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-3xl space-y-6 animate-in fade-in">
      <div>
        <h2 className="flex items-center gap-2 text-3xl font-extrabold text-slate-900">
          <KeyRound className="h-7 w-7 text-slate-600" /> Đổi mật khẩu & bảo mật tài khoản
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Mật khẩu được máy chủ xác nhận và ghi nhật ký, nên hệ thống luôn kiểm tra đúng quyền giáo viên ở lần đăng nhập kế tiếp.
        </p>
      </div>

      <section className={`rounded-2xl border p-5 ${security?.recommendChange ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
        <div className="flex items-start gap-3">
          {security?.recommendChange ? <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" /> : <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />}
          <div className="min-w-0 flex-1">
            <h3 className={`font-bold ${security?.recommendChange ? "text-amber-950" : "text-emerald-950"}`}>
              {security?.available === false ? "Chưa bật nhật ký đổi mật khẩu" : security?.recommendChange ? "Nên đổi mật khẩu định kỳ" : "Tài khoản đang được bảo vệ"}
            </h3>
            {loadingSecurity ? (
              <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><LoaderCircle className="h-4 w-4 animate-spin" /> Đang kiểm tra trạng thái bảo mật…</p>
            ) : security?.available === false ? (
              <p className="mt-1 text-sm text-slate-700">{security.message}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Lần đổi gần nhất: <b>{security?.changedAt ? new Date(security.changedAt).toLocaleString("vi-VN") : "chưa có"}</b></li>
                <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Số lần máy chủ ghi nhận: <b>{security?.changeCount ?? 0}</b></li>
                {security?.daysSinceChange !== null && security?.daysSinceChange !== undefined && <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Cách đây {security.daysSinceChange} ngày</li>}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {success && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{success}</p>}
        {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-bold text-slate-700">
            Mật khẩu hiện tại
            <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <label className="block text-sm font-bold text-slate-700">
            Mật khẩu mới (tối thiểu 8 ký tự)
            <input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <label className="block text-sm font-bold text-slate-700">
            Xác nhận mật khẩu mới
            <input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:opacity-50">
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {saving ? "Đang đổi…" : "Đổi mật khẩu"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
        <p className="flex items-center gap-2 font-bold text-slate-800"><LogOut className="h-4 w-4" /> Đổi mật khẩu ảnh hưởng gì?</p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-6">
          <li>Máy chủ xác minh mật khẩu hiện tại trước khi đổi, nên không ai đổi được khi cô bỏ máy.</li>
          <li>Các thiết bị khác bị đăng xuất và phải dùng mật khẩu mới ở lần đăng nhập kế tiếp.</li>
          <li>Nhật ký đổi mật khẩu được lưu trong Supabase để đối chiếu khi cần.</li>
          <li>Giáo viên khác dùng chung hệ thống vẫn được kiểm tra quyền qua bảng <code>profiles</code> ở mỗi lần đăng nhập.</li>
        </ul>
      </section>
    </div>
  );
}
