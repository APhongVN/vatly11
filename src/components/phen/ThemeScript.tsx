"use client";

/** Áp theme đã lưu + chế độ máy chiếu NGAY khi vẽ html để không bị "nháy trắng". */
export default function ThemeScript() {
  const code = `(function(){try{var t=localStorage.getItem("vl-theme");if(t==="dark"){document.documentElement.setAttribute("data-theme","dark");}if(localStorage.getItem("vl-projector-mode")==="1"){document.documentElement.classList.add("vl-projector");}}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
