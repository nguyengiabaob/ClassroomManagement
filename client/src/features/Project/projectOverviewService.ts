import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import { parseFinancialApiError } from "./financialApprovalsService";
import { toProject } from "./projectService";
import {
  normalizeProjectCostConfig,
  normalizeQuotationOverviewSummary,
} from "./projectQuotationHelpers";
import {
  normalizeBudgetAllocation,
  normalizeBudgetSummary,
  normalizeExpense,
  normalizeExpenseBreakdownBySource,
  normalizeLaborOverviewSummary,
  normalizeMaterialOverviewSummary,
  normalizeMilestone,
  normalizePnlOverviewSnapshot,
  normalizeTaskSummary,
  sortAllocations,
  sortMilestones,
  type ExpenseStatus,
  type MilestoneProgressMode,
  type MilestoneStatus,
  type ProjectBudgetAllocationItem,
  type ProjectExpenseItem,
  type ProjectMilestoneItem,
  type ProjectOverviewData,
} from "./projectOverviewHelpers";

export * from "./projectOverviewHelpers";

export interface CreateMilestoneData {
  code?: string;
  title: string;
  description?: string | null;
  sortOrder?: number;
  weight?: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  status?: MilestoneStatus;
  progressMode?: MilestoneProgressMode;
  manualProgress?: number;
}

export type UpdateMilestoneData = Partial<CreateMilestoneData>;

export interface CreateBudgetAllocationData {
  categoryCode?: string;
  name: string;
  sortOrder?: number;
  allocatedAmount: number;
  note?: string | null;
}

export type UpdateBudgetAllocationData = Partial<CreateBudgetAllocationData>;

export interface GetExpensesParams {
  allocationId?: number;
  milestoneId?: number;
  status?: ExpenseStatus;
  page?: number;
  pageSize?: number;
}

export interface ListExpensesResponse {
  items: ProjectExpenseItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateExpenseData {
  allocationId: number;
  milestoneId?: number | null;
  amount: number;
  subtotalNet?: number;
  vatAmount?: number;
  status?: Exclude<ExpenseStatus, "VOIDED">;
  spentDate: string;
  vendor?: string | null;
  description?: string | null;
  receiptFileId?: number | null;
}

export type UpdateExpenseData = Partial<CreateExpenseData>;

export interface VoidExpenseResult {
  voidedExpense: ProjectExpenseItem;
  reversalExpense: ProjectExpenseItem;
}

const basePath = "/api/project";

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
        : "Yêu cầu dữ liệu dự án không thành công.",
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

function extractList(value: unknown, keys: string[] = []): unknown[] {
  const unwrapped = unwrap(value);
  if (Array.isArray(unwrapped)) return unwrapped;
  if (unwrapped && typeof unwrapped === "object") {
    const record = unwrapped as Record<string, unknown>;
    for (const key of ["items", "data", ...keys]) {
      if (Array.isArray(record[key])) {
        return record[key] as unknown[];
      }
    }
  }
  return [];
}

export async function getProjectOverview(
  projectId: string | number,
  signal?: AbortSignal,
): Promise<ProjectOverviewData> {
  const normalizedId = String(projectId).trim();
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${normalizedId}/overview`,
    { signal },
  );
  const payload = unwrap(response.data);
  if (!payload || typeof payload !== "object") {
    throw new Error("Dữ liệu tổng quan dự án không hợp lệ.");
  }

  const record = payload as Record<string, unknown>;
  const project = toProject(record.project ?? record);
  const progressSource =
    String(record.progressSource ?? record.progress_source ?? "")
      .trim()
      .toUpperCase() === "MILESTONES"
      ? "MILESTONES"
      : "MANUAL";

  const rawMilestones = Array.isArray(record.milestones)
    ? record.milestones
    : [];
  const milestones = sortMilestones(rawMilestones.map(normalizeMilestone));
  const budgetSummary = normalizeBudgetSummary(
    record.budgetSummary ?? record.budget_summary,
    project.budget,
  );
  const taskSummary = normalizeTaskSummary(
    record.taskSummary ?? record.task_summary,
  );
  const rawCostConfig = record.costConfig ?? record.cost_config;
  const costConfig =
    rawCostConfig && typeof rawCostConfig === "object"
      ? normalizeProjectCostConfig(rawCostConfig, project.id)
      : undefined;
  const quotationSummary = normalizeQuotationOverviewSummary(
    record.quotationSummary ?? record.quotation_summary,
  );
  const expenseBreakdownBySource = normalizeExpenseBreakdownBySource(
    record.expenseBreakdownBySource ?? record.expense_breakdown_by_source,
  );
  const materialSummary = normalizeMaterialOverviewSummary(
    record.materialSummary ?? record.material_summary,
  );
  const laborSummary = normalizeLaborOverviewSummary(
    record.laborSummary ?? record.labor_summary,
  );
  const pnlSnapshot = normalizePnlOverviewSnapshot(
    record.pnlSnapshot ?? record.pnl_snapshot,
  );

  return {
    project,
    progressSource,
    milestones,
    budgetSummary,
    taskSummary,
    ...(costConfig ? { costConfig } : {}),
    ...(quotationSummary ? { quotationSummary } : {}),
    ...(expenseBreakdownBySource ? { expenseBreakdownBySource } : {}),
    ...(materialSummary ? { materialSummary } : {}),
    ...(laborSummary ? { laborSummary } : {}),
    ...(pnlSnapshot ? { pnlSnapshot } : {}),
  };
}

// ==================== MILESTONES ====================

export async function getProjectMilestones(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectMilestoneItem[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/milestones`,
    { signal },
  );
  return sortMilestones(
    extractList(response.data, ["milestones"]).map(normalizeMilestone),
  );
}

