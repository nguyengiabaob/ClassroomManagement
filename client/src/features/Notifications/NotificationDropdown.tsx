import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ClipboardCheck,
  FolderOpen,
  Loader2,
  Package,
  Settings,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import { useNotifications } from "./NotificationContext";
import {
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_CHANGE_EVENT,
  type AppNotification,
  type NotificationCategory,
} from "./notificationService";
import {
  formatNotificationRelativeTime,
  isValidNotificationLink,
  mapServerNotificationCategory,
  type NotificationConnectionStatus,
  type ServerNotificationItem,
} from "./notificationStreamHelpers";

/**
 * Shared 32x32 category badge icon used by both the header dropdown and full Notifications page.
 */
export function NotificationCategoryBadge({
  category,
}: {
  category: NotificationCategory;
}) {
  const meta = NOTIFICATION_CATEGORY_META[category];

  const renderIcon = () => {
    switch (category) {
      case "task":
        return <ClipboardCheck size={15} strokeWidth={1.85} aria-hidden="true" />;
      case "material":
        return <Package size={15} strokeWidth={1.85} aria-hidden="true" />;
      case "file":
        return <FolderOpen size={15} strokeWidth={1.85} aria-hidden="true" />;
      default:
        return <Settings size={15} strokeWidth={1.85} aria-hidden="true" />;
    }
  };

  return (
    <span
      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
      style={{
        backgroundColor: meta.iconBg,
        borderColor: meta.iconBorder,
        color: meta.iconInk,
      }}
    >
      {renderIcon()}
    </span>
  );
}

/**
 * Subtle connection status pill indicating live SSE, 30s polling fallback, connecting, or offline.
 */
