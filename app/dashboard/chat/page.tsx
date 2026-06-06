"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Paperclip, X, Bot, User, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

interface Message {
  role: "user" | "assistant";
  content: string;
  imagePreview?: string;
  timestamp: Date;
}

const SUGGESTED = [
  "How much did I spend this month?",
  "What are my biggest spending categories?",
  "Do I have any recurring subscriptions?",
  "Am I spending more than usual?",
  "Summarise my finances in plain English",
  "Where can I cut back?",
];

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hi! I'm your personal finance assistant. Ask me anything about your spending, budgets, or upload a receipt photo and I'll record it for you.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("conversationId");
    return null;
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const sendMessage = useCallback(async (text?: string) => {
    const messageText = text ?? input.trim();
    if (!messageText && !imageFile) return;
    if (loading) return;

    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;

    if (imageFile) {
      const buffer = await imageFile.arrayBuffer();
      imageBase64 = Buffer.from(buffer).toString("base64");
      imageMimeType = imageFile.type;
    }

    const userMsg: Message = {
      role: "user",
      content: messageText || "(image upload)",
      imagePreview: imagePreview ?? undefined,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    clearImage();
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: messageText, imageBase64, imageMimeType, conversationId }),
      });
      const data = await res.json();
      if (data.conversationId) {
        setConversationId(data.conversationId);
        localStorage.setItem("conversationId", data.conversationId);
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply ?? data.error ?? "Something went wrong.", timestamp: new Date() },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Network error. Please try again.", timestamp: new Date() },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, imageFile, imagePreview, loading, conversationId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-3 flex-shrink-0">
        <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center">
          <Bot size={16} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Finance Assistant</p>
          <p className="text-xs text-slate-500">Powered by Llama 4 · Groq</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg, i) => (
          <div key={i} className={cn("flex gap-3 message-enter", msg.role === "user" ? "flex-row-reverse" : "flex-row")}>
            <div className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
              msg.role === "user" ? "bg-slate-700" : "bg-indigo-600"
            )}>
              {msg.role === "user" ? <User size={13} /> : <Bot size={13} />}
            </div>
            <div className={cn("max-w-[78%] space-y-2", msg.role === "user" ? "items-end" : "items-start")}>
              {msg.imagePreview && (
                <img src={msg.imagePreview} alt="receipt" className="max-h-40 rounded-lg border border-slate-700 object-contain" />
              )}
              <div className={cn(
                "rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap",
                msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-tr-sm"
                  : "bg-slate-800 text-slate-100 rounded-tl-sm"
              )}>
                {msg.content}
              </div>
              <p className="text-xs text-slate-600 px-1">
                {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex gap-3 message-enter">
            <div className="w-7 h-7 bg-indigo-600 rounded-full flex items-center justify-center flex-shrink-0">
              <Bot size={13} />
            </div>
            <div className="bg-slate-800 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-indigo-400" />
              <span className="text-xs text-slate-400">Thinking…</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggested prompts (only at start) */}
      {messages.length === 1 && (
        <div className="px-4 pb-2">
          <p className="text-xs text-slate-500 mb-2">Try asking:</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-full transition-colors border border-slate-700"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Image preview strip */}
      {imagePreview && (
        <div className="px-4 pb-2 flex items-center gap-2">
          <div className="relative">
            <img src={imagePreview} alt="preview" className="h-14 w-14 object-cover rounded-lg border border-slate-700" />
            <button
              onClick={clearImage}
              className="absolute -top-1.5 -right-1.5 bg-slate-900 border border-slate-700 rounded-full p-0.5 hover:bg-slate-700"
            >
              <X size={10} />
            </button>
          </div>
          <span className="text-xs text-slate-400">{imageFile?.name}</span>
        </div>
      )}

      {/* Input */}
      <div className="px-4 pb-4 flex-shrink-0">
        <div className="flex items-end gap-2 bg-slate-800 border border-slate-700 rounded-2xl px-3 py-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageSelect}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 text-slate-400 hover:text-white transition-colors flex-shrink-0 mb-0.5"
            title="Attach receipt"
          >
            <Paperclip size={16} />
          </button>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your finances, or attach a receipt…"
            rows={1}
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 resize-none outline-none max-h-32 leading-relaxed"
            style={{ height: "auto" }}
            onInput={(e) => {
              const el = e.target as HTMLTextAreaElement;
              el.style.height = "auto";
              el.style.height = el.scrollHeight + "px";
            }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={loading || (!input.trim() && !imageFile)}
            className={cn(
              "p-1.5 rounded-lg flex-shrink-0 mb-0.5 transition-colors",
              input.trim() || imageFile
                ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                : "text-slate-600 cursor-not-allowed"
            )}
          >
            <Send size={15} />
          </button>
        </div>
        <p className="text-xs text-slate-600 text-center mt-1.5">Press Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  );
}
