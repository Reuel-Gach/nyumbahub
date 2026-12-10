"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  getTourMessages,
  sendTourMessage,
  markTourMessagesAsRead,
} from "../lib/actions/messages";

interface Message {
  id: string;
  content: string;
  createdAt: Date | string;
  senderId: string;
  senderName: string | null;
}

interface TourChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  tourId: string;
  propertyTitle: string;
  tourDate: Date | string;
  status: string;
  currentUserId: string;
  counterpartyName?: string | null;
  counterpartyPhone?: string | null;
  initialNote?: string | null;
  onMessagesRead?: () => void;
}

const QUICK_REPLIES = [
  "Tour time works for me.",
  "Can we adjust the time by 1 hour?",
  "Please share directions to the gate.",
];

export default function TourChatModal({
  isOpen,
  onClose,
  tourId,
  propertyTitle,
  tourDate,
  status,
  currentUserId,
  counterpartyName,
  counterpartyPhone,
  initialNote,
  onMessagesRead,
}: TourChatModalProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef<number>(0);
  const lastMarkedIncomingCountRef = useRef<number>(0);

  // Keep latest callbacks in refs so inline arrow props never re-trigger effects
  const onCloseRef = useRef(onClose);
  const onMessagesReadRef = useRef(onMessagesRead);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onMessagesReadRef.current = onMessagesRead;
  }, [onMessagesRead]);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  const syncThread = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setIsLoading(true);
      try {
        const data = (await getTourMessages(tourId)) as Message[];
        setMessages((prev) => {
          const pendingOptimistic = prev.filter((m) =>
            m.id.startsWith("temp-")
          );
          return [...data, ...pendingOptimistic];
        });

        const incomingCount = data.filter(
          (m) => m.senderId !== currentUserId
        ).length;

        if (
          incomingCount > 0 &&
          (showSpinner || incomingCount > lastMarkedIncomingCountRef.current)
        ) {
          lastMarkedIncomingCountRef.current = incomingCount;
          await markTourMessagesAsRead(tourId);
          onMessagesReadRef.current?.();
        }
      } catch (err) {
        console.error("Failed to sync messages", err);
      } finally {
        if (showSpinner) setIsLoading(false);
      }
    },
    [tourId, currentUserId]
  );

  // Initial load + 4s live polling while modal is open
  useEffect(() => {
    if (!isOpen) return;

    prevCountRef.current = 0;
    lastMarkedIncomingCountRef.current = 0;
    syncThread(true);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      syncThread(false);
    }, 4000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearInterval(interval);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, syncThread]);

  // Auto-scroll when new messages arrive
  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      scrollToBottom(prevCountRef.current === 0 ? "auto" : "smooth");
    }
    prevCountRef.current = messages.length;
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const contentToSend = newMessage.trim();
    if (!contentToSend || isSending) return;

    setIsSending(true);
    setSendError("");

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: Message = {
      id: tempId,
      content: contentToSend,
      createdAt: new Date(),
      senderId: currentUserId,
      senderName: "You",
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setNewMessage("");

    try {
      const saved = await sendTourMessage(tourId, contentToSend);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? saved : m))
      );
    } catch (error) {
      console.error("Failed to send message", error);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setNewMessage(contentToSend);
      setSendError("Could not send message. Check connection and try again.");
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  const formattedDate = new Date(tourDate).toLocaleDateString("en-KE", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const statusBadgeStyle =
    status === "approved"
      ? "bg-emerald-100 text-emerald-800"
      : status === "declined"
      ? "bg-rose-100 text-rose-800"
      : status === "completed"
      ? "bg-slate-200 text-slate-700"
      : "bg-amber-100 text-amber-800";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-lg flex flex-col h-[88dvh] sm:h-[580px] overflow-hidden border border-slate-200"
      >
        {/* Header */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-slate-900 text-sm sm:text-base truncate">
                {counterpartyName || propertyTitle}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 ${statusBadgeStyle}`}
              >
                {status}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 truncate">
              {counterpartyName ? `${propertyTitle} • ` : ""}📅 {formattedDate}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {counterpartyPhone && (
              <a
                href={`tel:${counterpartyPhone}`}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors"
                title={`Call ${counterpartyPhone}`}
              >
                📞 Call
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="text-slate-500 hover:text-slate-800 hover:bg-slate-200 p-1.5 rounded-full transition-colors"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Pinned Initial Tour Note */}
        {initialNote && initialNote.trim() && (
          <div className="bg-blue-50/70 border-b border-blue-100 px-4 py-2 text-xs text-blue-900 shrink-0">
            <span className="font-bold uppercase text-[10px] tracking-wider text-blue-700 mr-1.5">
              Booking Note:
            </span>
            <span className="italic">&ldquo;{initialNote.trim()}&rdquo;</span>
          </div>
        )}

        {/* Chat Body */}
        <div className="flex-grow overflow-y-auto p-4 bg-slate-50/50">
          {isLoading ? (
            <div className="flex justify-center items-center h-full">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-600" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4">
              <span className="text-3xl mb-2">💬</span>
              <p className="text-slate-700 text-sm font-bold">
                No messages yet
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Send a message below or tap a quick reply to confirm viewing
                details.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg) => {
                const isMine = msg.senderId === currentUserId;
                const isTemp = msg.id.startsWith("temp-");
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMine ? "items-end" : "items-start"
                    }`}
                  >
                    <div className="flex items-baseline gap-1.5 mb-0.5 px-1">
                      <span className="text-[11px] font-bold text-slate-500">
                        {isMine ? "You" : msg.senderName || "Participant"}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {isTemp
                          ? "Sending..."
                          : new Date(msg.createdAt).toLocaleTimeString(
                              "en-KE",
                              { hour: "2-digit", minute: "2-digit" }
                            )}
                      </span>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-2xl max-w-[85%] sm:max-w-[78%] text-xs sm:text-sm leading-relaxed shadow-2xs ${
                        isMine
                          ? "bg-blue-600 text-white rounded-tr-xs"
                          : "bg-white border border-slate-200 text-slate-800 rounded-tl-xs"
                      } ${isTemp ? "opacity-75" : ""}`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Quick-Reply Chips + Input Footer */}
        <div className="bg-white border-t border-slate-200 p-3 space-y-2 shrink-0">
          {sendError && (
            <p className="text-[11px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
              {sendError}
            </p>
          )}

          {/* Horizontal Quick-Reply Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setNewMessage(chip)}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] font-semibold text-slate-600 whitespace-nowrap transition-colors shrink-0"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Write a message..."
              className="flex-grow bg-slate-100 border border-transparent focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl px-3.5 py-2 text-xs sm:text-sm outline-none transition-all"
              disabled={isSending}
            />
            <button
              type="submit"
              disabled={!newMessage.trim() || isSending}
              aria-label="Send message"
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl px-4 py-2 flex items-center justify-center transition-colors shadow-2xs shrink-0"
            >
              <svg
                className="w-4 h-4 translate-x-px"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}