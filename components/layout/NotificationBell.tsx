"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  FileCheck2,
  Info,
  Landmark,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from "lucide-react";
import {
  clearReadNotificationsAction,
  deleteNotificationAction,
  fetchNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notification.actions";
import { cn } from "@/lib/utils";
import type {
  NotificationCategory,
  NotificationSeverity,
  SerializedNotificationRow,
} from "@/types";

interface NotificationBellProps {
  initialItems: SerializedNotificationRow[];
  initialUnreadCount: number;
  canViewAuditLogs: boolean;
}

type NotificationTab = "all" | "unread";

const DHAKA_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const DHAKA_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  day: "2-digit",
  month: "short",
});

const DHAKA_DAY_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function formatRelativeDhakaTime(isoDate: string, nowMs: number | null): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  if (nowMs === null) {
    return DHAKA_DATE_FORMATTER.format(date);
  }

  const diffSeconds = Math.max(0, Math.floor((nowMs - date.getTime()) / 1000));
  if (diffSeconds < 45) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const nowDate = new Date(nowMs);
  const sameDhakaDay =
    DHAKA_DAY_KEY_FORMATTER.format(date) ===
    DHAKA_DAY_KEY_FORMATTER.format(nowDate);
  if (sameDhakaDay) {
    return `Today, ${DHAKA_TIME_FORMATTER.format(date)}`;
  }

  const yesterday = new Date(nowMs - 24 * 60 * 60 * 1000);
  const isYesterday =
    DHAKA_DAY_KEY_FORMATTER.format(date) ===
    DHAKA_DAY_KEY_FORMATTER.format(yesterday);
  if (isYesterday) {
    return `Yesterday, ${DHAKA_TIME_FORMATTER.format(date)}`;
  }

  return `${DHAKA_DATE_FORMATTER.format(date)}, ${DHAKA_TIME_FORMATTER.format(date)}`;
}

function isSafeInternalRoute(url: string | null): url is string {
  return Boolean(url && url.startsWith("/") && !url.startsWith("//"));
}

function getNotificationVisual(
  category: NotificationCategory,
  severity: NotificationSeverity
): {
  icon: typeof Bell;
  tileClass: string;
  badgeClass: string;
} {
  if (severity === "CRITICAL") {
    return {
      icon: category === "SECURITY" ? ShieldAlert : AlertTriangle,
      tileClass: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200/80",
    };
  }
  if (severity === "WARNING") {
    return {
      icon: category === "TREASURY" ? Landmark : AlertCircle,
      tileClass: "bg-amber-50 text-amber-600 ring-1 ring-amber-200/80",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
    };
  }
  if (severity === "SUCCESS") {
    return {
      icon: CheckCircle2,
      tileClass: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    };
  }

  switch (category) {
    case "TREASURY":
      return {
        icon: Landmark,
        tileClass: "bg-[#1668E8]/10 text-[#0B46B8] ring-1 ring-[#1668E8]/20",
        badgeClass: "bg-blue-50 text-[#0B46B8] border-blue-200/80",
      };
    case "APPROVAL":
      return {
        icon: FileCheck2,
        tileClass: "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
      };
    case "SECURITY":
      return {
        icon: ShieldCheck,
        tileClass: "bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200/80",
        badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200/80",
      };
    case "ADMIN":
      return {
        icon: UserCog,
        tileClass: "bg-slate-100 text-slate-700 ring-1 ring-slate-200/90",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200/90",
      };
    default:
      return {
        icon: Info,
        tileClass: "bg-blue-50 text-[#0B46B8] ring-1 ring-blue-200/80",
        badgeClass: "bg-blue-50 text-[#0B46B8] border-blue-200/80",
      };
  }
}

