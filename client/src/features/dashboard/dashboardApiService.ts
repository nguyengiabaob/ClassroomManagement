import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import {
  normalizePortfolioSummary,
  type PortfolioSummaryData,
} from "./dashboardHelpers";

export * from "./dashboardHelpers";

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
        : "Không thể tải dữ liệu tổng hợp danh mục dự án.",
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

export async function getPortfolioSummary(
  signal?: AbortSignal,
): Promise<PortfolioSummaryData> {
  const response = await AxiosClient.get<unknown>(
    "/api/dashboard/portfolio-summary",
    { signal },
  );
  return normalizePortfolioSummary(unwrap(response.data));
}

export function getDashboardError(error: unknown, isEn = false): string {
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
    if (status === 401 || status === 403) {
      return isEn
        ? "Please sign in with appropriate permissions to view portfolio analytics."
        : "Bạn không có quyền hoặc phiên đăng nhập đã hết hạn để xem tổng quan danh mục.";
    }
    return isEn
      ? "Unable to connect to the portfolio dashboard API."
      : "Không thể kết nối API tổng quan danh mục dự án. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to load portfolio summary."
      : "Không thể tải tổng hợp danh mục dự án.";
}
