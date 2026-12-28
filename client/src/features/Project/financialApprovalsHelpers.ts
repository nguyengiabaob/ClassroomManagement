import { isAxiosError } from "axios";
import { formatVnd } from "./projectOverviewHelpers.ts";
import type { ProjectFinancialPermissions } from "./projectPermissionsHelpers.ts";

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
  needsDirectorApproval: boolean | null;
  createdAt: string;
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
  const rawNeedsDirector =
    raw.needsDirectorApproval ?? raw.needs_director_approval;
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
    needsDirectorApproval:
      rawNeedsDirector === null || rawNeedsDirector === undefined
        ? null
        : Boolean(rawNeedsDirector),
    createdAt:
      toOptStr(raw.createdAt ?? raw.created_at) ?? new Date().toISOString(),
  };
}

/**
 * Fail-closed pending approval eligibility aligned with BE
 * POST /api/projects/:projectId/approvals/:entityType/:entityId/decision:
 * - When `needsDirectorApproval` is `true` OR `undefined`/`null`, requires `canApproveAboveThreshold`.
 * - When `needsDirectorApproval === false` (explicitly below threshold), allows only
 *   `canApproveBelowThreshold || canApproveAboveThreshold`.
 */
export function canActOnPendingApproval(
  item: { needsDirectorApproval?: boolean | null },
  financialPermissions: Pick<
    ProjectFinancialPermissions,
    "canApproveBelowThreshold" | "canApproveAboveThreshold"
  >,
): boolean {
  if (item.needsDirectorApproval !== false) {
    return Boolean(financialPermissions.canApproveAboveThreshold);
  }
  return Boolean(
    financialPermissions.canApproveBelowThreshold ||
      financialPermissions.canApproveAboveThreshold,
  );
}

function extractFinancialErrorPayload(error: unknown): {
  status: number | undefined;
  code: string;
  threshold: number;
  amountNet: number;
} | null {
  if (!isAxiosError(error)) return null;
  const status = error.response?.status;
  const rawData = error.response?.data;
  const data =
    rawData && typeof rawData === "object"
      ? (rawData as Record<string, unknown>)
      : undefined;
  const nestedError =
    data?.error && typeof data.error === "object"
      ? (data.error as Record<string, unknown>)
      : undefined;

  const rawCode =
    typeof data?.code === "string" && data.code.trim()
      ? data.code
      : typeof nestedError?.code === "string" && nestedError.code.trim()
        ? nestedError.code
        : "";

  const thresholdRaw = data?.threshold ?? nestedError?.threshold;
  const amountNetRaw = data?.amountNet ?? nestedError?.amountNet;

  return {
    status,
    code: rawCode.trim().toUpperCase(),
    threshold: Number(thresholdRaw),
    amountNet: Number(amountNetRaw),
  };
}

/**
 * Extracts structured Phase 5A financial error codes (403 DIRECTOR_APPROVAL_REQUIRED,
 * 409 MATERIAL_POLICY_LOCKED) from top-level `error.response.data` or nested
 * `error.response.data.error`. Returns null if not a known code.
 */
export function parseFinancialApiError(
  error: unknown,
  isEn = false,
): string | null {
  const payload = extractFinancialErrorPayload(error);
  if (!payload) return null;

  const { status, code, threshold, amountNet } = payload;

  if (status === 403 && code === "DIRECTOR_APPROVAL_REQUIRED") {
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
  const payload = extractFinancialErrorPayload(error);
  return (
    payload !== null &&
    payload.status === 409 &&
    payload.code === "MATERIAL_POLICY_LOCKED"
  );
}
