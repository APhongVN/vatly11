"use client";

import { Microscope } from "lucide-react";
import VirtualLab from "@/components/VirtualLab";

/**
 * Tab "Thí nghiệm ảo" của học sinh: phòng lab tương tác Q–U.
 *
 * Tách riêng để trang học sinh chỉ lo tải dữ liệu và điều hướng.
 */
export default function StudentLabTab() {
  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900 md:text-3xl">
          <Microscope className="h-8 w-8 text-indigo-600" /> Phòng Thí Nghiệm Ảo Tụ Điện
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Khảo sát mối quan hệ giữa điện tích Q và điện áp U, đo điện dung thực nghiệm C = (ε₀ · εr · S) / d và vẽ đường hồi quy.
        </p>
      </div>
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm md:p-8">
        <VirtualLab />
      </div>
    </div>
  );
}
