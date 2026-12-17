import {
  computeMaterialStatus,
  loadMaterials,
} from "@/features/Materials/materialsService";
import {
  formatDateVi,
  loadAllAvailableTasks,
} from "@/features/Task/detailTaskData";

export type NotificationCategory = "task" | "material" | "file" | "system";
export type NotificationSeverity = "urgent" | "warning" | "info";
export type NotificationGroup = "Hôm nay" | "Trước đó";

export const NOTIFICATION_CATEGORY_META: Record<
  NotificationCategory,
  { label: string; iconBg: string; iconBorder: string; iconInk: string }
> = {
  task: {
    label: "Công việc",
    iconBg: "#f7efe0",
    iconBorder: "#eadcc0",
    iconInk: "#6d4d13",
  },
  material: {
    label: "Vật tư",
    iconBg: "#eef7f2",
    iconBorder: "#d8e6df",
    iconInk: "#1f6a45",
  },
  file: {
    label: "Hồ sơ",
    iconBg: "#eff4fb",
    iconBorder: "#dce4f3",
    iconInk: "#1d4c85",
  },
  system: {
    label: "Hệ thống",
    iconBg: "#f3f2ee",
    iconBorder: "#e6e4de",
    iconInk: "#5f6368",
  },
};

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  detail: string;
  projectCode?: string;
  timestamp: string;
  group: NotificationGroup;
  targetUrl: string;
  actionLabel: string;
  read: boolean;
}

interface NotificationStateStore {
  readIds: string[];
  dismissedIds: string[];
}

const STORAGE_KEY = "cm_notifications_state_v1";
export const NOTIFICATION_CHANGE_EVENT = "cm-notifications-changed";

function loadStateStore(): NotificationStateStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { readIds: [], dismissedIds: [] };
    const parsed = JSON.parse(raw) as Partial<NotificationStateStore>;
    return {
      readIds: Array.isArray(parsed.readIds)
        ? parsed.readIds.filter((x): x is string => typeof x === "string")
        : [],
      dismissedIds: Array.isArray(parsed.dismissedIds)
        ? parsed.dismissedIds.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return { readIds: [], dismissedIds: [] };
  }
}

function saveStateStore(store: NotificationStateStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(NOTIFICATION_CHANGE_EVENT));
}