export function NotificationBell({
  initialItems,
  initialUnreadCount,
  canViewAuditLogs,
}: NotificationBellProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const lastSyncRef = useRef<number>(0);

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>("all");
  const [items, setItems] = useState<SerializedNotificationRow[]>(initialItems);
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const refreshNotifications = useCallback(
    async (tab: NotificationTab = activeTab, force = false) => {
      const now = Date.now();
      if (!force && now - lastSyncRef.current < 8000) return;
      lastSyncRef.current = now;

      setIsRefreshing(true);
      try {
        const res = await fetchNotificationsAction(tab);
        if (res.success && res.data) {
          setItems(res.data.items);
          setUnreadCount(res.data.unreadCount);
          setFeedbackError(null);
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [activeTab]
  );

  // Client-only relative clock hydration (zero SSR mismatch)
  useEffect(() => {
    setNowMs(Date.now());
    const tick = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, []);

  // Lightweight 30s background polling strictly while tab is visible + refresh on focus
  useEffect(() => {
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshNotifications(activeTab, false);
      }
    }, 30000);

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshNotifications(activeTab, false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshNotifications(activeTab, false);
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeTab, refreshNotifications]);

  // Outside click & Escape dismiss
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleToggleOpen = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setNowMs(Date.now());
      void refreshNotifications(activeTab, true);
    }
  };

  const handleTabChange = (nextTab: NotificationTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    void refreshNotifications(nextTab, true);
  };

  const displayedItems = useMemo(() => {
    if (activeTab === "unread") {
      return items.filter((item) => !item.isRead);
    }
    return items;
  }, [activeTab, items]);

  const hasReadItems = useMemo(
    () => items.some((item) => item.isRead),
    [items]
  );

  const handleMarkSingleRead = async (item: SerializedNotificationRow) => {
    if (item.isRead) return;

    const previousItems = items;
    const previousUnread = unreadCount;
    const nowIso = new Date().toISOString();

    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, isRead: true, readAt: nowIso } : row
      )
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    const res = await markNotificationReadAction(item.id);
    if (!res.success) {
      setItems(previousItems);
      setUnreadCount(previousUnread);
      setFeedbackError(res.error ?? "Could not mark notification as read.");
      return;
    }

    if (res.data) {
      setUnreadCount(res.data.unreadCount);
    }
    setFeedbackError(null);
  };

  const handleNotificationClick = async (item: SerializedNotificationRow) => {
    const destination = isSafeInternalRoute(item.actionUrl)
      ? item.actionUrl
      : null;

    if (!item.isRead) {
      void handleMarkSingleRead(item);
    }

    if (destination) {
      setOpen(false);
      router.push(destination);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || isMutating) return;

    const previousItems = items;
    const previousUnread = unreadCount;
    const nowIso = new Date().toISOString();

    setIsMutating(true);
    setItems((prev) =>
      prev.map((row) =>
        row.isRead ? row : { ...row, isRead: true, readAt: nowIso }
      )
    );
    setUnreadCount(0);

    try {
      const res = await markAllNotificationsReadAction();
      if (!res.success) {
        setItems(previousItems);
        setUnreadCount(previousUnread);
        setFeedbackError(res.error ?? "Failed to mark all notifications read.");
      } else {
        setFeedbackError(null);
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleDismissNotification = async (item: SerializedNotificationRow) => {
    const previousItems = items;
    const previousUnread = unreadCount;

    setItems((prev) => prev.filter((row) => row.id !== item.id));
    if (!item.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    const res = await deleteNotificationAction(item.id);
    if (!res.success) {
      setItems(previousItems);
      setUnreadCount(previousUnread);
      setFeedbackError(res.error ?? "Failed to dismiss notification.");
      return;
    }

    if (res.data) {
      setUnreadCount(res.data.unreadCount);
    }
    setFeedbackError(null);
  };

  const handleClearRead = async () => {
    if (!hasReadItems || isMutating) return;

    const previousItems = items;
    setIsMutating(true);
    setItems((prev) => prev.filter((row) => !row.isRead));

    try {
      const res = await clearReadNotificationsAction();
      if (!res.success) {
        setItems(previousItems);
        setFeedbackError(res.error ?? "Failed to clear read notifications.");
      } else {
        setFeedbackError(null);
      }
    } finally {
      setIsMutating(false);
    }
  };

  const badgeLabel = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
        className={cn(
          "relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1668E8]/30 cursor-pointer",
          open
            ? "border-[#1668E8]/50 bg-blue-50 text-[#0B46B8] shadow-xs"
            : "border-slate-200/80 bg-slate-100/80 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-[#0B46B8]"
        )}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="pointer-events-none absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500/55 motion-reduce:animate-none" />
            <span className="relative inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white font-tabular">
              {badgeLabel}
            </span>
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-[0_24px_64px_-16px_rgba(3,10,28,0.22),0_0_0_1px_rgba(255,255,255,0.85)_inset] backdrop-blur-2xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[410px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 px-4 py-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-heading text-[15px] font-bold tracking-tight text-slate-950">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#1668E8]/10 px-2 py-0.5 text-[11px] font-bold text-[#0B46B8] font-tabular">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={unreadCount === 0 || isMutating}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#0B46B8] transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
              <button
                type="button"
                onClick={() => void refreshNotifications(activeTab, true)}
                disabled={isRefreshing}
                aria-label="Refresh notifications"
                title="Refresh notifications"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
                />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-2">
            <button
              type="button"
              onClick={() => handleTabChange("all")}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                activeTab === "all"
                  ? "bg-white text-[#0B46B8] shadow-xs ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("unread")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer",
                activeTab === "unread"
                  ? "bg-white text-[#0B46B8] shadow-xs ring-1 ring-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <span>Unread</span>
              <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 font-tabular">
                {unreadCount}
              </span>
            </button>
          </div>

          {feedbackError && (
            <div className="border-b border-rose-200/80 bg-rose-50/90 px-4 py-2 text-[11px] font-medium text-rose-700">
              {feedbackError}
            </div>
          )}

          {/* Scrollable List */}
          <div className="max-h-[380px] sm:max-h-[400px] overflow-y-auto divide-y divide-slate-100 scrollbar-slim">
            {displayedItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1668E8]/10 text-[#0B46B8] ring-1 ring-[#1668E8]/20">
                  <CheckCheck className="h-5 w-5" />
                </div>
                <p className="mt-3 font-heading text-sm font-bold text-slate-900">
                  All caught up
                </p>
                <p className="mt-1 max-w-[240px] text-xs text-slate-500">
                  {activeTab === "unread"
                    ? "You have no unread alerts in your workspace."
                    : "New treasury, approval, and security alerts will appear here."}
                </p>
              </div>
            ) : (
              displayedItems.map((item) => {
                const visual = getNotificationVisual(
                  item.category,
                  item.severity
                );
                const Icon = visual.icon;
                const clickable = isSafeInternalRoute(item.actionUrl);

                return (
                  <div
                    key={item.id}
                    onClick={() => void handleNotificationClick(item)}
                    className={cn(
                      "group relative flex items-start gap-3 px-4 py-3.5 transition-colors",
                      item.isRead
                        ? "bg-white hover:bg-slate-50/90"
                        : "bg-blue-50/45 hover:bg-blue-50/80",
                      clickable && "cursor-pointer"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                        visual.tileClass
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!item.isRead && (
                              <span
                                aria-label="Unread"
                                className="h-2 w-2 shrink-0 rounded-full bg-[#1668E8]"
                              />
                            )}
                            <p
                              className={cn(
                                "text-[13px] leading-snug text-slate-900",
                                item.isRead ? "font-medium" : "font-semibold"
                              )}
                            >
                              {item.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                          {!item.isRead && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMarkSingleRead(item);
                              }}
                              aria-label="Mark as read"
                              title="Mark as read"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-blue-100/80 hover:text-[#0B46B8] cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDismissNotification(item);
                            }}
                            aria-label="Dismiss notification"
                            title="Dismiss"
                            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-100/80 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {item.message}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            visual.badgeClass
                          )}
                        >
                          {item.category}
                        </span>
                        {item.projectCode && (
                          <span className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {item.projectCode.replace(/_/g, " ")}
                          </span>
                        )}
                        <span className="ml-auto text-[11px] text-slate-400 font-tabular whitespace-nowrap">
                          {formatRelativeDhakaTime(item.createdAt, nowMs)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/75 bg-slate-50/80 px-4 py-2.5">
            <button
              type="button"
              onClick={() => void handleClearRead()}
              disabled={!hasReadItems || isMutating}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear read</span>
            </button>

            {canViewAuditLogs ? (
              <Link
                href="/admin/audit-logs"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#0B46B8] transition-colors hover:text-[#1668E8]"
              >
                View Audit Logs →
              </Link>
            ) : (
              <span className="text-[11px] text-slate-400">
                CIS Alert Center
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
