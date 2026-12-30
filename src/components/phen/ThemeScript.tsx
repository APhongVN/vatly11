"use client";

/** Áp theme đã lưu NGAY khi vẽ html để không bị "nháy trắng" khi chọn tối. */
export default function ThemeScript() {
  const code = `(function(){try{var t=localStorage.getItem("vl-theme");if(t==="dark"){document.documentElement.setAttribute("data-theme","dark");}}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
