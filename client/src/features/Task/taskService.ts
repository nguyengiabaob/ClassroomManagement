import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import {
  normalizeBackendTask,
  type BackendTaskItem,
  type BackendTaskPriority,
  type BackendTaskStatus,
  type BackendTaskType,
} from "./taskMappers";

export * from "./taskMappers";

export interface GetTasksParams {
  projectId?: number;
  milestoneId?: number;
  search?: string;
  status?: BackendTaskStatus;
  type?: BackendTaskType;
  priority?: BackendTaskPriority;
  assigneeId?: number;
  page?: number;
  pageSize?: number;
}

export interface ListTasksResponse {
  data: BackendTaskItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CreateTaskData {
  projectId: number;
  summary: string;
  description?: string;
  type?: BackendTaskType;
  status?: BackendTaskStatus;
  priority?: BackendTaskPriority;
  assigneeId?: number | null;
  parentTaskId?: number | null;
  milestoneId?: number | null;
  labels?: string[];
  dueDate?: string | null;
  storyPoints?: number | null;
}

export type UpdateTaskData = Partial<Omit<CreateTaskData, "projectId">>;

const basePath = "/api/task";

function unwrapTaskObject(value: unknown): unknown {
  if (
    value &&
    typeof value === "object" &&
    "success" in value &&
    (value as { success?: unknown }).success === false
  ) {
    throw new Error("Yêu cầu công việc không thành công.");
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.data && typeof record.data === "object" && !Array.isArray(record.data)) {
      return record.data;
    }
    if (record.task && typeof record.task === "object") {
      return record.task;
    }
  }
  return value;
}

export async function getTasks(
  params?: GetTasksParams,
  signal?: AbortSignal,
): Promise<ListTasksResponse> {
  const cleanParams: Record<string, unknown> = {};
  if (params) {
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null && val !== "") {
        cleanParams[key] = val;
      }
    }
  }

  const response = await AxiosClient.get<unknown>(`${basePath}/getTasks`, {
    params: cleanParams,
    signal,
  });

  const payload = response.data;
  if (Array.isArray(payload)) {
    const mapped = payload.map(normalizeBackendTask);
    return {
      data: mapped,
      page: 1,
      pageSize: mapped.length || 20,
      total: mapped.length,
      totalPages: 1,
    };
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("Danh sách công việc không hợp lệ.");
  }

  const record = payload as Record<string, unknown>;
  const rows = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.items)
      ? record.items
      : null;

  if (!rows) {
    throw new Error("Danh sách công việc không hợp lệ.");
  }

  const mapped = rows.map(normalizeBackendTask);
  return {
    data: mapped,
    page: Number(record.page ?? 1) || 1,
    pageSize: Number(record.pageSize ?? mapped.length) || 20,
    total: Number(record.total ?? mapped.length) || 0,
    totalPages: Number(record.totalPages ?? 1) || 1,
  };
}

export async function getTaskById(
  id: number,
  signal?: AbortSignal,
): Promise<BackendTaskItem> {
  const response = await AxiosClient.get<unknown>(`${basePath}/getTask/${id}`, {
    signal,
  });
  return normalizeBackendTask(unwrapTaskObject(response.data));
}

export async function createTask(
  data: CreateTaskData,
): Promise<BackendTaskItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/createTask`,
    data,
  );
  return normalizeBackendTask(unwrapTaskObject(response.data));
}

export async function updateTask(
  id: number,
  data: UpdateTaskData,
): Promise<BackendTaskItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/updateTask/${id}`,
    data,
  );
  return normalizeBackendTask(unwrapTaskObject(response.data));
}

export async function deleteTask(id: number): Promise<void> {
  await AxiosClient.post<void>(`${basePath}/deleteTask/${id}`);
}

export function getTaskError(error: unknown, isEn = false): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    const message: unknown = error.response?.data?.message;

    if (typeof message === "string" && message.trim()) {
      return message;
    }
    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === "string")
    ) {
      return message.join(". ");
    }
    if (status === 403) {
      return isEn
        ? "You do not have permission to modify tasks in this project."
        : "Bạn không có quyền thực hiện thao tác công việc trong dự án này.";
    }
    if (status === 404) {
      return isEn
        ? "Task not found or already deleted."
        : "Không tìm thấy công việc hoặc công việc đã bị xóa.";
    }
    return isEn
      ? "Unable to connect to the task API. Please try again."
      : "Không thể kết nối API công việc. Vui lòng thử lại.";
  }

  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to load tasks."
      : "Không thể tải dữ liệu công việc.";
}
