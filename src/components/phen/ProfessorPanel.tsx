"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, GraduationCap, Maximize2, Minimize2, RotateCcw, Send, Sparkles, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { normalizeLatexForMarkdown } from "@/lib/latex";

type Message = { role: "user" | "assistant"; text: string };

const WELCOME: Message = {
  role: "assistant",
  text: "Chào em! Mình là **Giáo sư AI** — luôn đứng bên cạnh khi em học Tụ điện lớp 11. Em đang mở bài nào thì hỏi bài đó, hoặc chọn gợi ý nhanh bên dưới nhé.",
};

const QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  { label: "Công thức C = εS/4πkd", prompt: "Công thức điện dung C = εS/4πkd nghĩa là gì? Giải thích từng đại lượng và đơn vị." },
  { label: "Nối tiếp vs song song", prompt: "Ghép tụ nối tiếp và song song khác nhau thế nào? Cho công thức điện dung và phân bố điện tích, hiệu điện thế." },
  { label: "Năng lượng tụ", prompt: "Năng lượng tích trong tụ điện tính bằng công thức nào? Giải thích vì sao có hệ số ½." },
  { label: "Ngắt nguồn rồi!", prompt: "Tụ đã ngắt nguồn thì đại lượng nào giữ nguyên? Nếu tăng khoảng cách d thì U, C, W thay đổi ra sao?" },
  { label: "Ứng dụng thực tế", prompt: "Cho ví dụ ứng dụng thực tế của tụ điện và giải thích chức năng của tụ trong mỗi ứng dụng." },
];

/**
 * GIÁO SƯ AI PANEL (y hệt panel `prof` của PHILOSOPHY-LAB nhưng bản nâng cấp):
 * panel trượt từ phải, quan sát trang đang mở, stream câu trả lời đẹp bằng
 * Markdown + KaTeX, gợi ý nhanh, sao chép, làm mới cuộc hội thoại.
 */
