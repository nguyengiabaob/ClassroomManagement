import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import {
  normalizeProjectPnl,
  type ProjectPnlData,
} from "./projectPnlHelpers";

export * from "./projectPnlHelpers";

function unwrap(value: unknown): unknown {
  if (
    value &&
    typeof value === "object" &&
    "success" in value &&
    (value as { success?: unknown }).success === false
  ) {
    const msg = (value as { message?: unknown }).message;
    throw new Error(
      typeof msg === "string" && msg.trim()
        ? msg
        : "Không thể tải báo cáo Lãi/Lỗ (P&L) của dự án.",
    );
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("data" in record && record.data !== undefined) {
      return record.data;
    }
  }
  return value;
}

export async function getProjectPnl(
  projectId: number | string,
  signal?: AbortSignal,
): Promise<ProjectPnlData> {
  const response = await AxiosClient.get<unknown>(
    `/api/project/${String(projectId).trim()}/pnl`,
    { signal },
  );
  return normalizeProjectPnl(unwrap(response.data));
}

export function getProjectPnlError(error: unknown, isEn = false): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    const message: unknown = error.response?.data?.message;
    if (typeof message === "string" && message.trim()) return message;
    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === "string")
    ) {
      return message.join(". ");
    }
    if (status === 403) {
      return isEn
        ? "You do not have permission to view this project's P&L report."
        : "Bạn không có quyền xem báo cáo Lãi/Lỗ của dự án này.";
    }
    if (status === 404) {
      return isEn
        ? "Project P&L report was not found."
        : "Không tìm thấy báo cáo Lãi/Lỗ của dự án.";
    }
    return isEn
      ? "Unable to load project P&L data. Please try again."
      : "Không thể kết nối API báo cáo Lãi/Lỗ (P&L). Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process P&L data."
      : "Không thể xử lý dữ liệu P&L.";
}