export async function createProjectMilestone(
  projectId: number,
  data: CreateMilestoneData,
): Promise<ProjectMilestoneItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/milestones/create`,
    data,
  );
  return normalizeMilestone(unwrap(response.data));
}

export async function initDefaultMilestones(
  projectId: number,
): Promise<ProjectMilestoneItem[]> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/milestones/init-defaults`,
  );
  return sortMilestones(
    extractList(response.data, ["milestones"]).map(normalizeMilestone),
  );
}

export async function updateProjectMilestone(
  milestoneId: number,
  data: UpdateMilestoneData,
): Promise<ProjectMilestoneItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/milestones/${milestoneId}/update`,
    data,
  );
  return normalizeMilestone(unwrap(response.data));
}

export async function deleteProjectMilestone(
  milestoneId: number,
): Promise<void> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/milestones/${milestoneId}/delete`,
  );
  unwrap(response.data);
}

// ==================== BUDGET ALLOCATIONS ====================

export async function getBudgetAllocations(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectBudgetAllocationItem[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/budget-allocations`,
    { signal },
  );
  return sortAllocations(
    extractList(response.data, ["allocations"]).map(normalizeBudgetAllocation),
  );
}

export async function createBudgetAllocation(
  projectId: number,
  data: CreateBudgetAllocationData,
): Promise<ProjectBudgetAllocationItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/budget-allocations/create`,
    data,
  );
  return normalizeBudgetAllocation(unwrap(response.data));
}

export async function initDefaultBudgetAllocations(
  projectId: number,
): Promise<ProjectBudgetAllocationItem[]> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/budget-allocations/init-defaults`,
  );
  return sortAllocations(
    extractList(response.data, ["allocations"]).map(normalizeBudgetAllocation),
  );
}

export async function updateBudgetAllocation(
  allocationId: number,
  data: UpdateBudgetAllocationData,
): Promise<ProjectBudgetAllocationItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/budget-allocations/${allocationId}/update`,
    data,
  );
  return normalizeBudgetAllocation(unwrap(response.data));
}

export async function deleteBudgetAllocation(
  allocationId: number,
): Promise<void> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/budget-allocations/${allocationId}/delete`,
  );
  unwrap(response.data);
}

// ==================== EXPENSES ====================

export async function getProjectExpenses(
  projectId: number,
  params?: GetExpensesParams,
  signal?: AbortSignal,
): Promise<ListExpensesResponse> {
  const cleanParams: Record<string, unknown> = {
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? 50,
  };
  if (params?.allocationId) cleanParams.allocationId = params.allocationId;
  if (params?.milestoneId) cleanParams.milestoneId = params.milestoneId;
  if (params?.status) cleanParams.status = params.status;

  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/expenses`,
    { params: cleanParams, signal },
  );
  const unwrapped = unwrap(response.data);
  if (Array.isArray(unwrapped)) {
    const items = unwrapped.map(normalizeExpense);
    return {
      items,
      total: items.length,
      page: Number(cleanParams.page) || 1,
      pageSize: Number(cleanParams.pageSize) || 50,
    };
  }

  if (!unwrapped || typeof unwrapped !== "object") {
    return { items: [], total: 0, page: 1, pageSize: 50 };
  }

  const record = unwrapped as Record<string, unknown>;
  const rawItems = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.data)
      ? record.data
      : Array.isArray(record.expenses)
        ? record.expenses
        : [];
  const items = rawItems.map(normalizeExpense);

  return {
    items,
    total: Number(record.total ?? items.length) || items.length,
    page: Number(record.page ?? cleanParams.page ?? 1) || 1,
    pageSize: Number(record.pageSize ?? cleanParams.pageSize ?? 50) || 50,
  };
}

export async function createProjectExpense(
  projectId: number,
  data: CreateExpenseData,
): Promise<ProjectExpenseItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/expenses/create`,
    data,
  );
  return normalizeExpense(unwrap(response.data));
}

export async function updateProjectExpense(
  expenseId: number,
  data: UpdateExpenseData,
): Promise<ProjectExpenseItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/expenses/${expenseId}/update`,
    data,
  );
  return normalizeExpense(unwrap(response.data));
}

export async function deleteProjectExpense(expenseId: number): Promise<void> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/expenses/${expenseId}/delete`,
  );
  unwrap(response.data);
}

export async function voidProjectExpense(
  projectId: number,
  expenseId: number,
  reason: string,
): Promise<VoidExpenseResult> {
  const response = await AxiosClient.post<unknown>(
    `/api/projects/${projectId}/expenses/${expenseId}/void`,
    { reason: reason.trim() },
  );
  const raw = unwrap(response.data) as Record<string, unknown>;
  return {
    voidedExpense: normalizeExpense(raw.voidedExpense ?? raw.voided_expense ?? raw),
    reversalExpense: normalizeExpense(
      raw.reversalExpense ?? raw.reversal_expense ?? raw,
    ),
  };
}

export function getOverviewError(error: unknown, isEn = false): string {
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
        ? "You do not have permission to modify this project's milestones or budget."
        : "Bạn không có quyền chỉnh sửa mốc thi công hoặc ngân sách của dự án này.";
    }
    if (status === 404) {
      return isEn
        ? "Requested item was not found or has been deleted."
        : "Không tìm thấy mục yêu cầu hoặc mục đã bị xóa.";
    }
    return isEn
      ? "Unable to connect to the project overview API."
      : "Không thể kết nối API tổng quan dự án. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process project data."
      : "Không thể xử lý dữ liệu dự án.";
}
