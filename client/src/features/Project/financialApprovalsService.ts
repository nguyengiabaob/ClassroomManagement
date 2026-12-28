import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import { formatVnd } from "./projectOverviewHelpers";

export type PendingApprovalEntityType =
  | "QUOTATION"
  | "EXPENSE"
  | "MATERIAL_TRANSACTION"
  | "LABOR_SETTLEMENT"
  | "SUBCONTRACT_ACCEPTANCE";

export interface PendingApprovalItem {
  entityType: PendingApprovalEntityType;
  entityId: number;
  projectId: number;
  projectName: string;
  projectCode?: string | null;
  title: string;
  amountNet: number;
  vatAmount: number;
  status: string;
  needsDirectorApproval: boolean;
  createdAt: string;
}

export interface PendingApprovalsResponse {
  items: PendingApprovalItem[];
  total: number;
}

export interface ApprovalDecisionPayload {
  action: "APPROVE" | "REJECT";
  reason?: string;
}

export interface ApprovalDecisionResponse {
  entityType: PendingApprovalEntityType;
  entityId: number;
  projectId: number;
  action: "APPROVE" | "REJECT";
  status: string;
  result: unknown;
}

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
        : "Yêu cầu phê duyệt không thành công.",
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

function toNum(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toOptStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function normalizePendingApprovalEntityType(
  value: unknown,
): PendingApprovalEntityType {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "QUOTATION":
      return "QUOTATION";
    case "MATERIAL_TRANSACTION":
      return "MATERIAL_TRANSACTION";
    case "LABOR_SETTLEMENT":
      return "LABOR_SETTLEMENT";
    case "SUBCONTRACT_ACCEPTANCE":
      return "SUBCONTRACT_ACCEPTANCE";
    case "EXPENSE":
    default:
      return "EXPENSE";
  }
}

export function normalizePendingApprovalItem(
  value: unknown,
): PendingApprovalItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    entityType: normalizePendingApprovalEntityType(
      raw.entityType ?? raw.entity_type,
    ),
    entityId: Math.max(0, Math.trunc(toNum(raw.entityId ?? raw.entity_id, 0))),
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    projectName:
      toOptStr(raw.projectName ?? raw.project_name) ?? "Dự án công trình",
    projectCode: toOptStr(raw.projectCode ?? raw.project_code),
    title: toOptStr(raw.title) ?? "Chứng từ chờ duyệt",
    amountNet: toNum(raw.amountNet ?? raw.amount_net, 0),
    vatAmount: toNum(raw.vatAmount ?? raw.vat_amount, 0),
    status: toOptStr(raw.status) ?? "PENDING",
    needsDirectorApproval: Boolean(
      raw.needsDirectorApproval ?? raw.needs_director_approval ?? false,
    ),
    createdAt:
      toOptStr(raw.createdAt ?? raw.created_at) ?? new Date().toISOString(),
  };
}

function normalizePendingApprovalsResponse(
  value: unknown,
): PendingApprovalsResponse {
  const payload = unwrap(value);
  if (Array.isArray(payload)) {
    const items = payload.map(normalizePendingApprovalItem);
    return { items, total: items.length };
  }
  if (!payload || typeof payload !== "object") {
    return { items: [], total: 0 };
  }
  const record = payload as Record<string, unknown>;
  const rawItems = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.data)
      ? record.data
      : [];
  const items = rawItems.map(normalizePendingApprovalItem);
  return {
    items,
    total: Math.max(items.length, Math.trunc(toNum(record.total, items.length))),
  };
}

export async function getProjectPendingApprovals(
  projectId: number | string,
  signal?: AbortSignal,
): Promise<PendingApprovalsResponse> {
  const response = await AxiosClient.get<unknown>(
    `/api/projects/${String(projectId).trim()}/approvals/pending`,
    { signal },
  );
  return normalizePendingApprovalsResponse(response.data);
}

export async function getGlobalPendingApprovals(
  signal?: AbortSignal,
): Promise<PendingApprovalsResponse> {
  const response = await AxiosClient.get<unknown>("/api/approvals/pending", {
    signal,
  });
  return normalizePendingApprovalsResponse(response.data);
}

export async function submitApprovalDecision(
  projectId: number | string,
  entityType: PendingApprovalEntityType,
  entityId: number,
  payload: ApprovalDecisionPayload,
): Promise<ApprovalDecisionResponse> {
  const body: ApprovalDecisionPayload = {
    action: payload.action,
    ...(payload.reason?.trim() ? { reason: payload.reason.trim() } : {}),
  };
  const response = await AxiosClient.post<unknown>(
    `/api/projects/${String(projectId).trim()}/approvals/${entityType}/${entityId}/decision`,
    body,
  );
  const raw = unwrap(response.data) as Record<string, unknown>;
  return {
    entityType: normalizePendingApprovalEntityType(
      raw.entityType ?? entityType,
    ),
    entityId: Math.trunc(toNum(raw.entityId, entityId)),
    projectId: Math.trunc(toNum(raw.projectId, Number(projectId) || 0)),
    action:
      String(raw.action ?? payload.action).toUpperCase() === "REJECT"
        ? "REJECT"
        : "APPROVE",
    status: toOptStr(raw.status) ?? "",
    result: raw.result,
  };
}

