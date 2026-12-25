export interface ServerNotificationItem {
  id: number;
  userId: number;
  actorId: number | null;
  type: string;
  title: string;
  body: string;
  entityType: string | null;
  entityId: number | null;
  linkUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponse {
  items: ServerNotificationItem[];
  unreadCount: number;
  nextCursor: number | null;
}

export interface MarkReadResponse {
  id: number;
  isRead: boolean;
  readAt: string;
  unreadCount: number;
}

export interface MarkAllReadResponse {
  updatedCount: number;
  unreadCount: number;
}

export type NotificationConnectionStatus =
  | "live"
  | "polling"
  | "connecting"
  | "offline";

export type NotificationSseEvent =
  | {
      event: "ready";
      data: { unreadCount: number };
    }
  | {
      event: "notification_created";
      data: { notification: ServerNotificationItem; unreadCount: number };
    }
  | {
      event: "unread_count_updated";
      data: { unreadCount: number };
    };

export type NotificationVisualCategory = "task" | "material" | "file" | "system";

const RECONNECT_BACKOFF_MS = [2_000, 5_000, 15_000, 30_000] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidServerNotificationItem(
  value: unknown,
): value is ServerNotificationItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "number" &&
    Number.isFinite(value.id) &&
    typeof value.title === "string" &&
    typeof value.body === "string" &&
    typeof value.isRead === "boolean" &&
    typeof value.createdAt === "string"
  );
}

/**
 * Incrementally parses SSE blocks separated by a blank line (`\n\n` or `\r\n\r\n`).
 * Ignores SSE comment lines (e.g. `: ping`) and preserves trailing incomplete chunks.
 */
export function parseNotificationSseChunk(buffer: string): {
  events: NotificationSseEvent[];
  remainder: string;
} {
  if (!buffer) {
    return { events: [], remainder: "" };
  }

  const normalized = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const events: NotificationSseEvent[] = [];

  let cursor = 0;
  while (true) {
    const boundary = normalized.indexOf("\n\n", cursor);
    if (boundary === -1) {
      break;
    }

    const rawBlock = normalized.slice(cursor, boundary);
    cursor = boundary + 2;

    if (!rawBlock.trim()) continue;

    let eventName = "";
    const dataLines: string[] = [];

    for (const line of rawBlock.split("\n")) {
      if (!line || line.startsWith(":")) {
        continue;
      }
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const rawValue = line.slice(5);
        dataLines.push(rawValue.startsWith(" ") ? rawValue.slice(1) : rawValue);
      }
    }

    if (!eventName || dataLines.length === 0) {
      continue;
    }

    const rawJson = dataLines.join("\n").trim();
    if (!rawJson) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      continue;
    }

    if (!isRecord(parsed)) continue;

    if (
      eventName === "ready" &&
      typeof parsed.unreadCount === "number" &&
      Number.isFinite(parsed.unreadCount)
    ) {
      events.push({
        event: "ready",
        data: { unreadCount: Math.max(0, Math.floor(parsed.unreadCount)) },
      });
    } else if (
      eventName === "unread_count_updated" &&
      typeof parsed.unreadCount === "number" &&
      Number.isFinite(parsed.unreadCount)
    ) {
      events.push({
        event: "unread_count_updated",
        data: { unreadCount: Math.max(0, Math.floor(parsed.unreadCount)) },
      });
    } else if (
      eventName === "notification_created" &&
      isValidServerNotificationItem(parsed.notification) &&
      typeof parsed.unreadCount === "number" &&
      Number.isFinite(parsed.unreadCount)
    ) {
      events.push({
        event: "notification_created",
        data: {
          notification: parsed.notification,
          unreadCount: Math.max(0, Math.floor(parsed.unreadCount)),
        },
      });
    }
  }

  return {
    events,
    remainder: normalized.slice(cursor),
  };
}

function compareNewestFirst(
  a: ServerNotificationItem,
  b: ServerNotificationItem,
): number {
  const timeA = Date.parse(a.createdAt);
  const timeB = Date.parse(b.createdAt);
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeB - timeA;
  }
  return b.id - a.id;
}

/**
 * Deduplicates and merges incoming server notifications with existing ones,
 * keeping incoming updates on id collisions and ordering newest first.
 */