export function NotificationStatusPill({
  status,
}: {
  status: NotificationConnectionStatus;
}) {
  const { t } = useLanguage();

  const meta =
    status === "live"
      ? {
          label: t("Trực tuyến"),
          dotClass: "bg-[#1f8a52]",
          pillClass: "border-[#d3e8dc] bg-[#eef7f2] text-[#1f6a45]",
        }
      : status === "polling"
        ? {
            label: t("Đồng bộ 30s"),
            dotClass: "bg-[#c08a24]",
            pillClass: "border-[#ecd8ad] bg-[#fdf6e7] text-[#855f1b]",
          }
        : status === "offline"
          ? {
              label: t("Ngoại tuyến"),
              dotClass: "bg-[#c4242a]",
              pillClass: "border-[#f0d5d5] bg-[#faf2f2] text-[#831c1e]",
            }
          : {
              label: t("Đang kết nối"),
              dotClass: "bg-[#8c8982]",
              pillClass: "border-[#e6e4de] bg-[#f5f3ee] text-[#5f6368]",
            };

  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[10.5px] font-medium ${meta.pillClass}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

interface NotificationDropdownProps {
  notificationCount?: number;
  onNavigate?: (url: string) => void;
  onViewAll?: () => void;
}

/**
 * Header Bell button with an anchored dropdown listing live server notifications
 * alongside local operational alerts and 1-click read actions.
 */
export function NotificationDropdown({
  notificationCount,
  onNavigate,
  onViewAll,
}: NotificationDropdownProps) {
  const { t, language } = useLanguage();
  const ctx = useNotifications();
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [fallbackLocalItems, setFallbackLocalItems] = useState<
    AppNotification[]
  >(() => (ctx ? [] : loadNotifications()));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (ctx) return;
    const sync = () => setFallbackLocalItems(loadNotifications());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [ctx]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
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

  const localItems = ctx ? ctx.localNotifications : fallbackLocalItems;
  const serverItems = useMemo(
    () => (ctx ? ctx.serverNotifications : []),
    [ctx],
  );
  const connectionStatus = ctx?.connectionStatus ?? "live";
  const isLoadingServer = ctx?.isLoading ?? false;

  const unreadCount = useMemo(() => {
    if (ctx) {
      return ctx.totalUnreadCount;
    }
    const localUnread = localItems.filter((item) => !item.read).length;
    return typeof notificationCount === "number"
      ? notificationCount
      : localUnread;
  }, [ctx, localItems, notificationCount]);

  const totalItemsCount = serverItems.length + localItems.length;

  const visibleServerItems = useMemo(() => {
    const list =
      filterMode === "unread"
        ? serverItems.filter((item) => !item.isRead)
        : serverItems;
    return list.slice(0, 12);
  }, [serverItems, filterMode]);

  const visibleLocalItems = useMemo(() => {
    if (filterMode === "unread") {
      return localItems.filter((item) => !item.read);
    }
    return localItems;
  }, [localItems, filterMode]);

  const handleServerItemClick = (item: ServerNotificationItem) => {
    if (!item.isRead && ctx) {
      void ctx.markServerRead(item.id);
    }
    setOpen(false);
    if (isValidNotificationLink(item.linkUrl)) {
      if (onNavigate) {
        onNavigate(item.linkUrl);
      } else {
        onViewAll?.();
      }
    } else if (onViewAll) {
      onViewAll();
    } else {
      onNavigate?.("/notifications");
    }
  };

  const handleMarkServerItemRead = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: ServerNotificationItem,
  ) => {
    event.stopPropagation();
    if (!item.isRead && ctx) {
      void ctx.markServerRead(item.id);
    }
  };

  const handleLocalItemClick = (item: AppNotification) => {
    if (!item.read) {
      if (ctx) {
        ctx.markLocalRead(item.id, true);
      } else {
        setFallbackLocalItems(markNotificationRead(item.id, true));
      }
    }
    setOpen(false);
    if (onNavigate) {
      onNavigate(item.targetUrl);
    } else {
      onViewAll?.();
    }
  };

  const handleToggleLocalItemRead = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: AppNotification,
  ) => {
    event.stopPropagation();
    if (ctx) {
      ctx.markLocalRead(item.id, !item.read);
    } else {
      setFallbackLocalItems(markNotificationRead(item.id, !item.read));
    }
  };

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return;
    if (ctx) {
      void ctx.markAllCombinedRead();
    } else {
      setFallbackLocalItems(markAllNotificationsRead(localItems));
    }
  };

  const handleOpenAllPage = () => {
    setOpen(false);
    if (onViewAll) {
      onViewAll();
    } else {
      onNavigate?.("/notifications");
    }
  };

  const isEmpty =
    visibleServerItems.length === 0 &&
    visibleLocalItems.length === 0 &&
    !isLoadingServer;

  return (
    <div className="relative" ref={containerRef}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={
          unreadCount > 0
            ? `${unreadCount} ${t("thông báo mới")}`
            : t("Thông báo")
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative size-9 rounded-full text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] ${
          open ? "bg-[#f6ebd5] text-[#6d4d13]" : ""
        }`}
      >
        <Bell className="size-5" strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#fcf9f2] bg-[#c4242a] px-1 text-[10px] leading-none font-semibold text-white tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          data-ui
          role="dialog"
          aria-label={t("Danh sách thông báo")}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(420px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[#e6e4de] bg-white text-left shadow-[0_14px_34px_-10px_rgba(26,20,9,0.16),0_2px_8px_-2px_rgba(26,20,9,0.06)]" /* taste-skill-ignore */
        >
          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#f0efeb] px-4 py-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-[14px] font-semibold text-[#111111]">
                {t("Thông báo")}
              </span>
              {ctx && <NotificationStatusPill status={connectionStatus} />}
              {unreadCount > 0 ? (
                <span className="inline-flex h-5 items-center rounded-full bg-[#f6ebd5] px-2 text-[11px] font-semibold text-[#6d4d13] tabular-nums">
                  {unreadCount} {t("mới")}
                </span>
              ) : (
                <span className="text-[11.5px] text-[#6b6b6b]">
                  {t("Đã đọc hết")}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={handleMarkAllRead}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#6d4d13] transition-colors hover:bg-[#f6ebd5] disabled:cursor-not-allowed disabled:text-[#a0a0a0] disabled:hover:bg-transparent"
            >
              <CheckCheck size={13.5} aria-hidden="true" />
              <span>{t("Đọc tất cả")}</span>
            </button>
          </div>

          {/* Filter Strip */}
          <div className="flex items-center gap-1 border-b border-[#f0efeb] bg-[#fcfcfb] px-3 py-1.5">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                filterMode === "all"
                  ? "border-[#e6e4de] bg-white text-[#111111]"
                  : "border-transparent text-[#6b6b6b] hover:text-[#111111]"
              }`}
            >
              <span>{t("Tất cả")}</span>
              <span className="text-[11px] text-[#6b6b6b] tabular-nums">
                {totalItemsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("unread")}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                filterMode === "unread"
                  ? "border-[#e6e4de] bg-white text-[#111111]"
                  : "border-transparent text-[#6b6b6b] hover:text-[#111111]"
              }`}
            >
              <span>{t("Chưa đọc")}</span>
              <span className="text-[11px] text-[#6b6b6b] tabular-nums">
                {unreadCount}
              </span>
            </button>
          </div>

          {/* Items List */}
          {isEmpty ? (
            <div className="flex flex-col items-center justify-center px-5 py-9 text-center">
              <span className="mb-2 inline-flex size-9 items-center justify-center rounded-full border border-[#e6e4de] bg-[#faf8f4] text-[#6d4d13]">
                <BellOff size={16} aria-hidden="true" />
              </span>
              <p className="text-[13px] font-medium text-[#111111]">
                {filterMode === "unread"
                  ? t("Không có thông báo chưa đọc")
                  : t("Chưa có thông báo mới")}
              </p>
              <p className="mt-0.5 text-[12px] text-[#6b6b6b]">
                {t("Mọi cập nhật công việc, vật tư và bản vẽ đã được xem.")}
              </p>
            </div>
          ) : (
            <div className="max-h-[380px] overflow-y-auto">
              {/* Live Server Notifications Section */}
              {(visibleServerItems.length > 0 || isLoadingServer) && (
                <div>
                  <div className="flex items-center justify-between border-b border-[#f0efeb] bg-[#fcfcfb] px-3.5 py-1.5 text-[11px] font-medium text-[#5f6368]">
                    <span>{t("Thông báo trực tuyến")}</span>
                    <span className="tabular-nums">
                      {visibleServerItems.length}
                    </span>
                  </div>

                  {isLoadingServer && visibleServerItems.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 px-4 py-5 text-[12px] text-[#6b6b6b]">
                      <Loader2
                        size={14}
                        className="animate-spin text-[#855f1b]"
                        aria-hidden="true"
                      />
                      <span>{t("Đang đồng bộ thông báo...")}</span>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#f0efeb]">
                      {visibleServerItems.map((item) => {
                        const category = mapServerNotificationCategory(item);
                        const relTime = formatNotificationRelativeTime(
                          item.createdAt,
                          language,
                        );
                        return (
                          <li key={`server-${item.id}`}>
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => handleServerItemClick(item)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  handleServerItemClick(item);
                                }
                              }}
                              className={`group flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[#f8f7f4] ${
                                item.isRead ? "bg-white" : "bg-[#fffdf8]"
                              }`}
                            >
                              <span
                                className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: item.isRead
                                    ? "transparent"
                                    : "#b88d3e",
                                }}
                                aria-hidden="true"
                              />

                              <NotificationCategoryBadge category={category} />

                              <div className="min-w-0 flex-1">
                                <p
                                  className={`line-clamp-2 text-[12.5px] leading-snug group-hover:text-[#6d4d13] ${
                                    item.isRead
                                      ? "font-medium text-[#5f6368]"
                                      : "font-semibold text-[#111111]"
                                  }`}
                                >
                                  {item.title}
                                </p>

                                {item.body && (
                                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#5f6368]">
                                    {item.body}
                                  </p>
                                )}

                                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#737373] tabular-nums">
                                  <span>
                                    {t(NOTIFICATION_CATEGORY_META[category].label)}
                                  </span>
                                  {relTime && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{relTime}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {!item.isRead && (
                                <button
                                  type="button"
                                  onClick={(event) =>
                                    handleMarkServerItemRead(event, item)
                                  }
                                  title={t("Đánh dấu đã đọc")}
                                  aria-label={`${t("Đánh dấu đã đọc")}: ${item.title}`}
                                  className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-[#ede9df] hover:text-[#111111]"
                                >
                                  <Check size={13} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* Existing Local Operational Alerts Section */}
              {visibleLocalItems.length > 0 && (
                <div>
                  <div
                    className={`flex items-center justify-between border-b border-[#f0efeb] bg-[#fcfcfb] px-3.5 py-1.5 text-[11px] font-medium text-[#5f6368] ${
                      visibleServerItems.length > 0
                        ? "border-t border-[#e6e4de]"
                        : ""
                    }`}
                  >
                    <span>{t("Cảnh báo vận hành")}</span>
                    <span className="tabular-nums">
                      {visibleLocalItems.length}
                    </span>
                  </div>

                  <ul className="divide-y divide-[#f0efeb]">
                    {visibleLocalItems.map((item) => {
                      const dotColor = item.read
                        ? "transparent"
                        : item.severity === "urgent"
                          ? "#c4242a"
                          : "#b88d3e";
                      return (
                        <li key={item.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => handleLocalItemClick(item)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                handleLocalItemClick(item);
                              }
                            }}
                            className={`group flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[#f8f7f4] ${
                              item.read ? "bg-white" : "bg-[#fffdf8]"
                            }`}
                          >
                            <span
                              className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden="true"
                            />

                            <NotificationCategoryBadge
                              category={item.category}
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p
                                  className={`line-clamp-2 text-[12.5px] leading-snug group-hover:text-[#6d4d13] ${
                                    item.read
                                      ? "font-medium text-[#5f6368]"
                                      : "font-semibold text-[#111111]"
                                  }`}
                                >
                                  {item.title}
                                </p>
                              </div>

                              <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#5f6368]">
                                {item.detail}
                              </p>

                              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#737373] tabular-nums">
                                {item.projectCode && (
                                  <>
                                    <span className="font-medium text-[#6d4d13]">
                                      {item.projectCode}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span>{item.timestamp}</span>
                                {item.severity === "urgent" && !item.read && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-[#c4242a]">
                                      {t("Cần xử lý")}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(event) =>
                                handleToggleLocalItemRead(event, item)
                              }
                              title={
                                item.read
                                  ? t("Đánh dấu chưa đọc")
                                  : t("Đánh dấu đã đọc")
                              }
                              aria-label={
                                item.read
                                  ? `${t("Đánh dấu chưa đọc")}: ${item.title}`
                                  : `${t("Đánh dấu đã đọc")}: ${item.title}`
                              }
                              className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-[#ede9df] hover:text-[#111111]"
                            >
                              <Check size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Dropdown Footer */}
          <div className="flex items-center justify-between border-t border-[#f0efeb] bg-[#faf8f4] px-3.5 py-2">
            <span className="text-[11.5px] text-[#6b6b6b] tabular-nums">
              {totalItemsCount} {t("thông báo")}
            </span>
            <button
              type="button"
              onClick={handleOpenAllPage}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-[#6d4d13] transition-colors hover:bg-[#f6ebd5]"
            >
              <span>{t("Xem tất cả thông báo")}</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationDropdown;
