import { useState, useEffect, useCallback, useRef } from "react";
import { io } from "socket.io-client";
import axios from "axios";
import toast from "react-hot-toast";
import {
  X,
  Send,
  MessageSquare,
  Users,
  Loader2,
  ArrowDown,
  Sparkles,
} from "lucide-react";

const SOCKET_URL = "http://localhost:5000";
const API_URL = `${SOCKET_URL}/api`;

const QUICK_PROMPTS = [
  "Hi! Saw your recent post and would love to connect.",
  "Are referrals open right now, or could we share notes?",
  "Loved your project breakdown—how did you structure the backend?",
];

function normalizeId(val) {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  return String(val._id || val.id || val.userId || "").trim();
}

function formatMessageTime(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getStoredAuthToken() {
  if (typeof window === "undefined") return "";
  return (
    window.localStorage.getItem("token") ||
    window.localStorage.getItem("authToken") ||
    ""
  ).trim();
}

export default function DirectChatModal({
  open,
  onClose,
  currentUserId,
  initialRecipient = null,
  initialPostId = null,
  onUnreadChange,
}) {
  const [resolvedUserId, setResolvedUserId] = useState(() =>
    normalizeId(currentUserId)
  );
  const [tab, setTab] = useState("chats");
  const [conversations, setConversations] = useState([]);
  const [peers, setPeers] = useState([]);
  const [peerSearch, setPeerSearch] = useState("");
  const [activeRecipient, setActiveRecipient] = useState(null);
  const [postContext, setPostContext] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [showScrollDown, setShowScrollDown] = useState(false);

  const [loadingList, setLoadingList] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);

  const scrollContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const activeRecipientRef = useRef(null);
  const openRef = useRef(false);

  useEffect(() => {
    const propId = normalizeId(currentUserId);
    if (propId) {
      setResolvedUserId(propId);
      return;
    }

    let active = true;
    axios
      .get(`${API_URL}/users/profile`, { withCredentials: true })
      .then(({ data }) => {
        const u = data?.user || data?.data || data;
        const id = normalizeId(u);
        if (active && id) setResolvedUserId(id);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUserId]);

  useEffect(() => {
    activeRecipientRef.current = activeRecipient;
  }, [activeRecipient]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const scrollToBottom = useCallback((behavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
    setShowScrollDown(false);
  }, []);

  const handleThreadScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 120);
  };

  const syncTotalUnread = useCallback(
    (list) => {
      if (typeof onUnreadChange !== "function") return;
      const total = (list || []).reduce(
        (sum, c) => sum + Number(c.unreadCount || 0),
        0
      );
      onUnreadChange(total);
    },
    [onUnreadChange]
  );

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const { data } = await axios.get(`${API_URL}/messages/conversations`, {
        withCredentials: true,
      });
      const list = Array.isArray(data?.conversations) ? data.conversations : [];
      setConversations(list);
      syncTotalUnread(list);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load chats");
    } finally {
      setLoadingList(false);
    }
  }, [syncTotalUnread]);

  const loadPeers = useCallback(async (q = "") => {
    setLoadingList(true);
    try {
      const { data } = await axios.get(`${API_URL}/messages/peers`, {
        params: q.trim() ? { q: q.trim() } : {},
        withCredentials: true,
      });
      setPeers(Array.isArray(data?.users) ? data.users : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load registered users");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openThreadWithUser = useCallback(
    async (recipientUser, linkedPostId = null) => {
      const recipientId = normalizeId(recipientUser);
      if (!recipientId) return;
      setActiveRecipient({ ...recipientUser, _id: recipientId });
      setPostContext(linkedPostId || null);
      setLoadingThread(true);

      try {
        const { data } = await axios.get(`${API_URL}/messages/${recipientId}`, {
          withCredentials: true,
        });
        setMessages(Array.isArray(data?.messages) ? data.messages : []);
        if (data?.recipient) {
          setActiveRecipient({
            ...data.recipient,
            _id: normalizeId(data.recipient) || recipientId,
          });
        }
        setConversations((prev) => {
          const updated = prev.map((c) =>
            normalizeId(c.otherUser) === recipientId
              ? { ...c, unreadCount: 0 }
              : c
          );
          syncTotalUnread(updated);
          return updated;
        });
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to open conversation");
        setMessages([]);
      } finally {
        setLoadingThread(false);
        setTimeout(() => inputRef.current?.focus(), 60);
      }
    },
    [syncTotalUnread]
  );

  useEffect(() => {
    if (!resolvedUserId) return;

    const authToken = getStoredAuthToken();
    const socket = io(SOCKET_URL, {
      withCredentials: true,
      auth: authToken ? { token: authToken } : undefined,
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      console.log("[DirectChat Socket] Connected:", socket.id);
    });

    socket.on("connect_error", (err) => {
      console.error("[DirectChat Socket] Connection error:", err.message);
    });

    socket.on("new_direct_message", ({ conversationId, message }) => {
      const msgId = normalizeId(message?._id || message?.id);
      if (!msgId) return;

      const senderId = normalizeId(message.sender);
      const receiverId = normalizeId(message.receiver);
      const currentPeerId = normalizeId(activeRecipientRef.current);
      const isCurrentThread =
        openRef.current &&
        currentPeerId &&
        (senderId === currentPeerId || receiverId === currentPeerId);

      if (isCurrentThread) {
        setMessages((prev) => {
          if (prev.some((m) => normalizeId(m._id || m.id) === msgId)) {
            return prev;
          }
          return [...prev, message];
        });
        axios
          .get(`${API_URL}/messages/${currentPeerId}`, {
            withCredentials: true,
          })
          .catch(() => {});
      }

      setConversations((prev) => {
        const otherId = senderId === resolvedUserId ? receiverId : senderId;
        const convId = normalizeId(conversationId);
        const idx = prev.findIndex(
          (c) =>
            (convId && normalizeId(c._id) === convId) ||
            (otherId && normalizeId(c.otherUser) === otherId)
        );

        const nextList = [...prev];
        if (idx >= 0) {
          const existing = nextList[idx];
          const incrementUnread =
            !isCurrentThread && senderId !== resolvedUserId ? 1 : 0;
          const updatedConv = {
            ...existing,
            _id: convId || existing._id,
            lastMessage: {
              text: message.text,
              sender: message.sender,
              sentAt: message.createdAt || new Date().toISOString(),
            },
            unreadCount: isCurrentThread
              ? 0
              : Number(existing.unreadCount || 0) + incrementUnread,
            updatedAt: message.createdAt || new Date().toISOString(),
          };
          nextList.splice(idx, 1);
          nextList.unshift(updatedConv);
        } else {
          loadConversations();
          return prev;
        }

        syncTotalUnread(nextList);
        return nextList;
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [resolvedUserId, loadConversations, syncTotalUnread]);

  useEffect(() => {
    if (!open) return;
    loadConversations();
    loadPeers();

    if (normalizeId(initialRecipient)) {
      openThreadWithUser(initialRecipient, initialPostId);
    }
  }, [
    open,
    initialRecipient,
    initialPostId,
    loadConversations,
    loadPeers,
    openThreadWithUser,
  ]);

  useEffect(() => {
    if (!open || tab !== "users") return;
    const timer = setTimeout(() => {
      loadPeers(peerSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [open, tab, peerSearch, loadPeers]);

  useEffect(() => {
    if (!loadingThread) {
      scrollToBottom("smooth");
    }
  }, [messages.length, loadingThread, scrollToBottom]);

  const sendMessageText = async (rawText) => {
    const text = String(rawText || "").trim();
    const recipientId = normalizeId(activeRecipient);
    if (!text || !recipientId || sending) return;

    setSending(true);
    try {
      const { data } = await axios.post(
        `${API_URL}/messages/${recipientId}`,
        {
          text,
          ...(postContext ? { postContext } : {}),
        },
        { withCredentials: true }
      );

      if (data?.data) {
        const sentId = normalizeId(data.data._id || data.data.id);
        setMessages((prev) => {
          if (prev.some((m) => normalizeId(m._id || m.id) === sentId)) {
            return prev;
          }
          return [...prev, data.data];
        });
      }

      setDraft("");
      setPostContext(null);
      await loadConversations();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send message");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    await sendMessageText(draft);
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessageText(draft);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl h-[84vh] rounded-3xl border border-stone-200 bg-[#FAF8F5] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
      >
        <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-stone-200 bg-white flex flex-col min-h-0">
          <div className="p-4 border-b border-stone-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-[#FAF8F5] border border-stone-200 p-1">
              <button
                type="button"
                onClick={() => setTab("chats")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tab === "chats"
                    ? "bg-stone-900 text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chats ({conversations.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setTab("users")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tab === "users"
                    ? "bg-stone-900 text-white shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>People</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-xl border border-stone-200 text-stone-500 hover:text-stone-900 flex items-center justify-center cursor-pointer md:hidden"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {tab === "users" && (
            <div className="p-3 border-b border-stone-100">
              <input
                type="text"
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
                placeholder="Search by name, role, or skill..."
                className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs text-stone-900 outline-none focus:border-orange-500 focus:bg-white transition"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
            {loadingList ? (
              <div className="p-4 space-y-3">
                <div className="h-14 rounded-2xl bg-stone-100 animate-pulse" />
                <div className="h-14 rounded-2xl bg-stone-100 animate-pulse" />
                <div className="h-14 rounded-2xl bg-stone-100 animate-pulse" />
              </div>
            ) : tab === "chats" ? (
              conversations.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-500 leading-relaxed">
                  No direct messages yet. Pick a user in <strong>People</strong>{" "}
                  or click <strong>Message</strong> on any community post.
                </div>
              ) : (
                conversations.map((conv) => {
                  const peer = conv.otherUser;
                  const peerId = normalizeId(peer);
                  if (!peerId) return null;
                  const selected =
                    normalizeId(activeRecipient) === peerId;

                  return (
                    <button
                      key={conv._id}
                      type="button"
                      onClick={() => openThreadWithUser(peer)}
                      className={`w-full text-left p-3.5 flex items-center justify-between gap-2.5 transition cursor-pointer ${
                        selected ? "bg-orange-50/75" : "hover:bg-[#FAF8F5]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="h-9 w-9 rounded-xl bg-stone-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(peer.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-stone-900 truncate">
                            {peer.name}
                          </div>
                          <div className="text-xs text-stone-500 truncate mt-0.5">
                            {conv.lastMessage?.text || "Start chatting"}
                          </div>
                        </div>
                      </div>

                      {conv.unreadCount > 0 && (
                        <span className="rounded-full bg-orange-600 text-white font-mono text-[10px] font-bold px-2 py-0.5 shrink-0">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )
            ) : peers.length === 0 ? (
              <div className="p-6 text-center text-xs text-stone-500">
                No other registered users found.
              </div>
            ) : (
              peers.map((peer) => {
                const peerId = normalizeId(peer);
                const selected = normalizeId(activeRecipient) === peerId;

                return (
                  <button
                    key={peerId}
                    type="button"
                    onClick={() => {
                      openThreadWithUser(peer);
                      setTab("chats");
                    }}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
                      selected ? "bg-orange-50/75" : "hover:bg-[#FAF8F5]"
                    }`}
                  >
                    <div className="h-9 w-9 rounded-xl bg-stone-100 border border-stone-200 text-stone-800 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {getInitials(peer.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-stone-900 truncate">
                        {peer.name}
                      </div>
                      {peer.headline && (
                        <div className="text-[11px] text-stone-500 truncate mt-0.5">
                          {peer.headline}
                        </div>
                      )}
                      {Array.isArray(peer.skills) && peer.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {peer.skills.slice(0, 3).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="md:col-span-7 flex flex-col min-h-0 bg-[#FAF8F5] relative">
          <div className="px-4 py-3.5 bg-white border-b border-stone-200/80 flex items-center justify-between gap-3">
            {activeRecipient ? (
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {getInitials(activeRecipient.name)}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-stone-900 truncate">
                    {activeRecipient.name}
                  </div>
                  <div className="text-[11px] text-stone-500 truncate">
                    {activeRecipient.headline ||
                      activeRecipient.targetDomain ||
                      "Registered CareerTwin Member"}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs font-semibold text-stone-500">
                Select a conversation or peer to message
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-xl border border-stone-200 bg-white text-stone-500 hover:text-stone-900 flex items-center justify-center cursor-pointer transition"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            ref={scrollContainerRef}
            onScroll={handleThreadScroll}
            className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3"
          >
            {!activeRecipient ? (
              <div className="h-full flex items-center justify-center text-xs text-stone-400 text-center px-6">
                Choose a registered user from People or click Message on a
                community post to start a 1-on-1 chat.
              </div>
            ) : loadingThread ? (
              <div className="space-y-3 py-4">
                <div className="h-11 w-2/3 rounded-2xl bg-stone-200/75 animate-pulse" />
                <div className="h-11 w-1/2 rounded-2xl bg-stone-200/75 animate-pulse ml-auto" />
                <div className="h-11 w-3/5 rounded-2xl bg-stone-200/75 animate-pulse" />
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-stone-700">
                    Start a conversation with {activeRecipient.name}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    Pick a quick opener or type your own message below.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2 max-w-md">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessageText(prompt)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:border-orange-300 hover:bg-orange-50/40 px-3 py-2 text-[11px] font-medium text-stone-700 text-left transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-orange-600 shrink-0" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, index) => {
                const senderId = normalizeId(msg.sender);
                const isMine =
                  Boolean(resolvedUserId) && senderId === resolvedUserId;
                const timeLabel = formatMessageTime(msg.createdAt);

                return (
                  <div
                    key={normalizeId(msg._id || msg.id) || `msg-${index}`}
                    className={`flex flex-col ${
                      isMine ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-2xs ${
                        isMine
                          ? "bg-stone-900 text-white rounded-br-md"
                          : "bg-white border border-stone-200/90 text-stone-900 rounded-bl-md"
                      }`}
                    >
                      <p className="whitespace-pre-line break-words">{msg.text}</p>
                    </div>
                    {timeLabel && (
                      <span className="text-[10px] font-mono text-stone-400 mt-1 px-1">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {showScrollDown && (
            <button
              type="button"
              onClick={() => scrollToBottom("smooth")}
              className="absolute bottom-20 right-5 z-10 inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 px-3 py-1.5 text-[11px] font-semibold shadow-md transition cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5 text-orange-600" />
              <span>Latest</span>
            </button>
          )}

          <form
            onSubmit={handleSend}
            className="p-3 bg-white border-t border-stone-200/80 flex items-end gap-2"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              disabled={!activeRecipient || sending}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={
                activeRecipient
                  ? `Message ${activeRecipient.name}... (Enter to send, Shift+Enter for new line)`
                  : "Select a recipient first..."
              }
              className="flex-1 max-h-28 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2.5 text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-orange-500 focus:bg-white transition resize-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!activeRecipient || !draft.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-orange-600 hover:bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}