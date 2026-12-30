"use client";

import { useEffect, useRef, useState } from "react";
import { GraduationCap, Maximize2, Minimize2, Send, X } from "lucide-react";
import MathText from "@/components/MathText";
import { normalizeLatexForMarkdown } from "@/lib/latex";

type Message = { role: "user" | "assistant"; text: string };

const WELCOME: Message = {
  role: "assistant",
  text: "Chào em! Mình là Giáo sư AI — luôn đứng bên cạnh khi em học. Em đang xem bài nào thì hỏi bài đó, hoặc bấm câu gợi ý nhanh bên dưới.",
};

const QUICK_PROMPTS = [
  "Công thức điện dung C = εS/4πkd nghĩa là gì?",
  "Ghép tụ nối tiếp và song song khác nhau thế nào?",
  "Năng lượng tích trong tụ tính ra sao?",
  "Tụ đã ngắt nguồn thì đại lượng nào giữ nguyên?",
];

/**
 * GIÁO SƯ AI PANEL (ưu tiên #9 — y hệt panel `prof` của PHILOSOPHY-LAB):
 * panel trượt từ phải, "quan sát" trang đang mở, gửi câu hỏi tới /api/chat
 * (cùng engine với chatbot), có câu gợi ý nhanh + thu nhỏ/phóng to.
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
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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

  return (
    <aside
      className={"fixed right-0 top-0 z-[90] flex flex-col border-l border-[var(--vl-border)] bg-[var(--vl-panel)] shadow-2xl " + (expanded ? "inset-y-0 w-full sm:w-[560px]" : "inset-y-0 w-full sm:w-[380px]")}
      role="dialog"
      aria-label="Giáo sư AI"
    >
      <header className="flex items-center gap-3 border-b border-[var(--vl-border)] px-4 py-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: "var(--vl-grad)" }}>
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-extrabold text-[var(--vl-text)]">Giáo sư AI</h2>
          <p className="truncate text-[11px] text-[var(--vl-dim)]">
            👁 Đang quan sát: <b className="text-[var(--vl-text)]">{watching?.title || "Trang hiện tại"}</b>
          </p>
        </div>
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Thu nhỏ" : "Phóng to"} className="vl-side-tool-btn !min-w-0 !p-2">
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button type="button" onClick={onClose} aria-label="Đóng Giáo sư AI" className="vl-side-tool-btn !min-w-0 !p-2">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div ref={feedRef} className="flex-1 space-y-3 overflow-y-auto bg-[var(--vl-bg-2)] p-4" aria-live="polite">
        {messages.map((message, index) => (
          <div key={`${index}-${message.role}`} className={"flex " + (message.role === "user" ? "justify-end" : "justify-start")}>
            <div className={"max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 " + (message.role === "user"
              ? "rounded-tr-md text-white"
              : "rounded-tl-md border border-[var(--vl-border)] bg-[var(--vl-panel)] text-[var(--vl-text)]")}
              style={message.role === "user" ? { background: "var(--vl-grad)" } : undefined}>
              {message.role === "user"
                ? <p className="whitespace-pre-wrap">{message.text}</p>
                : message.text
                  ? <MathText>{normalizeLatexForMarkdown(message.text)}</MathText>
                  : <span className="inline-flex items-center gap-1.5 text-xs text-[var(--vl-dim)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--vl-accent)]" /> Đang soạn…</span>}
            </div>
          </div>
        ))}
      </div>

      {messages.length <= 2 && !loading && (
        <div className="flex gap-2 overflow-x-auto border-t border-[var(--vl-border)] px-3 py-2.5 [scrollbar-width:none]">
          {QUICK_PROMPTS.map((prompt) => (
            <button key={prompt} type="button" onClick={() => void send(prompt)} className="vl-btn xs shrink-0">{prompt}</button>
          ))}
        </div>
      )}

      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="flex items-end gap-2 border-t border-[var(--vl-border)] p-3">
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
          className="vl-textarea max-h-28 min-h-11 flex-1 !text-sm"
        />
        <button type="submit" disabled={loading || !input.trim()} aria-label="Gửi câu hỏi" className="vl-btn primary !h-11 !w-11 !p-0">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
