export type BackendTaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type BackendTaskPriority =
  | "LOWEST"
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "HIGHEST";
export type BackendTaskType = "TASK" | "STORY" | "BUG" | "EPIC" | "SUBTASK";

export type UiTaskStatus =
  | "Cần làm"
  | "Đang thực hiện"
  | "Chờ nghiệm thu"
  | "Hoàn thành";

export type UiTaskPriority = "Thấp" | "Trung bình" | "Cao";

export interface BackendTaskItem {
  id: number;
  key: string;
  projectId: number;
  summary: string;
  description: string;
  type: BackendTaskType;
  status: BackendTaskStatus;
  priority: BackendTaskPriority;
  assigneeId: number | null;
  reporterId: number | null;
  parentTaskId: number | null;
  milestoneId: number | null;
  labels: string[];
  dueDate: string;
  storyPoints: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export const BACKEND_TASK_STATUSES: BackendTaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
];

export const BACKEND_TASK_PRIORITIES: BackendTaskPriority[] = [
  "LOWEST",
  "LOW",
  "MEDIUM",
  "HIGH",
  "HIGHEST",
];

export const BACKEND_TASK_TYPES: BackendTaskType[] = [
  "TASK",
  "STORY",
  "BUG",
  "EPIC",
  "SUBTASK",
];

export function backendStatusToUi(status?: string | null): UiTaskStatus {
  switch (String(status ?? "").trim().toUpperCase()) {
    case "IN_PROGRESS":
      return "Đang thực hiện";
    case "IN_REVIEW":
      return "Chờ nghiệm thu";
    case "DONE":
      return "Hoàn thành";
    case "TODO":
    default:
      return "Cần làm";
  }
}

export function uiStatusToBackend(status?: string | null): BackendTaskStatus {
  const normalized = String(status ?? "").trim();
  const upper = normalized.toUpperCase();
  if (
    upper === "TODO" ||
    upper === "IN_PROGRESS" ||
    upper === "IN_REVIEW" ||
    upper === "DONE"
  ) {
    return upper;
  }

  switch (normalized) {
    case "Đang thực hiện":
      return "IN_PROGRESS";
    case "Chờ nghiệm thu":
      return "IN_REVIEW";
    case "Hoàn thành":
      return "DONE";
    case "Cần làm":
    default:
      return "TODO";
  }
}

export function backendPriorityToUi(priority?: string | null): UiTaskPriority {
  switch (String(priority ?? "").trim().toUpperCase()) {
    case "HIGHEST":
    case "HIGH":
      return "Cao";
    case "LOW":
    case "LOWEST":
      return "Thấp";
    case "MEDIUM":
    default:
      return "Trung bình";
  }
}

export function backendPriorityLabel(
  priority?: string | null,
  isEn = false,
): string {
  switch (String(priority ?? "").trim().toUpperCase()) {
    case "HIGHEST":
      return isEn ? "Highest" : "Rất cao";
    case "HIGH":
      return isEn ? "High" : "Cao";
    case "LOW":
      return isEn ? "Low" : "Thấp";
    case "LOWEST":
      return isEn ? "Lowest" : "Rất thấp";
    case "MEDIUM":
    default:
      return isEn ? "Medium" : "Trung bình";
  }
}

export function uiPriorityToBackend(
  priority?: string | null,
): BackendTaskPriority {
  const normalized = String(priority ?? "").trim();
  const upper = normalized.toUpperCase();
  if (
    upper === "LOWEST" ||
    upper === "LOW" ||
    upper === "MEDIUM" ||
    upper === "HIGH" ||
    upper === "HIGHEST"
  ) {
    return upper;
  }

  switch (normalized) {
    case "Rất cao":
      return "HIGHEST";
    case "Cao":
      return "HIGH";
    case "Thấp":
      return "LOW";
    case "Rất thấp":
      return "LOWEST";
    case "Trung bình":
    default:
      return "MEDIUM";
  }
}

