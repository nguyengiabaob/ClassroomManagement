import { AxiosClient } from "@/shared/axios.client";
import {
  parseNotificationSseChunk,
  type MarkAllReadResponse,
  type MarkReadResponse,
  type NotificationsListResponse,
  type ServerNotificationItem,
} from "./notificationStreamHelpers";

export type {
  MarkAllReadResponse,
  MarkReadResponse,
  NotificationConnectionStatus,
  NotificationSseEvent,
  NotificationsListResponse,
  ServerNotificationItem,
} from "./notificationStreamHelpers";

export interface FetchNotificationsParams {
  unreadOnly?: boolean;
  limit?: number;
  cursor?: number | null;
}

export interface SubscribeNotificationStreamOptions {
  signal: AbortSignal;
  onReady?: (payload: { unreadCount: number }) => void;
  onNotificationCreated?: (payload: {
    notification: ServerNotificationItem;
    unreadCount: number;
  }) => void;
  onUnreadCountUpdated?: (payload: { unreadCount: number }) => void;
  onError?: (error: Error) => void;
}

const NOTIFICATIONS_BASE_PATH = "/api/notifications";

function getBackendBaseUrl(): string {
  const raw = (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "";
  return raw.trim().replace(/\/+$/, "");
}

function buildApiUrl(path: string): string {
  const base = getBackendBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

let activeRefreshPromise: Promise<string | null> | null = null;

async function refreshStreamAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const storedRefreshToken = localStorage.getItem("refresh_token");
    if (!storedRefreshToken) return null;

    try {
      const response = await fetch(buildApiUrl("/api/auth/refresh"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });

      if (!response.ok) return null;

      const data = (await response.json()) as {
        accessToken?: string;
        refreshToken?: string;
      };
      if (!data.accessToken) return null;

      localStorage.setItem("access_token", data.accessToken);
      if (data.refreshToken) {
        localStorage.setItem("refresh_token", data.refreshToken);
      }
      return data.accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function fetchNotifications(
  params: FetchNotificationsParams = {},
): Promise<NotificationsListResponse> {
  const queryParams: Record<string, string | number | boolean> = {};
  if (typeof params.unreadOnly === "boolean") {
    queryParams.unreadOnly = params.unreadOnly;
  }
  if (typeof params.limit === "number" && Number.isFinite(params.limit)) {
    queryParams.limit = params.limit;
  }
  if (typeof params.cursor === "number" && Number.isFinite(params.cursor)) {
    queryParams.cursor = params.cursor;
  }

  const res = await AxiosClient.get<NotificationsListResponse>(
    NOTIFICATIONS_BASE_PATH,
    { params: queryParams },
  );

  const data = res.data;
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    unreadCount:
      typeof data?.unreadCount === "number" && Number.isFinite(data.unreadCount)
        ? Math.max(0, Math.floor(data.unreadCount))
        : 0,
    nextCursor:
      typeof data?.nextCursor === "number" && Number.isFinite(data.nextCursor)
        ? data.nextCursor
        : null,
  };
}

export async function markServerNotificationRead(
  id: number,
): Promise<MarkReadResponse> {
  const res = await AxiosClient.patch<MarkReadResponse>(
    `${NOTIFICATIONS_BASE_PATH}/${encodeURIComponent(String(id))}/read`,
  );
  return res.data;
}

export async function markAllServerNotificationsRead(): Promise<MarkAllReadResponse> {
  const res = await AxiosClient.post<MarkAllReadResponse>(
    `${NOTIFICATIONS_BASE_PATH}/read-all`,
  );
  return res.data;
}

/**
 * Connects to `GET /api/notifications/stream` using `fetch` + `ReadableStream`
 * with `Authorization: Bearer <access_token>` (never via URL query string).
 * Refreshes the JWT once via `POST /api/auth/refresh` on HTTP 401.
 */
export async function subscribeNotificationStream({
  signal,
  onReady,
  onNotificationCreated,
  onUnreadCountUpdated,
  onError,
}: SubscribeNotificationStreamOptions): Promise<void> {
  const openStream = (token: string | null) => {
    const headers = new Headers({
      Accept: "text/event-stream",
    });
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return fetch(buildApiUrl(`${NOTIFICATIONS_BASE_PATH}/stream`), {
      method: "GET",
      headers,
      cache: "no-store",
      signal,
    });
  };

  try {
    let token = localStorage.getItem("access_token");
    if (!token) {
      token = await refreshStreamAccessToken();
    }
    if (!token) {
      throw new Error("Missing access token for notification stream");
    }

    let response = await openStream(token);

    if (response.status === 401 && !signal.aborted) {
      const refreshedToken = await refreshStreamAccessToken();
      if (refreshedToken && !signal.aborted) {
        response = await openStream(refreshedToken);
      }
    }

    if (!response.ok) {
      throw new Error(`Notification stream failed with HTTP ${response.status}`);
    }

    if (!response.body) {
      throw new Error("Notification stream response body is unavailable");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const dispatchEvents = (
      events: ReturnType<typeof parseNotificationSseChunk>["events"],
    ) => {
      for (const evt of events) {
        if (evt.event === "ready") {
          onReady?.(evt.data);
        } else if (evt.event === "notification_created") {
          onNotificationCreated?.(evt.data);
        } else if (evt.event === "unread_count_updated") {
          onUnreadCountUpdated?.(evt.data);
        }
      }
    };

    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const { events, remainder } = parseNotificationSseChunk(buffer);
        buffer = remainder;
        dispatchEvents(events);
      }

      if (!signal.aborted) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          const { events } = parseNotificationSseChunk(`${buffer}\n\n`);
          dispatchEvents(events);
        }
        throw new Error("Notification stream closed unexpectedly");
      }
    } finally {
      reader.releaseLock();
    }
  } catch (err) {
    if (signal.aborted) {
      return;
    }
    const error = err instanceof Error ? err : new Error(String(err));
    onError?.(error);
    throw error;
  }
}
