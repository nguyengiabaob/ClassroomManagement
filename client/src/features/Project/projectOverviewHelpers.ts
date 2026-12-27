import type { ProjectItem } from "./projectService";
import type {
  ProjectCostConfigData,
  ProjectQuotationOverviewSummary,
} from "./projectQuotationHelpers";

export type MilestoneStatus =
  | "UPCOMING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DELAYED";

export type MilestoneProgressMode = "AUTO_FROM_TASKS" | "MANUAL";

export type ExpenseStatus = "DRAFT" | "APPROVED" | "PAID";

export interface ProjectMilestoneItem {
  id: number;
  projectId: number;
  code: string;
  title: string;
  description?: string | null;
  sortOrder: number;
  weight: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  status: MilestoneStatus;
  derivedStatus: MilestoneStatus;
  progressMode: MilestoneProgressMode;
  manualProgress: number;
  computedProgress: number;
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  isOverdue: boolean;
}

export interface ProjectBudgetAllocationItem {
  id: number;
  projectId: number;
  categoryCode: string;
  name: string;
  sortOrder: number;
  allocatedAmount: number;
  spentAmount: number;
  approvedAmount: number;
  draftAmount: number;
  remainingAmount: number;
  allocationPct: number;
  utilizationPct: number;
  isOverBudget: boolean;
  note?: string | null;
}

export interface ProjectBudgetSummary {
  totalBudget: number;
  allocatedTotal: number;
  unallocatedBudget: number;
  disbursedTotal: number;
  approvedTotal: number;
  remainingBudget: number;
  disbursementPct: number;
  isOverAllocated: boolean;
  isOverBudget: boolean;
  hasAllocations: boolean;
  hasExpenses: boolean;
  allocations: ProjectBudgetAllocationItem[];
}

export interface ProjectExpenseItem {
  id: number;
  projectId: number;
  allocationId: number;
  allocationName?: string;
  allocationCategoryCode?: string;
  milestoneId?: number | null;
  milestoneCode?: string | null;
  milestoneTitle?: string | null;
  amount: number;
  status: ExpenseStatus;
  spentDate: string;
  vendor?: string | null;
  description?: string | null;
  receiptFileId?: number | null;
  createdBy: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectTaskSummary {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  done: number;
  overdue: number;
}

export interface ProjectOverviewData {
  project: ProjectItem;
  progressSource: "MILESTONES" | "MANUAL";
  milestones: ProjectMilestoneItem[];
  budgetSummary: ProjectBudgetSummary;
  taskSummary: ProjectTaskSummary;
  costConfig?: ProjectCostConfigData;
  quotationSummary?: ProjectQuotationOverviewSummary;
}

export const MILESTONE_STATUSES: MilestoneStatus[] = [
  "UPCOMING",
  "IN_PROGRESS",
  "COMPLETED",
  "DELAYED",
];

export const EXPENSE_STATUSES: ExpenseStatus[] = ["DRAFT", "APPROVED", "PAID"];

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = toNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

function clampProgress(value: unknown): number {
  return Math.max(0, Math.min(100, Math.round(toNumber(value, 0))));
}

function toNullablePositiveInt(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toNullableIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function normalizeMilestoneStatus(value: unknown): MilestoneStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "COMPLETED":
      return "COMPLETED";
    case "DELAYED":
      return "DELAYED";
    case "UPCOMING":
    default:
      return "UPCOMING";
  }
}

export function normalizeProgressMode(value: unknown): MilestoneProgressMode {
  return String(value ?? "").trim().toUpperCase() === "MANUAL"
    ? "MANUAL"
    : "AUTO_FROM_TASKS";
}

export function normalizeExpenseStatus(value: unknown): ExpenseStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "APPROVED":
      return "APPROVED";
    case "PAID":
      return "PAID";
    case "DRAFT":
    default:
      return "DRAFT";
  }
}

