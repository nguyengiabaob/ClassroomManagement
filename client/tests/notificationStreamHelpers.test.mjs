import assert from "node:assert/strict";
import test from "node:test";

import {
  claimNotificationToast,
  formatNotificationRelativeTime,
  getReconnectDelayMs,
  isNotificationToday,
  isValidNotificationLink,
  mapServerNotificationCategory,
  markAllServerItemsReadInList,
  markServerItemReadInList,
  mergeServerNotifications,
  parseNotificationSseChunk,
  upsertServerNotification,
} from "../src/features/Notifications/notificationStreamHelpers.ts";

function makeNotification(overrides = {}) {
  return {
    id: 101,
    userId: 7,
    actorId: 2,
    type: "task_assigned",
    title: "Bạn được giao công việc mới",
    body: "Kiểm tra tiến độ thi công sàn tầng 3",
    entityType: "task",
    entityId: 42,
    linkUrl: "/tasks/42",
    isRead: false,
    readAt: null,
    createdAt: "2026-12-25T05:00:00.000Z",
    ...overrides,
  };
}

test("parseNotificationSseChunk parses ready, notification_created, and unread_count_updated events", () => {
  const notif = makeNotification({ id: 501 });
  const stream = [
    "event: ready",
    'data: {"unreadCount": 4}',
    "",
    "event: notification_created",
    `data: ${JSON.stringify({ notification: notif, unreadCount: 5 })}`,
    "",
    "event: unread_count_updated",
    'data: {"unreadCount": 2}',
    "",
    "",
  ].join("\n");

  const { events, remainder } = parseNotificationSseChunk(stream);
  assert.equal(remainder, "");
  assert.equal(events.length, 3);

  assert.deepEqual(events[0], {
    event: "ready",
    data: { unreadCount: 4 },
  });
  assert.deepEqual(events[1], {
    event: "notification_created",
    data: { notification: notif, unreadCount: 5 },
  });
  assert.deepEqual(events[2], {
    event: "unread_count_updated",
    data: { unreadCount: 2 },
  });
});

test("parseNotificationSseChunk ignores : ping comment lines and handles chunk boundaries & CRLF", () => {
  const notif = makeNotification({ id: 502, title: "Bình luận mới" });
  const payload = JSON.stringify({ notification: notif, unreadCount: 3 });

  const chunk1 = [
    ": ping",
    "",
    ": keepalive comment",
    "event: notification_created",
    `data: ${payload.slice(0, 28)}`,
  ].join("\r\n");

  const part1 = parseNotificationSseChunk(chunk1);
  assert.equal(part1.events.length, 0);
  assert.ok(part1.remainder.includes("event: notification_created"));

  const chunk2 = `${payload.slice(28)}\r\n\r\n: ping\r\n\r\nevent: unread_count_updated\r\ndata: {"unreadCount": 1}\r\n\r\n`;
  const part2 = parseNotificationSseChunk(part1.remainder + chunk2);

  assert.equal(part2.remainder, "");
  assert.equal(part2.events.length, 2);
  assert.equal(part2.events[0].event, "notification_created");
  assert.equal(part2.events[0].data.notification.id, 502);
  assert.equal(part2.events[0].data.unreadCount, 3);
  assert.deepEqual(part2.events[1], {
    event: "unread_count_updated",
    data: { unreadCount: 1 },
  });
});

test("parseNotificationSseChunk safely skips malformed JSON, unknown events, and invalid payloads", () => {
  const raw = [
    "event: ready",
    "data: {bad json",
    "",
    "event: unknown_event",
    'data: {"foo": "bar"}',
    "",
    "event: notification_created",
    'data: {"notification": {"id": "not-a-number"}, "unreadCount": 1}',
    "",
    "event: ready",
    'data: {"unreadCount": -3}',
    "",
    "",
  ].join("\n");

  const { events, remainder } = parseNotificationSseChunk(raw);
  assert.equal(remainder, "");
  assert.deepEqual(events, [{ event: "ready", data: { unreadCount: 0 } }]);
});

