"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, LoaderCircle, ShieldCheck, ShieldAlert, LogOut, CheckCircle2, History, RefreshCw } from "lucide-react";

type SecurityStatus = {
  available: boolean;
  message?: string;
  changedAt: string | null;
  changeCount: number;
  daysSinceChange: number | null;
  recommendChange: boolean;
};

type AuditEntry = {
  id: string;
  targetName: string;
  targetEmail: string;
  actorName: string | null;
  actorEmail: string;
  selfService: boolean;
  reason: string;
  at: string;
};

const REASON_LABEL: Record<string, string> = {
  "self-service": "Tự đổi mật khẩu",
  "reset-by-teacher-admin": "Giáo viên khác đặt lại",
  "created-by-teacher-admin": "Tạo tài khoản mới",
};

function reasonLabel(reason: string) {
  if (reason in REASON_LABEL) return REASON_LABEL[reason];
  if (reason.startsWith("self-service")) return "Tự đổi mật khẩu";
  return reason;
}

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
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditAvailable, setAuditAvailable] = useState<boolean | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [loadingAudit, setLoadingAudit] = useState(false);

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

  /**
   * Nhật ký đổi mật khẩu: chủ web thấy của mọi tài khoản, giáo viên thường chỉ
   * thấy của mình. Đây là cách phát hiện kịp thời khi có người đổi mật khẩu
   * tài khoản của bạn.
   */
  const loadAudit = useCallback(async () => {
    if (previewMode) {
      setIsOwner(true);
      setAuditAvailable(true);
      setAuditEntries([
        { id: "demo-1", targetName: "Nguyễn Văn An", targetEmail: "an@vatly.com", actorName: "Nguyễn Văn An", actorEmail: "an@vatly.com", selfService: true, reason: "self-service", at: new Date(Date.now() - 2 * 86_400_000).toISOString() },
        { id: "demo-2", targetName: "Trần Thị Bình", targetEmail: "binh@vatly.com", actorName: "Nguyễn Văn An", actorEmail: "an@vatly.com", selfService: false, reason: "reset-by-teacher-admin", at: new Date(Date.now() - 5 * 86_400_000).toISOString() },
      ]);
      return;
    }
    setLoadingAudit(true);
    try {
      const response = await fetch("/api/teacher/password-audit?limit=50", { cache: "no-store" });
      const payload = await response.json();
      if (response.ok && payload.available) {
        setAuditAvailable(true);
        setIsOwner(Boolean(payload.isOwner));
        setAuditEntries(Array.isArray(payload.entries) ? payload.entries : []);
      } else {
        setAuditAvailable(false);
      }
    } catch {
      setAuditAvailable(false);
    } finally {
      setLoadingAudit(false);
    }
  }, [previewMode]);

  useEffect(() => { void loadAudit(); }, [loadAudit]);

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
      // Nạp lại nhật ký ngay sau khi đổi để thấy dòng vừa ghi.
      void loadAudit();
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

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold text-slate-800">
            <History className="h-4 w-4 text-blue-600" />
            Nhật ký đổi mật khẩu
            {isOwner && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">CHỦ WEB — xem của mọi tài khoản</span>}
          </h3>
          <button type="button" onClick={() => void loadAudit()} disabled={loadingAudit} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAudit ? "animate-spin" : ""}`} /> Tải lại
          </button>
        </div>

        <p className="mt-1 text-xs text-slate-500">
          {isOwner
            ? "Bạn là chủ web: thấy mọi lần đổi mật khẩu của tất cả giáo viên, kèm người thực hiện."
            : "Chỉ thấy các lần đổi mật khẩu của chính tài khoản này. Nếu có lần đổi bạn không thực hiện, hãy báo chủ web."}
        </p>

        {auditAvailable === false ? (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            Chưa bật nhật ký. Hãy áp migration <code>20261107000100_password_audit_log.sql</code> trong Supabase (SQL Editor).
          </p>
        ) : auditEntries.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500">
            {loadingAudit ? "Đang tải nhật ký…" : "Chưa có lần đổi mật khẩu nào được máy chủ ghi nhận."}
          </p>
        ) : (
          <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-bold">Tài khoản bị đổi</th>
                  <th className="px-3 py-2 font-bold">Người thực hiện</th>
                  <th className="px-3 py-2 font-bold">Cách</th>
                  <th className="px-3 py-2 font-bold">Thời điểm</th>
                </tr>
              </thead>
              <tbody>
                {auditEntries.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900">{entry.targetName}</span>
                      {entry.targetEmail && <span className="block text-[10px] text-slate-400">{entry.targetEmail}</span>}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {entry.actorName || "Không rõ"}
                      {entry.actorEmail && <span className="block text-[10px] text-slate-400">{entry.actorEmail}</span>}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.selfService ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-800"}`}>
                        {reasonLabel(entry.reason)}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">{new Date(entry.at).toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