export function normalizeBackendTaskType(
  type?: string | null,
): BackendTaskType {
  switch (String(type ?? "").trim().toUpperCase()) {
    case "STORY":
      return "STORY";
    case "BUG":
      return "BUG";
    case "EPIC":
      return "EPIC";
    case "SUBTASK":
      return "SUBTASK";
    case "TASK":
    default:
      return "TASK";
  }
}

export function backendTypeToLabel(type?: string | null, isEn = false): string {
  switch (normalizeBackendTaskType(type)) {
    case "STORY":
      return isEn ? "Story" : "Hạng mục";
    case "BUG":
      return isEn ? "Bug" : "Sự cố";
    case "EPIC":
      return isEn ? "Epic" : "Giai đoạn";
    case "SUBTASK":
      return isEn ? "Subtask" : "Việc con";
    case "TASK":
    default:
      return isEn ? "Task" : "Công việc";
  }
}

export function statusToDefaultProgress(status: BackendTaskStatus): number {
  switch (status) {
    case "DONE":
      return 100;
    case "IN_REVIEW":
      return 85;
    case "IN_PROGRESS":
      return 45;
    case "TODO":
    default:
      return 0;
  }
}

export function prioritySortRank(priority: BackendTaskPriority): number {
  switch (priority) {
    case "HIGHEST":
      return 0;
    case "HIGH":
      return 1;
    case "MEDIUM":
      return 2;
    case "LOW":
      return 3;
    case "LOWEST":
    default:
      return 4;
  }
}

export function statusSortRank(status: BackendTaskStatus): number {
  switch (status) {
    case "IN_PROGRESS":
      return 0;
    case "IN_REVIEW":
      return 1;
    case "TODO":
      return 2;
    case "DONE":
    default:
      return 3;
  }
}

function toIsoDateOnly(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
}

function toNullablePositiveInt(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function normalizeBackendTask(value: unknown): BackendTaskItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu công việc không hợp lệ.");
  }

  const raw = value as Record<string, unknown>;
  const id = Number(raw.id ?? 0);
  const projectId = Number(raw.projectId ?? raw.project_id ?? 0);
  const status = uiStatusToBackend(
    typeof raw.status === "string" ? raw.status : "TODO",
  );
  const priority = uiPriorityToBackend(
    typeof raw.priority === "string" ? raw.priority : "MEDIUM",
  );
  const type = normalizeBackendTaskType(
    typeof raw.type === "string" ? raw.type : "TASK",
  );

  const rawPoints = raw.storyPoints ?? raw.story_points;
  const parsedPoints =
    rawPoints === null || rawPoints === undefined || rawPoints === ""
      ? null
      : Number(rawPoints);
  const storyPoints =
    parsedPoints !== null && Number.isFinite(parsedPoints) && parsedPoints >= 0
      ? parsedPoints
      : null;

  const key =
    typeof raw.key === "string" && raw.key.trim()
      ? raw.key.trim()
      : typeof raw.code === "string" && raw.code.trim()
        ? raw.code.trim()
        : `TASK-${id || 1}`;

  const summary =
    typeof raw.summary === "string" && raw.summary.trim()
      ? raw.summary.trim()
      : typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : "Công việc chưa đặt tên";

  return {
    id,
    key,
    projectId,
    summary,
    description: typeof raw.description === "string" ? raw.description : "",
    type,
    status,
    priority,
    assigneeId: toNullablePositiveInt(raw.assigneeId ?? raw.assignee_id),
    reporterId: toNullablePositiveInt(raw.reporterId ?? raw.reporter_id),
    parentTaskId: toNullablePositiveInt(
      raw.parentTaskId ?? raw.parentId ?? raw.parent_task_id,
    ),
    milestoneId: toNullablePositiveInt(raw.milestoneId ?? raw.milestone_id),
    labels: toStringList(raw.labels),
    dueDate: toIsoDateOnly(raw.dueDate ?? raw.due_date),
    storyPoints,
    createdAt:
      typeof raw.createdAt === "string"
        ? raw.createdAt
        : typeof raw.created_at === "string"
          ? raw.created_at
          : undefined,
    updatedAt:
      typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : typeof raw.updated_at === "string"
          ? raw.updated_at
          : undefined,
  };
}
