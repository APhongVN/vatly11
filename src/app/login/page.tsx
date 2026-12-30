"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import ThemeToggle from "@/components/phen/ThemeToggle";
import { AuthBrandPanel, SavedAccounts, saveAccountForQuickLogin } from "@/components/phen/AuthBits";

type ClassStudent = { id: string; name: string; code?: string };
type ClassGroup = { name: string; students: ClassStudent[] };

const REMEMBER_KEY = "vatly11_last_login_choice";

/** Thông báo lỗi có cấu trúc để người dùng biết chính xác phải làm gì. */
type LoginError = { title: string; detail: string; hint?: string } | null;

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center bg-slate-50"><p className="text-sm text-slate-500">Đang tải...</p></main>}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const searchParams = useSearchParams();
  const [role, setRole] = useState<"teacher" | "student">("teacher");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<LoginError>(null);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [classesLoading, setClassesLoading] = useState(false);
  const router = useRouter();

  /**
   * Khi bị proxy đẩy về `/login?error=role`, hiển thị ĐÚNG lý do thay vì im lặng.
   * Hộp lỗi "câm" trước đây khiến người dùng tưởng trang hỏng dù thực ra chỉ là
   * chưa có quyền. Đồng thời, nếu phiên đã hợp lệ (cookie đồng bộ chậm), thử
   * vào thẳng cổng trước khi báo lỗi.
   */
  useEffect(() => {
    const code = searchParams.get("error");
    if (!code) return;
    let cancelled = false;
    (async () => {
      const showRoleError = () => {
        if (cancelled) return;
        setError({
          title: "Chưa vào được cổng",
          detail: code === "role"
            ? "Máy chủ chưa xác minh được quyền của tài khoản này (vai trò giáo viên/học sinh chưa rõ trong hệ thống), nên cổng đã chuyển bạn về trang đăng nhập."
            : "Phiên đăng nhập chưa sẵn sàng.",
          hint: "Hãy đăng xuất hết rồi đăng nhập lại một lần nữa. Nếu vẫn lỗi, giáo viên phụ trách cần chạy script set_teacher_role.sql cho tài khoản này trong Supabase.",
        });
      };
      try {
        const { data: { user } } = await supabase.auth.getUser();
        // Chưa có phiên nào: vẫn phải báo lý do, không được im lặng quay lại form trống.
        if (!user) { showRoleError(); return; }
        const { data: profile } = await supabase.from("profiles").select("role,must_change_password").eq("id", user.id).maybeSingle();
        if (cancelled) return;
        if (!profile) { showRoleError(); return; }
        if (profile.role === "teacher") {
          // Đã là giáo viên thật: điều này xảy ra khi cookie chưa kịp ghi ở lần
          // chuyển trang trước. Làm mới phiên rồi thử lại đúng một lần.
          await supabase.auth.refreshSession();
          // Full page load có chủ đích: force proxy đọc lại cookie vừa ghi.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- cố ý full load như luồng đăng nhập gốc.
          if (!cancelled) window.location.assign("/giao-vien");
          return;
        }
        if (profile.role === "student") {
          if (profile.must_change_password) {
            if (!cancelled) router.replace("/doi-mat-khau");
          } else if (!cancelled) {
            router.replace("/hoc-sinh");
          }
          return;
        }
        showRoleError();
      } catch {
        // Không đoán được vai trò: báo lý do chung thay vì im lặng.
        showRoleError();
      }
    })();
    return () => { cancelled = true; };
    // Chỉ chạy khi tham số error xuất hiện.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Tải danh sách lớp + học sinh để chọn tên thay vì gõ tên đăng nhập.
  useEffect(() => {
    let cancelled = false;
    const remembered = (() => {
      try { return JSON.parse(localStorage.getItem(REMEMBER_KEY) || "{}") as { role?: string; className?: string; studentId?: string }; } catch { return {}; }
    })();
    if (remembered.role === "student") {
      setSelectedClass(remembered.className || "");
      setSelectedStudentId(remembered.studentId || "");
    }
    if (role !== "student" || classes.length) return;
    setClassesLoading(true);
    fetch("/api/public-classes", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => { if (!cancelled) setClasses(Array.isArray(data.classes) ? data.classes : []); })
      .catch(() => { if (!cancelled) setClasses([]); })
      .finally(() => { if (!cancelled) setClassesLoading(false); });
    return () => { cancelled = true; };
    // Chỉ tải danh sách lớp một lần khi đổi vai trò; thêm deps sẽ gọi API mỗi render.
     
  }, [role, classes.length]);

  const studentsOfClass = classes.find((group) => group.name === selectedClass)?.students ?? [];
  const selectedStudent = studentsOfClass.find((student) => student.id === selectedStudentId) ?? null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (role === "student") {
        if (!selectedClass) throw new Error("Em hãy chọn lớp của mình trước khi đăng nhập.");
        if (!selectedStudentId) throw new Error("Em hãy chọn tên của mình trong danh sách lớp.");
        const response = await fetch("/api/auth/student-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentId: selectedStudentId, password, className: selectedClass }),
        });
        const result = await response.json();
        if (!response.ok) {
          // Hiển thị đúng nguyên nhân máy chủ trả về (sai mật khẩu / chưa xác nhận / cấu hình).
          setError({
            title: "Chưa đăng nhập được",
            detail: result.error || "Tên hoặc mật khẩu không đúng.",
            hint: response.status === 429
              ? "Em đã thử quá nhiều lần. Hãy chờ khoảng 10 phút rồi thử lại."
              : "Mật khẩu tạm do cô cấp gồm 6 chữ số. Nếu vẫn lỗi, em báo cô cấp lại.",
          });
          setLoading(false);
          return;
        }
        localStorage.setItem("student_session", JSON.stringify(result.student));
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ role: "student", className: selectedClass, studentId: selectedStudentId }));
        // Lưu tên vào gợi ý nhanh (chỉ tên hiển thị, không lưu mật khẩu/token).
        saveAccountForQuickLogin(String(result.student?.full_name || selectedClass), String(result.student?.full_name || ""));
        if (result.mustChangePassword) {
          router.push("/doi-mat-khau");
          return;
        }
        router.push("/hoc-sinh");
        return;
      }
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError || !data.user) throw new Error("Email hoặc mật khẩu không đúng.");
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("role,full_name").eq("id", data.user.id).maybeSingle();
      if (profileError || !profile || profile.role !== "teacher") {
        await supabase.auth.signOut();
        throw new Error("Tài khoản chưa được cấp quyền giáo viên.");
      }
      saveAccountForQuickLogin(email.trim(), String(profile.full_name || email.trim()));
      // Bắt buộc có session thật trước khi chuyển trang (tránh chuyển trang khi cookie chưa ghi).
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) throw new Error("Phiên đăng nhập chưa sẵn sàng. Vui lòng thử lại.");
      // Đồng bộ cookie về máy chủ trước khi chuyển trang.
      await supabase.auth.refreshSession();
      setVerifying(true);
      await new Promise((resolve) => setTimeout(resolve, 900));
      // Full page load: đảm bảo middleware đọc được session ở lần đăng nhập đầu (máy mới).
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- cố ý dùng full load để cookie được ghi trước khi middleware chạy.
      window.location.assign("/giao-vien");
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể đăng nhập. Vui lòng thử lại.";
      setError({
        title: "Chưa đăng nhập được",
        detail: message,
        hint: role === "teacher"
          ? "Chỉ tài khoản đã được cấp quyền giáo viên mới vào được cổng này."
          : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="vl-auth-wrap">
      <ThemeToggle className="vl-auth-theme-btn" />
      <div className="vl-auth-shell">
        <AuthBrandPanel />
        <section className="vl-auth-card" role="main">
          <Link href="/" className="mb-4 inline-block text-xs font-semibold text-[var(--vl-dim)] hover:text-[var(--vl-accent)]">← Về trang chủ</Link>
          <h1 className="vl-auth-title">Đăng nhập</h1>
          <p className="vl-auth-sub">Chọn vai trò rồi nhập thông tin — giáo viên dùng email, học sinh chọn lớp và tên của mình.</p>

          <div className="mb-5 flex gap-1.5 rounded-2xl border border-[var(--vl-border)] bg-[var(--vl-panel-2)] p-1.5">
            <button type="button" onClick={() => setRole("teacher")}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition-all ${role === "teacher" ? "bg-[var(--vl-panel)] text-[var(--vl-accent)] shadow-sm" : "text-[var(--vl-dim)]"}`}>
              Giáo viên
            </button>
            <button type="button" onClick={() => setRole("student")}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition-all ${role === "student" ? "bg-[var(--vl-panel)] text-[var(--vl-accent)] shadow-sm" : "text-[var(--vl-dim)]"}`}>
              Học sinh / Sinh viên
            </button>
          </div>

          {error && (
            <div role="alert" className="vl-auth-form-error">
              <p className="text-sm font-bold">{error.title}</p>
              <p className="mt-1 text-xs leading-5">{error.detail}</p>
              {error.hint && <p className="mt-1.5 border-t border-[var(--vl-border)] pt-1.5 text-[11px] leading-5">{error.hint}</p>}
            </div>
          )}

          {role === "teacher" ? (
            <form onSubmit={handleLogin} noValidate autoComplete="on">
              <SavedAccounts onPick={(username) => { setEmail(username); }} />
              <label className="vl-auth-label" htmlFor="teacher-email">Email giáo viên</label>
              <input id="teacher-email" className="vl-auth-input" type="email" value={email}
                onChange={(event) => setEmail(event.target.value)} placeholder="giaovien@vatly.com"
                autoComplete="username" required maxLength={200} />
              <label className="vl-auth-label" htmlFor="teacher-password">Mật khẩu</label>
              <div className="vl-auth-pw-row">
                <input id="teacher-password" className="vl-auth-input" type={showPassword ? "text" : "password"}
                  value={password} onChange={(event) => setPassword(event.target.value)}
                  placeholder="Nhập mật khẩu" autoComplete="current-password" required maxLength={200} />
                <button type="button" className="vl-auth-eye" onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button type="submit" disabled={loading || verifying} className="vl-btn primary vl-auth-submit">
                {verifying ? "Đang xác thực quyền giáo viên..." : loading ? "Đang xử lý..." : "Vào Bảng Điều Khiển Giáo Viên"}
              </button>
              {verifying && (
                <div role="status" className="vl-info-box mt-3 flex items-center gap-2 text-xs font-semibold">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--vl-accent)] border-t-transparent" />
                  Đã đăng nhập thành công — hệ thống đang kiểm tra quyền giáo viên và chuyển bạn vào lớp.
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleLogin} noValidate>
              <p className="text-sm text-[var(--vl-dim)]">Chọn lớp, chọn tên của em rồi nhập mật khẩu được cô cấp. Không cần gõ tên đăng nhập.</p>
              <label className="vl-auth-label" htmlFor="student-class">Lớp của em</label>
              <select id="student-class" className="vl-select" value={selectedClass} required
                disabled={classesLoading}
                onChange={(event) => { setSelectedClass(event.target.value); setSelectedStudentId(""); }}>
                <option value="">{classesLoading ? "Đang tải danh sách lớp…" : "— Chọn lớp —"}</option>
                {classes.map((group) => <option key={group.name} value={group.name}>{group.name} ({group.students.length} bạn)</option>)}
              </select>
              <label className="vl-auth-label" htmlFor="student-name">Tên của em</label>
              <select id="student-name" className="vl-select" value={selectedStudentId} required
                disabled={classesLoading || !selectedClass}
                onChange={(event) => setSelectedStudentId(event.target.value)}>
                <option value="">{!selectedClass ? "— Chọn lớp trước —" : studentsOfClass.length === 0 ? "Lớp này chưa có danh sách" : "— Chọn tên —"}</option>
                {studentsOfClass.map((student) => <option key={student.id} value={student.id}>{student.code ? `${student.code} — ${student.name}` : student.name}</option>)}
              </select>
              {selectedStudent && <p className="mt-1.5 text-[11px] text-[var(--vl-dim)]">Đang chọn: <strong className="text-[var(--vl-text)]">{selectedStudent.name}</strong> · Lớp {selectedClass}</p>}
              <label className="vl-auth-label" htmlFor="student-password">Mật khẩu</label>
              <div className="vl-auth-pw-row">
                <input id="student-password" className="vl-auth-input" type={showPassword ? "text" : "password"}
                  value={password} onChange={(event) => setPassword(event.target.value)}
                  placeholder="6 chữ số do cô cấp" autoComplete="current-password" required maxLength={200} />
                <button type="button" className="vl-auth-eye" onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--vl-dim)]">Mật khẩu tạm gồm 6 chữ số; lần đầu đăng nhập em sẽ đặt mật khẩu riêng.</p>
              <button type="submit" disabled={loading} className="vl-btn primary vl-auth-submit">
                {loading ? "Đang xác thực..." : "Đăng nhập học sinh"}
              </button>
              <p className="mt-3 text-center text-[11px] text-[var(--vl-dim-2)]">Lần đăng nhập sau, lớp và tên của em sẽ được chọn sẵn.</p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
