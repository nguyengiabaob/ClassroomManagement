import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { RootState } from "@/redux/store";
import {
  fetchNotifications,
  markAllServerNotificationsRead,
  markServerNotificationRead,
  subscribeNotificationStream,
} from "./notificationApi";
import {
  dismissNotification as dismissLocalStorageNotification,
  loadNotifications as loadLocalNotifications,
  markAllNotificationsRead as markAllLocalNotificationsRead,
  markNotificationRead as markLocalNotificationRead,
  NOTIFICATION_CHANGE_EVENT,
  resetNotificationsFeed as resetLocalNotificationsFeed,
  type AppNotification,
} from "./notificationService";
import {
  claimNotificationToast,
  getReconnectDelayMs,
  isValidNotificationLink,
  markAllServerItemsReadInList,
  markServerItemReadInList,
  mergeServerNotifications,
  upsertServerNotification,
  type NotificationConnectionStatus,
  type ServerNotificationItem,
} from "./notificationStreamHelpers";

const BROADCAST_CHANNEL_NAME = "cm_realtime_notifications_v1";
const LEADER_LOCK_STORAGE_KEY = "cm_notif_sse_leader_v1";
const TOAST_SEEN_STORAGE_KEY = "cm_notif_toast_seen_v1";

const LEADER_HEARTBEAT_MS = 4_000;
const LEADER_STALE_MS = 12_000;
const FOLLOWER_WATCHDOG_MS = 5_000;
const POLLING_INTERVAL_MS = 30_000;
const INITIAL_PAGE_LIMIT = 30;
const TOAST_DEDUPE_TTL_MS = 60_000;

interface LeaderLockRecord {
  tabId: string;
  updatedAt: number;
}

type NotificationBroadcastMessage =
  | {
      type: "notification_created";
      notification: ServerNotificationItem;
      unreadCount: number;
    }
  | {
      type: "unread_count_updated";
      unreadCount: number;
    }
  | {
      type: "list_updated";
      items: ServerNotificationItem[];
      unreadCount: number;
      nextCursor: number | null;
    }
  | {
      type: "mark_read";
      id: number;
      readAt: string | null;
      unreadCount: number;
    }
  | {
      type: "mark_all_read";
      unreadCount: number;
    }
  | {
      type: "connection_status";
      status: NotificationConnectionStatus;
    }
  | {
      type: "leader_release";
      tabId: string;
    }
  | {
      type: "sync_request";
      tabId: string;
    };