/**
 * Extracts structured Phase 5A financial error codes (403 DIRECTOR_APPROVAL_REQUIRED,
 * 409 MATERIAL_POLICY_LOCKED) into clean localized messages. Returns null if not a known code.
 */
export function parseFinancialApiError(
  error: unknown,
  isEn = false,
): string | null {
  if (!isAxiosError(error)) return null;
  const status = error.response?.status;
  const data = error.response?.data as Record<string, unknown> | undefined;
  const code = typeof data?.code === "string" ? data.code.trim().toUpperCase() : "";

  if (status === 403 && code === "DIRECTOR_APPROVAL_REQUIRED") {
    const threshold = Number(data?.threshold);
    const amountNet = Number(data?.amountNet);
    const hasThreshold = Number.isFinite(threshold) && threshold > 0;
    const hasAmount = Number.isFinite(amountNet) && amountNet > 0;
    if (hasAmount && hasThreshold) {
      return isEn
        ? `Director (ADMIN) approval required: net amount ${formatVnd(amountNet)} exceeds threshold ${formatVnd(threshold)}.`
        : `Cần Giám đốc (ADMIN) duyệt: giá trị trước VAT (${formatVnd(amountNet)}) vượt ngưỡng duyệt ${formatVnd(threshold)}.`;
    }
    if (hasThreshold) {
      return isEn
        ? `Director (ADMIN) approval required for amounts above ${formatVnd(threshold)}.`
        : `Cần Giám đốc (ADMIN) duyệt cho chứng từ vượt ngưỡng ${formatVnd(threshold)}.`;
    }
    return isEn
      ? "Director (ADMIN) approval is required for this item."
      : "Chứng từ vượt ngưỡng phê duyệt — cần Giám đốc (ADMIN) duyệt.";
  }

  if (status === 409 && code === "MATERIAL_POLICY_LOCKED") {
    return isEn
      ? "Material costing policy is locked because this project already has posted material vouchers."
      : "Chính sách hạch toán vật tư đã bị khóa vì dự án đã có phiếu vật tư được ghi sổ (POSTED).";
  }

  return null;
}

export function isMaterialPolicyLockedError(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const data = error.response?.data as Record<string, unknown> | undefined;
  return (
    error.response?.status === 409 &&
    typeof data?.code === "string" &&
    data.code.trim().toUpperCase() === "MATERIAL_POLICY_LOCKED"
  );
}

export function getApprovalError(error: unknown, isEn = false): string {
  const structured = parseFinancialApiError(error, isEn);
  if (structured) return structured;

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
        ? "You do not have permission to approve or reject this item."
        : "Bạn không có quyền phê duyệt hoặc từ chối chứng từ này.";
    }
    if (status === 404) {
      return isEn
        ? "Pending approval item was not found or already processed."
        : "Không tìm thấy chứng từ chờ duyệt hoặc đã được xử lý.";
    }
    if (status === 409) {
      return isEn
        ? "This item can no longer be modified in its current state."
        : "Trạng thái hiện tại của chứng từ không cho phép thực hiện thao tác này.";
    }
  }

  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process approval decision."
      : "Không thể xử lý yêu cầu phê duyệt.";
}

export function getApprovalEntityMeta(
  entityType: PendingApprovalEntityType,
  isEn = false,
): {
  label: string;
  tone: "quotation" | "expense" | "material" | "labor" | "subcontract";
} {
  switch (entityType) {
    case "QUOTATION":
      return {
        label: isEn ? "Quotation" : "Báo giá",
        tone: "quotation",
      };
    case "MATERIAL_TRANSACTION":
      return {
        label: isEn ? "Material Voucher" : "Phiếu vật tư",
        tone: "material",
      };
    case "LABOR_SETTLEMENT":
      return {
        label: isEn ? "Labor Settlement" : "Chốt công / Lương",
        tone: "labor",
      };
    case "SUBCONTRACT_ACCEPTANCE":
      return {
        label: isEn ? "Subcontract Acceptance" : "Nghiệm thu khoán",
        tone: "subcontract",
      };
    case "EXPENSE":
    default:
      return {
        label: isEn ? "Expense" : "Khoản chi",
        tone: "expense",
      };
  }
}
