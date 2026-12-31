"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Copy, ImagePlus, Maximize2, Minimize2, RotateCcw, Send, Sparkles, User, X } from "lucide-react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { extractRubricFile } from "@/lib/rubric-import.mjs";
import { normalizeLatexForMarkdown } from "@/lib/latex";

type Message = { role: "user" | "assistant"; text: string; imageDataUrl?: string; fileName?: string };

// Mục 5: lưu lịch sử chat 3 tiếng theo từng người dùng, rồi tự xóa.
const CHAT_HISTORY_TTL_MS = 3 * 60 * 60 * 1000;

function chatStorageKey(userKey: string) { return `chatbot-history:${userKey}`; }
function loadChatHistory(userKey: string): Message[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(chatStorageKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; messages: Message[] };
    if (!parsed || typeof parsed.savedAt !== "number" || !Array.isArray(parsed.messages)) return null;
    if (Date.now() - parsed.savedAt > CHAT_HISTORY_TTL_MS) { window.localStorage.removeItem(chatStorageKey(userKey)); return null; }
    return parsed.messages;
  } catch { return null; }
}
function saveChatHistory(userKey: string, messages: Message[]) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(chatStorageKey(userKey), JSON.stringify({ savedAt: Date.now(), messages: messages.slice(-40) })); } catch { /* bỏ qua nếu hết chỗ */ }
}

const WELCOME: Message = {
  role: "assistant",
  text: "Chào em! Mình là **Trợ lý Vật lí** — hiểu sâu chuyên đề **Tụ điện** lớp 11. Em có thể hỏi công thức, gửi bài tập hoặc chụp ảnh bài làm để mình gợi ý từng bước nhé.",
};

const QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  { label: "Điện dung là gì?", prompt: "Điện dung của tụ điện là gì? Giải thích ngắn gọn và cho ví dụ đơn vị thực tế." },
  { label: "Ghép tụ nối tiếp vs song song", prompt: "So sánh cách ghép tụ điện nối tiếp và song song: công thức điện dung, điện tích và hiệu điện thế." },
  { label: "Năng lượng tụ điện", prompt: "Công thức năng lượng điện trường tích trữ trong tụ điện là gì? Giải thích các đại lượng." },
  { label: "Ngắt nguồn vs còn nối nguồn", prompt: "Khi tụ đã ngắt nguồn so với còn nối nguồn, thay đổi khoảng cách d thì đại lượng nào không đổi? Vì sao?" },
  { label: "Gợi ý bài ghép tụ", prompt: "Gợi ý cách giải bài tập ghép tụ điện cơ bản từng bước." },
];

const DIFFICULTY_HINTS: Record<string, string> = {
  "Công thức điện dung là gì?": "Đọc kỹ công thức C = Q/U và C = εS/4πkd",
  "Gợi ý bài ghép tụ": "Phân biệt nối tiếp / song song trước khi tính",
  "Tụ đã ngắt nguồn thì đại lượng nào không đổi?": "Khi ngắt nguồn: Q không đổi, U và W thay đổi",
};