export default function ProfessorPanel({
  watching,
  onClose,
}: {
  watching?: { title?: string; detail?: string };
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const PAGE_LABELS: Record<string, string> = {
    "/": "Trang chủ",
    "/chapters": "Chương trình học",
    "/hoc-sinh": "Cổng học sinh",
    "/giao-vien": "Cổng giáo viên",
    "/lam-bai": "Phòng làm bài trắc nghiệm",
    "/nop-bai": "Trang nộp bài",
    "/phieu-nhom": "Phiếu nhóm",
  };
  const currentTitle = watching?.title
    ? (PAGE_LABELS[watching.title] || (watching.title.startsWith("/hoat-dong/") ? `Hoạt động ${watching.title.split("/").pop()}` : watching.title))
    : "Trang hiện tại";

  useEffect(() => {
    feedRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    if (!expanded) inputRef.current?.focus();
  }, [expanded]);

  const send = async (prompt?: string) => {
    const question = (prompt ?? input).trim();
    if (!question || loading) return;
    const contextNote = watching?.title ? `\n\n[Em đang xem: ${watching.title}${watching.detail ? " — " + watching.detail : ""}]` : "";
    const userMessage: Message = { role: "user", text: question };
    const next = [...messages, userMessage];
    setMessages([...next, { role: "assistant", text: "" }]);
    setInput("");
    setLoading(true);
    let streamed = "";
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.slice(-10).map(({ role, text }) => ({ role, content: text + (role === "user" ? contextNote : "") })),
          context: { pathname: window.location.pathname, search: window.location.search },
          stream: true,
        }),
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("text/event-stream")) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Giáo sư chưa trả lời được.");
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Trình duyệt không đọc được luồng trả lời.");
      const decoder = new TextDecoder();
      let buffer = "";
      const apply = (raw: string) => {
        for (const line of raw.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          try {
            const event = JSON.parse(trimmed.slice(5).trim()) as { type?: string; text?: string; error?: string };
            if (event.type === "chunk" && event.text) {
              streamed += event.text;
              setMessages((current) => current.map((message, index) => index === current.length - 1 ? { ...message, text: streamed } : message));
            } else if (event.type === "error") {
              throw new Error(event.error || "Giáo sư chưa trả lời được.");
            }
          } catch { /* bỏ qua dòng không hợp lệ */ }
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const boundary = buffer.lastIndexOf("\n\n");
        if (boundary === -1) continue;
        apply(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
      }
      if (buffer.trim()) apply(buffer);
      if (!streamed.trim()) throw new Error("Giáo sư không trả lời được. Em thử lại nhé.");
    } catch (error) {
      setMessages((current) => {
        const trimmed = current.filter((message, index) => index !== current.length - 1 || Boolean(message.text.trim()));
        const last = trimmed[trimmed.length - 1];
        if (!last || last.role !== "assistant" || !last.text.trim()) {
          return [...trimmed.slice(0, -1), { role: "assistant", text: error instanceof Error ? error.message : "Có lỗi, em thử lại nhé." }];
        }
        return trimmed;
      });
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const copyMessage = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch { /* bỏ qua */ }
  };

  const resetConversation = () => setMessages([WELCOME]);

  return (
    <aside
      aria-label="Giáo sư AI"
      role="dialog"
      className={"fixed right-0 top-0 z-[90] flex flex-col border-l shadow-2xl " + (expanded ? "inset-y-0 w-full sm:w-[560px]" : "inset-y-0 w-full sm:w-[390px]")}
      style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}
    >
      {/* HEADER gradient Phen-Lab */}
      <header className="relative overflow-hidden px-4 py-3.5 text-white" style={{ background: "linear-gradient(135deg, #2456e6 0%, #5b3fe0 55%, #7a2fd0 100%)" }}>
        <div className="pointer-events-none absolute -left-8 -top-10 h-32 w-32 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1.5 truncate text-sm font-extrabold tracking-tight">
              Giáo sư AI <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            </h2>
            <p className="truncate text-[11px] text-white/85">
              👁 Đang quan sát: <b className="font-bold text-white">{currentTitle}</b>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={resetConversation} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/25">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Thu nhỏ" : "Phóng to"} className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/25">
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button type="button" onClick={onClose} aria-label="Đóng Giáo sư AI" className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/25">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* FEED */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ background: "var(--vl-bg-2)" }} aria-live="polite">
        {messages.map((message, index) => (
          <div key={`${index}-${message.role}`} className={"flex items-end gap-2 " + (message.role === "user" ? "justify-end" : "justify-start")}>
            {message.role === "assistant" && (
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl text-white" style={{ background: "var(--vl-grad)" }}>
                <GraduationCap className="h-3.5 w-3.5" />
              </span>
            )}
            <div
              className={"max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm " + (message.role === "user" ? "rounded-br-md text-white" : "rounded-bl-md border")}
              style={message.role === "user"
                ? { background: "linear-gradient(135deg, #2f6bff, #5b3fe0)" }
                : { background: "var(--vl-panel)", borderColor: "var(--vl-border)", color: "var(--vl-text)" }}
            >
              {message.role === "user" ? (
                <p className="whitespace-pre-wrap">{message.text}</p>
              ) : message.text ? (
                <>
                  <div className="prose prose-sm max-w-none break-words prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-pre:overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{normalizeLatexForMarkdown(message.text)}</ReactMarkdown>
                  </div>
                  <button type="button" onClick={() => copyMessage(message.text, index)} aria-label="Sao chép câu trả lời" className="mt-1 inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-[var(--vl-dim)] transition-colors hover:bg-[var(--vl-hover-soft)] hover:text-[var(--vl-text)]">
                    {copiedIndex === index ? <Check className="h-3 w-3 text-[var(--vl-good)]" /> : <Copy className="h-3 w-3" />}
                    {copiedIndex === index ? "Đã sao chép" : "Sao chép"}
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--vl-dim)]">
                  <span className="flex gap-0.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--vl-accent)] [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--vl-accent)] [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--vl-accent)] [animation-delay:300ms]" />
                  </span>
                  Giáo sư đang suy nghĩ…
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* QUICK PROMPTS */}
      {messages.length <= 1 && !loading && (
        <div className="border-t px-3 py-2.5" style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--vl-dim-2)]">Hỏi nhanh</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((item) => (
              <button key={item.label} type="button" onClick={() => void send(item.prompt)} title={item.prompt}
                className="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all hover:-translate-y-0.5"
                style={{ borderColor: "var(--vl-border-2)", background: "var(--vl-bg-2)", color: "var(--vl-text)" }}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* COMPOSER */}
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="flex items-end gap-2 border-t p-3" style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value.slice(0, 1200))}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
          }}
          rows={1}
          maxLength={1200}
          aria-label="Hỏi Giáo sư AI"
          placeholder="Hỏi Giáo sư bất cứ điều gì… (Enter gửi)"
          className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition-all focus:ring-2 focus:ring-[var(--vl-accent)]/25"
          style={{ borderColor: "var(--vl-border-2)", background: "var(--vl-bg-2)", color: "var(--vl-text)" }}
        />
        <button type="submit" disabled={loading || !input.trim()} aria-label="Gửi câu hỏi" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white transition-all hover:brightness-110 disabled:opacity-40" style={{ background: "var(--vl-grad)" }}>
          {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </aside>
  );
}
