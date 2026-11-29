"use client";

import { Archive, RefreshCw, RotateCcw, Trash2, Undo } from "lucide-react";
import LoadingState from "@/components/LoadingState";

type TrashItem = { id: string | number; title: string; archived_at: string | null };

/**
 * Tab Thùng rác của cổng giáo viên.
 *
 * Hai danh sách (trắc nghiệm và bài tập nhóm) đều xóa mềm: khôi phục được, hoặc
 * xóa hẳn khi giáo viên đã chắc chắn. Component chỉ nhận dữ liệu + handler nên
 * dashboard không còn phải giữ 60 dòng JSX cho phần này.
 */
export default function TeacherTrashTab({
  quizzes,
  groups,
  loading,
  onReload,
  onRestore,
  onPurge,
}: {
  quizzes: TrashItem[];
  groups: TrashItem[];
  loading: boolean;
  onReload: () => void;
  onRestore: (kind: "quiz" | "group", id: string | number) => void;
  onPurge: (kind: "quiz" | "group", id: string | number) => void;
}) {
  const renderList = (kind: "quiz" | "group", items: TrashItem[], emptyLabel: string) => (
    items.length === 0 ? (
      <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-sm text-slate-400">{emptyLabel}</p>
    ) : (
      <ul className="mt-4 space-y-2">
        {items.map((item) => (
          <li key={`${kind}-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{item.title}</p>
              <p className="text-xs text-slate-400">Đã xóa: {item.archived_at ? new Date(item.archived_at).toLocaleString("vi-VN") : "—"}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => onRestore(kind, item.id)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                <Undo className="h-3.5 w-3.5" /> Khôi phục
              </button>
              <button type="button" onClick={() => onPurge(kind, item.id)} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
                <Trash2 className="h-3.5 w-3.5" /> Xóa hẳn
              </button>
            </div>
          </li>
        ))}
      </ul>
    )
  );

  return (
    <div className="w-full space-y-6 animate-in fade-in">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-3xl font-extrabold text-slate-900">
            <Archive className="h-7 w-7 text-slate-600" /> Thùng rác
          </h2>
          <p className="mt-1 text-sm text-slate-500">Các bài đã xóa. Có thể khôi phục hoặc xóa vĩnh viễn.</p>
        </div>
        <button type="button" onClick={onReload} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
          <RefreshCw className="h-4 w-4" /> Tải lại
        </button>
      </div>

      {loading ? <LoadingState label="Đang tải thùng rác…" variant="card" /> : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-extrabold text-slate-900">Bài trắc nghiệm đã xóa ({quizzes.length})</h3>
            {renderList("quiz", quizzes, "Không có bài trắc nghiệm nào trong thùng rác.")}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-extrabold text-slate-900">Bài tập nhóm đã xóa ({groups.length})</h3>
            {renderList("group", groups, "Không có bài tập nhóm nào trong thùng rác.")}
          </section>
          <p className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-xs text-slate-600">
            <RotateCcw className="h-3.5 w-3.5" /> Bài đã xóa mềm vẫn giữ kết quả làm bài của học sinh; chỉ “Xóa hẳn” mới mất dữ liệu.
          </p>
        </div>
      )}
    </div>
  );
}
