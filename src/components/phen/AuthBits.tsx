"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import ThemeToggle from "@/components/phen/ThemeToggle";
import ExamCountdown from "@/components/phen/ExamCountdown";
import AiPill from "@/components/phen/AiPill";

const SAVED_KEY = "vl_saved_accounts";

type SavedAccount = { username: string; displayName: string; lastUsed: number };

function getSaved(): SavedAccount[] {
  try {
    const arr = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]") as SavedAccount[];
    return Array.isArray(arr) ? arr.filter((a) => a && a.username).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0)) : [];
  } catch { return []; }
}

function initials(name: string) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export { SAVED_KEY, getSaved, initials };

/** Khối "chọn tài khoản đã lưu" phía trên form — kiểu chọn nhanh Google. */
export function SavedAccounts({ onPick }: { onPick: (username: string) => void }) {
  const [list, setList] = useState<SavedAccount[]>([]);

  useEffect(() => { setList(getSaved()); }, []);

  if (!list.length) {
    return (
      <div className="vl-saved-accounts">
        <div className="vl-saved-accounts-empty">💡 Tài khoản sẽ tự hiện ở đây để bấm chọn nhanh sau lần đăng nhập đầu tiên.</div>
      </div>
    );
  }

  return (
    <div className="vl-saved-accounts">
      <div className="vl-saved-accounts-title">Chọn tài khoản đã lưu trên máy này</div>
      <div className="vl-saved-accounts-list">
        {list.map((account) => (
          <div key={account.username} className="vl-saved-acct-row">
            <button type="button" className="vl-saved-acct-chip" onClick={() => onPick(account.username)}
              title={`Điền tài khoản '${account.username}'`}>
              <span className="vl-saved-acct-avatar">{initials(account.displayName || account.username)}</span>
              <span className="vl-saved-acct-meta">
                <span className="vl-saved-acct-name">{account.displayName || account.username}</span>
                <span className="vl-saved-acct-user">@{account.username}</span>
              </span>
            </button>
            <button type="button" className="vl-saved-acct-x" aria-label={`Xoá tài khoản ${account.username} khỏi gợi ý`}
              title="Xoá khỏi gợi ý"
              onClick={() => {
                const next = list.filter((a) => a.username !== account.username);
                setList(next);
                try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* bỏ qua */ }
              }}>✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function saveAccountForQuickLogin(username: string, displayName: string) {
  const un = String(username || "").trim();
  if (!un) return;
  const list = getSaved().filter((a) => a.username.toLowerCase() !== un.toLowerCase());
  list.unshift({ username: un, displayName: displayName || un, lastUsed: Date.now() });
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 8))); } catch { /* bỏ qua */ }
}

/** Cột trái của khung đăng nhập: gradient xanh-tím + logo Bách khoa. */
export function AuthBrandPanel() {
  return (
    <section className="vl-auth-side" aria-label="Giới thiệu học phần">
      <div className="vl-auth-brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh trong public, không cần tối ưu Next Image */}
        <img className="vl-auth-logo-img" src="/branding/logo-bk.svg" alt="Đại học Bách khoa – Đại học Đà Nẵng" width={64} height={64} />
        <div>
          <div className="vl-auth-wordmark">VẬT LÍ 11</div>
          <div className="vl-auth-tagline">Cổng học tập chuyên đề Tụ điện · Lớp học đảo ngược</div>
        </div>
      </div>
      <div className="vl-auth-side-list">
        <div className="vl-auth-side-item"><span className="ico">🔬</span><span>Thí nghiệm ảo tương tác: thay đổi điện áp, khoảng cách, diện tích bản tụ và quan sát kết quả tức thì.</span></div>
        <div className="vl-auth-side-item"><span className="ico">🤖</span><span>Trợ lý AI giải thích công thức, gợi ý hướng dẫn chứ không công bố đáp án — giáo viên duyệt điểm cuối.</span></div>
        <div className="vl-auth-side-item"><span className="ico">🔒</span><span>Kết nối mã hoá; mật khẩu học sinh chỉ hệ thống lưu dạng băm, teacher không xem được.</span></div>
      </div>
      <div className="vl-auth-meta">
        <div>Nền tảng học tập: <strong>Vật lí 11 · Tụ điện</strong></div>
        <div>Chế độ: <strong>Lớp học đảo ngược</strong></div>
      </div>
    </section>
  );
}

/** Vòng: nút theme nổi góc phải khi ở trang auth toàn màn hình. */
export function FloatingThemeButton() {
  return (
    <div className="vl-auth-theme-btn-wrap">
      <ThemeToggle className="vl-auth-theme-btn-round" />
    </div>
  );
}

export function KeyRoundIcon() {
  return <KeyRound className="h-4 w-4" />;
}

/** Đồng hồ dùng chung cho sidebar; bọc để bắt buộc truyền ngày thi. */
export function SidebarCountdown({ dateISO, label }: { dateISO: string; label?: string }) {
  return <ExamCountdown dateISO={dateISO} label={label} />;
}

export { ThemeToggle, ExamCountdown, AiPill };
