"use client";

import { Bot, Pencil, Sparkles, Trash2, UploadCloud } from "lucide-react";
import MathText from "@/components/MathText";

type NewQuestion = {
  question: string;
  image_url: string;
  options: string[];
  correct_option: number;
  explanation: string;
};

/**
 * Tab "Tạo trắc nghiệm & AI sinh đề" của giáo viên.
 *
 * Gom ba phần: bảng thống kê từng bài trắc nghiệm (lượt làm, điểm TB, thời gian
 * làm TB), khối AI biên soạn câu hỏi từ chủ đề/lý thuyết/tệp, và form soạn tay
 * có xem trước công thức LaTeX. Component chỉ nhận state + handler từ dashboard
 * nên phần JSX 210 dòng được tách khỏi file điều hướng.
 */
export default function TeacherQuizzesTab({
  activities,
  quizzes,
  quizSubmissions,
  openQuizEditor,
  deleteQuiz,
  aiQuizTopic,
  setAiQuizTopic,
  aiQuizTheory,
  setAiQuizTheory,
  aiQuizFile,
  setAiQuizFile,
  aiQuizCount,
  setAiQuizCount,
  aiQuizDifficulty,
  setAiQuizDifficulty,
  handleGenerateQuizWithAI,
  isGeneratingQuiz,
  quizTitle,
  setQuizTitle,
  quizActivity,
  setQuizActivity,
  quizTime,
  setQuizTime,
  newQs,
  setNewQs,
  showQuizMathPreview,
  createQuiz,
}: {
  activities: any[];
  quizzes: any[];
  quizSubmissions: any[];
  openQuizEditor: (quiz: any) => Promise<void> | void;
  deleteQuiz: (quiz: any) => Promise<void> | void;
  aiQuizTopic: string;
  setAiQuizTopic: (value: string) => void;
  aiQuizTheory: string;
  setAiQuizTheory: (value: string) => void;
  aiQuizFile: File | null;
  setAiQuizFile: (file: File | null) => void;
  aiQuizCount: number;
  setAiQuizCount: (value: number) => void;
  aiQuizDifficulty: string;
  setAiQuizDifficulty: (value: string) => void;
  handleGenerateQuizWithAI: () => Promise<void> | void;
  isGeneratingQuiz: boolean;
  quizTitle: string;
  setQuizTitle: (value: string) => void;
  quizActivity: number;
  setQuizActivity: (value: number) => void;
  quizTime: number;
  setQuizTime: (value: number) => void;
  newQs: NewQuestion[];
  setNewQs: (questions: NewQuestion[]) => void;
  showQuizMathPreview: boolean;
  createQuiz: () => Promise<void> | void;
}) {
  return (
      <div className="space-y-6 w-full animate-in fade-in">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-7 h-7 text-indigo-600" /> Tạo Trắc Nghiệm & AI Sinh Đề Thi
            </h2>
            <p className="text-slate-500 text-sm mt-1">Soạn câu hỏi thủ công hoặc ra lệnh cho AI biên soạn bộ câu hỏi hoàn chỉnh chỉ trong 5 giây.</p>
          </div>
        </div>

        {/* Mục 7: Bảng thống kê từng bài trắc nghiệm */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-slate-900">Thống kê bài trắc nghiệm</h3>
            <span className="text-xs text-slate-500">{quizzes.length} bài · {quizSubmissions.length} lượt làm</span>
          </div>
          {quizzes.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed p-4 text-center text-sm text-slate-500">Chưa có bài trắc nghiệm nào. Hãy tạo bài ở phần dưới.</p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-600"><tr>
                  <th className="px-3 py-2 font-bold">Bài trắc nghiệm</th>
                  <th className="px-3 py-2 font-bold">Thời gian</th>
                  <th className="px-3 py-2 font-bold">Đã làm</th>
                  <th className="px-3 py-2 font-bold">Điểm TB</th>
                  <th className="px-3 py-2 font-bold">Thời gian làm TB</th>
                  <th className="px-3 py-2 font-bold">Chi tiết</th>
                  <th className="px-3 py-2 font-bold">Thao tác</th>
                </tr></thead>
                <tbody>
                  {quizzes.map((quiz: any) => {
                    const attempts = quizSubmissions.filter((row: any) => row.quiz_id === quiz.id);
                    const scores = attempts.map((row: any) => Number(row.score)).filter((score) => Number.isFinite(score));
                    const avgScore = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
                    const times = attempts.map((row: any) => Number(row.time_spent_seconds)).filter((value) => Number.isFinite(value));
                    const avgTime = times.length ? Math.round(times.reduce((sum, value) => sum + value, 0) / times.length) : null;
                    return (
                      <tr key={quiz.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-semibold text-slate-800">{quiz.title || `Bài ${quiz.id}`}</td>
                        <td className="px-3 py-2">{quiz.time_limit ? `${quiz.time_limit} phút` : "—"}</td>
                        <td className="px-3 py-2">{attempts.length} em</td>
                        <td className="px-3 py-2 font-bold text-emerald-700">{avgScore === null ? "Chưa có" : avgScore.toFixed(2)}</td>
                        <td className="px-3 py-2">{avgTime === null ? "Chưa có" : `${Math.floor(avgTime / 60)} phút ${avgTime % 60} giây`}</td>
                        <td className="px-3 py-2"><details className="inline-block"><summary className="cursor-pointer font-bold text-blue-700">Xem {attempts.length} em</summary>
                          <div className="mt-2 max-h-40 space-y-1 overflow-auto">
                            {attempts.length === 0 ? <p className="text-slate-400">Chưa có ai làm.</p> : attempts.map((row: any) => (
                              <div key={row.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1">
                                <span>{row.students?.full_name || "Học sinh"}{row.students?.class_name ? <span className="text-slate-400"> · {row.students.class_name}</span> : null}</span>
                                <span className="font-bold text-slate-700">{Number(row.score).toFixed(2)} đ · {Number(row.time_spent_seconds) || "—"}s</span>
                              </div>
                            ))}
                          </div>
                        </details></td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => void openQuizEditor(quiz)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-50"><Pencil className="h-3 w-3" /> Sửa</button>
                            <button type="button" onClick={() => void deleteQuiz(quiz)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50"><Trash2 className="h-3 w-3" /> Xóa</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* KHỐI AI GENERATE QUIZ */}
        <div className="p-6 rounded-3xl bg-gradient-to-br from-indigo-50/80 via-blue-50/60 to-indigo-50/50 border border-indigo-200/80 space-y-4 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-indigo-950">Biên soạn bộ câu hỏi tự động bằng AI (Gemini)</h3>
              <p className="text-[11px] text-indigo-700">Nhập chủ đề kiến thức, AI sẽ tự tạo câu hỏi kèm 4 phương án, đáp án đúng và lời giải LaTeX.</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="ai-quiz-topic" className="text-xs font-bold text-indigo-900 block mb-1">Chủ đề / phạm vi kiến thức cần ra đề</label>
              <textarea
                id="ai-quiz-topic"
                value={aiQuizTopic}
                onChange={(e) => setAiQuizTopic(e.target.value)}
                placeholder="VD: Điện dung của tụ điện phẳng; ảnh hưởng của diện tích, khoảng cách và điện môi; ghép tụ nối tiếp - song song."
                className="w-full p-2.5 rounded-xl border border-indigo-200 bg-white text-sm outline-none resize-y min-h-[64px] focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="ai-quiz-theory" className="text-xs font-bold text-indigo-900 block mb-1">Nội dung lý thuyết / tài liệu tham chiếu cho AI đọc (không bắt buộc)</label>
              <textarea
                id="ai-quiz-theory"
                value={aiQuizTheory}
                onChange={(e) => setAiQuizTheory(e.target.value)}
                placeholder="Dán định nghĩa, công thức, ví dụ hoặc yêu cầu ra đề để AI bám sát đúng bài học trên lớp..."
                className="w-full p-2.5 rounded-xl border border-indigo-200 bg-white text-sm outline-none resize-y min-h-[96px] focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50">
                  <UploadCloud className="h-4 w-4" /> Tải file đề thi (để AI đọc)
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.docx,.xlsx,.pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => setAiQuizFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                {aiQuizFile ? <span className="text-[11px] text-indigo-700">Đã chọn: {aiQuizFile.name} <button type="button" onClick={() => setAiQuizFile(null)} className="ml-1 font-bold text-rose-600">×</button></span> : <span className="text-[10px] text-indigo-500">Hỗ trợ TXT, Word, Excel, PDF, ảnh (tối đa 10 MB)</span>}
              </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] font-bold text-indigo-900">Số câu
                <select
                  value={aiQuizCount}
                  onChange={(e) => setAiQuizCount(Number(e.target.value))}
                  className="mt-1 block p-2.5 rounded-xl border border-indigo-200 bg-white text-xs outline-none"
                >
                  <option value={3}>3 câu</option>
                  <option value={4}>4 câu</option>
                  <option value={5}>5 câu</option>
                  <option value={8}>8 câu</option>
                  <option value={10}>10 câu</option>
                  <option value={15}>15 câu</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-indigo-900">Mức độ
                <select
                  value={aiQuizDifficulty}
                  onChange={(e) => setAiQuizDifficulty(e.target.value)}
                  className="mt-1 block p-2.5 rounded-xl border border-indigo-200 bg-white text-xs outline-none"
                >
                  <option value="Dễ">Dễ</option>
                  <option value="Trung bình">Trung bình</option>
                  <option value="Khó">Khó</option>
                </select>
              </label>
              <button
                onClick={handleGenerateQuizWithAI}
                disabled={isGeneratingQuiz}
                className="ml-auto min-w-[180px] bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl px-4 py-2.5 text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isGeneratingQuiz ? "Đang tạo đề..." : "Sinh câu hỏi AI"}
              </button>
            </div>
          </div>
        </div>

        {/* FORM LƯU BÀI TRẮC NGHIỆM */}
        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border space-y-5">
          <input value={quizTitle} onChange={e => setQuizTitle(e.target.value)} placeholder="Tiêu đề bài trắc nghiệm (VD: Kiểm tra 15 phút Tụ điện)..." className="w-full border p-3 rounded-xl text-sm outline-none bg-slate-50/50 font-bold" />

          <div className="flex gap-4">
            <select value={quizActivity} onChange={e => setQuizActivity(Number(e.target.value))} className="border p-2.5 rounded-xl flex-1 text-xs bg-slate-50/50 outline-none">
              {activities.map(a => <option key={a.id} value={a.id}>Gắn với Bài {a.id}: {a.title}</option>)}
            </select>
            <input type="number" value={quizTime} onChange={e => setQuizTime(Number(e.target.value))} className="border p-2.5 rounded-xl w-36 text-xs bg-slate-50/50 outline-none" placeholder="Thời gian (phút)" />
          </div>

          {newQs.map((q, idx) => (
            <div key={idx} className="border p-5 rounded-2xl bg-slate-50/60 space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-xs text-blue-700">Câu hỏi số {idx + 1}</span>
                {newQs.length > 1 && (
                  <button onClick={() => setNewQs(newQs.filter((_, i) => i !== idx))} className="text-rose-500 text-xs">Xóa câu này</button>
                )}
              </div>
              <input value={q.question} onChange={e => { const n = [...newQs]; n[idx].question = e.target.value; setNewQs(n); }} placeholder={`Nhập nội dung câu hỏi ${idx + 1}...`} className="w-full border p-2.5 rounded-xl text-xs bg-white outline-none" />
              <input value={q.image_url} onChange={e => { const n = [...newQs]; n[idx].image_url = e.target.value; setNewQs(n); }} placeholder="Link ảnh minh họa (nếu có)..." className="w-full border p-2 rounded-xl text-xs bg-white outline-none" />

              <div className="grid grid-cols-2 gap-2">
                {q.options.map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2 bg-white p-2 border rounded-xl">
                    <input type="radio" name={`correct-${idx}`} checked={q.correct_option === oIdx} onChange={() => { const n = [...newQs]; n[idx].correct_option = oIdx; setNewQs(n); }} />
                    <input value={opt} onChange={e => { const n = [...newQs]; n[idx].options[oIdx] = e.target.value; setNewQs(n); }} placeholder={`Đáp án ${String.fromCharCode(65 + oIdx)}`} className="w-full border-0 text-xs outline-none" />
                  </div>
                ))}
              </div>
              <textarea value={q.explanation} onChange={e => { const n = [...newQs]; n[idx].explanation = e.target.value; setNewQs(n); }} placeholder="Lời giải chi tiết cho câu hỏi này (hỗ trợ LaTeX: $...$)..." className="w-full border p-2 rounded-xl text-xs bg-white outline-none h-16" />

              {showQuizMathPreview && (q.question.trim() || q.options.some((opt: string) => opt.trim())) ? (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Xem trước công thức</p>
                  <div className="mt-1 text-sm text-slate-800"><MathText>{q.question}</MathText></div>
                  <ul className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                    {q.options.map((opt: string, oIdx: number) => opt.trim() ? (
                      <li key={oIdx} className={q.correct_option === oIdx ? "font-semibold text-emerald-700" : ""}>
                        {String.fromCharCode(65 + oIdx)}. <MathText className="inline">{opt}</MathText>{q.correct_option === oIdx ? " ✓" : ""}
                      </li>
                    ) : null)}
                  </ul>
                  {q.explanation.trim() ? <div className="mt-1.5 border-t pt-1.5 text-xs text-slate-600"><span className="font-semibold">Giải thích: </span><MathText className="inline">{q.explanation}</MathText></div> : null}
                </div>
              ) : null}
            </div>
          ))}

          <div className="flex gap-3">
            <button onClick={() => setNewQs([...newQs, { question: "", image_url: "", options: ["", "", "", ""], correct_option: 0, explanation: "" }])} className="px-4 py-2.5 border border-blue-600 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-50">
              + Thêm câu hỏi tiếp theo
            </button>
            <button onClick={createQuiz} className="ml-auto bg-blue-600 hover:bg-blue-700 text-white px-8 py-2.5 rounded-xl text-xs font-bold shadow-md">
              Lưu bài trắc nghiệm
            </button>
          </div>
        </div>
      </div>

  );
}
