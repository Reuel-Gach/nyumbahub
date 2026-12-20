"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  Droplets,
  MessageSquare,
  Send,
  Smartphone,
  Trash2,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import {
  clearAllNotifications,
  clearReadNotifications,
  deleteNotification,
  getMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NotificationItem,
} from "@/lib/actions/notifications";

const PANEL_OPEN_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 32,
  mass: 0.7,
};

const FILTER_PILL_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.75,
};

function urlBase64ToUint8Array(base64String: string) {
  const clean = base64String.trim().replace(/^["']|["']$/g, "");
  const padding = "=".repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function formatRelativeTime(dateInput: Date | string) {
  const date = new Date(dateInput);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));

  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString("en-KE", {
    month: "short",
    day: "numeric",
  });
}

function getTypeMeta(type: string) {
  switch (type) {
    case "tour_request":
    case "tour_status":
      return {
        icon: Calendar,
        badgeClass: "bg-blue-50 text-blue-600 border-blue-100",
      };
    case "tour_message":
      return {
        icon: MessageSquare,
        badgeClass: "bg-indigo-50 text-indigo-600 border-indigo-100",
      };
    case "utility_bill":
      return {
        icon: Droplets,
        badgeClass: "bg-cyan-50 text-cyan-700 border-cyan-100",
      };
    case "payment_submitted":
    case "payment_verified":
      return {
        icon: Wallet,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-100",
      };
    case "maintenance_new":
    case "maintenance_status":
      return {
        icon: Wrench,
        badgeClass: "bg-amber-50 text-amber-700 border-amber-100",
      };
    default:
      return {
        icon: Bell,
        badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
      };
  }
}

export default function NotificationBell() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);
  const [originRightPx, setOriginRightPx] = useState(20);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [isLoading, setIsLoading] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDenied, setPushDenied] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const measureOrigin = useCallback(() => {
    const button = triggerRef.current;
    const container = containerRef.current;
    if (!button || !container || typeof window === "undefined") return;

    const btnRect = button.getBoundingClientRect();
    const btnCenterX = btnRect.left + btnRect.width / 2;

    if (window.innerWidth < 640) {
      // Panel is fixed inset-x-3 -> right edge sits 12px from viewport right
      const fromRight = Math.round(window.innerWidth - 12 - btnCenterX);
      setOriginRightPx(
        Math.max(16, Math.min(Math.max(16, window.innerWidth - 40), fromRight))
      );
    } else {
      // Panel is sm:right-0 sm:w-96 (384px) inside containerRef
      const containerRect = container.getBoundingClientRect();
      const fromRight = Math.round(containerRect.right - btnCenterX);
      setOriginRightPx(Math.max(16, Math.min(368, fromRight)));
    }
  }, []);

  const handleToggle = () => {
    if (!isOpen) {
      measureOrigin();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const loadNotifications = useCallback(async () => {
    try {
      const res = await getMyNotifications(20);
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient network errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    ) {
      return;
    }

    setPushSupported(true);
    if (Notification.permission === "denied") {
      setPushDenied(true);
    }

    navigator.serviceWorker.ready
      .then(async (reg) => {
        await reg.update().catch(() => {});
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const res = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(sub.toJSON()),
          });
          setPushSubscribed(res.ok);
        }
      })
      .catch(() => {});
  }, []);

  const handleEnablePhonePush = async () => {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey || !("serviceWorker" in navigator)) return;

    setIsSubscribing(true);
    setPushFeedback(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushDenied(permission === "denied");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPushSubscribed(true);
        setPushDenied(false);
      } else {
        setPushFeedback(data?.error || "Could not save device subscription.");
      }
    } catch (err: unknown) {
      setPushFeedback(
        err instanceof Error ? err.message : "Failed to enable push alerts."
      );
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsTestingPush(true);
    setPushFeedback(null);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPushFeedback(
          `Sent to ${data.sentCount} device(s). Check your notification tray!`
        );
      } else {
        setPushFeedback(data?.error || "Test push failed.");
      }
    } catch (err: unknown) {
      setPushFeedback(
        err instanceof Error ? err.message : "Network error sending test push."
      );
    } finally {
      setIsTestingPush(false);
    }
  };

  useEffect(() => {
    loadNotifications();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadNotifications();
    }, 15000);

    const handleVisibility = () => {
      if (!document.hidden) loadNotifications();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (isOpen) {
      measureOrigin();
      loadNotifications();
    }
  }, [isOpen, loadNotifications, measureOrigin]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerOutside = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleResize = () => measureOrigin();

    document.addEventListener("pointerdown", handlePointerOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen, measureOrigin]);

  const handleNotificationClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      markNotificationAsRead(item.id).catch(() => {});
    }

    setIsOpen(false);
    if (item.link) {
      router.push(item.link);
      router.refresh();
    }
  };

  const handleDeleteOne = async (
    e: React.MouseEvent,
    item: NotificationItem
  ) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((n) => n.id !== item.id));
    if (!item.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    await deleteNotification(item.id);
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllNotificationsAsRead();
  };

  const handleClearRead = async () => {
    setItems((prev) => prev.filter((n) => !n.isRead));
    await clearReadNotifications();
  };

  const handleClearAll = async () => {
    if (items.length === 0) return;
    setItems([]);
    setUnreadCount(0);
    await clearAllNotifications();
  };

  const readCount = items.filter((n) => n.isRead).length;
  const visibleItems =
    filter === "unread" ? items.filter((n) => !n.isRead) : items;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        aria-expanded={isOpen}
        aria-controls="notifications-popover"
        className={`relative p-2 rounded-lg transition-colors ${
          isOpen
            ? "bg-slate-100 text-slate-900"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key="unread-badge"
              initial={prefersReducedMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.1 }
                  : { type: "spring", stiffness: 560, damping: 24 }
              }
              className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-2xs"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="notifications-panel"
            id="notifications-popover"
            role="dialog"
            aria-label="Notifications"
            style={{ transformOrigin: `calc(100% - ${originRightPx}px) 0px` }}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.92, y: -8 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : {
                    opacity: 0,
                    scale: 0.95,
                    y: -6,
                    transition: { duration: 0.13, ease: "easeIn" },
                  }
            }
            transition={
              prefersReducedMotion ? { duration: 0.12 } : PANEL_OPEN_SPRING
            }
            className="fixed inset-x-3 top-15 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50"
          >
            {/* Header */}
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Notifications
                  </h3>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700">
                      {unreadCount} new
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark read</span>
                    </button>
                  )}

                  {readCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearRead}
                      className="text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear read</span>
                    </button>
                  ) : (
                    items.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear all</span>
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      triggerRef.current?.focus();
                    }}
                    aria-label="Close notifications"
                    className="text-slate-400 hover:text-slate-700 p-1 rounded-full sm:hidden"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Filter Pills */}
              {items.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <LayoutGroup id="notification-filter-tabs">
                    <div
                      role="tablist"
                      aria-label="Filter notifications"
                      className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={filter === "all"}
                        onClick={() => setFilter("all")}
                        className={`relative px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          filter === "all"
                            ? "text-slate-900"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {filter === "all" && (
                          <motion.span
                            aria-hidden="true"
                            layoutId="notification-filter-pill"
                            transition={FILTER_PILL_SPRING}
                            style={{ borderRadius: 6 }}
                            className="absolute inset-0 bg-white shadow-2xs"
                          />
                        )}
                        <span className="relative z-10">
                          All ({items.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={filter === "unread"}
                        onClick={() => setFilter("unread")}
                        className={`relative px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          filter === "unread"
                            ? "text-slate-900"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {filter === "unread" && (
                          <motion.span
                            aria-hidden="true"
                            layoutId="notification-filter-pill"
                            transition={FILTER_PILL_SPRING}
                            style={{ borderRadius: 6 }}
                            className="absolute inset-0 bg-white shadow-2xs"
                          />
                        )}
                        <span className="relative z-10">
                          Unread ({unreadCount})
                        </span>
                      </button>
                    </div>
                  </LayoutGroup>

                  {readCount > 0 && items.length > readCount && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-[11px] font-semibold text-slate-400 hover:text-rose-600"
                    >
                      Clear all
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Phone Push Notification Opt-In & Self-Test Bar */}
            {pushSupported && (
              <div className="bg-blue-50/80 border-b border-blue-100 px-4 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  {pushSubscribed ? (
                    <>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                        <BellRing className="w-3.5 h-3.5 shrink-0" />
                        <span>Device alerts active</span>
                      </div>
                      <button
                        type="button"
                        disabled={isTestingPush}
                        onClick={handleSendTestPush}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <Send className="w-3 h-3" />
                        <span>{isTestingPush ? "Sending..." : "Test Alert"}</span>
                      </button>
                    </>
                  ) : pushDenied ? (
                    <p className="text-[11px] font-medium text-amber-800">
                      Notifications blocked in browser settings. Allow
                      notifications for this site to receive alerts.
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-900 min-w-0">
                        <Smartphone className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">
                          Get alerts on your phone screen
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isSubscribing}
                        onClick={handleEnablePhonePush}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-[11px] font-bold shrink-0 transition-colors"
                      >
                        {isSubscribing ? "Enabling..." : "Enable"}
                      </button>
                    </>
                  )}
                </div>

                {pushFeedback && (
                  <p className="text-[11px] font-semibold text-slate-700 bg-white/80 px-2.5 py-1 rounded-md border border-slate-200">
                    {pushFeedback}
                  </p>
                )}
              </div>
            )}

            {/* Notification Feed */}
            <div className="max-h-[64dvh] sm:max-h-[380px] overflow-y-auto divide-y divide-slate-100">
              {isLoading ? (
                <div className="py-10 flex justify-center">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <Bell className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700">
                    {filter === "unread"
                      ? "No unread notifications"
                      : "You're all caught up"}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {filter === "unread"
                      ? "Switch to All to review recent alerts."
                      : "Updates on tours, rent payments, utility bills, and repairs appear here."}
                  </p>
                </div>
              ) : (
                visibleItems.map((item) => {
                  const { icon: Icon, badgeClass } = getTypeMeta(item.type);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleNotificationClick(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleNotificationClick(item);
                        }
                      }}
                      className={`group w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                        !item.isRead ? "bg-blue-50/40" : "bg-white"
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${badgeClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-grow">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs sm:text-sm leading-snug ${
                              !item.isRead
                                ? "font-extrabold text-slate-900"
                                : "font-semibold text-slate-700"
                            }`}
                          >
                            {item.title}
                          </p>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!item.isRead && (
                              <span className="w-2 h-2 rounded-full bg-blue-600" />
                            )}
                            <button
                              type="button"
                              onClick={(e) => handleDeleteOne(e, item)}
                              aria-label="Delete notification"
                              title="Delete"
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>

                        <span className="text-[10px] font-semibold text-slate-400 mt-1 block">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}