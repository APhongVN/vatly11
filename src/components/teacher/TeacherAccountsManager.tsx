"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, RefreshCw, ShieldCheck, UserPlus, CheckCircle2 } from "lucide-react";

type TeacherAccount = {
  id: string;
  fullName: string;
  email: string;
  mustChangePassword: boolean;
  lastSignInAt: string | null;
  createdAt: string;
  isCurrentUser: boolean;
};

export default function TeacherAccountsManager({ previewMode = false }: { previewMode?: boolean }) {
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [tempCredential, setTempCredential] = useState<{ label: string; password: string } | null>(null);

  const loadTeachers = useCallback(async () => {
    if (previewMode) {
      setTeachers([
        {
          id: "demo-t1",
          fullName: "Giáo viên chính (Mẫu)",
          email: "giaovien@vatly11.edu.vn",
          mustChangePassword: false,
          lastSignInAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          isCurrentUser: true,
        },
      ]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/teacher/accounts", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tải được danh sách giáo viên.");
      setTeachers(Array.isArray(data.teachers) ? data.teachers : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách giáo viên.");
    } finally {
      setLoading(false);
    }
  }, [previewMode]);

  useEffect(() => {
    void loadTeachers();
  }, [loadTeachers]);

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || previewMode) return;
    setSubmitting(true);
    setError("");
    setTempCredential(null);
    try {
      const res = await fetch("/api/teacher/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", fullName, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được tài khoản giáo viên.");
      // Mật khẩu tạm chỉ có trong header (không nằm trong JSON body để tránh bị log).
      const tempPassword = res.headers.get("X-Temporary-Password") || "";
      if (!tempPassword) throw new Error("Máy chủ không trả về mật khẩu tạm. Hãy thử đặt lại mật khẩu.");
      setTempCredential({
        label: `${data.teacher.fullName} (${data.teacher.email})`,
        password: tempPassword,
      });
      setFullName("");
      setEmail("");
      await loadTeachers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được tài khoản giáo viên.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (teacher: TeacherAccount) => {
    if (submitting || previewMode) return;
    setSubmitting(true);
    setError("");
    setTempCredential(null);
    try {
      const res = await fetch("/api/teacher/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", teacherId: teacher.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không đặt lại được mật khẩu.");
      const tempPassword = res.headers.get("X-Temporary-Password") || "";
      if (!tempPassword) throw new Error("Máy chủ không trả về mật khẩu tạm. Hãy thử lại.");
      setTempCredential({
        label: `${teacher.fullName} (${teacher.email})`,
        password: tempPassword,
      });
      await loadTeachers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đặt lại được mật khẩu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" /> Tài khoản Giáo viên trên máy chủ
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Kiểm tra trạng thái đăng nhập, trạng thái đổi mật khẩu tạm và cấp/đặt lại tài khoản cho giáo viên khác.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTeachers()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới
        </button>
      </div>

      {tempCredential && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950 space-y-1.5">
          <p className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Mật khẩu tạm (chỉ hiển thị một lần) cho {tempCredential.label}:
          </p>
          <p className="font-mono text-sm font-black bg-white border border-emerald-200 rounded-lg px-3 py-2 select-all">
            {tempCredential.password}
          </p>
          <p className="text-[11px] text-emerald-800">
            Khi đăng nhập lần đầu, hệ thống tự động yêu cầu giáo viên đổi sang mật khẩu riêng và cập nhật trạng thái trên máy chủ.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3 font-bold">Giáo viên</th>
              <th className="p-3 font-bold">Email đăng nhập</th>
              <th className="p-3 font-bold">Trạng thái mật khẩu</th>
              <th className="p-3 font-bold">Đăng nhập gần nhất</th>
              <th className="p-3 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {teachers.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50/60">
                <td className="p-3 font-bold text-slate-800">
                  {t.fullName} {t.isCurrentUser ? <span className="ml-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] text-blue-700">Bạn</span> : null}
                </td>
                <td className="p-3 font-mono text-slate-600">{t.email}</td>
                <td className="p-3">
                  {t.mustChangePassword ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Đang dùng mật khẩu tạm
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      Đã dùng mật khẩu riêng
                    </span>
                  )}
                </td>
                <td className="p-3 text-slate-500">
                  {t.lastSignInAt ? new Date(t.lastSignInAt).toLocaleString("vi-VN") : "Chưa đăng nhập"}
                </td>
                <td className="p-3 text-right">
                  {!t.isCurrentUser && (
                    <button
                      type="button"
                      disabled={submitting || previewMode}
                      onClick={() => void handleResetPassword(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <KeyRound className="w-3 h-3" /> Cấp lại MK tạm
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {teachers.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-400">
                  {loading ? "Đang tải danh sách giáo viên..." : "Chưa có dữ liệu tài khoản giáo viên."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleCreateTeacher} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          <UserPlus className="w-4 h-4 text-blue-600" /> Mở tài khoản cho giáo viên khác
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Họ tên giáo viên (VD: Cô Lan)"
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email đăng nhập"
            required
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={submitting || previewMode}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> {submitting ? "Đang tạo..." : "Tạo tài khoản giáo viên"}
          </button>
        </div>
      </form>
    </section>
  );
}
