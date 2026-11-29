"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { notify, confirmAction } from "@/lib/notify";
import TeacherEvidenceReview from "@/components/TeacherEvidenceReview";
import { READINESS_TOPICS } from "@/lib/readiness-check.mjs";

type GameScoreRow = {
  id: string;
  student_id: string | null;
  studentName: string | null;
  className: string | null;
  correct_count: number;
  attempt_count: number;
  score: number;
  updated_at: string;
};

const ACTIVITY_TITLES: Record<number, string> = {
  1: "Xác định vấn đề bài học", 2: "Microteaching", 3: "Dự đoán và giả thuyết", 4: "Phòng thí nghiệm ảo",
  5: "Prediction–Evidence–Revision", 6: "Kiểm tra mức sẵn sàng", 7: "Peer Instruction", 8: "Các thí nghiệm liên quan đến tụ điện",
  12: "Luyện tập và vận dụng gần", 13: "Dự án thiết kế", 14: "Phản tư và luyện tập giãn cách",
};
type ReadinessReport = { responseCount: number; report: { summary: string; nextLesson: string; topics: Array<{ id: string; count: number; misconception: string; teachingAction: string }> } };
type EvidenceRow = { id: string; activity_id: number; student_id: string; evidence: Record<string, unknown>; score: number | null; score_max: number | null; completed_at: string | null; updated_at: string; ai_score?: number | null; ai_feedback?: string | null; ai_strengths?: string | null; ai_weaknesses?: string | null; ai_model_answer?: string | null; teacher_score?: number | null; teacher_feedback?: string | null; students?: { full_name?: string; class_name?: string } | null };

