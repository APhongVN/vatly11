"use client";

import { ArrowRight, Camera, HelpCircle, Layers, PlusCircle, TrendingUp } from "lucide-react";

const ACTIONS = [
  { tab: "create_activity", icon: <PlusCircle className="h-5 w-5 text-blue-600" />, title: "Tạo bài tập mới", detail: "Soạn bài tập cá nhân, tải tài liệu & ma trận điểm", hover: "hover:bg-blue-50/60" },
  { tab: "group_assignments", icon: <Layers className="h-5 w-5 text-orange-600" />, title: "Quản lý Bài tập nhóm", detail: "Chia nhóm tự động, đính kèm đề tài & tài liệu", hover: "hover:bg-orange-50/60" },
  { tab: "ocr", icon: <Camera className="h-5 w-5 text-indigo-600" />, title: "Chấm bài từ ảnh (AI OCR)", detail: "Quét ảnh chụp bài thi & chấm điểm tự động", hover: "hover:bg-indigo-50/60" },
];

/**
 * Các phím tắt tác vụ thường dùng của giáo viên ở trang chủ.
 */
export default function TeacherHomeQuickActions({
  pendingQuestions,
  onNavigate,
}: {
  pendingQuestions: number;
  onNavigate: (tab: string) => void;
}) {
  return (
    <div className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
        <TrendingUp className="h-4 w-4 text-blue-600" /> Thao tác nhanh
      </h2>
      <div className="space-y-2">
        {ACTIONS.map((action) => (
          <button key={action.tab} type="button" onClick={() => onNavigate(action.tab)} className={`group flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-left transition-all ${action.hover}`}>
            <div className="flex items-center gap-3">
              {action.icon}
              <div>
                <p className="text-xs font-bold text-slate-800">{action.title}</p>
                <p className="text-[11px] text-slate-500">{action.detail}</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-slate-600" />
          </button>
        ))}

        <button type="button" onClick={() => onNavigate("student_questions")} className="group flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-left transition-all hover:bg-emerald-50/60">
          <div className="flex items-center gap-3">
            <HelpCircle className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-xs font-bold text-slate-800">Góc hỏi đáp ({pendingQuestions} chờ)</p>
              <p className="text-[11px] text-slate-500">Trả lời câu hỏi học sinh, có gợi ý AI</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-emerald-600" />
        </button>
      </div>
    </div>
  );
}
