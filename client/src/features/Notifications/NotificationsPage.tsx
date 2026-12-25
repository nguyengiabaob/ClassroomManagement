import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BellOff,
  Check,
  CheckCheck,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import { useNotifications } from "./NotificationContext";
import {
  NotificationCategoryBadge,
  NotificationStatusPill,
} from "./NotificationDropdown";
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
import {
  formatNotificationRelativeTime,
  isNotificationToday,
  isValidNotificationLink,
  mapServerNotificationCategory,
  type ServerNotificationItem,
} from "./notificationStreamHelpers";

type FilterTab = "all" | "realtime" | "material" | "unread" | "other";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const ctx = useNotifications();

  const [fallbackLocal, setFallbackLocal] = useState<AppNotification[]>(() =>
    ctx ? [] : loadNotifications(),
  );
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (ctx) return;
    const sync = () => setFallbackLocal(loadNotifications());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [ctx]);

  const localNotifications = ctx ? ctx.localNotifications : fallbackLocal;
  const serverNotifications = useMemo(
    () => (ctx ? ctx.serverNotifications : []),
    [ctx],
  );
  const serverUnreadCount = ctx?.serverUnreadCount ?? 0;
  const nextCursor = ctx?.nextCursor ?? null;
  const isLoadingServer = ctx?.isLoading ?? false;
  const isLoadingMore = ctx?.isLoadingMore ?? false;
  const connectionStatus = ctx?.connectionStatus ?? "live";

  const counts = useMemo(() => {
    let localUnread = 0;
    let urgentUnread = 0;
    let localMaterial = 0;
    let localOther = 0;

    for (const item of localNotifications) {
      if (!item.read) {
        localUnread += 1;
        if (item.severity === "urgent") urgentUnread += 1;
      }
      if (item.category === "material") localMaterial += 1;
      else localOther += 1;
    }

    let serverMaterial = 0;
    for (const item of serverNotifications) {
      if (mapServerNotificationCategory(item) === "material") {
        serverMaterial += 1;
      }
    }

    const totalUnread = serverUnreadCount + localUnread;

    return {
      all: serverNotifications.length + localNotifications.length,
      realtime: serverNotifications.length,
      material: localMaterial + serverMaterial,
      unread: totalUnread,
      localUnread,
      urgentUnread,
      other: localOther,
    };
  }, [localNotifications, serverNotifications, serverUnreadCount]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredServerItems = useMemo(() => {
    if (activeTab === "other") return [];
    return serverNotifications.filter((item) => {
      if (activeTab === "unread" && item.isRead) return false;
      if (
        activeTab === "material" &&
        mapServerNotificationCategory(item) !== "material"
      ) {
        return false;
      }
      if (normalizedQuery) {
        const hay =
          `${item.title} ${item.body} ${item.type} ${item.entityType ?? ""}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [serverNotifications, activeTab, normalizedQuery]);

  const filteredLocalItems = useMemo(() => {
    if (activeTab === "realtime") return [];
    return localNotifications.filter((item) => {
      if (activeTab === "unread" && item.read) return false;
      if (activeTab === "material" && item.category !== "material") return false;
      if (activeTab === "other" && item.category === "material") return false;
      if (normalizedQuery) {
        const hay =
          `${item.title} ${item.detail} ${item.projectCode ?? ""}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [localNotifications, activeTab, normalizedQuery]);

  const groupedServerItems = useMemo(() => {
    const today: ServerNotificationItem[] = [];
    const earlier: ServerNotificationItem[] = [];
    for (const item of filteredServerItems) {
      if (isNotificationToday(item.createdAt)) {
        today.push(item);
      } else {
        earlier.push(item);
      }
    }
    const groups: Array<{
      group: NotificationGroup;
      items: ServerNotificationItem[];
    }> = [];
    if (today.length > 0) groups.push({ group: "Hôm nay", items: today });
    if (earlier.length > 0) groups.push({ group: "Trước đó", items: earlier });
    return groups;
  }, [filteredServerItems]);

  const groupedLocalItems = useMemo(() => {
    const groups: Array<{ group: NotificationGroup; items: AppNotification[] }> =
      [];
    for (const groupName of ["Hôm nay", "Trước đó"] as const) {
      const list = filteredLocalItems.filter(
        (item) => item.group === groupName,
      );
      if (list.length > 0) {
        groups.push({ group: groupName, items: list });
      }
    }
    return groups;
  }, [filteredLocalItems]);

  const handleOpenServerNotification = (item: ServerNotificationItem) => {
    if (!item.isRead && ctx) {
      void ctx.markServerRead(item.id);
    }
    if (isValidNotificationLink(item.linkUrl)) {
      navigate(item.linkUrl);
    }
  };

  const handleMarkServerRead = (item: ServerNotificationItem) => {
    if (item.isRead || !ctx) return;
    void ctx.markServerRead(item.id);
    toast.success(t("Đã đánh dấu đã đọc"));
  };

  const handleOpenLocalNotification = (item: AppNotification) => {
    if (!item.read) {
      if (ctx) {
        ctx.markLocalRead(item.id, true);
      } else {
        setFallbackLocal(markNotificationRead(item.id, true));
      }
    }
    navigate(item.targetUrl);
  };

  const handleToggleLocalRead = (item: AppNotification) => {
    const nextRead = !item.read;
    if (ctx) {
      ctx.markLocalRead(item.id, nextRead);
    } else {
      setFallbackLocal(markNotificationRead(item.id, nextRead));
    }
    toast.success(
      nextRead ? t("Đã đánh dấu đã đọc") : t("Đã đánh dấu chưa đọc"),
    );
  };

  const handleMarkAllRead = async () => {
    if (counts.unread === 0) return;
    if (ctx) {
      await ctx.markAllCombinedRead();
    } else {
      setFallbackLocal(markAllNotificationsRead(localNotifications));
    }
    toast.success(t("Đã đánh dấu tất cả thông báo là đã đọc"));
  };

  const handleDismissLocal = (item: AppNotification) => {
    if (ctx) {
      ctx.dismissLocal(item.id);
    } else {
      setFallbackLocal(dismissNotification(item.id));
    }
    toast.success(t("Đã ẩn thông báo khỏi danh sách"));
  };

  const handleRestoreFeed = () => {
    if (ctx) {
      ctx.restoreLocalFeed();
    } else {
      setFallbackLocal(resetNotificationsFeed());
    }
    setActiveTab("all");
    setSearchQuery("");
    toast.success(t("Đã tải lại toàn bộ thông báo công trường"));
  };

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: t("Tất cả"), count: counts.all },
    {
      id: "realtime",
      label: t("Thông báo công việc & dự án (Realtime)"),
      count: counts.realtime,
    },
    { id: "material", label: t("Cảnh báo vật tư"), count: counts.material },
    { id: "unread", label: t("Chưa đọc"), count: counts.unread },
    { id: "other", label: t("Công việc & Hồ sơ khác"), count: counts.other },
  ];

  const findingText =
    counts.unread > 0
      ? language === "en"
        ? `${counts.unread} unread notifications (${serverUnreadCount} live, ${counts.localUnread} operational alerts).`
        : `${counts.unread} thông báo chưa đọc (${serverUnreadCount} trực tuyến, ${counts.localUnread} cảnh báo công trường${counts.urgentUnread > 0 ? `, ${counts.urgentUnread} cần xử lý ngay` : ""}).`
      : t("Tất cả thông báo công trường đã được xử lý.");

  const showServerSection =
    activeTab === "realtime" ||
    groupedServerItems.length > 0 ||
    (activeTab === "all" && isLoadingServer);

  const showLocalSection =
    activeTab !== "realtime" && groupedLocalItems.length > 0;

  const hasNoVisibleItems =
    !showServerSection && !showLocalSection && !isLoadingServer;

  return (
    <section
      className="mx-auto w-full max-w-[1040px] space-y-5 pb-8"
      aria-labelledby="notifications-page-title"
    >
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              id="notifications-page-title"
              className="text-[24px] font-semibold tracking-tight text-[#111111]"
            >
              {t("Thông báo")}
            </h1>
            {ctx && <NotificationStatusPill status={connectionStatus} />}
          </div>
          <p className="mt-1 text-[14px] text-[#5f6368] tabular-nums">
            {findingText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ctx && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingServer}
              onClick={() => void ctx.refreshNotifications()}
              className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#5f6368] hover:bg-[#f8f7f4] hover:text-[#111111]"
            >
              <RefreshCw
                size={14}
                className={isLoadingServer ? "animate-spin" : ""}
                aria-hidden="true"
              />
              <span>{t("Làm mới")}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={counts.unread === 0}
            onClick={() => void handleMarkAllRead()}
            className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4] disabled:opacity-50"
          >
            <CheckCheck size={15} aria-hidden="true" />
            <span>{t("Đánh dấu tất cả đã đọc")}</span>
          </Button>

          <Link
            to="/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#5f6368] transition-colors hover:bg-[#f8f7f4] hover:text-[#111111]"
            aria-label={t("Mở cài đặt hệ thống")}
          >
            <Settings size={14} aria-hidden="true" />
            <span>{t("Cài đặt")}</span>
          </Link>
        </div>
      </header>

      {/* Tabs & Search Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#e6e4de] pb-0 lg:flex-row lg:items-center lg:justify-between">
        <nav
          className="flex items-center gap-1 overflow-x-auto"
          aria-label={t("Lọc danh sách thông báo")}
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
            placeholder={t("Tìm công việc, dự án, vật tư...")}
            className="h-8.5 w-full rounded-lg border border-[#d4d1c9] bg-white pr-7 pl-8.5 text-[13px] text-[#111111] placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label={t("Xóa từ khóa tìm kiếm")}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#6b6b6b] hover:text-[#111111]"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Empty State across all sections */}
      {hasNoVisibleItems ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#e6e4de] bg-white px-6 py-14 text-center">
          <span
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e6e4de] bg-[#faf8f4] text-[#6b6b6b]"
            aria-hidden="true"
          >
            <BellOff size={20} strokeWidth={1.75} />
          </span>
          <h2 className="mt-3 text-[15px] font-semibold text-[#111111]">
            {counts.all === 0
              ? t("Danh sách thông báo đang trống")
              : t("Không có thông báo khớp bộ lọc")}
          </h2>
          <p className="mt-1 max-w-md text-[13px] text-[#6b6b6b]">
            {counts.all === 0
              ? t(
                  "Bạn đã ẩn hết các thông báo hiện tại. Bạn có thể nạp lại các cảnh báo công trường mới nhất.",
                )
              : t("Thử chuyển sang tab Tất cả hoặc xóa từ khóa tìm kiếm.")}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {counts.all > 0 ? (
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
                {t("Xem tất cả thông báo")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRestoreFeed}
                className="h-8.5 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
              >
                <RotateCcw size={13.5} aria-hidden="true" />
                <span>{t("Tải lại thông báo")}</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Section 1: Realtime Server Notifications */}
          {showServerSection && (
            <div className="overflow-hidden rounded-xl border border-[#e6e4de] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e4de] bg-[#faf8f4] px-5 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-[13.5px] font-semibold text-[#111111]">
                    {t("Thông báo công việc & dự án (Realtime)")}
                  </h2>
                  <span className="inline-flex h-5 items-center rounded-full bg-[#f1efe9] px-2 text-[11px] font-medium text-[#5f6368] tabular-nums">
                    {filteredServerItems.length}
                  </span>
                </div>

                {serverUnreadCount > 0 && ctx && (
                  <button
                    type="button"
                    onClick={() => void ctx.markAllServerRead()}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[#6d4d13] transition-colors hover:bg-[#f6ebd5]"
                  >
                    <CheckCheck size={13.5} aria-hidden="true" />
                    <span>{t("Đọc tất cả")}</span>
                  </button>
                )}
              </div>

              {isLoadingServer && filteredServerItems.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-6 py-10 text-[13px] text-[#6b6b6b]">
                  <Loader2
                    size={16}
                    className="animate-spin text-[#855f1b]"
                    aria-hidden="true"
                  />
                  <span>{t("Đang đồng bộ thông báo...")}</span>
                </div>
              ) : groupedServerItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e4de] bg-[#faf8f4] text-[#6b6b6b]"
                    aria-hidden="true"
                  >
                    <BellOff size={18} strokeWidth={1.75} />
                  </span>
                  <p className="mt-3 text-[14px] font-semibold text-[#111111]">
                    {t("Chưa có thông báo trực tuyến")}
                  </p>
                  <p className="mt-1 max-w-md text-[12.5px] text-[#6b6b6b]">
                    {t(
                      "Khi có cập nhật công việc, dự án hoặc lượt nhắc tên mới, thông báo sẽ xuất hiện ngay tại đây.",
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {groupedServerItems.map((groupBlock, groupIdx) => (
                    <div key={`server-group-${groupBlock.group}`}>
                      <div
                        className={`flex items-center justify-between bg-[#fcfcfb] px-5 py-2 text-[12px] font-medium text-[#5f6368] ${
                          groupIdx > 0 ? "border-t border-[#e6e4de]" : ""
                        } border-b border-[#f0efeb]`}
                      >
                        <span>{t(groupBlock.group)}</span>
                        <span className="tabular-nums">
                          {groupBlock.items.length} {t("mục")}
                        </span>
                      </div>

                      <ul className="divide-y divide-[#f0efeb]">
                        {groupBlock.items.map((item) => {
                          const category = mapServerNotificationCategory(item);
                          const meta = NOTIFICATION_CATEGORY_META[category];
                          const relTime = formatNotificationRelativeTime(
                            item.createdAt,
                            language,
                          );
                          const hasLink = isValidNotificationLink(item.linkUrl);

                          return (
                            <li
                              key={`server-${item.id}`}
                              className={`group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#f8f7f4] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${
                                item.isRead ? "bg-white" : "bg-[#fffdf9]"
                              }`}
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <span
                                  className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor: item.isRead
                                      ? "transparent"
                                      : "#b88d3e",
                                  }}
                                  aria-label={
                                    item.isRead ? t("Đã đọc") : t("Chưa đọc")
                                  }
                                />

                                <NotificationCategoryBadge
                                  category={category}
                                />

                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenServerNotification(item)
                                    }
                                    className={`text-left text-[13.5px] leading-snug hover:text-[#6d4d13] hover:underline hover:underline-offset-3 ${
                                      item.isRead
                                        ? "font-medium text-[#5f6368]"
                                        : "font-semibold text-[#111111]"
                                    }`}
                                  >
                                    {item.title}
                                  </button>

                                  {item.body && (
                                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#5f6368]">
                                      {item.body}
                                    </p>
                                  )}

                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[#6b6b6b] tabular-nums">
                                    <span>{t(meta.label)}</span>
                                    {relTime && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{relTime}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center justify-end gap-1.5 pl-6 sm:pl-0">
                                {hasLink && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenServerNotification(item)
                                    }
                                    className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e6e4de] bg-white px-2.5 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#b88d3e] hover:bg-[#fcf9f2] hover:text-[#6d4d13]"
                                  >
                                    <span>{t("Xem")}</span>
                                    <ArrowRight size={13} aria-hidden="true" />
                                  </button>
                                )}

                                {!item.isRead && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkServerRead(item)}
                                    title={t("Đánh dấu đã đọc")}
                                    aria-label={`${t("Đánh dấu đã đọc")}: ${item.title}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#e6ce9e] bg-[#f6ebd5]/60 text-[#6d4d13] transition-colors hover:bg-[#f6ebd5]"
                                  >
                                    <Check
                                      size={14}
                                      strokeWidth={2.2}
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}

                  {/* Cursor Pagination Footer */}
                  {nextCursor !== null && ctx && (
                    <div className="flex justify-center border-t border-[#f0efeb] bg-[#fcfcfb] px-4 py-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isLoadingMore}
                        onClick={() => void ctx.loadMoreNotifications()}
                        className="h-8.5 gap-1.5 border-[#d4d1c9] bg-white px-4 text-[12.5px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
                      >
                        {isLoadingMore && (
                          <Loader2
                            size={13.5}
                            className="animate-spin text-[#855f1b]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{t("Tải thêm")}</span>
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Section 2: Local Site / Material Operational Alerts */}
          {showLocalSection && (
            <div className="overflow-hidden rounded-xl border border-[#e6e4de] bg-white">
              <div className="flex items-center justify-between border-b border-[#e6e4de] bg-[#faf8f4] px-5 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-[13.5px] font-semibold text-[#111111]">
                    {activeTab === "material"
                      ? t("Cảnh báo vật tư")
                      : t("Cảnh báo vật tư & công trường")}
                  </h2>
                  <span className="inline-flex h-5 items-center rounded-full bg-[#f1efe9] px-2 text-[11px] font-medium text-[#5f6368] tabular-nums">
                    {filteredLocalItems.length}
                  </span>
                </div>
              </div>

              {groupedLocalItems.map((groupBlock, groupIdx) => (
                <div key={groupBlock.group}>
                  <div
                    className={`flex items-center justify-between bg-[#fcfcfb] px-5 py-2 text-[12px] font-medium text-[#5f6368] ${
                      groupIdx > 0 ? "border-t border-[#e6e4de]" : ""
                    } border-b border-[#f0efeb]`}
                  >
                    <span>{t(groupBlock.group)}</span>
                    <span className="tabular-nums">
                      {groupBlock.items.length} {t("mục")}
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
                              aria-label={
                                item.read ? t("Đã đọc") : t("Chưa đọc")
                              }
                            />

                            {/* Category Icon */}
                            <NotificationCategoryBadge
                              category={item.category}
                            />

                            {/* Copy */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenLocalNotification(item)
                                  }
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
                                    {t("Cần xử lý")}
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
                                <span>{t(meta.label)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{item.timestamp}</span>
                              </div>
                            </div>
                          </div>

                          {/* Row Actions */}
                          <div className="flex shrink-0 items-center justify-end gap-1.5 pl-6 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => handleOpenLocalNotification(item)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#e6e4de] bg-white px-2.5 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#b88d3e] hover:bg-[#fcf9f2] hover:text-[#6d4d13]"
                            >
                              <span>{item.actionLabel}</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleLocalRead(item)}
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
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                                item.read
                                  ? "border-transparent text-[#6b6b6b] hover:border-[#e6e4de] hover:bg-white hover:text-[#111111]"
                                  : "border-[#e6ce9e] bg-[#f6ebd5]/60 text-[#6d4d13] hover:bg-[#f6ebd5]"
                              }`}
                            >
                              <Check
                                size={14}
                                strokeWidth={2.2}
                                aria-hidden="true"
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDismissLocal(item)}
                              title={t("Ẩn thông báo")}
                              aria-label={`${t("Ẩn thông báo")}: ${item.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[#6b6b6b] transition-colors hover:border-[#f5c2be] hover:bg-[#ffedea] hover:text-[#831c1e]"
                            >
                              <Trash2 size={14} aria-hidden="true" />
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
        </div>
      )}
    </section>
  );
}
