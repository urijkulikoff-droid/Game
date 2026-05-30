/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { Terminal, Send, Bot, User, Trash2, ArrowRight } from "lucide-react";

interface Message {
  role: "user" | "model";
  text: string;
}

export default function DevAssistant() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "model",
      text: "Привет! Я лид-архитектор проекта «Танки 2.5D: Прорыв». \nЯ помогу тебе настроить физику, URP шейдеры, оптимизировать управление на мобильных или расширить эти три скрипта. \n\nЗадавай любые технические вопросы по Unity/C#!",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll logic
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setInput("");
    setError(null);
    const newHistory = [...messages, { role: "user", text: userMsg } as Message];
    setMessages(newHistory);
    setLoading(true);

    try {
      const response = await fetch("/api/consult", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMsg,
          chatHistory: messages.slice(1).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to communicate with Senior Unity Dev AI.");
      }

      setMessages((prev) => [...prev, { role: "model", text: data.reply }]);
    } catch (err: any) {
      console.error("Consulting error:", err);
      setError(err.message || "Ошибка подключения. Пожалуйста, убедитесь, что API ключ установлен.");
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        role: "model",
        text: "Чат очищен. Готов обсудить новые архитектурные вызовы Unity / C# на проекте «Танки 2.5D»!",
      },
    ]);
    setError(null);
  };

  return (
    <div className="flex flex-col h-full bg-[#0c111d] rounded-2xl border border-[#272f3f] shadow-xl overflow-hidden text-slate-300">
      {/* Dynamic Header */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-[#161e2e] border-b border-[#222a3a]">
        <div className="flex items-center space-x-2">
          <Terminal className="h-5 w-5 text-emerald-400" />
          <span className="font-sans font-medium text-xs uppercase text-slate-300 tracking-wider">
            Senior AI Консультант (Gemini)
          </span>
        </div>
        <button
          onClick={clearChat}
          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-red-400 transition"
          title="Clear Conversation"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Message Output Board */}
      <div className="flex-1 overflow-auto p-4 bg-[#030712] space-y-4 font-sans text-xs">
        {messages.map((msg, index) => (
          <div
            key={index}
            className={`flex items-start space-x-2.5 ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {msg.role === "model" && (
              <div className="h-7 w-7 rounded-lg bg-emerald-900/30 border border-emerald-700/50 flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4 text-emerald-400" />
              </div>
            )}

            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap select-text ${
                msg.role === "user"
                  ? "bg-emerald-600 text-white font-medium"
                  : "bg-slate-900 border border-slate-800 text-slate-200"
              }`}
            >
              {msg.text}
            </div>

            {msg.role === "user" && (
              <div className="h-7 w-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                <User className="h-4 w-4 text-slate-300" />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center space-x-2.5 text-slate-400">
            <div className="h-7 w-7 rounded-lg bg-emerald-900/20 border border-emerald-800/40 flex items-center justify-center animate-spin">
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="flex space-x-1 animate-pulse">
              <span className="h-1.5 w-1.5 bg-emerald-400 rounded-full" />
              <span className="h-1.5 w-1.5 bg-emerald-400 rounded-full" />
              <span className="h-1.5 w-1.5 bg-emerald-400 rounded-full" />
            </div>
            <span className="font-mono text-[10px] tracking-wider uppercase text-slate-500">
              Senior Dev Думает...
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-950/40 border border-red-900 rounded-xl text-red-200 text-xs">
            <p className="font-semibold mb-1">Ошибка связи:</p>
            <p className="text-red-300/90 leading-relaxed font-mono text-[11px]">{error}</p>
            <p className="mt-2 text-[10px] text-slate-400 leading-normal">
              Пожалуйста, убедитесь, что в AI Studio в панели Secrets настроен секрет <code className="text-red-400 font-mono">GEMINI_API_KEY</code>.
            </p>
          </div>
        )}

        {/* Quick prompt helpers when active */}
        <div className="pt-2 border-t border-slate-900">
          <p className="text-[10px] text-slate-500 font-mono mb-2 uppercase tracking-wide">Параметры для обсуждения:</p>
          <div className="flex flex-wrap gap-1.5">
            {[
              "Как замедлить танк на воде?",
              "Как сделать Screen Shake в 2.5D?",
              "Как настроить виртуальный джойстик в Unity?"
            ].map((hint, hIdx) => (
              <button
                key={hIdx}
                onClick={() => setInput(hint)}
                className="text-[10px] bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-emerald-300 py-1 px-2 rounded-lg transition text-left flex items-center space-x-1"
              >
                <span>{hint}</span>
                <ArrowRight className="h-3 w-3 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div ref={bottomRef} />
      </div>

      {/* Input Form Box */}
      <form onSubmit={handleSend} className="p-3 bg-[#0f1624] border-t border-[#1e2736] flex space-x-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Спроси у лид-разработчика (например, про URP шейдеры)..."
          className="flex-1 bg-slate-950 border border-slate-800 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none transition font-sans"
          disabled={loading}
        />
        <button
          type="submit"
          className="bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl px-3.5 py-2 text-xs flex items-center justify-center transition active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          disabled={loading || !input.trim()}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