test("mergeServerNotifications and upsertServerNotification deduplicate by id and keep newest first", () => {
  const n1 = makeNotification({
    id: 1,
    title: "Old title",
    isRead: false,
    createdAt: "2026-12-25T03:00:00.000Z",
  });
  const n2 = makeNotification({
    id: 2,
    title: "Middle",
    createdAt: "2026-12-25T04:00:00.000Z",
  });
  const n3 = makeNotification({
    id: 3,
    title: "Newest",
    createdAt: "2026-12-25T05:00:00.000Z",
  });
  const n1Updated = makeNotification({
    id: 1,
    title: "Updated title",
    isRead: true,
    readAt: "2026-12-25T05:10:00.000Z",
    createdAt: "2026-12-25T03:00:00.000Z",
  });

  const merged = mergeServerNotifications([n1, n2], [n3, n1Updated]);
  assert.deepEqual(
    merged.map((item) => item.id),
    [3, 2, 1],
  );
  assert.equal(merged[2].title, "Updated title");
  assert.equal(merged[2].isRead, true);

  const upserted = upsertServerNotification(merged, makeNotification({
    id: 4,
    createdAt: "2026-12-25T06:00:00.000Z",
  }), 3);
  assert.deepEqual(
    upserted.map((item) => item.id),
    [4, 3, 2],
  );
});

test("markServerItemReadInList and markAllServerItemsReadInList update immutably", () => {
  const items = [
    makeNotification({ id: 10, isRead: false }),
    makeNotification({ id: 11, isRead: false }),
  ];

  const afterOne = markServerItemReadInList(
    items,
    10,
    "2026-12-25T06:00:00.000Z",
  );
  assert.notEqual(afterOne, items);
  assert.equal(afterOne[0].isRead, true);
  assert.equal(afterOne[0].readAt, "2026-12-25T06:00:00.000Z");
  assert.equal(afterOne[1].isRead, false);

  // Idempotent when already marked read with same timestamp
  const unchanged = markServerItemReadInList(
    afterOne,
    10,
    "2026-12-25T06:00:00.000Z",
  );
  assert.equal(unchanged, afterOne);

  const afterAll = markAllServerItemsReadInList(
    afterOne,
    "2026-12-25T06:05:00.000Z",
  );
  assert.equal(afterAll.every((item) => item.isRead), true);
  assert.equal(afterAll[1].readAt, "2026-12-25T06:05:00.000Z");
  assert.equal(markAllServerItemsReadInList(afterAll), afterAll);
});

test("getReconnectDelayMs follows 2s -> 5s -> 15s -> 30s backoff and clamps at 30s", () => {
  assert.equal(getReconnectDelayMs(0), 2_000);
  assert.equal(getReconnectDelayMs(1), 5_000);
  assert.equal(getReconnectDelayMs(2), 15_000);
  assert.equal(getReconnectDelayMs(3), 30_000);
  assert.equal(getReconnectDelayMs(10), 30_000);
  assert.equal(getReconnectDelayMs(-2), 2_000);
});

test("isValidNotificationLink, mapServerNotificationCategory, relative time, and toast dedupe work accurately", () => {
  assert.equal(isValidNotificationLink("/tasks/42"), true);
  assert.equal(isValidNotificationLink("/projects/7?tab=tasks"), true);
  assert.equal(isValidNotificationLink("//evil.example/phish"), false);
  assert.equal(isValidNotificationLink("javascript:alert(1)"), false);
  assert.equal(isValidNotificationLink("https://evil.example"), false);
  assert.equal(isValidNotificationLink(""), false);
  assert.equal(isValidNotificationLink(null), false);

  assert.equal(
    mapServerNotificationCategory({ type: "task_assigned", entityType: "task" }),
    "task",
  );
  assert.equal(
    mapServerNotificationCategory({ type: "low_stock", entityType: "material" }),
    "material",
  );
  assert.equal(
    mapServerNotificationCategory({ type: "file_shared", entityType: "file" }),
    "file",
  );
  assert.equal(
    mapServerNotificationCategory({ type: "announcement", entityType: null }),
    "system",
  );

  const now = new Date("2026-12-25T10:00:00.000Z");
  assert.equal(
    formatNotificationRelativeTime("2026-12-25T09:59:45.000Z", "vi", now),
    "Vừa xong",
  );
  assert.equal(
    formatNotificationRelativeTime("2026-12-25T09:59:45.000Z", "en", now),
    "Just now",
  );
  assert.equal(
    formatNotificationRelativeTime("2026-12-25T09:45:00.000Z", "vi", now),
    "15 phút trước",
  );
  assert.equal(
    formatNotificationRelativeTime("2026-12-25T07:00:00.000Z", "en", now),
    "3h ago",
  );
  assert.equal(isNotificationToday("2026-12-25T09:00:00.000Z", now), true);
  assert.equal(isNotificationToday("2026-12-20T09:00:00.000Z", now), false);

  const seen = new Map();
  assert.equal(claimNotificationToast(seen, 99, 1_000, 60_000), true);
  assert.equal(claimNotificationToast(seen, 99, 5_000, 60_000), false);
  assert.equal(claimNotificationToast(seen, 99, 70_000, 60_000), true);
});
