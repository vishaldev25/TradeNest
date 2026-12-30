import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageCircle, RefreshCw, Send } from "lucide-react";

import { API, idOf, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { Empty, Heading, Loading } from "../components/common/UI.jsx";

const getOtherPartyName = (conv, myId) => {
  if (conv?.otherParty?.firstName) {
    return `${conv.otherParty.firstName} ${conv.otherParty.lastName || ""}`.trim();
  }
  const isBuyer = idOf(conv?.buyerId) === myId;
  const party = isBuyer ? conv?.sellerId : conv?.buyerId;
  if (party?.firstName) {
    return `${party.firstName} ${party.lastName || ""}`.trim();
  }
  return isBuyer ? "Seller" : "Buyer";
};

const getInitials = (name = "U") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");

export default function Chat() {
  const [params] = useSearchParams();
  const { request, profile, notify, refreshCounts } = useApp();

  const [conversations, setConversations] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeId, setActiveId] = useState(params.get("conversationId") || "");
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef(null);
  const lastCountRef = useRef(0);

  const myId = idOf(profile);
  const currentId = activeId || conversations[0]?._id || "";
  const activeConv = conversations.find((c) => c._id === currentId);

  const fetchConversations = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const res = await request(API.conversations);
        setConversations(rowsOf(res, "conversations"));
      } catch {
        // Keep existing UI intact on transient error
      } finally {
        setInitialLoading(false);
        if (showSpinner) setRefreshing(false);
      }
    },
    [request]
  );

  const fetchMessages = useCallback(
    async (convId, showSpinner = false) => {
      if (!convId) return;
      if (showSpinner) setMessagesLoading(true);
      try {
        const res = await request(API.messages(convId));
        const list = rowsOf(res, "messages");
        setMessages(list);

        const last = list[list.length - 1];
        if (last?.sequence !== undefined) {
          request(API.markRead(convId), {
            method: "POST",
            body: { throughSequence: last.sequence },
          })
            .then(() => refreshCounts?.())
            .catch(() => {});
        }
      } catch {
        // Keep existing messages intact on transient error
      } finally {
        if (showSpinner) setMessagesLoading(false);
      }
    },
    [request, refreshCounts]
  );

  useEffect(() => {
    fetchConversations(false);
  }, [fetchConversations]);

  useEffect(() => {
    if (!currentId) return;
    lastCountRef.current = 0;
    fetchMessages(currentId, true);
  }, [currentId, fetchMessages]);

  // Silent background polling every 10 seconds
  useEffect(() => {
    if (!currentId) return;
    const timer = setInterval(() => {
      fetchMessages(currentId, false);
      fetchConversations(false);
      refreshCounts?.();
    }, 10000);
    return () => clearInterval(timer);
  }, [currentId, fetchMessages, fetchConversations, refreshCounts]);

  useEffect(() => {
    if (messages.length > lastCountRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    lastCountRef.current = messages.length;
  }, [messages.length]);

  async function sendMessage(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !currentId || sending) return;

    setSending(true);
    try {
      const clientMessageId = `msg_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const res = await request(API.messages(currentId), {
        method: "POST",
        body: { text: trimmed, clientMessageId },
      });

      const saved = res?.data;
      if (saved?._id) {
        setMessages((prev) =>
          prev.some((m) => m._id === saved._id) ? prev : [...prev, saved]
        );
      }
      setText("");
      fetchConversations(false);
      refreshCounts?.();
    } catch (err) {
      notify(err.message);
    } finally {
      setSending(false);
    }
  }

  if (initialLoading) return <Loading label="Loading conversations..." />;

  return (
    <div>
      <Heading
        title="Messages"
        subtitle="Chat directly with buyers and sellers"
      >
        <button
          type="button"
          className="btn btn-small btn-outline"
          disabled={refreshing}
          onClick={() => {
            fetchConversations(true);
            fetchMessages(currentId, false);
            refreshCounts?.();
          }}
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </Heading>

      {conversations.length === 0 ? (
        <div className="empty">
          <MessageCircle size={38} />
          <p>No conversations yet. Start a chat from any product page.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] border border-gray-200 rounded-2xl overflow-hidden bg-white shadow-sm min-h-[540px]">
          {/* Conversation Sidebar */}
          <aside className="border-r border-gray-200 flex flex-col max-h-[600px] overflow-y-auto divide-y divide-gray-100">
            {conversations.map((conv) => {
              const isBuyer = idOf(conv.buyerId) === myId;
              const otherName = getOtherPartyName(conv, myId);
              const unread = Number(conv.unreadCount || 0);
              const active = conv._id === currentId;

              return (
                <button
                  key={conv._id}
                  type="button"
                  onClick={() => setActiveId(conv._id)}
                  className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors border-l-4 ${
                    active
                      ? "bg-[#edf6f3] border-[#0f5f47]"
                      : "bg-white border-transparent hover:bg-gray-50"
                  }`}
                >
                  {/* Avatar Initials */}
                  <div className="w-10 h-10 rounded-full bg-[#0f5f47]/15 text-[#0f5f47] font-bold text-sm flex items-center justify-center shrink-0">
                    {getInitials(otherName)}
                  </div>

                  {/* Conversation Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm text-gray-900 truncate">
                        {otherName}
                      </strong>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 shrink-0">
                        {isBuyer ? "Seller" : "Buyer"}
                      </span>
                    </div>

                    <p className="text-xs text-[#0f5f47] font-medium truncate mt-0.5">
                      {conv.productId?.name || "Listing"}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-gray-500 truncate">
                        {conv.lastMessage || "No messages yet"}
                      </p>
                      {unread > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0f5f47] text-white text-[11px] font-bold shrink-0">
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active Chat Panel */}
          <section className="flex flex-col h-[540px] md:h-[600px] bg-gray-50/40">
            {activeConv ? (
              <>
                {/* Header */}
                <div className="px-5 py-3.5 bg-white border-b border-gray-200 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0f5f47]/15 text-[#0f5f47] font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(getOtherPartyName(activeConv, myId))}
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm text-gray-900 block truncate">
                      {getOtherPartyName(activeConv, myId)}
                    </strong>
                    <p className="text-xs text-gray-500 truncate">
                      Listing: {activeConv.productId?.name || "Product"}
                    </p>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
                  {messagesLoading && messages.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center my-auto">
                      Loading messages...
                    </p>
                  ) : messages.length === 0 ? (
                    <div className="text-center my-auto text-gray-400 space-y-1">
                      <MessageCircle size={32} className="mx-auto opacity-50" />
                      <p className="text-sm">
                        No messages yet. Say hello to start the conversation!
                      </p>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const mine = idOf(msg.senderId) === myId;
                      return (
                        <div
                          key={msg._id}
                          className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm shadow-sm ${
                            mine
                              ? "self-end bg-[#0f5f47] text-white rounded-br-sm"
                              : "self-start bg-white text-gray-800 border border-gray-200 rounded-bl-sm"
                          }`}
                        >
                          <p className="leading-relaxed break-words">
                            {msg.text}
                          </p>
                          {msg.createdAt && (
                            <span
                              className={`block text-[10px] mt-1 ${
                                mine ? "text-emerald-100 text-right" : "text-gray-400"
                              }`}
                            >
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={sendMessage}
                  className="p-3.5 bg-white border-t border-gray-200 flex items-center gap-2.5"
                >
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    disabled={sending}
                    className="flex-1 rounded-xl border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f5f47]/30 focus:border-[#0f5f47]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    aria-label="Send message"
                    className="inline-flex items-center justify-center w-11 h-10 rounded-xl bg-[#0f5f47] text-white hover:bg-[#0c4d3a] disabled:opacity-40 transition-colors shrink-0"
                  >
                    <Send size={17} />
                  </button>
                </form>
              </>
            ) : (
              <Empty text="Select a conversation to start messaging." />
            )}
          </section>
        </div>
      )}
    </div>
  );
}