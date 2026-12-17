import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BellOff,
  Check,
  CheckCheck,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NotificationCategoryBadge } from "./NotificationDropdown";
import {
  dismissNotification,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_CHANGE_EVENT,
  resetNotificationsFeed,
  type AppNotification,
  type NotificationGroup,
} from "./notificationService";

type FilterTab = "all" | "unread" | "task" | "material" | "other";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadNotifications(),
  );
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const sync = () => setNotifications(loadNotifications());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const counts = useMemo(() => {
    let unread = 0;
    let urgentUnread = 0;
    let task = 0;
    let material = 0;
    let other = 0;

    for (const item of notifications) {
      if (!item.read) {
        unread += 1;
        if (item.severity === "urgent") urgentUnread += 1;
      }
      if (item.category === "task") task += 1;
      else if (item.category === "material") material += 1;
      else other += 1;
    }

    return {
      all: notifications.length,
      unread,
      urgentUnread,
      task,
      material,
      other,
    };
  }, [notifications]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((item) => {
      if (activeTab === "unread" && item.read) return false;
      if (activeTab === "task" && item.category !== "task") return false;
      if (activeTab === "material" && item.category !== "material") return false;
      if (
        activeTab === "other" &&
        item.category !== "file" &&
        item.category !== "system"
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${item.title} ${item.detail} ${item.projectCode ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, activeTab, searchQuery]);

  const groupedItems = useMemo(() => {
    const groups: Array<{ group: NotificationGroup; items: AppNotification[] }> =
      [];
    for (const groupName of ["Hôm nay", "Trước đó"] as const) {
      const list = filteredItems.filter((item) => item.group === groupName);
      if (list.length > 0) {
        groups.push({ group: groupName, items: list });
      }
    }
    return groups;
  }, [filteredItems]);

  const handleOpenNotification = (item: AppNotification) => {
    if (!item.read) {
      setNotifications(markNotificationRead(item.id, true));
    }
    navigate(item.targetUrl);
  };

  const handleToggleRead = (item: AppNotification) => {
    const nextRead = !item.read;
    setNotifications(markNotificationRead(item.id, nextRead));
    toast.success(nextRead ? "Đã đánh dấu đã đọc" : "Đã đánh dấu chưa đọc");
  };

  const handleMarkAllRead = () => {
    if (counts.unread === 0) return;
    setNotifications(markAllNotificationsRead(notifications));
    toast.success("Đã đánh dấu tất cả thông báo là đã đọc");
  };

  const handleDismiss = (item: AppNotification) => {
    setNotifications(dismissNotification(item.id));
    toast.success("Đã ẩn thông báo khỏi danh sách");
  };

  const handleRestoreFeed = () => {
    setNotifications(resetNotificationsFeed());
    setActiveTab("all");
    setSearchQuery("");
    toast.success("Đã tải lại toàn bộ thông báo công trường");
  };

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: "Tất cả", count: counts.all },
    { id: "unread", label: "Chưa đọc", count: counts.unread },
    { id: "task", label: "Công việc", count: counts.task },
    { id: "material", label: "Vật tư", count: counts.material },
    { id: "other", label: "Hồ sơ & Hệ thống", count: counts.other },
  ];

  const findingText =
    counts.unread > 0
      ? `${counts.unread} thông báo chưa đọc${counts.urgentUnread > 0 ? `, trong đó ${counts.urgentUnread} mục cần xử lý ngay` : ""}.`
      : "Tất cả thông báo công trường đã được xử lý.";

  return (
    <section
      className="mx-auto w-full max-w-[1040px] space-y-5 pb-8"
      aria-labelledby="notifications-page-title"
    >
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1
            id="notifications-page-title"
            className="text-[24px] font-semibold tracking-tight text-[#111111]"
          >
            Thông báo
          </h1>
          <p className="mt-1 text-[14px] text-[#5f6368] tabular-nums">
            {findingText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={counts.unread === 0}
            onClick={handleMarkAllRead}
            className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4] disabled:opacity-50"
          >
            <CheckCheck size={15} />
            <span>Đánh dấu đã đọc hết</span>
          </Button>

          <Link
            to="/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#5f6368] transition-colors hover:bg-[#f8f7f4] hover:text-[#111111]"
            aria-label="Mở cài đặt hệ thống"
          >
            <Settings size={14} />
            <span>Cài đặt</span>
          </Link>
        </div>
      </header>

      {/* Tabs & Search Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#e6e4de] pb-0 lg:flex-row lg:items-center lg:justify-between">
        <nav
          className="flex items-center gap-1 overflow-x-auto"
          aria-label="Lọc danh sách thông báo"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 px-2.5 py-2 text-[12px] transition-colors ${
                  isActive
                    ? "font-semibold text-[#111111]"
                    : "font-medium text-[#6b6b6b] hover:text-[#111111]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1.5 text-[10.5px] font-medium tabular-nums ${
                    isActive
                      ? "bg-[#f6ebd5] text-[#6d4d13]"
                      : "bg-[#f1f1ef] text-[#5f6368]"
                  }`}
                >
                  {tab.count}
                </span>
                {isActive && (
                  <span
                    className="absolute right-2 bottom-0 left-2 h-0.5 bg-[#b88d3e]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="relative mb-2.5 w-full lg:mb-1.5 lg:w-72">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6b6b6b]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã hạng mục, vật tư..."
            className="h-8.5 w-full rounded-lg border border-[#d4d1c9] bg-white pr-7 pl-8.5 text-[13px] text-[#111111] placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#6b6b6b] hover:text-[#111111]"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Sheet */}
      {groupedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#e6e4de] bg-white px-6 py-14 text-center">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e6e4de] bg-[#faf8f4] text-[#6b6b6b]"
            aria-hidden="true"
          >
            <BellOff size={20} strokeWidth={1.75} />
          </span>
          <h2 className="mt-3 text-[15px] font-semibold text-[#111111]">
            {notifications.length === 0
              ? "Danh sách thông báo đang trống"
              : "Không có thông báo khớp bộ lọc"}
          </h2>
          <p className="mt-1 max-w-md text-[13px] text-[#6b6b6b]">
            {notifications.length === 0
              ? "Bạn đã ẩn hết các thông báo hiện tại. Bạn có thể nạp lại các cảnh báo công trường mới nhất."
              : "Thử chuyển sang tab Tất cả hoặc xóa từ khóa tìm kiếm."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {notifications.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab("all");
                  setSearchQuery("");
                }}
                className="h-8.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
              >
                Xem tất cả thông báo
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRestoreFeed}
                className="h-8.5 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
              >
                <RotateCcw size={13.5} />
                <span>Tải lại thông báo</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e6e4de] bg-white">
          {groupedItems.map((groupBlock, groupIdx) => (
            <div key={groupBlock.group}>
              <div
                className={`flex items-center justify-between bg-[#fcfcfb] px-5 py-2.5 text-[12px] font-medium text-[#5f6368] ${
                  groupIdx > 0 ? "border-t border-[#e6e4de]" : ""
                } border-b border-[#f0efeb]`}
              >
                <span>{groupBlock.group}</span>
                <span className="tabular-nums">
                  {groupBlock.items.length} mục
                </span>
              </div>

              <ul className="divide-y divide-[#f0efeb]">
                {groupBlock.items.map((item) => {
                  const meta = NOTIFICATION_CATEGORY_META[item.category];
                  const dotColor = item.read
                    ? "transparent"
                    : item.severity === "urgent"
                      ? "#c4242a"
                      : "#b88d3e";

                  return (
                    <li
                      key={item.id}
                      className={`group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#f8f7f4] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${
                        item.read ? "bg-white" : "bg-[#fffdf9]"
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        {/* Unread Indicator */}
                        <span
                          className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: dotColor }}
                          aria-label={item.read ? "Đã đọc" : "Chưa đọc"}
                        />

                        {/* Category Icon */}
                        <NotificationCategoryBadge category={item.category} />

                        {/* Copy */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenNotification(item)}
                              className={`text-left text-[13.5px] leading-snug hover:text-[#6d4d13] hover:underline hover:underline-offset-3 ${
                                item.read
                                  ? "font-medium text-[#5f6368]"
                                  : "font-semibold text-[#111111]"
                              }`}
                            >
                              {item.title}
                            </button>

                            {item.severity === "urgent" && !item.read && (
                              <span className="inline-flex h-5 items-center rounded-full bg-[#ffedea] px-2 text-[11px] font-medium text-[#831c1e]">
                                Cần xử lý
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f6368]">
                            {item.detail}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[#6b6b6b] tabular-nums">
                            {item.projectCode && (
                              <>
                                <span className="font-medium text-[#6d4d13]">
                                  {item.projectCode}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{meta.label}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.timestamp}</span>
                          </div>
                        </div>
                      </div>

                      {/* Row Actions */}
                      <div className="flex shrink-0 items-center justify-end gap-1.5 pl-6 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => handleOpenNotification(item)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e6e4de] bg-white px-2.5 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#b88d3e] hover:bg-[#fcf9f2] hover:text-[#6d4d13]"
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowRight size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleRead(item)}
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
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                            item.read
                              ? "border-transparent text-[#6b6b6b] hover:border-[#e6e4de] hover:bg-white hover:text-[#111111]"
                              : "border-[#e6ce9e] bg-[#f6ebd5]/60 text-[#6d4d13] hover:bg-[#f6ebd5]"
                          }`}
                        >
                          <Check size={14} strokeWidth={2.2} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDismiss(item)}
                          title="Ẩn thông báo"
                          aria-label={`Ẩn thông báo: ${item.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#6b6b6b] transition-colors hover:border-[#f5c2be] hover:bg-[#ffedea] hover:text-[#831c1e]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
