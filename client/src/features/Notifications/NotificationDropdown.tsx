import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ClipboardCheck,
  FolderOpen,
  Package,
  Settings,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_CHANGE_EVENT,
  type AppNotification,
  type NotificationCategory,
} from "./notificationService";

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

interface NotificationDropdownProps {
  notificationCount?: number;
  onNavigate?: (url: string) => void;
  onViewAll?: () => void;
}

/**
 * Header Bell button with an anchored dropdown listing live notifications and 1-click read actions.
 */
export function NotificationDropdown({
  notificationCount,
  onNavigate,
  onViewAll,
}: NotificationDropdownProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<AppNotification[]>(() =>
    loadNotifications(),
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sync = () => setItems(loadNotifications());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    setItems(loadNotifications());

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

  const unreadCount = useMemo(() => {
    const localUnread = items.filter((item) => !item.read).length;
    return typeof notificationCount === "number"
      ? notificationCount
      : localUnread;
  }, [items, notificationCount]);

  const visibleItems = useMemo(() => {
    if (filterMode === "unread") {
      return items.filter((item) => !item.read);
    }
    return items;
  }, [items, filterMode]);

  const handleItemClick = (item: AppNotification) => {
    if (!item.read) {
      setItems(markNotificationRead(item.id, true));
    }
    setOpen(false);
    if (onNavigate) {
      onNavigate(item.targetUrl);
    } else {
      onViewAll?.();
    }
  };

  const handleToggleItemRead = (
    event: React.MouseEvent<HTMLButtonElement>,
    item: AppNotification,
  ) => {
    event.stopPropagation();
    setItems(markNotificationRead(item.id, !item.read));
  };

  const handleMarkAllRead = () => {
    if (items.every((item) => item.read)) return;
    setItems(markAllNotificationsRead(items));
  };

  const handleOpenAllPage = () => {
    setOpen(false);
    if (onViewAll) {
      onViewAll();
    } else {
      onNavigate?.("/notifications");
    }
  };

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
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          data-ui
          role="dialog"
          aria-label="Danh sách thông báo"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(400px,calc(100vw-24px))] overflow-hidden rounded-xl border border-[#e6e4de] bg-white text-left shadow-[0_14px_34px_-10px_rgba(26,20,9,0.16),0_2px_8px_-2px_rgba(26,20,9,0.06)]" /* taste-skill-ignore */
        >
          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#f0efeb] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-[#111111]">
                {t("Thông báo")}
              </span>
              {unreadCount > 0 ? (
                <span className="inline-flex h-5 items-center rounded-full bg-[#f6ebd5] px-2 text-[11px] font-semibold text-[#6d4d13] tabular-nums">
                  {unreadCount} mới
                </span>
              ) : (
                <span className="text-[11.5px] text-[#6b6b6b]">Đã đọc hết</span>
              )}
            </div>

            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#6d4d13] transition-colors hover:bg-[#f6ebd5] disabled:cursor-not-allowed disabled:text-[#a0a0a0] disabled:hover:bg-transparent"
            >
              <CheckCheck size={13.5} aria-hidden="true" />
              <span>Đọc hết</span>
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
              <span>Tất cả</span>
              <span className="text-[11px] text-[#6b6b6b] tabular-nums">
                {items.length}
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
              <span>Chưa đọc</span>
              <span className="text-[11px] text-[#6b6b6b] tabular-nums">
                {unreadCount}
              </span>
            </button>
          </div>

          {/* Items List */}
          {visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-9 text-center">
              <span className="mb-2 inline-flex size-9 items-center justify-center rounded-full border border-[#e6e4de] bg-[#faf8f4] text-[#6d4d13]">
                <BellOff size={16} aria-hidden="true" />
              </span>
              <p className="text-[13px] font-medium text-[#111111]">
                {filterMode === "unread"
                  ? "Không có thông báo chưa đọc"
                  : "Chưa có thông báo mới"}
              </p>
              <p className="mt-0.5 text-[12px] text-[#6b6b6b]">
                Mọi cập nhật công việc, vật tư và bản vẽ đã được xem.
              </p>
            </div>
          ) : (
            <ul className="max-h-[360px] divide-y divide-[#f0efeb] overflow-y-auto">
              {visibleItems.map((item) => {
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
                      onClick={() => handleItemClick(item)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          handleItemClick(item);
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

                      <NotificationCategoryBadge category={item.category} />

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
                                Cần xử lý
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(event) => handleToggleItemRead(event, item)}
                        title={
                          item.read
                            ? "Đánh dấu chưa đọc"
                            : "Đánh dấu đã đọc"
                        }
                        aria-label={
                          item.read
                            ? `Đánh dấu chưa đọc: ${item.title}`
                            : `Đánh dấu đã đọc: ${item.title}`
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
          )}

          {/* Dropdown Footer */}
          <div className="flex items-center justify-between border-t border-[#f0efeb] bg-[#faf8f4] px-3.5 py-2">
            <span className="text-[11.5px] text-[#6b6b6b] tabular-nums">
              {items.length} thông báo
            </span>
            <button
              type="button"
              onClick={handleOpenAllPage}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-[#6d4d13] transition-colors hover:bg-[#f6ebd5]"
            >
              <span>Xem tất cả thông báo</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationDropdown;