export function mergeServerNotifications(
  existing: ServerNotificationItem[],
  incoming: ServerNotificationItem[],
  maxItems?: number,
): ServerNotificationItem[] {
  const byId = new Map<number, ServerNotificationItem>();

  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }

  const merged = Array.from(byId.values()).sort(compareNewestFirst);
  if (typeof maxItems === "number" && maxItems > 0 && merged.length > maxItems) {
    return merged.slice(0, maxItems);
  }
  return merged;
}

/**
 * Upserts a single live notification at the top of the list without duplicates.
 */
export function upsertServerNotification(
  existing: ServerNotificationItem[],
  incoming: ServerNotificationItem,
  maxItems?: number,
): ServerNotificationItem[] {
  return mergeServerNotifications(existing, [incoming], maxItems);
}

/**
 * Marks a single server notification as read immutably.
 */
export function markServerItemReadInList(
  items: ServerNotificationItem[],
  id: number,
  readAt: string | null = new Date().toISOString(),
): ServerNotificationItem[] {
  let changed = false;
  const next = items.map((item) => {
    if (item.id !== id) return item;
    if (item.isRead && item.readAt === readAt) return item;
    changed = true;
    return {
      ...item,
      isRead: true,
      readAt: readAt ?? item.readAt ?? new Date().toISOString(),
    };
  });
  return changed ? next : items;
}

/**
 * Marks all server notifications in the list as read immutably.
 */
export function markAllServerItemsReadInList(
  items: ServerNotificationItem[],
  readAt: string = new Date().toISOString(),
): ServerNotificationItem[] {
  let changed = false;
  const next = items.map((item) => {
    if (item.isRead) return item;
    changed = true;
    return {
      ...item,
      isRead: true,
      readAt: item.readAt ?? readAt,
    };
  });
  return changed ? next : items;
}

/**
 * Returns the exponential backoff delay for SSE reconnect attempts:
 * 2s -> 5s -> 15s -> 30s (capped).
 */
export function getReconnectDelayMs(attempt: number): number {
  const safeIndex = Math.max(
    0,
    Math.min(Math.floor(attempt), RECONNECT_BACKOFF_MS.length - 1),
  );
  return RECONNECT_BACKOFF_MS[safeIndex];
}

/**
 * Validates that a notification linkUrl is a safe in-app relative path.
 */
export function isValidNotificationLink(
  url: string | null | undefined,
): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return trimmed.startsWith("/") && !trimmed.startsWith("//");
}

/**
 * Maps backend notification `type` / `entityType` strings to UI category icons.
 */
export function mapServerNotificationCategory(
  item: Pick<ServerNotificationItem, "type" | "entityType">,
): NotificationVisualCategory {
  const haystack = `${item.entityType ?? ""} ${item.type ?? ""}`.toLowerCase();
  if (/material|inventory|stock|warehouse|vat.?tu/.test(haystack)) {
    return "material";
  }
  if (/file|document|drawing|share|attachment|folder/.test(haystack)) {
    return "file";
  }
  if (/task|project|workflow|comment|mention|assign|review|approval/.test(haystack)) {
    return "task";
  }
  return "system";
}

/**
 * Formats an ISO timestamp into a concise localized relative string (`vi` or `en`).
 */
export function formatNotificationRelativeTime(
  isoString: string | null | undefined,
  language = "vi",
  now: Date = new Date(),
): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (language === "en") {
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(date);
  }

  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

/**
 * Checks if an ISO timestamp falls on the same local calendar day as `now`.
 */
export function isNotificationToday(
  isoString: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isoString) return false;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

/**
 * Tracks recently toasted notification IDs in a bounded map to prevent duplicate toasts.
 */
export function claimNotificationToast(
  seenMap: Map<number, number>,
  id: number,
  nowMs: number = Date.now(),
  ttlMs = 60_000,
): boolean {
  for (const [existingId, ts] of seenMap.entries()) {
    if (nowMs - ts > ttlMs) {
      seenMap.delete(existingId);
    }
  }

  if (seenMap.has(id)) {
    return false;
  }

  seenMap.set(id, nowMs);
  return true;
}
