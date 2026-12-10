"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  Droplets,
  MessageSquare,
  Send,
  Smartphone,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import {
  getMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NotificationItem,
} from "@/lib/actions/notifications";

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
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDenied, setPushDenied] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await getMyNotifications(25);
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient network errors
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Re-sync existing browser push subscription to backend DB on load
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
    } catch (err: any) {
      setPushFeedback(err?.message || "Failed to enable push alerts.");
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
    } catch (err: any) {
      setPushFeedback(err?.message || "Network error sending test push.");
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
      loadNotifications();
    }
  }, [isOpen, loadNotifications]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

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

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllNotificationsAsRead();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Notifications"
        className={`relative p-2 rounded-lg transition-colors ${
          isOpen
            ? "bg-slate-100 text-slate-900"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-2xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 top-15 sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
          {/* Header */}
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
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

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="text-slate-400 hover:text-slate-700 p-1 rounded-full sm:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
                    Notifications blocked in browser settings. Allow notifications
                    for this site to receive alerts.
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
          <div className="max-h-[68dvh] sm:max-h-[400px] overflow-y-auto divide-y divide-slate-100">
            {isLoading ? (
              <div className="py-10 flex justify-center">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Bell className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700">
                  You&apos;re all caught up
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Updates on tours, rent payments, utility bills, and repairs
                  appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const { icon: Icon, badgeClass } = getTypeMeta(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-slate-50 ${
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
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                        )}
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>

                      <span className="text-[10px] font-semibold text-slate-400 mt-1 block">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}