function buildDynamicFeed(): Omit<AppNotification, "read">[] {
  const items: Omit<AppNotification, "read">[] = [];

  // 1. Live alerts from Materials inventory
  const materials = loadMaterials();
  for (const mat of materials) {
    const status = computeMaterialStatus(mat);
    if (status === "Chờ giao") {
      items.push({
        id: `mat-wait-${mat.id}`,
        category: "material",
        severity: "urgent",
        title: `${mat.code} · ${mat.name} đã hết tồn kho`,
        detail: `Tồn thực tế 0 / ${mat.plannedQty} ${mat.unit} tại ${mat.zone}${mat.etaDate ? ` · Dự kiến về ${formatDateVi(mat.etaDate)}` : ""}`,
        projectCode: mat.projectCode,
        timestamp: "Hôm nay · 09:15",
        group: "Hôm nay",
        targetUrl: "/materials",
        actionLabel: "Kiểm tra kho",
      });
    } else if (status === "Sắp hết") {
      items.push({
        id: `mat-low-${mat.id}`,
        category: "material",
        severity: "warning",
        title: `${mat.code} · Tồn kho ${mat.name} dưới định mức`,
        detail: `Còn ${mat.stockQty} / ${mat.plannedQty} ${mat.unit} · Nhà cung cấp: ${mat.supplier}`,
        projectCode: mat.projectCode,
        timestamp: "Hôm nay · 08:20",
        group: "Hôm nay",
        targetUrl: "/materials",
        actionLabel: "Bổ sung vật tư",
      });
    }
  }

  // 2. Live alerts from Tasks (pending review or high priority open tasks)
  const tasks = loadAllAvailableTasks();
  for (const task of tasks) {
    if (task.parentTaskId) continue;
    if (task.status === "Chờ nghiệm thu") {
      items.push({
        id: `task-review-${task.projectId}-${task.id}`,
        category: "task",
        severity: "urgent",
        title: `${task.code} · Hạng mục chờ ký nghiệm thu QA/QC`,
        detail: `${task.title} · Phụ trách: ${task.assignee} · Hạn ${formatDateVi(task.dueDate)}`,
        projectCode: task.projectCode,
        timestamp: "Hôm nay · 07:45",
        group: "Hôm nay",
        targetUrl: `/tasks/${task.code}`,
        actionLabel: "Mở nghiệm thu",
      });
    } else if (task.priority === "Cao" && task.status !== "Hoàn thành") {
      items.push({
        id: `task-high-${task.projectId}-${task.id}`,
        category: "task",
        severity: "info",
        title: `${task.code} · Công việc ưu tiên cao đang triển khai (${task.progress}%)`,
        detail: `${task.title} · Hạn hoàn thành ${formatDateVi(task.dueDate)}`,
        projectCode: task.projectCode,
        timestamp: "Hôm qua · 17:10",
        group: "Trước đó",
        targetUrl: `/tasks/${task.code}`,
        actionLabel: "Xem chi tiết",
      });
    }
  }

  // 3. Domain document & system notifications
  items.push(
    {
      id: "file-cad-shopdrawing",
      category: "file",
      severity: "info",
      title: "Cập nhật hồ sơ Shopdrawing kết cấu đài móng Block A",
      detail:
        "Kiểm tra phiên bản bản vẽ mới nhất và biên bản kiểm định thép trước khi nghiệm thu đổ bê tông.",
      projectCode: "HZ-2026",
      timestamp: "Hôm qua · 14:30",
      group: "Trước đó",
      targetUrl: "/files",
      actionLabel: "Mở kho bản vẽ",
    },
    {
      id: "sys-settings-sync",
      category: "system",
      severity: "info",
      title: "Cấu hình cảnh báo tồn kho & quy trình duyệt công việc đang áp dụng",
      detail:
        "Ngưỡng vật tư sắp hết và quy tắc đồng bộ % tiến độ theo trạng thái có thể chỉnh bất kỳ lúc nào.",
      timestamp: "25/10 · 09:00",
      group: "Trước đó",
      targetUrl: "/settings",
      actionLabel: "Mở cài đặt",
    },
  );

  return items;
}

export function loadNotifications(): AppNotification[] {
  const store = loadStateStore();
  const readSet = new Set(store.readIds);
  const dismissedSet = new Set(store.dismissedIds);

  const feed = buildDynamicFeed()
    .filter((item) => !dismissedSet.has(item.id))
    .map((item) => ({
      ...item,
      read: readSet.has(item.id),
    }));

  const unreadCount = feed.filter((item) => !item.read).length;
  console.assert(
    unreadCount >= 0 && unreadCount <= feed.length,
    "Unread notification count must stay within total items",
  );
  return feed;
}

export function getUnreadNotificationCount(): number {
  return loadNotifications().filter((item) => !item.read).length;
}

export function markNotificationRead(id: string, read: boolean): AppNotification[] {
  const store = loadStateStore();
  const readSet = new Set(store.readIds);
  if (read) {
    readSet.add(id);
  } else {
    readSet.delete(id);
  }
  saveStateStore({
    ...store,
    readIds: Array.from(readSet),
  });
  return loadNotifications();
}

export function markAllNotificationsRead(items: AppNotification[]): AppNotification[] {
  const store = loadStateStore();
  const readSet = new Set(store.readIds);
  for (const item of items) {
    readSet.add(item.id);
  }
  saveStateStore({
    ...store,
    readIds: Array.from(readSet),
  });
  return loadNotifications();
}

export function dismissNotification(id: string): AppNotification[] {
  const store = loadStateStore();
  const dismissedSet = new Set(store.dismissedIds);
  dismissedSet.add(id);
  saveStateStore({
    ...store,
    dismissedIds: Array.from(dismissedSet),
  });
  return loadNotifications();
}

export function resetNotificationsFeed(): AppNotification[] {
  saveStateStore({ readIds: [], dismissedIds: [] });
  return loadNotifications();
}