export function normalizeMilestone(value: unknown): ProjectMilestoneItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu mốc thi công không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  const projectId = Math.max(
    0,
    Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
  );
  const status = normalizeMilestoneStatus(raw.status);
  const derivedStatus = normalizeMilestoneStatus(
    raw.derivedStatus ?? raw.derived_status ?? status,
  );
  const manualProgress = clampProgress(
    raw.manualProgress ?? raw.manual_progress ?? 0,
  );
  const computedProgress = clampProgress(
    raw.computedProgress ?? raw.computed_progress ?? manualProgress,
  );

  return {
    id,
    projectId,
    code:
      toOptionalString(raw.code) ??
      `M${String(Math.max(1, id || 1)).padStart(2, "0")}`,
    title: toOptionalString(raw.title) ?? "Mốc thi công chưa đặt tên",
    description: toOptionalString(raw.description),
    sortOrder: Math.trunc(toNumber(raw.sortOrder ?? raw.sort_order, 0)),
    weight: toNonNegativeNumber(raw.weight, 0),
    plannedStartDate: toNullableIsoDate(
      raw.plannedStartDate ?? raw.planned_start_date,
    ),
    plannedEndDate: toNullableIsoDate(
      raw.plannedEndDate ?? raw.planned_end_date,
    ),
    actualStartDate: toNullableIsoDate(
      raw.actualStartDate ?? raw.actual_start_date,
    ),
    actualEndDate: toNullableIsoDate(raw.actualEndDate ?? raw.actual_end_date),
    status,
    derivedStatus,
    progressMode: normalizeProgressMode(raw.progressMode ?? raw.progress_mode),
    manualProgress,
    computedProgress,
    totalTasks: Math.max(
      0,
      Math.trunc(toNumber(raw.totalTasks ?? raw.total_tasks, 0)),
    ),
    doneTasks: Math.max(
      0,
      Math.trunc(toNumber(raw.doneTasks ?? raw.done_tasks, 0)),
    ),
    inProgressTasks: Math.max(
      0,
      Math.trunc(toNumber(raw.inProgressTasks ?? raw.in_progress_tasks, 0)),
    ),
    isOverdue: Boolean(raw.isOverdue ?? raw.is_overdue ?? false),
  };
}

export function normalizeBudgetAllocation(
  value: unknown,
): ProjectBudgetAllocationItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu hạng mục ngân sách không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  const projectId = Math.max(
    0,
    Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
  );
  const allocatedAmount = toNonNegativeNumber(
    raw.allocatedAmount ?? raw.allocated_amount,
    0,
  );
  const spentAmount = toNonNegativeNumber(
    raw.spentAmount ?? raw.spent_amount,
    0,
  );
  const approvedAmount = toNonNegativeNumber(
    raw.approvedAmount ?? raw.approved_amount,
    0,
  );
  const draftAmount = toNonNegativeNumber(
    raw.draftAmount ?? raw.draft_amount,
    0,
  );
  const remainingRaw = raw.remainingAmount ?? raw.remaining_amount;
  const remainingAmount =
    remainingRaw !== undefined && remainingRaw !== null
      ? toNumber(remainingRaw, allocatedAmount - spentAmount)
      : allocatedAmount - spentAmount;

  const utilizationRaw = raw.utilizationPct ?? raw.utilization_pct;
  const utilizationPct =
    utilizationRaw !== undefined && utilizationRaw !== null
      ? toNonNegativeNumber(utilizationRaw, 0)
      : allocatedAmount > 0
        ? Math.round((spentAmount / allocatedAmount) * 1000) / 10
        : 0;

  return {
    id,
    projectId,
    categoryCode:
      toOptionalString(raw.categoryCode ?? raw.category_code) ??
      `CAT-${id || 1}`,
    name: toOptionalString(raw.name) ?? "Hạng mục ngân sách",
    sortOrder: Math.trunc(toNumber(raw.sortOrder ?? raw.sort_order, 0)),
    allocatedAmount,
    spentAmount,
    approvedAmount,
    draftAmount,
    remainingAmount,
    allocationPct: toNonNegativeNumber(
      raw.allocationPct ?? raw.allocation_pct,
      0,
    ),
    utilizationPct,
    isOverBudget: Boolean(
      raw.isOverBudget ??
        raw.is_over_budget ??
        (allocatedAmount > 0 ? spentAmount > allocatedAmount : spentAmount > 0),
    ),
    note: toOptionalString(raw.note),
  };
}

