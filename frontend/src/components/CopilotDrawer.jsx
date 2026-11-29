import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, X, ArrowUpRight, Loader2, RotateCcw } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "/api";

const STARTER_PROMPTS = [
  "Find MERN + AI roles in India",
  "Save all Strong Fits to tracker",
  "Build my Docker skill roadmap",
];

export default function CopilotDrawer({ open, setOpen, onActionComplete }) {
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      tools: ["get_my_profile", "search_and_rank_jobs"],
      text: "Hi! Ask me to search and rank jobs, auto-save Strong Fits to your tracker, or generate a roadmap for your missing skills.",
    },
  ]);

  const handleSend = async (customText) => {
    const clean = (typeof customText === "string" ? customText : prompt).trim();
    if (!clean || sending) return;

    const nextMessages = [...messages, { role: "user", text: clean }];
    setMessages(nextMessages);
    setPrompt("");
    setSending(true);

    try {
      const { data } = await axios.post(
        `${API_URL}/agent/chat`,
        {
          message: clean,
          history: nextMessages.slice(-8).map((m) => ({
            role: m.role,
            content: m.text,
          })),
        },
        { withCredentials: true }
      );

      const replyText =
        data.reply || data.message || data.response || "Done! Updated your career workspace.";
      const toolsUsed = data.toolsUsed || data.tools || [];

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          tools: toolsUsed,
          text: replyText,
        },
      ]);

      if (onActionComplete) onActionComplete();
    } catch (err) {
      const status = err.response?.status;
      const msg =
        err.response?.data?.message ||
        (status === 409
          ? "Copilot is still finishing your previous request. Please wait a moment."
          : status === 429
          ? "Too many Copilot requests. Please wait a few seconds."
          : "Could not reach Copilot backend.");

      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          tools: [],
          text: msg,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-22 right-4 sm:right-7 z-50 w-[calc(100vw-2rem)] max-w-md rounded-3xl border border-stone-200 bg-white p-5 shadow-2xl shadow-stone-900/15 space-y-3.5"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-stone-900">Career Copilot</h3>
                  <p className="text-[11px] font-mono text-stone-400">POST /api/agent/chat</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setMessages([
                      {
                        role: "assistant",
                        tools: [],
                        text: "Conversation reset. How can I help with your job search?",
                      },
                    ])
                  }
                  title="Reset chat"
                  className="h-8 w-8 rounded-xl border border-stone-200 flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-8 w-8 rounded-xl border border-stone-200 flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer"
                  aria-label="Close Copilot"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-3 space-y-2.5 max-h-64 overflow-y-auto">
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div
                    key={i}
                    className="ml-auto max-w-[84%] rounded-2xl rounded-tr-sm bg-stone-900 px-3 py-2 text-xs font-medium text-white"
                  >
                    {m.text}
                  </div>
                ) : (
                  <div
                    key={i}
                    className="rounded-2xl rounded-tl-sm border border-stone-200/80 bg-white p-3 text-xs text-stone-700 space-y-2"
                  >
                    {m.tools?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {m.tools.map((t) => (
                          <span
                            key={t}
                            className="rounded-md bg-orange-50 border border-orange-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-orange-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="leading-relaxed whitespace-pre-line">{m.text}</p>
                  </div>
                )
              )}

              {sending && (
                <div className="inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-600" />
                  <span>Running agent tools...</span>
                </div>
              )}
            </div>

            {/* Starter Prompts */}
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(q)}
                  className="rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-orange-50 hover:border-orange-200 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:text-orange-700 transition cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input */}
            <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-1.5 focus-within:border-orange-500 transition">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder="Ask Copilot anything..."
                className="flex-1 bg-transparent px-2.5 py-1.5 text-xs font-medium text-stone-900 placeholder-stone-400 outline-none"
              />
              <button
                type="button"
                disabled={sending || !prompt.trim()}
                onClick={() => handleSend()}
                className="inline-flex items-center gap-1 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-stone-300 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Send</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Trigger Button */}
      <motion.button
        whileHover={{ scale: 1.04, y: -2 }}
        whileTap={{ scale: 0.96 }}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-6 right-4 sm:right-7 z-50 inline-flex items-center gap-2 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-3 text-xs font-semibold text-white shadow-xl shadow-orange-600/25 transition cursor-pointer"
      >
        <Sparkles className="w-4 h-4" />
        <span>{open ? "Hide Copilot" : "Copilot"}</span>
      </motion.button>
    </>
  );
}