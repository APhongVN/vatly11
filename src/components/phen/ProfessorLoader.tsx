"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { GraduationCap } from "lucide-react";

const ProfessorPanel = dynamic(() => import("@/components/phen/ProfessorPanel"), { ssr: false });

const PROFESSOR_PATHS = ["/hoc-sinh", "/lam-bai", "/nop-bai", "/phieu-nhom", "/hoat-dong", "/chapters", "/giao-vien"];

/** Nút nổi 🎓 ở góc phải dưới + panel Giáo sư AI (y hệt `prof-toggle`/`profPanel` của PHILOSOPHY-LAB). */
export default function ProfessorLoader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const show = PROFESSOR_PATHS.some((path) => pathname === path || pathname.startsWith(path + "/"));

  useEffect(() => { if (!show) setOpen(false); }, [show]);
  if (!show) return null;

  return (
    <>
      {open && <ProfessorPanel onClose={() => setOpen(false)} watching={{ title: pathname }} />}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Giáo sư AI"
          title="Giáo sư AI — luôn ở bên cạnh"
          className="fixed bottom-5 right-5 z-[80] grid h-12 w-12 place-items-center rounded-full text-white shadow-lg transition-transform hover:scale-105"
          style={{ background: "var(--vl-grad)", boxShadow: "0 10px 28px rgba(47,107,255,.38)" }}
        >
          <GraduationCap className="h-5 w-5" />
        </button>
      )}
    </>
  );
}