export function normalizeBudgetSummary(
  value: unknown,
  fallbackTotalBudget = 0,
): ProjectBudgetSummary {
  const safeTotal = toNonNegativeNumber(fallbackTotalBudget, 0);
  if (!value || typeof value !== "object") {
    return {
      totalBudget: safeTotal,
      allocatedTotal: 0,
      unallocatedBudget: safeTotal,
      disbursedTotal: 0,
      approvedTotal: 0,
      remainingBudget: safeTotal,
      disbursementPct: 0,
      isOverAllocated: false,
      isOverBudget: false,
      hasAllocations: false,
      hasExpenses: false,
      allocations: [],
    };
  }

  const raw = value as Record<string, unknown>;
  const rawAllocations = Array.isArray(raw.allocations) ? raw.allocations : [];
  const allocations = sortAllocations(
    rawAllocations.map(normalizeBudgetAllocation),
  );

  const totalBudget = toNonNegativeNumber(
    raw.totalBudget ?? raw.total_budget,
    safeTotal,
  );
  const allocatedTotal = toNonNegativeNumber(
    raw.allocatedTotal ?? raw.allocated_total,
    allocations.reduce((sum, item) => sum + item.allocatedAmount, 0),
  );
  const disbursedTotal = toNonNegativeNumber(
    raw.disbursedTotal ?? raw.disbursed_total,
    allocations.reduce((sum, item) => sum + item.spentAmount, 0),
  );
  const approvedTotal = toNonNegativeNumber(
    raw.approvedTotal ?? raw.approved_total,
    allocations.reduce((sum, item) => sum + item.approvedAmount, 0),
  );

  const unallocatedRaw = raw.unallocatedBudget ?? raw.unallocated_budget;
  const unallocatedBudget =
    unallocatedRaw !== undefined && unallocatedRaw !== null
      ? toNumber(unallocatedRaw, totalBudget - allocatedTotal)
      : totalBudget - allocatedTotal;

  const remainingRaw = raw.remainingBudget ?? raw.remaining_budget;
  const remainingBudget =
    remainingRaw !== undefined && remainingRaw !== null
      ? toNumber(remainingRaw, totalBudget - disbursedTotal)
      : totalBudget - disbursedTotal;

  const disbursementRaw = raw.disbursementPct ?? raw.disbursement_pct;
  const disbursementPct =
    disbursementRaw !== undefined && disbursementRaw !== null
      ? toNonNegativeNumber(disbursementRaw, 0)
      : totalBudget > 0
        ? Math.round((disbursedTotal / totalBudget) * 1000) / 10
        : 0;

  const hasAllocations =
    typeof raw.hasAllocations === "boolean"
      ? raw.hasAllocations
      : typeof raw.has_allocations === "boolean"
        ? raw.has_allocations
        : allocations.length > 0;

  const hasExpenses =
    typeof raw.hasExpenses === "boolean"
      ? raw.hasExpenses
      : typeof raw.has_expenses === "boolean"
        ? raw.has_expenses
        : disbursedTotal > 0 ||
          approvedTotal > 0 ||
          allocations.some((a) => a.draftAmount > 0);

  return {
    totalBudget,
    allocatedTotal,
    unallocatedBudget,
    disbursedTotal,
    approvedTotal,
    remainingBudget,
    disbursementPct,
    isOverAllocated: Boolean(
      raw.isOverAllocated ??
        raw.is_over_allocated ??
        allocatedTotal > totalBudget,
    ),
    isOverBudget: Boolean(
      raw.isOverBudget ?? raw.is_over_budget ?? disbursedTotal > totalBudget,
    ),
    hasAllocations,
    hasExpenses,
    allocations,
  };
}

export function normalizeExpense(value: unknown): ProjectExpenseItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu khoản chi phí không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const allocationObj =
    raw.allocation && typeof raw.allocation === "object"
      ? (raw.allocation as Record<string, unknown>)
      : null;
  const milestoneObj =
    raw.milestone && typeof raw.milestone === "object"
      ? (raw.milestone as Record<string, unknown>)
      : null;

  return {
    id: Math.max(0, Math.trunc(toNumber(raw.id, 0))),
    projectId: Math.max(
      0,
      Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
    ),
    allocationId: Math.max(
      0,
      Math.trunc(toNumber(raw.allocationId ?? raw.allocation_id, 0)),
    ),
    allocationName:
      toOptionalString(
        raw.allocationName ?? raw.allocation_name ?? allocationObj?.name,
      ) ?? undefined,
    allocationCategoryCode:
      toOptionalString(
        raw.allocationCategoryCode ??
          raw.allocation_category_code ??
          allocationObj?.categoryCode ??
          allocationObj?.category_code,
      ) ?? undefined,
    milestoneId: toNullablePositiveInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptionalString(
      raw.milestoneCode ?? raw.milestone_code ?? milestoneObj?.code,
    ),
    milestoneTitle: toOptionalString(
      raw.milestoneTitle ?? raw.milestone_title ?? milestoneObj?.title,
    ),
    amount: toNonNegativeNumber(raw.amount, 0),
    status: normalizeExpenseStatus(raw.status),
    spentDate:
      toNullableIsoDate(raw.spentDate ?? raw.spent_date) ??
      new Date().toISOString().slice(0, 10),
    vendor: toOptionalString(raw.vendor),
    description: toOptionalString(raw.description),
    receiptFileId: toNullablePositiveInt(
      raw.receiptFileId ?? raw.receipt_file_id,
    ),
    createdBy: Math.max(
      0,
      Math.trunc(toNumber(raw.createdBy ?? raw.created_by, 0)),
    ),
    createdAt:
      toOptionalString(raw.createdAt ?? raw.created_at) ?? undefined,
    updatedAt:
      toOptionalString(raw.updatedAt ?? raw.updated_at) ?? undefined,
  };
}