export interface NotificationContextValue {
  serverNotifications: ServerNotificationItem[];
  serverUnreadCount: number;
  localNotifications: AppNotification[];
  localUnreadCount: number;
  totalUnreadCount: number;
  nextCursor: number | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  connectionStatus: NotificationConnectionStatus;
  refreshNotifications: () => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  markServerRead: (id: number) => Promise<void>;
  markAllServerRead: () => Promise<void>;
  markAllCombinedRead: () => Promise<void>;
  markLocalRead: (id: string, read: boolean) => void;
  dismissLocal: (id: string) => void;
  restoreLocalFeed: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(
  null,
);

function createTabId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLeaderLock(): LeaderLockRecord | null {
  try {
    const raw = localStorage.getItem(LEADER_LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LeaderLockRecord>;
    if (
      typeof parsed?.tabId === "string" &&
      typeof parsed?.updatedAt === "number" &&
      Number.isFinite(parsed.updatedAt)
    ) {
      return { tabId: parsed.tabId, updatedAt: parsed.updatedAt };
    }
    return null;
  } catch {
    return null;
  }
}

function writeLeaderLock(tabId: string): boolean {
  try {
    const record: LeaderLockRecord = { tabId, updatedAt: Date.now() };
    localStorage.setItem(LEADER_LOCK_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

function releaseLeaderLockIfOwned(tabId: string): void {
  try {
    const existing = readLeaderLock();
    if (existing?.tabId === tabId) {
      localStorage.removeItem(LEADER_LOCK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

function isLeaderLockStale(
  record: LeaderLockRecord | null,
  nowMs: number = Date.now(),
): boolean {
  if (!record) return true;
  return nowMs - record.updatedAt > LEADER_STALE_MS;
}

function claimCrossTabToast(id: number, nowMs: number = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(TOAST_SEEN_STORAGE_KEY);
    const parsed: Record<string, number> = raw
      ? (JSON.parse(raw) as Record<string, number>)
      : {};
    const pruned: Record<string, number> = {};
    for (const [key, ts] of Object.entries(parsed)) {
      if (typeof ts === "number" && nowMs - ts <= TOAST_DEDUPE_TTL_MS) {
        pruned[key] = ts;
      }
    }
    const idKey = String(id);
    if (idKey in pruned) {
      return false;
    }
    pruned[idKey] = nowMs;
    localStorage.setItem(TOAST_SEEN_STORAGE_KEY, JSON.stringify(pruned));
    return true;
  } catch {
    return true;
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const user = useSelector((state: RootState) => state.users);
  const navigate = useNavigate();
  const { t } = useLanguage();

  const isAuthenticated = Boolean(
    user?.authentication ||
      (typeof window !== "undefined" && localStorage.getItem("access_token")),
  );

  const [serverNotifications, setServerNotifications] = useState<
    ServerNotificationItem[]
  >([]);
  const [serverUnreadCount, setServerUnreadCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [connectionStatus, setConnectionStatus] =
    useState<NotificationConnectionStatus>(
      typeof navigator !== "undefined" && !navigator.onLine
        ? "offline"
        : "connecting",
    );

  const [localNotifications, setLocalNotifications] = useState<
    AppNotification[]
  >(() => loadLocalNotifications());

  const tabIdRef = useRef<string>(createTabId());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const isLeaderRef = useRef(false);
  const connectionStatusRef =
    useRef<NotificationConnectionStatus>(connectionStatus);
  const serverNotificationsRef =
    useRef<ServerNotificationItem[]>(serverNotifications);
  const serverUnreadCountRef = useRef<number>(serverUnreadCount);
  const nextCursorRef = useRef<number | null>(nextCursor);
  const toastSeenRef = useRef<Map<number, number>>(new Map());
  const navigateRef = useRef(navigate);
  const tRef = useRef(t);

  useEffect(() => {
    connectionStatusRef.current = connectionStatus;
  }, [connectionStatus]);

  useEffect(() => {
    serverNotificationsRef.current = serverNotifications;
  }, [serverNotifications]);

  useEffect(() => {
    serverUnreadCountRef.current = serverUnreadCount;
  }, [serverUnreadCount]);

  useEffect(() => {
    nextCursorRef.current = nextCursor;
  }, [nextCursor]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const postBroadcast = useCallback((message: NotificationBroadcastMessage) => {
    try {
      channelRef.current?.postMessage(message);
    } catch {
      // Ignore closed BroadcastChannel errors
    }
  }, []);

  const updateConnectionStatus = useCallback(
    (nextStatus: NotificationConnectionStatus, shouldBroadcast = false) => {
      connectionStatusRef.current = nextStatus;
      setConnectionStatus(nextStatus);
      if (shouldBroadcast) {
        postBroadcast({ type: "connection_status", status: nextStatus });
      }
    },
    [postBroadcast],
  );

  // Sync local operational alerts across components and tabs
  useEffect(() => {
    const syncLocal = () => setLocalNotifications(loadLocalNotifications());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, syncLocal);
      window.removeEventListener("storage", syncLocal);
    };
  }, []);

  const markServerRead = useCallback(
    async (id: number) => {
      const target = serverNotificationsRef.current.find(
        (item) => item.id === id,
      );
      if (target?.isRead) return;

      const optimisticReadAt = new Date().toISOString();
      const optimisticUnread = Math.max(0, serverUnreadCountRef.current - 1);
      setServerNotifications((prev) =>
        markServerItemReadInList(prev, id, optimisticReadAt),
      );
      setServerUnreadCount(optimisticUnread);

      try {
        const res = await markServerNotificationRead(id);
        setServerNotifications((prev) =>
          markServerItemReadInList(prev, res.id, res.readAt),
        );
        setServerUnreadCount(Math.max(0, res.unreadCount));
        postBroadcast({
          type: "mark_read",
          id: res.id,
          readAt: res.readAt,
          unreadCount: Math.max(0, res.unreadCount),
        });
      } catch {
        // Re-sync silently if server call fails
        try {
          const fresh = await fetchNotifications({ limit: INITIAL_PAGE_LIMIT });
          setServerNotifications((prev) =>
            mergeServerNotifications(prev, fresh.items),
          );
          setServerUnreadCount(fresh.unreadCount);
          setNextCursor(fresh.nextCursor);
        } catch {
          // Keep optimistic state until next sync
        }
      }
    },
    [postBroadcast],
  );

  const markServerReadRef = useRef(markServerRead);
  useEffect(() => {
    markServerReadRef.current = markServerRead;
  }, [markServerRead]);

  const showLiveNotificationToast = useCallback(
    (notification: ServerNotificationItem) => {
      const displayToast = () => {
        if (!claimNotificationToast(toastSeenRef.current, notification.id)) {
          return;
        }
        if (!claimCrossTabToast(notification.id)) {
          return;
        }

        const linkUrl = notification.linkUrl;
        const hasValidLink = isValidNotificationLink(linkUrl);

        toast.info(notification.title, {
          id: `server-notification-${notification.id}`,
          description: notification.body || undefined,
          action: hasValidLink
            ? {
                label: tRef.current("Xem"),
                onClick: () => {
                  void markServerReadRef.current(notification.id);
                  navigateRef.current(linkUrl);
                },
              }
            : undefined,
        });
      };

      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        displayToast();
      } else if (isLeaderRef.current) {
        // Give any visible follower tab a short window to claim the toast first
        window.setTimeout(displayToast, 250);
      }
    },
    [],
  );

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoading(true);
    try {
      const data = await fetchNotifications({ limit: INITIAL_PAGE_LIMIT });
      setServerNotifications((prev) => {
        const merged = mergeServerNotifications(prev, data.items);
        postBroadcast({
          type: "list_updated",
          items: data.items,
          unreadCount: data.unreadCount,
          nextCursor: data.nextCursor,
        });
        return merged;
      });
      setServerUnreadCount(data.unreadCount);
      setNextCursor(data.nextCursor);
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        updateConnectionStatus("offline", isLeaderRef.current);
      }
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, postBroadcast, updateConnectionStatus]);

  const loadMoreNotifications = useCallback(async () => {
    if (!isAuthenticated || isLoadingMore || nextCursorRef.current === null) {
      return;
    }
    setIsLoadingMore(true);
    try {
      const data = await fetchNotifications({
        limit: INITIAL_PAGE_LIMIT,
        cursor: nextCursorRef.current,
      });
      setServerNotifications((prev) =>
        mergeServerNotifications(prev, data.items),
      );
      setServerUnreadCount(data.unreadCount);
      setNextCursor(data.nextCursor);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isAuthenticated, isLoadingMore]);

  const markAllServerRead = useCallback(async () => {
    if (
      serverUnreadCountRef.current === 0 &&
      serverNotificationsRef.current.every((item) => item.isRead)
    ) {
      return;
    }

    const nowIso = new Date().toISOString();
    setServerNotifications((prev) =>
      markAllServerItemsReadInList(prev, nowIso),
    );
    setServerUnreadCount(0);

    try {
      const res = await markAllServerNotificationsRead();
      const nextUnread = Math.max(0, res.unreadCount);
      setServerUnreadCount(nextUnread);
      postBroadcast({ type: "mark_all_read", unreadCount: nextUnread });
    } catch {
      // Fallback sync on next poll or manual refresh
    }
  }, [postBroadcast]);

  const markLocalRead = useCallback((id: string, read: boolean) => {
    setLocalNotifications(markLocalNotificationRead(id, read));
  }, []);

  const dismissLocal = useCallback((id: string) => {
    setLocalNotifications(dismissLocalStorageNotification(id));
  }, []);

  const restoreLocalFeed = useCallback(() => {
    setLocalNotifications(resetLocalNotificationsFeed());
  }, []);

  const markAllCombinedRead = useCallback(async () => {
    const currentLocal = loadLocalNotifications();
    if (currentLocal.some((item) => !item.read)) {
      setLocalNotifications(markAllLocalNotificationsRead(currentLocal));
    }
    await markAllServerRead();
  }, [markAllServerRead]);

  // Main lifecycle: initial fetch + BroadcastChannel leader election + SSE + 30s polling fallback
  useEffect(() => {
    if (!isAuthenticated) {
      isLeaderRef.current = false;
      return;
    }

    let disposed = false;
    const tabId = tabIdRef.current;
    const supportsBroadcast = typeof BroadcastChannel !== "undefined";

    let sseAbortController: AbortController | null = null;
    let reconnectTimer: number | null = null;
    let pollingTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let watchdogTimer: number | null = null;
    let electionTimer: number | null = null;
    let consecutiveFailures = 0;

    const clearTimer = (timerId: number | null) => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };

    const clearIntervalTimer = (timerId: number | null) => {
      if (timerId !== null) {
        window.clearInterval(timerId);
      }
    };

    const stopPollingFallback = () => {
      clearIntervalTimer(pollingTimer);
      pollingTimer = null;
    };

    const runPollFetch = async () => {
      if (disposed || !isLeaderRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        updateConnectionStatus("offline", true);
        return;
      }
      try {
        const data = await fetchNotifications({ limit: INITIAL_PAGE_LIMIT });
        if (disposed) return;
        setServerNotifications((prev) =>
          mergeServerNotifications(prev, data.items),
        );
        setServerUnreadCount(data.unreadCount);
        setNextCursor(data.nextCursor);
        postBroadcast({
          type: "list_updated",
          items: data.items,
          unreadCount: data.unreadCount,
          nextCursor: data.nextCursor,
        });
      } catch {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          updateConnectionStatus("offline", true);
        }
      }
    };

    const startPollingFallback = () => {
      if (pollingTimer !== null || disposed) return;
      pollingTimer = window.setInterval(() => {
        void runPollFetch();
      }, POLLING_INTERVAL_MS);
    };

    const stopLeaderSession = (releaseLock = false) => {
      isLeaderRef.current = false;
      clearTimer(reconnectTimer);
      reconnectTimer = null;
      stopPollingFallback();
      clearIntervalTimer(heartbeatTimer);
      heartbeatTimer = null;
      if (sseAbortController) {
        sseAbortController.abort();
        sseAbortController = null;
      }
      if (releaseLock && supportsBroadcast) {
        releaseLeaderLockIfOwned(tabId);
        postBroadcast({ type: "leader_release", tabId });
      }
    };

    const connectSse = () => {
      if (disposed || !isLeaderRef.current) return;

      clearTimer(reconnectTimer);
      reconnectTimer = null;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        updateConnectionStatus("offline", true);
        return;
      }

      if (sseAbortController) {
        sseAbortController.abort();
      }
      const controller = new AbortController();
      sseAbortController = controller;

      if (connectionStatusRef.current !== "polling") {
        updateConnectionStatus("connecting", true);
      }

      void subscribeNotificationStream({
        signal: controller.signal,
        onReady: ({ unreadCount }) => {
          if (disposed || controller.signal.aborted) return;
          consecutiveFailures = 0;
          stopPollingFallback();
          setServerUnreadCount(unreadCount);
          updateConnectionStatus("live", true);
          postBroadcast({ type: "unread_count_updated", unreadCount });
        },
        onNotificationCreated: ({ notification, unreadCount }) => {
          if (disposed || controller.signal.aborted) return;
          setServerNotifications((prev) =>
            upsertServerNotification(prev, notification),
          );
          setServerUnreadCount(unreadCount);
          postBroadcast({
            type: "notification_created",
            notification,
            unreadCount,
          });
          showLiveNotificationToast(notification);
        },
        onUnreadCountUpdated: ({ unreadCount }) => {
          if (disposed || controller.signal.aborted) return;
          setServerUnreadCount(unreadCount);
          postBroadcast({ type: "unread_count_updated", unreadCount });
        },
      }).catch(() => {
        if (disposed || controller.signal.aborted || !isLeaderRef.current) {
          return;
        }

        consecutiveFailures += 1;

        if (typeof navigator !== "undefined" && !navigator.onLine) {
          updateConnectionStatus("offline", true);
          return;
        }

        // Start 30s polling fallback while disconnected or on repeated SSE failures
        startPollingFallback();
        if (consecutiveFailures >= 2) {
          updateConnectionStatus("polling", true);
          void runPollFetch();
        } else {
          updateConnectionStatus("connecting", true);
        }

        const delayMs = getReconnectDelayMs(consecutiveFailures - 1);
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null;
          connectSse();
        }, delayMs);
      });
    };

    const startLeaderSession = () => {
      if (disposed || isLeaderRef.current) return;
      isLeaderRef.current = true;
      consecutiveFailures = 0;

      if (supportsBroadcast) {
        writeLeaderLock(tabId);
        heartbeatTimer = window.setInterval(() => {
          if (disposed || !isLeaderRef.current) return;
          const currentLock = readLeaderLock();
          if (
            currentLock &&
            currentLock.tabId !== tabId &&
            !isLeaderLockStale(currentLock)
          ) {
            // Another live tab owns the lock; yield leadership cleanly
            stopLeaderSession(false);
            return;
          }
          writeLeaderLock(tabId);
        }, LEADER_HEARTBEAT_MS);
      }

      connectSse();
    };

    const attemptLeaderElection = () => {
      if (disposed || isLeaderRef.current) return;

      if (!supportsBroadcast) {
        startLeaderSession();
        return;
      }

      const currentLock = readLeaderLock();
      if (
        !currentLock ||
        currentLock.tabId === tabId ||
        isLeaderLockStale(currentLock)
      ) {
        writeLeaderLock(tabId);
        clearTimer(electionTimer);
        electionTimer = window.setTimeout(() => {
          electionTimer = null;
          if (disposed || isLeaderRef.current) return;
          const confirmed = readLeaderLock();
          if (confirmed?.tabId === tabId) {
            startLeaderSession();
          }
        }, 100);
      } else {
        postBroadcast({ type: "sync_request", tabId });
      }
    };

    if (supportsBroadcast) {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = channel;

      channel.onmessage = (event: MessageEvent<NotificationBroadcastMessage>) => {
        if (disposed) return;
        const message = event.data;
        if (!message || typeof message !== "object") return;

        switch (message.type) {
          case "notification_created":
            setServerNotifications((prev) =>
              upsertServerNotification(prev, message.notification),
            );
            setServerUnreadCount(Math.max(0, message.unreadCount));
            showLiveNotificationToast(message.notification);
            break;

          case "unread_count_updated":
            setServerUnreadCount(Math.max(0, message.unreadCount));
            break;

          case "list_updated":
            setServerNotifications((prev) =>
              mergeServerNotifications(prev, message.items),
            );
            setServerUnreadCount(Math.max(0, message.unreadCount));
            setNextCursor(message.nextCursor);
            break;

          case "mark_read":
            setServerNotifications((prev) =>
              markServerItemReadInList(prev, message.id, message.readAt),
            );
            setServerUnreadCount(Math.max(0, message.unreadCount));
            break;

          case "mark_all_read":
            setServerNotifications((prev) =>
              markAllServerItemsReadInList(prev),
            );
            setServerUnreadCount(Math.max(0, message.unreadCount));
            break;

          case "connection_status":
            if (!isLeaderRef.current) {
              connectionStatusRef.current = message.status;
              setConnectionStatus(message.status);
            }
            break;

          case "leader_release":
            if (!isLeaderRef.current && message.tabId !== tabId) {
              clearTimer(electionTimer);
              const jitter = 60 + Math.floor(Math.random() * 140);
              electionTimer = window.setTimeout(() => {
                electionTimer = null;
                attemptLeaderElection();
              }, jitter);
            }
            break;

          case "sync_request":
            if (isLeaderRef.current && message.tabId !== tabId) {
              postBroadcast({
                type: "connection_status",
                status: connectionStatusRef.current,
              });
              postBroadcast({
                type: "list_updated",
                items: serverNotificationsRef.current.slice(
                  0,
                  INITIAL_PAGE_LIMIT,
                ),
                unreadCount: serverUnreadCountRef.current,
                nextCursor: nextCursorRef.current,
              });
            }
            break;
        }
      };

      watchdogTimer = window.setInterval(() => {
        if (disposed || isLeaderRef.current) return;
        if (isLeaderLockStale(readLeaderLock())) {
          attemptLeaderElection();
        }
      }, FOLLOWER_WATCHDOG_MS);
    }

    const handleBeforeUnload = () => {
      stopLeaderSession(true);
    };

    const handleOnline = () => {
      if (disposed) return;
      if (isLeaderRef.current) {
        consecutiveFailures = 0;
        void runPollFetch();
        connectSse();
      } else {
        attemptLeaderElection();
      }
    };

    const handleOffline = () => {
      if (disposed) return;
      if (isLeaderRef.current) {
        if (sseAbortController) {
          sseAbortController.abort();
          sseAbortController = null;
        }
        clearTimer(reconnectTimer);
        reconnectTimer = null;
        stopPollingFallback();
        updateConnectionStatus("offline", true);
      } else {
        updateConnectionStatus("offline", false);
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handleBeforeUnload);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Initial REST fetch on login/mount
    void (async () => {
      setIsLoading(true);
      try {
        const data = await fetchNotifications({ limit: INITIAL_PAGE_LIMIT });
        if (disposed) return;
        setServerNotifications(mergeServerNotifications([], data.items));
        setServerUnreadCount(data.unreadCount);
        setNextCursor(data.nextCursor);
      } catch {
        // Non-blocking: SSE / polling fallback will sync when backend is reachable
      } finally {
        if (!disposed) {
          setIsLoading(false);
        }
      }
    })();

    attemptLeaderElection();

    return () => {
      disposed = true;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handleBeforeUnload);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearTimer(electionTimer);
      clearIntervalTimer(watchdogTimer);
      stopLeaderSession(true);
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
    };
  }, [
    isAuthenticated,
    postBroadcast,
    showLiveNotificationToast,
    updateConnectionStatus,
  ]);

  const localUnreadCount = useMemo(
    () => localNotifications.filter((item) => !item.read).length,
    [localNotifications],
  );

  const exposedServerNotifications = useMemo(
    () => (isAuthenticated ? serverNotifications : []),
    [isAuthenticated, serverNotifications],
  );
  const exposedServerUnreadCount = isAuthenticated ? serverUnreadCount : 0;
  const exposedNextCursor = isAuthenticated ? nextCursor : null;
  const exposedConnectionStatus: NotificationConnectionStatus = isAuthenticated
    ? connectionStatus
    : "offline";

  const totalUnreadCount = exposedServerUnreadCount + localUnreadCount;

  const value = useMemo<NotificationContextValue>(
    () => ({
      serverNotifications: exposedServerNotifications,
      serverUnreadCount: exposedServerUnreadCount,
      localNotifications,
      localUnreadCount,
      totalUnreadCount,
      nextCursor: exposedNextCursor,
      isLoading: isAuthenticated ? isLoading : false,
      isLoadingMore: isAuthenticated ? isLoadingMore : false,
      connectionStatus: exposedConnectionStatus,
      refreshNotifications,
      loadMoreNotifications,
      markServerRead,
      markAllServerRead,
      markAllCombinedRead,
      markLocalRead,
      dismissLocal,
      restoreLocalFeed,
    }),
    [
      exposedServerNotifications,
      exposedServerUnreadCount,
      localNotifications,
      localUnreadCount,
      totalUnreadCount,
      exposedNextCursor,
      isAuthenticated,
      isLoading,
      isLoadingMore,
      exposedConnectionStatus,
      refreshNotifications,
      loadMoreNotifications,
      markServerRead,
      markAllServerRead,
      markAllCombinedRead,
      markLocalRead,
      dismissLocal,
      restoreLocalFeed,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications(): NotificationContextValue | null {
  return useContext(NotificationContext);
}