export default function Chatbot({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [pendingImage, setPendingImage] = useState<{ mimeType: string; data: string; dataUrl: string } | null>(null);
  const [pendingFileText, setPendingFileText] = useState("");
  const [pendingFileName, setPendingFileName] = useState("");
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const userKeyRef = useRef<string>("guest");

  // Mục 5: mỗi người dùng có lịch sử riêng; khôi phục nếu còn trong 3 tiếng.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const { data: { user } } = await supabase.auth.getUser();
        const key = user?.id || "guest";
        if (cancelled) return;
        userKeyRef.current = key;
        const saved = loadChatHistory(key);
        if (saved && saved.length) setMessages(saved);
      } catch { /* giữ lịch sử mặc định */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Mục 5: lưu lịch sử mỗi khi có tin nhắn mới.
  useEffect(() => {
    if (messages.length > 1) saveChatHistory(userKeyRef.current, messages);
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    setShowScrollBottom(false);
  }, [messages, loading]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const handleScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 120);
  };

  const handlePickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    const isImage = /^image\/(png|jpeg|webp|gif)$/i.test(file.type);
    if (isImage) {
      if (file.size > 4 * 1024 * 1024) { setError("Ảnh tối đa 4 MB. Em hãy chọn ảnh nhỏ hơn."); return; }
      const buffer = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      setPendingImage({ mimeType: file.type.toLowerCase(), data: base64, dataUrl: `data:${file.type};base64,${base64}` });
      setPendingFileText("");
      setPendingFileName(file.name);
      return;
    }
    try {
      const extracted = await extractRubricFile(file, () => Promise.resolve({ text: "", confidence: 0 }));
      const text = (extracted?.text || "").trim();
      if (!text) throw new Error("Không đọc được nội dung tài liệu.");
      setPendingFileText(text);
      setPendingImage(null);
      setPendingFileName(file.name);
    } catch (pickError) {
      setError(pickError instanceof Error ? pickError.message : "Không đọc được tệp. Em thử tệp khác nhé.");
    }
  };

  const clearPending = () => { setPendingImage(null); setPendingFileText(""); setPendingFileName(""); };

  const send = async (prompt?: string) => {
    const question = (prompt ?? input).trim();
    if (!question || loading) return;

    const attachmentNote = pendingFileName ? `\n\n[Đính kèm: ${pendingFileName}]` : "";
    const userMessage: Message = { role: "user", text: question + attachmentNote, imageDataUrl: pendingImage?.dataUrl, fileName: pendingFileName || undefined };
    const nextMessages: Message[] = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setError("");
    setLoading(true);

    const placeholderIndex = nextMessages.length;
    setMessages((current) => [...current, { role: "assistant", text: "" }]);
    let streamedText = "";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.slice(-12).map(({ role, text }) => ({ role, content: text })),
          context: { pathname: window.location.pathname, search: window.location.search },
          attachments: pendingImage ? [{ mimeType: pendingImage.mimeType, data: pendingImage.data }] : [],
          fileText: pendingFileText,
          stream: true,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("text/event-stream")) {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Trợ lý chưa trả lời được.");
        streamedText = String(data.reply || "");
        setMessages((current) => current.map((message, index) => index === placeholderIndex ? { ...message, text: streamedText } : message));
        clearPending();
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Trình duyệt không đọc được luồng trả lời.");
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError = "";

      const applyEvent = (raw: string) => {
        for (const line of raw.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          let event: { type?: string; text?: string; error?: string };
          try { event = JSON.parse(trimmed.slice(5).trim()); } catch { continue; }
          if (event.type === "chunk" && event.text) {
            streamedText += event.text;
            setMessages((current) => current.map((message, index) => index === placeholderIndex ? { ...message, text: streamedText } : message));
          } else if (event.type === "error") {
            streamError = event.error || "Trợ lý chưa trả lời được.";
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const boundary = buffer.lastIndexOf("\n\n");
        if (boundary === -1) continue;
        applyEvent(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
      }
      if (buffer.trim()) applyEvent(buffer);

      if (streamError) throw new Error(streamError);
      if (streamedText.trim()) clearPending();
      else throw new Error("Trợ lý không trả lời được. Em thử gửi lại nhé.");
    } catch (sendError) {
      setMessages((current) => current.filter((message, index) => index !== placeholderIndex || Boolean(message.text.trim())));
      setError(sendError instanceof Error ? sendError.message : "Mất kết nối. Em thử gửi lại nhé.");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const resetChat = () => {
    setMessages([WELCOME]);
    setError("");
    setInput("");
    clearPending();
  };

  const copyText = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1600);
    } catch {
      setError("Không sao chép được nội dung trên thiết bị này.");
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Mở trợ lý học tập AI"
        className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-xl transition-all hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:bottom-[5.2rem] sm:right-5 sm:text-sm"
        style={{ background: "linear-gradient(135deg, #2456e6, #7c3aed)", boxShadow: "0 10px 28px rgba(47,107,255,.35)" }}
      >
        <Bot className="h-5 w-5" />
        Trợ lý Vật lí AI
      </button>
    );
  }

  return (
    <section
      aria-label="Trợ lý học tập Vật lí"
      className={[
        "fixed z-[100] flex flex-col overflow-hidden rounded-3xl border shadow-2xl",
        isExpanded
          ? "inset-3"
          : "bottom-3 right-3 h-[min(660px,calc(100dvh-24px))] w-[min(440px,calc(100vw-24px))] sm:bottom-6 sm:right-6",
      ].join(" ")}
      style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}
    >
      {/* HEADER: gradient Phen-Lab + avatar + trạng thái */}
      <header className="relative overflow-hidden px-4 py-3.5 text-white" style={{ background: "linear-gradient(135deg, #2456e6 0%, #5b3fe0 55%, #7a2fd0 100%)" }}>
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 truncate text-sm font-extrabold tracking-tight">
                Trợ lý Vật lí <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              </h2>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-white/85">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${loading ? "animate-pulse bg-amber-300" : "bg-emerald-300"}`} />
                {loading ? "Đang suy nghĩ…" : "Tụ điện lớp 11 · gợi ý từng bước"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button onClick={resetChat} aria-label="Xóa đoạn chat" title="Cuộc trò chuyện mới" className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/25">
              <RotateCcw className="h-4 w-4" />
            </button>
            <button onClick={() => setIsExpanded((value) => !value)} aria-label={isExpanded ? "Thu nhỏ" : "Phóng to"} className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/25">
              {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button onClick={() => setOpen(false)} aria-label="Đóng trợ lý" className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/25">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* FEED */}
      <div
        ref={feedRef}
        onScroll={handleScroll}
        className="relative flex-1 space-y-4 overflow-y-auto p-4"
        style={{ background: "var(--vl-bg-2)" }}
        aria-live="polite"
      >
        {messages.map((message, index) => (
          <div key={`${index}-${message.role}`} className={`flex items-end gap-2.5 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
            <div
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white ${message.role === "user" ? "" : "ring-1 ring-[var(--vl-border)]"}`}
              style={message.role === "user" ? { background: "linear-gradient(135deg, #2f6bff, #5b3fe0)" } : { background: "var(--vl-grad)" }}
            >
              {message.role === "user" ? <User className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div
              className={`group relative max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm ${
                message.role === "user"
                  ? "rounded-br-md text-white"
                  : "rounded-bl-md border"
              }`}
              style={message.role === "user"
                ? { background: "linear-gradient(135deg, #2f6bff, #5b3fe0)" }
                : { background: "var(--vl-panel)", borderColor: "var(--vl-border)", color: "var(--vl-text)" }}
            >
              {message.role === "user" ? (
                <>
                  {message.imageDataUrl ? <Image unoptimized width={320} height={240} src={message.imageDataUrl} alt={message.fileName || "Ảnh đính kèm"} className="mb-2 max-h-48 w-auto rounded-xl object-contain" /> : null}
                  <p className="whitespace-pre-wrap">{message.text}</p>
                </>
              ) : (
                <>
                  <div className="prose prose-sm max-w-none break-words prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-pre:overflow-x-auto">
                    {message.text
                      ? <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{normalizeLatexForMarkdown(message.text)}</ReactMarkdown>
                      : <span className="inline-flex items-center gap-2 text-xs text-[var(--vl-dim)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--vl-accent)]" /> Đang soạn câu trả lời…</span>}
                  </div>
                  {message.text && (
                    <button onClick={() => copyText(message.text, index)} aria-label="Sao chép câu trả lời" className="mt-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--vl-dim)] transition-colors hover:bg-[var(--vl-hover-soft)] hover:text-[var(--vl-text)]">
                      {copiedIndex === index ? <Check className="h-3.5 w-3.5 text-[var(--vl-good)]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedIndex === index ? "Đã sao chép" : "Sao chép"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="alert">
            <span>{error}</span>
            <button onClick={() => send(messages.filter((message) => message.role === "user").at(-1)?.text)} className="shrink-0 font-bold underline" disabled={loading}>Thử lại</button>
          </div>
        )}
        <div ref={messagesEndRef} />
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })}
            className="sticky bottom-1 left-1/2 z-10 mx-auto flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-md"
            style={{ background: "var(--vl-panel)", borderColor: "var(--vl-border)", color: "var(--vl-text)" }}
          >
            ↓ Xuống cuối
          </button>
        )}
      </div>

      {/* QUICK PROMPTS */}
      {messages.length <= 1 && !loading && (
        <div className="border-t px-3 py-2.5" style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--vl-dim-2)]">Gợi ý hỏi nhanh</p>
          <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => send(item.prompt)}
                title={DIFFICULTY_HINTS[item.label] || item.prompt}
                className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all hover:-translate-y-0.5"
                style={{ borderColor: "var(--vl-border-2)", background: "var(--vl-bg-2)", color: "var(--vl-text)" }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* COMPOSER */}
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="border-t p-3" style={{ borderColor: "var(--vl-border)", background: "var(--vl-panel)" }}>
        {(pendingImage || pendingFileText) && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            {pendingImage ? <Image unoptimized width={40} height={40} src={pendingImage.dataUrl} alt="Ảnh xem trước" className="h-10 w-10 rounded-lg object-cover" /> : <span>📄</span>}
            <span className="min-w-0 flex-1 truncate">{pendingFileName || "Tệp đính kèm"}</span>
            <button type="button" onClick={clearPending} aria-label="Bỏ đính kèm" className="shrink-0 rounded-lg p-1 text-blue-700 hover:bg-blue-100"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md,.csv,.docx,.xlsx,.pdf" onChange={(e) => void handlePickFile(e)} className="hidden" />
          <button type="button" onClick={() => fileInputRef.current?.click()} aria-label="Đính kèm ảnh hoặc tài liệu" title="Đính kèm ảnh/đề bài (PNG, JPG, PDF, Word)" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-colors hover:bg-[var(--vl-hover-soft)]" style={{ borderColor: "var(--vl-border-2)", color: "var(--vl-dim)" }}>
            <ImagePlus className="h-4 w-4" />
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value.slice(0, 1200))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
            }}
            rows={1}
            maxLength={1200}
            aria-label="Nhập câu hỏi cho trợ lý"
            placeholder="Hỏi công thức, bài tập hoặc dán đề… (Enter gửi)"
            className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl border px-3.5 py-3 text-sm outline-none transition-all focus:ring-2 focus:ring-[var(--vl-accent)]/25"
            style={{ borderColor: "var(--vl-border-2)", background: "var(--vl-bg-2)", color: "var(--vl-text)" }}
          />
          <button type="submit" disabled={loading || (!input.trim() && !pendingImage && !pendingFileText)} aria-label="Gửi câu hỏi" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" style={{ background: "var(--vl-grad)" }}>
            {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-[var(--vl-dim-2)]">AI có thể mắc lỗi — luôn kiểm tra công thức và đơn vị trước khi dùng.</p>
      </form>
    </section>
  );
}