export function normalizeTaskSummary(value: unknown): ProjectTaskSummary {
  if (!value || typeof value !== "object") {
    return { total: 0, todo: 0, inProgress: 0, inReview: 0, done: 0, overdue: 0 };
  }
  const raw = value as Record<string, unknown>;
  return {
    total: Math.max(0, Math.trunc(toNumber(raw.total, 0))),
    todo: Math.max(0, Math.trunc(toNumber(raw.todo, 0))),
    inProgress: Math.max(
      0,
      Math.trunc(toNumber(raw.inProgress ?? raw.in_progress, 0)),
    ),
    inReview: Math.max(
      0,
      Math.trunc(toNumber(raw.inReview ?? raw.in_review, 0)),
    ),
    done: Math.max(0, Math.trunc(toNumber(raw.done, 0))),
    overdue: Math.max(0, Math.trunc(toNumber(raw.overdue, 0))),
  };
}

export function buildFallbackOverview(
  project: ProjectItem,
): ProjectOverviewData {
  return {
    project,
    progressSource: "MANUAL",
    milestones: [],
    budgetSummary: normalizeBudgetSummary(null, project.budget),
    taskSummary: {
      total: 0,
      todo: 0,
      inProgress: 0,
      inReview: 0,
      done: 0,
      overdue: 0,
    },
  };
}

export function sortMilestones(
  items: ProjectMilestoneItem[],
): ProjectMilestoneItem[] {
  return [...items].sort((a, b) =>
    a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id,
  );
}

export function sortAllocations(
  items: ProjectBudgetAllocationItem[],
): ProjectBudgetAllocationItem[] {
  return [...items].sort((a, b) =>
    a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.id - b.id,
  );
}

export function formatVnd(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const prefix = rounded < 0 ? "-" : "";
  return `${prefix}${new Intl.NumberFormat("vi-VN").format(Math.abs(rounded))} đ`;
}

export function formatCompactVnd(amount: number, isEn = false): string {
  if (!Number.isFinite(amount) || amount === 0) return "0 đ";
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const locale = isEn ? "en-US" : "vi-VN";
  if (abs >= 1_000_000_000) {
    const val = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
    }).format(abs / 1_000_000_000);
    return `${sign}${val} ${isEn ? "B đ" : "tỷ đ"}`;
  }
  if (abs >= 1_000_000) {
    const val = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }).format(abs / 1_000_000);
    return `${sign}${val} ${isEn ? "M đ" : "tr đ"}`;
  }
  return `${sign}${new Intl.NumberFormat(locale).format(Math.round(abs))} đ`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatDateRange(
  start?: string | null,
  end?: string | null,
  isEn = false,
): string {
  const s = formatShortDate(start);
  const e = formatShortDate(end);
  if (s && e) return `${s} – ${e}`;
  if (s) return isEn ? `From ${s}` : `Từ ${s}`;
  if (e) return isEn ? `Due ${e}` : `Hạn ${e}`;
  return isEn ? "Unscheduled" : "Chưa đặt lịch";
}

export function getMilestoneStatusMeta(
  status: MilestoneStatus,
  isOverdue: boolean,
  isEn = false,
): {
  label: string;
  tone: "done" | "active" | "delayed" | "upcoming";
} {
  if (status === "COMPLETED") {
    return {
      label: isEn ? "Completed" : "Hoàn thành",
      tone: "done",
    };
  }
  if (status === "DELAYED" || isOverdue) {
    return {
      label: isEn ? "Delayed" : "Trễ hạn",
      tone: "delayed",
    };
  }
  if (status === "IN_PROGRESS") {
    return {
      label: isEn ? "In progress" : "Đang triển khai",
      tone: "active",
    };
  }
  return {
    label: isEn ? "Upcoming" : "Sắp tới",
    tone: "upcoming",
  };
}

export function getExpenseStatusMeta(
  status: ExpenseStatus,
  isEn = false,
): {
  label: string;
  tone: "draft" | "approved" | "paid";
} {
  switch (status) {
    case "PAID":
      return {
        label: isEn ? "Paid" : "Đã giải ngân",
        tone: "paid",
      };
    case "APPROVED":
      return {
        label: isEn ? "Approved" : "Đã duyệt chi",
        tone: "approved",
      };
    case "DRAFT":
    default:
      return {
        label: isEn ? "Draft" : "Nháp",
        tone: "draft",
      };
  }
}