function EvidenceAttachments({ evidence }: { evidence: Record<string, unknown> }) {
  if (evidence.kind !== "project-submission" || !Array.isArray(evidence.attachments)) return null;
  const files = evidence.attachments.filter((item): item is { path: string; name: string; size: number } => Boolean(item) && typeof item === "object" && typeof (item as { path?: unknown }).path === "string" && typeof (item as { name?: unknown }).name === "string");
  if (!files.length) return null;
  return <div className="mt-3 flex flex-wrap gap-2">{files.map((file) => <a key={file.path} href={`/api/files?bucket=class-work&path=${encodeURIComponent(file.path)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50"><Download className="h-3.5 w-3.5"/>{file.name}</a>)}</div>;
}

export default function ActivityEvidencePanel({ previewMode = false }: { previewMode?: boolean }) {
  const [records, setRecords] = useState<EvidenceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activityFilter, setActivityFilter] = useState("all");
  const [lastUpdated, setLastUpdated] = useState("");
  const [readinessReport, setReadinessReport] = useState<ReadinessReport | null>(null);
  const [analyzingReadiness, setAnalyzingReadiness] = useState(false);

  const loadRecords = useCallback(async () => {
    if (previewMode) {
      setRecords([]);
      return;
    }
    setLoading(true); setError("");
    const { data, error: queryError } = await supabase.from("activity_evidence")
      .select("id,activity_id,student_id,evidence,score,score_max,completed_at,updated_at,ai_score,ai_feedback,ai_strengths,ai_weaknesses,ai_model_answer,teacher_score,teacher_feedback,students(full_name,class_name)")
      .order("updated_at", { ascending: false }).limit(500);
    if (queryError) {
      setError("Chưa tải được hồ sơ. Hãy kiểm tra migration activity_evidence và activity_evidence_review đã được áp dụng trên Supabase.");
    } else {
      setRecords((data || []) as unknown as EvidenceRow[]);
      setLastUpdated(new Date().toLocaleTimeString("vi-VN"));
    }
    setLoading(false);
  }, [previewMode]);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  const [gameScores, setGameScores] = useState<GameScoreRow[]>([]);
  const [showGameScores, setShowGameScores] = useState(false);
  const [loadingGameScores, setLoadingGameScores] = useState(false);

  /**
   * Kết quả trò chơi "Truy tìm phát biểu sai" (bảng game_scores).
   * Trước đây điểm này chỉ nằm trong state của trình duyệt nên giáo viên không
   * thấy; giờ đọc qua API để đối chiếu với sổ tay hoạt động.
   */
  const loadGameScores = useCallback(async () => {
    if (previewMode) {
      setGameScores([
        { id: "demo-g1", student_id: "demo", studentName: "Nguyễn Minh Anh", className: "11A1", correct_count: 4, attempt_count: 5, score: 80, updated_at: new Date().toISOString() },
        { id: "demo-g2", student_id: "demo2", studentName: "Trần Gia Bảo", className: "11A1", correct_count: 3, attempt_count: 6, score: 50, updated_at: new Date().toISOString() },
      ]);
      return;
    }
    setLoadingGameScores(true);
    try {
      const response = await fetch("/api/game-scores?limit=300", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Chưa đọc được điểm trò chơi.");
      setGameScores(Array.isArray(payload.scores) ? payload.scores : []);
    } catch {
      setError("Chưa đọc được điểm trò chơi. Kiểm tra migration 20261104000300_statement_game.sql trên Supabase.");
    } finally {
      setLoadingGameScores(false);
    }
  }, [previewMode]);

  const toggleGameScores = () => {
    const nextValue = !showGameScores;
    setShowGameScores(nextValue);
    if (nextValue && gameScores.length === 0) void loadGameScores();
  };


  const visible = records.filter((record) => {
    const name = record.students?.full_name || "";
    const matchesSearch = `${name} ${record.students?.class_name || ""}`.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"));
    return matchesSearch && (activityFilter === "all" || String(record.activity_id) === activityFilter);
  });
  const deleteRecord = async (record: EvidenceRow) => {
    if (!await confirmAction({
      title: `Xóa hồ sơ hoạt động của ${record.students?.full_name || "học sinh này"}?`,
      body: "Bằng chứng, điểm giáo viên và nhận xét của hồ sơ này sẽ bị xóa vĩnh viễn.",
      confirmLabel: "Xóa hồ sơ",
      danger: true,
    })) return;
    if (previewMode) {
      setRecords((current) => current.filter((item) => item.id !== record.id));
      return;
    }
    const { error: deleteError } = await supabase.from("activity_evidence").delete().eq("id", record.id);
    if (deleteError) { setError("Không xóa được hồ sơ. Hãy kiểm tra quyền giáo viên."); return; }
    setRecords((current) => current.filter((item) => item.id !== record.id));
  };

  const updateTeacherReview = (recordId: string, score: number, feedback: string) => {
    setRecords((current) => current.map((record) => record.id === recordId ? { ...record, teacher_score: score, teacher_feedback: feedback } : record));
  };

  const analyzeReadiness = async () => {
    if (previewMode) {
      setAnalyzingReadiness(true);
      window.setTimeout(() => {
        setReadinessReport({ responseCount: 18, report: {
          summary: "Dữ liệu minh họa cho thấy lớp đã nắm ý nghĩa điện dung nhưng còn lẫn lộn giữa điện tích của tụ khi nối nguồn và khi đã ngắt nguồn.",
          nextLesson: "Mở đầu bằng dự đoán–quan sát hiện tượng ngắt nguồn, sau đó cho học sinh đối chiếu bảng Q–U và nhắc lại đơn vị F, µF.",
          topics: [
            { id: "disconnected-charge", count: 8, misconception: "Cho rằng điện tích mất ngay khi tháo tụ khỏi nguồn.", teachingAction: "Dùng mô phỏng công tắc và yêu cầu giải thích đường đi của electron." },
            { id: "unit-conversion", count: 5, misconception: "Đổi µF sang F chưa chính xác.", teachingAction: "Dùng thẻ đổi đơn vị nhanh trước khi tính Q = CU." },
          ],
        }});
        setAnalyzingReadiness(false);
      }, 300);
      return;
    }
    setAnalyzingReadiness(true);
    setError("");
    try {
      const response = await fetch("/api/readiness-analysis", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Không phân tích được khảo sát.");
      setReadinessReport(result as ReadinessReport);
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "Không phân tích được khảo sát.");
    } finally { setAnalyzingReadiness(false); }
  };
  const downloadExport = () => {
    const blob = new Blob([JSON.stringify(visible, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "ho-so-hoat-dong-tu-dien.json"; anchor.click(); URL.revokeObjectURL(url);
  };

  return <section className="max-w-6xl space-y-5 animate-in fade-in">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-blue-700">Học tập theo quá trình</p><h2 className="mt-1 text-3xl font-black text-slate-900">Sổ tay và bằng chứng hoạt động</h2><p className="mt-1 text-sm text-slate-500">Xem câu trả lời trước/sau thảo luận, dữ liệu đo và bài trắc nghiệm đã lưu.</p></div><div className="flex gap-2"><button type="button" onClick={() => void loadRecords()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}/>Tải lại</button><button type="button" onClick={toggleGameScores} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-100">{showGameScores ? "Ẩn điểm trò chơi" : "Điểm trò chơi"}</button><button type="button" onClick={downloadExport} disabled={!visible.length} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Download className="h-4 w-4"/>Xuất JSON</button></div></header>
    {previewMode && <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">Dữ liệu minh họa để xem trước; đây không phải hồ sơ học sinh thật.</div>}
    {error && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}</div>}
    <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_220px_auto]"><label className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Tìm học sinh hoặc lớp" className="w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm"/></label><select value={activityFilter} onChange={(event)=>setActivityFilter(event.target.value)} className="rounded-xl border px-3 py-2 text-sm"><option value="all">Tất cả hoạt động</option>{Object.entries(ACTIVITY_TITLES).map(([id,title])=><option key={id} value={id}>Bài {id}: {title}</option>)}</select><p className="self-center text-xs text-slate-500">{visible.length} hồ sơ · {lastUpdated ? `cập nhật ${lastUpdated}` : ""}</p></div>
    {activityFilter === "6" && <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-extrabold text-amber-950">Phân tích điểm còn băn khoăn trước giờ học</h3><p className="mt-1 text-xs text-amber-900">AI tổng hợp phản hồi khảo sát theo chủ đề; không chấm điểm đúng sai và không hiển thị danh tính học sinh cho mô hình.</p></div><button type="button" onClick={() => void analyzeReadiness()} disabled={analyzingReadiness} className="rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{analyzingReadiness ? "Đang phân tích…" : "Phân tích bằng AI"}</button></div>
      {readinessReport && <div className="space-y-3 rounded-xl bg-white p-4 text-sm"><p className="leading-6 text-slate-700"><b>{readinessReport.responseCount} phiếu:</b> {readinessReport.report.summary}</p><div className="grid gap-3 md:grid-cols-2">{readinessReport.report.topics.map((topic) => <article key={topic.id} className="rounded-xl border border-amber-100 p-3"><p className="font-bold text-slate-900">{READINESS_TOPICS.find((item) => item.id === topic.id)?.label || topic.id} · {topic.count} lượt</p><p className="mt-2 text-slate-700">Điểm vướng chung: {topic.misconception}</p><p className="mt-2 text-amber-900"><b>Gợi ý gỡ rối:</b> {topic.teachingAction}</p></article>)}</div><p className="rounded-lg bg-amber-50 p-3 text-amber-950"><b>Ưu tiên tiết học:</b> {readinessReport.report.nextLesson}</p></div>}
    </section>}    {showGameScores && (
      <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-emerald-950">Trò chơi “Truy tìm phát biểu sai” · bảng điểm</h3>
            <p className="mt-1 text-xs text-emerald-900">Điểm do máy chủ ghi nhận khi học sinh bấm “Kiểm tra”; mỗi em giữ kết quả tốt nhất.</p>
          </div>
          <button type="button" onClick={() => void loadGameScores()} disabled={loadingGameScores} className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50">
            {loadingGameScores ? "Đang tải…" : "Tải lại điểm"}
          </button>
        </div>
        {gameScores.length === 0 ? (
          <p className="rounded-xl border border-dashed border-emerald-300 bg-white p-6 text-center text-sm text-emerald-800">
            {loadingGameScores ? "Đang tải điểm trò chơi…" : "Chưa có lượt chơi nào được ghi nhận."}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-emerald-200 bg-white">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-emerald-50 text-emerald-900">
                <tr>
                  <th className="px-3 py-2 font-bold">Học sinh</th>
                  <th className="px-3 py-2 font-bold">Lớp</th>
                  <th className="px-3 py-2 font-bold">Câu đúng</th>
                  <th className="px-3 py-2 font-bold">Số lần thử</th>
                  <th className="px-3 py-2 font-bold">Điểm</th>
                  <th className="px-3 py-2 font-bold">Cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {gameScores.map((row) => (
                  <tr key={row.id} className="border-t border-emerald-100">
                    <td className="px-3 py-2 font-semibold text-slate-900">{row.studentName || "Học sinh"}</td>
                    <td className="px-3 py-2 text-slate-600">{row.className || "—"}</td>
                    <td className="px-3 py-2 font-bold text-emerald-700">{row.correct_count}</td>
                    <td className="px-3 py-2 text-slate-600">{row.attempt_count}</td>
                    <td className="px-3 py-2 font-bold text-slate-900">{Number(row.score).toFixed(1)}</td>
                    <td className="px-3 py-2 text-slate-500">{new Date(row.updated_at).toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    )}
    <div className="space-y-3">{loading && <p className="rounded-xl bg-white p-8 text-center text-sm text-slate-500">Đang tải hồ sơ…</p>}{!loading && visible.length===0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{error ? "Hồ sơ chưa sẵn sàng." : "Chưa có học sinh lưu hồ sơ hoạt động."}</p>}{visible.map((record)=><article key={record.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{record.students?.full_name || "Học sinh"} <span className="font-normal text-slate-500">· {record.students?.class_name || "Chưa có lớp"}</span></p><p className="mt-1 text-sm text-blue-800">Bài {record.activity_id}: {ACTIVITY_TITLES[record.activity_id] || "Hoạt động"}</p></div><div className="flex items-start gap-3"><div className="text-right text-xs text-slate-500">{record.teacher_score !== null && record.teacher_score !== undefined ? <p className="font-bold text-emerald-700">Điểm cuối {record.teacher_score}/10</p> : record.score !== null ? <p className="font-bold text-emerald-700">Điểm tự chấm {record.score}/{record.score_max}</p> : record.ai_score !== null && record.ai_score !== undefined ? <p className="font-semibold text-indigo-700">AI gợi ý {record.ai_score}/10</p> : <p>{record.completed_at ? "Đã nộp · chờ duyệt" : "Đang lưu tiến độ"}</p>}<p>{new Date(record.updated_at).toLocaleString("vi-VN")}</p></div>{!previewMode && <button type="button" aria-label={`Xóa hồ sơ của ${record.students?.full_name || "học sinh"}`} onClick={() => void deleteRecord(record)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4"/></button>}</div></div><EvidenceAttachments evidence={record.evidence}/><details className="mt-3 rounded-xl bg-slate-50 p-3"><summary className="cursor-pointer text-xs font-bold text-slate-700">Mở toàn bộ câu trả lời và số liệu</summary><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-slate-700">{JSON.stringify(record.evidence, null, 2)}</pre></details>{record.activity_id !== 6 && <TeacherEvidenceReview recordId={record.id} activityId={record.activity_id} evidence={record.evidence} completedAt={record.completed_at} aiScore={record.ai_score ?? null} aiFeedback={record.ai_feedback ?? null} aiStrengths={record.ai_strengths ?? null} aiWeaknesses={record.ai_weaknesses ?? null} aiModelAnswer={record.ai_model_answer ?? null} teacherScore={record.teacher_score ?? null} teacherFeedback={record.teacher_feedback ?? null} previewMode={previewMode} onReviewed={(score, feedback)=>updateTeacherReview(record.id,score,feedback)}/> }</article>)}</div>
  </section>;
}
