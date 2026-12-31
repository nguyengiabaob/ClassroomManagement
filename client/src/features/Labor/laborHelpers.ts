import {
  normalizeProjectCostConfig,
  type ProjectCostConfigData,
} from "../Project/projectQuotationHelpers.ts";

export type WorkerType =
  | "INTERNAL_STAFF"
  | "DAILY_WORKER"
  | "SUBCONTRACTOR_LEAD";

export type PayModel = "DAILY_WAGE" | "MONTHLY_ALLOCATED";

export type AttendanceStatusCode =
  | "PRESENT"
  | "LATE"
  | "HALF_DAY"
  | "ABSENT"
  | "LEAVE";

export type OtType = "NORMAL" | "WEEKEND" | "HOLIDAY";

export type LaborSettlementType = "DAILY_WAGE" | "MONTHLY_ALLOCATED";

export type LaborSettlementStatus = "DRAFT" | "APPROVED" | "PAID" | "CANCELLED";

export type SubcontractType = "LUMP_SUM" | "UNIT_RATE";

export type SubcontractStatus = "ACTIVE" | "COMPLETED" | "TERMINATED";

export type SubcontractAcceptanceStatus =
  | "DRAFT"
  | "APPROVED"
  | "PAID"
  | "CANCELLED";

export const WORKER_TYPES: WorkerType[] = [
  "INTERNAL_STAFF",
  "DAILY_WORKER",
  "SUBCONTRACTOR_LEAD",
];

export const PAY_MODELS: PayModel[] = ["DAILY_WAGE", "MONTHLY_ALLOCATED"];

export const ATTENDANCE_STATUS_CODES: AttendanceStatusCode[] = [
  "PRESENT",
  "LATE",
  "HALF_DAY",
  "ABSENT",
  "LEAVE",
];

export const OT_TYPES: OtType[] = ["NORMAL", "WEEKEND", "HOLIDAY"];

export const SUBCONTRACT_TYPES: SubcontractType[] = ["LUMP_SUM", "UNIT_RATE"];

export interface WorkerItem {
  id: number;
  code: string;
  fullName: string;
  workerType: WorkerType;
  role: string;
  department: string;
  phone: string;
  email: string;
  defaultDailyRate: number;
  monthlySalary: number;
  dailyAllowance: number;
  idNumber: string | null;
  bankAccount: string | null;
  bankName: string | null;
  isActive: boolean;
  note: string | null;
  activeProjectsCount: number;
  activeProjectNames: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectLaborAssignmentItem {
  id: number;
  projectId: number;
  workerId: number;
  workerCode: string;
  workerName: string;
  workerType: WorkerType;
  workerPhone: string;
  workerEmail: string;
  workerDepartment: string;
  payModel: PayModel;
  roleOnProject: string;
  teamName: string;
  projectDailyRate: number;
  dailyAllowance: number;
  monthlySalary: number;
  monthlyAllocationPct: number;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  note: string | null;
}

export interface DailyAttendanceItem {
  id: number;
  projectId: number;
  assignmentId: number;
  workerId: number;
  workerCode: string;
  workerName: string;
  workDate: string;
  status: AttendanceStatusCode;
  workUnits: number;
  otHours: number;
  otType: OtType;
  dailyRateApplied: number;
  otMultiplier: number;
  allowanceAmount: number;
  computedCost: number;
  milestoneId: number | null;
  milestoneCode: string | null;
  milestoneTitle: string | null;
  settlementId: number | null;
  isLocked: boolean;
  note: string | null;
}

export interface LaborSettlementItem {
  id: number;
  projectId: number;
  code: string;
  settlementType: LaborSettlementType;
  periodStart: string;
  periodEnd: string;
  totalWorkUnits: number;
  totalBaseCost: number;
  totalOtCost: number;
  totalAllowance: number;
  totalAmount: number;
  workerCount: number;
  allocationId: number | null;
  allocationName: string | null;
  milestoneId: number | null;
  expenseId: number | null;
  status: LaborSettlementStatus;
  requiresDirectorApproval: boolean;
  needsDirectorApproval?: boolean;
  approvedAt: string | null;
  paidAt: string | null;
  note: string | null;
  createdAt: string | null;
}

export interface SubcontractAcceptanceItem {
  id: number;
  subcontractId: number;
  projectId: number;
  acceptanceNo: string;
  acceptanceDate: string;
  periodLabel: string | null;
  completedQty: number;
  completionPct: number;
  grossAmount: number;
  retentionAmount: number;
  netPayableAmount: number;
  milestoneId: number | null;
  milestoneCode: string | null;
  allocationId: number | null;
  expenseId: number | null;
  status: SubcontractAcceptanceStatus;
  requiresDirectorApproval: boolean;
  needsDirectorApproval?: boolean;
  note: string | null;
  createdAt: string | null;
}

export interface SubcontractItem {
  id: number;
  projectId: number;
  code: string;
  title: string;
  subcontractorName: string;
  contactName: string | null;
  phone: string | null;
  workerId: number | null;
  contractType: SubcontractType;
  unit: string;
  contractedQty: number;
  unitRate: number;
  contractValue: number;
  retentionPct: number;
  startDate: string | null;
  endDate: string | null;
  milestoneId: number | null;
  milestoneCode: string | null;
  milestoneTitle: string | null;
  allocationId: number | null;
  allocationName: string | null;
  status: SubcontractStatus;
  completionPct: number;
  totalAcceptedQty: number;
  totalAcceptedGross: number;
  totalRetention: number;
  totalNetPaid: number;
  totalNetApproved: number;
  remainingContractValue: number;
  acceptances: SubcontractAcceptanceItem[];
  note: string | null;
  createdAt: string | null;
}

export interface ProjectLaborKpis {
  activeWorkersCount: number;
  internalStaffCount: number;
  dailyWorkersCount: number;
  subcontractorCount: number;
  monthWorkUnits: number;
  monthAttendanceCost: number;
  unsettledAttendanceCost: number;
  settledLaborPaid: number;
  settledLaborApproved: number;
  subcontractTotalValue: number;
  subcontractAcceptedPaid: number;
  subcontractCommittedRemaining: number;
}

export interface ProjectLaborSummary {
  projectId: number;
  month: string;
  costConfig?: ProjectCostConfigData;
  kpis: ProjectLaborKpis;
  assignments: ProjectLaborAssignmentItem[];
  settlements: LaborSettlementItem[];
  subcontracts: SubcontractItem[];
}

export interface AttendanceCostPreview {
  baseCost: number;
  hourlyRate: number;
  otMultiplier: number;
  otCost: number;
  allowanceAmount: number;
  computedCost: number;
}

export interface SubcontractAcceptancePreview {
  grossAmount: number;
  retentionAmount: number;
  netPayableAmount: number;
  effectivePct: number;
}

function toNum(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNonNeg(value: unknown, fallback = 0): number {
  const num = toNum(value, fallback);
  return num >= 0 ? num : fallback;
}

function toPosInt(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toOptStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
}

export function normalizeWorkerType(value: unknown): WorkerType {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "INTERNAL_STAFF":
    case "STAFF":
    case "INTERNAL":
      return "INTERNAL_STAFF";
    case "SUBCONTRACTOR_LEAD":
    case "SUBCONTRACTOR":
    case "TEAM_LEAD":
      return "SUBCONTRACTOR_LEAD";
    case "DAILY_WORKER":
    default:
      return "DAILY_WORKER";
  }
}

export function normalizePayModel(value: unknown): PayModel {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "MONTHLY_ALLOCATED":
    case "MONTHLY_SALARY":
      return "MONTHLY_ALLOCATED";
    case "DAILY_WAGE":
    default:
      return "DAILY_WAGE";
  }
}

export function normalizeAttendanceStatusCode(
  value: unknown,
): AttendanceStatusCode {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "LATE":
      return "LATE";
    case "HALF_DAY":
      return "HALF_DAY";
    case "ABSENT":
      return "ABSENT";
    case "LEAVE":
      return "LEAVE";
    case "PRESENT":
    default:
      return "PRESENT";
  }
}

export function normalizeOtType(value: unknown): OtType {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "WEEKEND":
      return "WEEKEND";
    case "HOLIDAY":
      return "HOLIDAY";
    case "NORMAL":
    case "WEEKDAY":
    default:
      return "NORMAL";
  }
}

export function normalizeSettlementType(value: unknown): LaborSettlementType {
  return String(value ?? "").trim().toUpperCase() === "MONTHLY_ALLOCATED"
    ? "MONTHLY_ALLOCATED"
    : "DAILY_WAGE";
}

export function normalizeSettlementStatus(
  value: unknown,
): LaborSettlementStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "APPROVED":
      return "APPROVED";
    case "PAID":
      return "PAID";
    case "CANCELLED":
      return "CANCELLED";
    case "DRAFT":
    default:
      return "DRAFT";
  }
}

export function normalizeSubcontractType(value: unknown): SubcontractType {
  return String(value ?? "").trim().toUpperCase() === "UNIT_RATE"
    ? "UNIT_RATE"
    : "LUMP_SUM";
}

export function normalizeSubcontractStatus(value: unknown): SubcontractStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "COMPLETED":
      return "COMPLETED";
    case "TERMINATED":
    case "CANCELLED":
      return "TERMINATED";
    case "ACTIVE":
    default:
      return "ACTIVE";
  }
}

export function normalizeWorkerItem(value: unknown): WorkerItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const id = Math.max(0, Math.trunc(toNum(raw.id, 0)));
  const rawProjectNames = raw.activeProjectNames ?? raw.active_project_names;
  const activeProjectNames = Array.isArray(rawProjectNames)
    ? rawProjectNames
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
    : [];

  return {
    id,
    code: toOptStr(raw.code) ?? `NV-${String(Math.max(1, id)).padStart(3, "0")}`,
    fullName:
      toOptStr(raw.fullName ?? raw.full_name ?? raw.name) ?? "Nhân sự chưa đặt tên",
    workerType: normalizeWorkerType(raw.workerType ?? raw.worker_type),
    role:
      toOptStr(raw.trade ?? raw.role ?? raw.title ?? raw.position) ??
      "Công nhân thi công",
    department: toOptStr(raw.department ?? raw.teamName ?? raw.team_name) ?? "",
    phone: toOptStr(raw.phone) ?? "",
    email: toOptStr(raw.email) ?? "",
    defaultDailyRate: toNonNeg(
      raw.defaultDailyRate ?? raw.default_daily_rate ?? raw.dailyRate,
      0,
    ),
    monthlySalary: toNonNeg(raw.monthlySalary ?? raw.monthly_salary, 0),
    dailyAllowance: toNonNeg(raw.dailyAllowance ?? raw.daily_allowance, 0),
    idNumber: toOptStr(raw.idNumber ?? raw.id_number),
    bankAccount: toOptStr(raw.bankAccount ?? raw.bank_account),
    bankName: toOptStr(raw.bankName ?? raw.bank_name),
    isActive:
      typeof raw.isActive === "boolean"
        ? raw.isActive
        : typeof raw.is_active === "boolean"
          ? raw.is_active
          : true,
    note: toOptStr(raw.note),
    activeProjectsCount: Math.max(
      0,
      Math.trunc(
        toNum(
          raw.activeProjectsCount ??
            raw.active_projects_count ??
            activeProjectNames.length,
          0,
        ),
      ),
    ),
    activeProjectNames,
    createdAt: toOptStr(raw.createdAt ?? raw.created_at) ?? undefined,
    updatedAt: toOptStr(raw.updatedAt ?? raw.updated_at) ?? undefined,
  };
}

export function normalizeLaborAssignment(
  value: unknown,
): ProjectLaborAssignmentItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const workerObj =
    raw.worker && typeof raw.worker === "object"
      ? (raw.worker as Record<string, unknown>)
      : null;

  const id = Math.max(0, Math.trunc(toNum(raw.id, 0)));
  const workerId = Math.max(
    0,
    Math.trunc(toNum(raw.workerId ?? raw.worker_id ?? workerObj?.id, 0)),
  );
  const workerType = normalizeWorkerType(
    raw.workerType ??
      raw.worker_type ??
      workerObj?.workerType ??
      workerObj?.worker_type,
  );
  const defaultPayModel: PayModel =
    workerType === "INTERNAL_STAFF" ? "MONTHLY_ALLOCATED" : "DAILY_WAGE";

  return {
    id,
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    workerId,
    workerCode:
      toOptStr(raw.workerCode ?? raw.worker_code ?? workerObj?.code) ??
      `NV-${workerId || id}`,
    workerName:
      toOptStr(
        raw.workerFullName ??
          raw.worker_full_name ??
          raw.workerName ??
          raw.worker_name ??
          workerObj?.fullName ??
          workerObj?.full_name,
      ) ?? "Nhân sự dự án",
    workerType,
    workerPhone:
      toOptStr(raw.workerPhone ?? raw.worker_phone ?? workerObj?.phone) ?? "",
    workerEmail:
      toOptStr(raw.workerEmail ?? raw.worker_email ?? workerObj?.email) ?? "",
    workerDepartment:
      toOptStr(
        raw.workerDepartment ??
          raw.worker_department ??
          workerObj?.department,
      ) ?? "",
    payModel: normalizePayModel(raw.payModel ?? raw.pay_model ?? defaultPayModel),
    roleOnProject:
      toOptStr(
        raw.roleOnProject ??
          raw.role_on_project ??
          raw.workerTrade ??
          raw.worker_trade ??
          workerObj?.trade ??
          workerObj?.role,
      ) ?? "Nhân sự thi công",
    teamName:
      toOptStr(raw.teamName ?? raw.team_name ?? workerObj?.department) ??
      "Tổ thi công chung",
    projectDailyRate: toNonNeg(
      raw.projectDailyRate ??
        raw.project_daily_rate ??
        workerObj?.defaultDailyRate ??
        workerObj?.default_daily_rate,
      0,
    ),
    dailyAllowance: toNonNeg(
      raw.dailyAllowance ??
        raw.daily_allowance ??
        workerObj?.dailyAllowance ??
        workerObj?.daily_allowance,
      0,
    ),
    monthlySalary: toNonNeg(
      raw.workerMonthlySalary ??
        raw.worker_monthly_salary ??
        raw.monthlySalary ??
        raw.monthly_salary ??
        workerObj?.monthlySalary ??
        workerObj?.monthly_salary,
      0,
    ),
    monthlyAllocationPct: Math.min(
      100,
      toNonNeg(raw.monthlyAllocationPct ?? raw.monthly_allocation_pct, 100),
    ),
    startDate: toIsoDate(raw.startDate ?? raw.start_date),
    endDate: toIsoDate(raw.endDate ?? raw.end_date),
    isActive:
      typeof raw.isActive === "boolean"
        ? raw.isActive
        : typeof raw.is_active === "boolean"
          ? raw.is_active
          : true,
    note: toOptStr(raw.note),
  };
}

export function normalizeDailyAttendance(value: unknown): DailyAttendanceItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const workerObj =
    raw.worker && typeof raw.worker === "object"
      ? (raw.worker as Record<string, unknown>)
      : null;
  const assignmentObj =
    raw.assignment && typeof raw.assignment === "object"
      ? (raw.assignment as Record<string, unknown>)
      : null;
  const milestoneObj =
    raw.milestone && typeof raw.milestone === "object"
      ? (raw.milestone as Record<string, unknown>)
      : null;

  const settlementId = toPosInt(raw.settlementId ?? raw.settlement_id);
  return {
    id: Math.max(0, Math.trunc(toNum(raw.id, 0))),
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    assignmentId: Math.max(
      0,
      Math.trunc(
        toNum(raw.assignmentId ?? raw.assignment_id ?? assignmentObj?.id, 0),
      ),
    ),
    workerId: Math.max(
      0,
      Math.trunc(
        toNum(
          raw.workerId ??
            raw.worker_id ??
            workerObj?.id ??
            assignmentObj?.workerId,
          0,
        ),
      ),
    ),
    workerCode:
      toOptStr(raw.workerCode ?? raw.worker_code ?? workerObj?.code) ?? "",
    workerName:
      toOptStr(
        raw.workerFullName ??
          raw.worker_full_name ??
          raw.workerName ??
          raw.worker_name ??
          workerObj?.fullName ??
          workerObj?.full_name,
      ) ?? "",
    workDate:
      toIsoDate(raw.workDate ?? raw.work_date ?? raw.date) ??
      new Date().toISOString().slice(0, 10),
    status: normalizeAttendanceStatusCode(raw.status),
    workUnits: toNonNeg(raw.workUnits ?? raw.work_units, 0),
    otHours: toNonNeg(raw.otHours ?? raw.ot_hours, 0),
    otType: normalizeOtType(raw.otType ?? raw.ot_type),
    dailyRateApplied: toNonNeg(
      raw.dailyRateApplied ?? raw.daily_rate_applied,
      0,
    ),
    otMultiplier: toNonNeg(raw.otMultiplier ?? raw.ot_multiplier, 1.5),
    allowanceAmount: toNonNeg(raw.allowanceAmount ?? raw.allowance_amount, 0),
    computedCost: toNonNeg(raw.computedCost ?? raw.computed_cost, 0),
    milestoneId: toPosInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptStr(
      raw.milestoneCode ?? raw.milestone_code ?? milestoneObj?.code,
    ),
    milestoneTitle: toOptStr(
      raw.milestoneTitle ?? raw.milestone_title ?? milestoneObj?.title,
    ),
    settlementId,
    isLocked: settlementId !== null,
    note: toOptStr(raw.note),
  };
}

export function normalizeLaborSettlement(value: unknown): LaborSettlementItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const allocationObj =
    raw.allocation && typeof raw.allocation === "object"
      ? (raw.allocation as Record<string, unknown>)
      : null;
  const id = Math.max(0, Math.trunc(toNum(raw.id, 0)));

  return {
    id,
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    code: toOptStr(raw.code) ?? `CL-${String(Math.max(1, id)).padStart(3, "0")}`,
    settlementType: normalizeSettlementType(
      raw.settlementType ?? raw.settlement_type,
    ),
    periodStart:
      toIsoDate(raw.periodStart ?? raw.period_start) ??
      new Date().toISOString().slice(0, 10),
    periodEnd:
      toIsoDate(raw.periodEnd ?? raw.period_end) ??
      new Date().toISOString().slice(0, 10),
    totalWorkUnits: toNonNeg(raw.totalWorkUnits ?? raw.total_work_units, 0),
    totalBaseCost: toNonNeg(raw.totalBaseCost ?? raw.total_base_cost, 0),
    totalOtCost: toNonNeg(raw.totalOtCost ?? raw.total_ot_cost, 0),
    totalAllowance: toNonNeg(raw.totalAllowance ?? raw.total_allowance, 0),
    totalAmount: toNonNeg(raw.totalAmount ?? raw.total_amount, 0),
    workerCount: Math.max(
      0,
      Math.trunc(toNum(raw.workerCount ?? raw.worker_count, 0)),
    ),
    allocationId: toPosInt(raw.allocationId ?? raw.allocation_id),
    allocationName: toOptStr(
      raw.allocationName ?? raw.allocation_name ?? allocationObj?.name,
    ),
    milestoneId: toPosInt(raw.milestoneId ?? raw.milestone_id),
    expenseId: toPosInt(raw.expenseId ?? raw.expense_id),
    status: normalizeSettlementStatus(raw.status),
    requiresDirectorApproval: Boolean(
      raw.needsDirectorApproval ??
        raw.needs_director_approval ??
        raw.requiresDirectorApproval ??
        raw.requires_director_approval ??
        false,
    ),
    needsDirectorApproval: Boolean(
      raw.needsDirectorApproval ??
        raw.needs_director_approval ??
        raw.requiresDirectorApproval ??
        raw.requires_director_approval ??
        false,
    ),
    approvedAt: toOptStr(raw.approvedAt ?? raw.approved_at),
    paidAt: toOptStr(raw.paidAt ?? raw.paid_at),
    note: toOptStr(raw.note),
    createdAt: toOptStr(raw.createdAt ?? raw.created_at),
  };
}

export function normalizeSubcontractAcceptance(
  value: unknown,
): SubcontractAcceptanceItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const milestoneObj =
    raw.milestone && typeof raw.milestone === "object"
      ? (raw.milestone as Record<string, unknown>)
      : null;
  const id = Math.max(0, Math.trunc(toNum(raw.id, 0)));

  return {
    id,
    subcontractId: Math.max(
      0,
      Math.trunc(toNum(raw.subcontractId ?? raw.subcontract_id, 0)),
    ),
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    acceptanceNo:
      toOptStr(raw.acceptanceNo ?? raw.acceptance_no ?? raw.code) ??
      `NT-${String(Math.max(1, id)).padStart(2, "0")}`,
    acceptanceDate:
      toIsoDate(raw.acceptanceDate ?? raw.acceptance_date) ??
      new Date().toISOString().slice(0, 10),
    periodLabel: toOptStr(raw.periodLabel ?? raw.period_label),
    completedQty: toNonNeg(
      raw.acceptedQty ??
        raw.accepted_qty ??
        raw.completedQty ??
        raw.completed_qty,
      0,
    ),
    completionPct: toNonNeg(
      raw.acceptedPct ??
        raw.accepted_pct ??
        raw.completionPct ??
        raw.completion_pct,
      0,
    ),
    grossAmount: toNonNeg(raw.grossAmount ?? raw.gross_amount, 0),
    retentionAmount: toNonNeg(raw.retentionAmount ?? raw.retention_amount, 0),
    netPayableAmount: toNonNeg(
      raw.netPayable ??
        raw.net_payable ??
        raw.netPayableAmount ??
        raw.net_payable_amount,
      0,
    ),
    milestoneId: toPosInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptStr(
      raw.milestoneCode ?? raw.milestone_code ?? milestoneObj?.code,
    ),
    allocationId: toPosInt(raw.allocationId ?? raw.allocation_id),
    expenseId: toPosInt(raw.expenseId ?? raw.expense_id),
    status: normalizeSettlementStatus(raw.status),
    requiresDirectorApproval: Boolean(
      raw.needsDirectorApproval ??
        raw.needs_director_approval ??
        raw.requiresDirectorApproval ??
        raw.requires_director_approval ??
        false,
    ),
    needsDirectorApproval: Boolean(
      raw.needsDirectorApproval ??
        raw.needs_director_approval ??
        raw.requiresDirectorApproval ??
        raw.requires_director_approval ??
        false,
    ),
    note: toOptStr(raw.note),
    createdAt: toOptStr(raw.createdAt ?? raw.created_at),
  };
}

export function normalizeSubcontract(value: unknown): SubcontractItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const milestoneObj =
    raw.milestone && typeof raw.milestone === "object"
      ? (raw.milestone as Record<string, unknown>)
      : null;
  const allocationObj =
    raw.allocation && typeof raw.allocation === "object"
      ? (raw.allocation as Record<string, unknown>)
      : null;
  const id = Math.max(0, Math.trunc(toNum(raw.id, 0)));
  const acceptances = Array.isArray(raw.acceptances)
    ? raw.acceptances.map(normalizeSubcontractAcceptance)
    : [];

  const contractValue = toNonNeg(raw.contractValue ?? raw.contract_value, 0);
  const nonCancelled = acceptances.filter((a) => a.status !== "CANCELLED");
  const totalAcceptedGross = toNonNeg(
    raw.totalAcceptedGross ?? raw.total_accepted_gross,
    nonCancelled.reduce((sum, a) => sum + a.grossAmount, 0),
  );
  const totalRetention = toNonNeg(
    raw.totalRetention ?? raw.total_retention,
    nonCancelled.reduce((sum, a) => sum + a.retentionAmount, 0),
  );
  const totalNetPaid = toNonNeg(
    raw.totalNetPaid ?? raw.total_net_paid,
    acceptances
      .filter((a) => a.status === "PAID")
      .reduce((sum, a) => sum + a.netPayableAmount, 0),
  );
  const totalNetApproved = toNonNeg(
    raw.totalNetApproved ?? raw.total_net_approved,
    acceptances
      .filter((a) => a.status === "APPROVED")
      .reduce((sum, a) => sum + a.netPayableAmount, 0),
  );
  const completionPctRaw = raw.completionPct ?? raw.completion_pct;
  const completionPct =
    completionPctRaw !== undefined && completionPctRaw !== null
      ? Math.min(100, toNonNeg(completionPctRaw, 0))
      : contractValue > 0
        ? Math.min(100, Math.round((totalAcceptedGross / contractValue) * 1000) / 10)
        : 0;
  const remainingRaw =
    raw.remainingContractValue ?? raw.remaining_contract_value;
  const remainingContractValue =
    remainingRaw !== undefined && remainingRaw !== null
      ? toNum(remainingRaw, Math.max(0, contractValue - totalAcceptedGross))
      : Math.max(0, contractValue - totalAcceptedGross);

  return {
    id,
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    code: toOptStr(raw.code) ?? `HDK-${String(Math.max(1, id)).padStart(3, "0")}`,
    title:
      toOptStr(raw.scopeTitle ?? raw.scope_title ?? raw.title ?? raw.name) ??
      "Hợp đồng giao khoán",
    subcontractorName:
      toOptStr(raw.subcontractorName ?? raw.subcontractor_name) ??
      "Tổ đội thi công",
    contactName: toOptStr(
      raw.contactName ??
        raw.contact_name ??
        raw.workerFullName ??
        raw.worker_full_name,
    ),
    phone: toOptStr(raw.phone),
    workerId: toPosInt(raw.workerId ?? raw.worker_id),
    contractType: normalizeSubcontractType(
      raw.pricingType ?? raw.pricing_type ?? raw.contractType ?? raw.contract_type,
    ),
    unit: toOptStr(raw.unit) ?? "Gói",
    contractedQty: toNonNeg(
      raw.contractQty ??
        raw.contract_qty ??
        raw.contractedQty ??
        raw.contracted_qty,
      1,
    ),
    unitRate: toNonNeg(
      raw.unitPrice ?? raw.unit_price ?? raw.unitRate ?? raw.unit_rate,
      0,
    ),
    contractValue,
    retentionPct: Math.min(
      50,
      toNonNeg(raw.retentionPct ?? raw.retention_pct, 5),
    ),
    startDate: toIsoDate(raw.startDate ?? raw.start_date),
    endDate: toIsoDate(raw.endDate ?? raw.end_date),
    milestoneId: toPosInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptStr(
      raw.milestoneCode ?? raw.milestone_code ?? milestoneObj?.code,
    ),
    milestoneTitle: toOptStr(
      raw.milestoneTitle ?? raw.milestone_title ?? milestoneObj?.title,
    ),
    allocationId: toPosInt(raw.allocationId ?? raw.allocation_id),
    allocationName: toOptStr(
      raw.allocationName ?? raw.allocation_name ?? allocationObj?.name,
    ),
    status: normalizeSubcontractStatus(raw.status),
    completionPct,
    totalAcceptedQty: toNonNeg(
      raw.totalAcceptedQty ?? raw.total_accepted_qty,
      nonCancelled.reduce((sum, a) => sum + a.completedQty, 0),
    ),
    totalAcceptedGross,
    totalRetention,
    totalNetPaid,
    totalNetApproved,
    remainingContractValue,
    acceptances,
    note: toOptStr(raw.note),
    createdAt: toOptStr(raw.createdAt ?? raw.created_at),
  };
}

export function normalizeProjectLaborSummary(
  value: unknown,
  fallbackProjectId = 0,
  fallbackMonth = getCurrentYearMonth(),
): ProjectLaborSummary {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const rawKpis =
    raw.kpis && typeof raw.kpis === "object"
      ? (raw.kpis as Record<string, unknown>)
      : {};
  const assignments = Array.isArray(raw.assignments)
    ? raw.assignments.map(normalizeLaborAssignment)
    : [];
  const settlements = Array.isArray(raw.settlements)
    ? raw.settlements.map(normalizeLaborSettlement)
    : [];
  const subcontracts = Array.isArray(raw.subcontracts)
    ? raw.subcontracts.map(normalizeSubcontract)
    : [];

  const activeAssignments = assignments.filter((a) => a.isActive);
  const kpis: ProjectLaborKpis = {
    activeWorkersCount: Math.max(
      0,
      Math.trunc(
        toNum(
          rawKpis.activeWorkersCount ?? rawKpis.active_workers_count,
          activeAssignments.length,
        ),
      ),
    ),
    internalStaffCount: Math.max(
      0,
      Math.trunc(
        toNum(
          rawKpis.internalStaffCount ?? rawKpis.internal_staff_count,
          activeAssignments.filter((a) => a.workerType === "INTERNAL_STAFF")
            .length,
        ),
      ),
    ),
    dailyWorkersCount: Math.max(
      0,
      Math.trunc(
        toNum(
          rawKpis.dailyWorkersCount ?? rawKpis.daily_workers_count,
          activeAssignments.filter((a) => a.workerType === "DAILY_WORKER")
            .length,
        ),
      ),
    ),
    subcontractorCount: Math.max(
      0,
      Math.trunc(
        toNum(
          rawKpis.subcontractorCount ?? rawKpis.subcontractor_count,
          activeAssignments.filter((a) => a.workerType === "SUBCONTRACTOR_LEAD")
            .length,
        ),
      ),
    ),
    monthWorkUnits: toNonNeg(
      rawKpis.monthWorkUnits ?? rawKpis.month_work_units,
      0,
    ),
    monthAttendanceCost: toNonNeg(
      rawKpis.monthAttendanceCost ?? rawKpis.month_attendance_cost,
      0,
    ),
    unsettledAttendanceCost: toNonNeg(
      rawKpis.unsettledAttendanceCost ?? rawKpis.unsettled_attendance_cost,
      0,
    ),
    settledLaborPaid: toNonNeg(
      rawKpis.settledLaborPaid ?? rawKpis.settled_labor_paid,
      settlements
        .filter((s) => s.status === "PAID")
        .reduce((sum, s) => sum + s.totalAmount, 0),
    ),
    settledLaborApproved: toNonNeg(
      rawKpis.settledLaborApproved ?? rawKpis.settled_labor_approved,
      settlements
        .filter((s) => s.status === "APPROVED")
        .reduce((sum, s) => sum + s.totalAmount, 0),
    ),
    subcontractTotalValue: toNonNeg(
      rawKpis.subcontractTotalValue ?? rawKpis.subcontract_total_value,
      subcontracts
        .filter((s) => s.status !== "TERMINATED")
        .reduce((sum, s) => sum + s.contractValue, 0),
    ),
    subcontractAcceptedPaid: toNonNeg(
      rawKpis.subcontractAcceptedPaid ?? rawKpis.subcontract_accepted_paid,
      subcontracts.reduce((sum, s) => sum + s.totalNetPaid, 0),
    ),
    subcontractCommittedRemaining: toNonNeg(
      rawKpis.subcontractCommittedRemaining ??
        rawKpis.subcontract_committed_remaining,
      subcontracts
        .filter((s) => s.status === "ACTIVE")
        .reduce((sum, s) => sum + Math.max(0, s.remainingContractValue), 0),
    ),
  };

  const projectId = Math.max(
    0,
    Math.trunc(toNum(raw.projectId ?? raw.project_id, fallbackProjectId)),
  );
  const rawCostConfig = raw.costConfig ?? raw.cost_config;

  return {
    projectId,
    month: toOptStr(raw.month) ?? fallbackMonth,
    costConfig:
      rawCostConfig && typeof rawCostConfig === "object"
        ? normalizeProjectCostConfig(rawCostConfig, projectId)
        : undefined,
    kpis,
    assignments,
    settlements,
    subcontracts,
  };
}

// ==================== PURE CALCULATION HELPERS ====================

export function getDefaultWorkUnitsForAttendance(
  status: AttendanceStatusCode,
): number {
  switch (status) {
    case "PRESENT":
      return 1;
    case "LATE":
      return 0.85;
    case "HALF_DAY":
      return 0.5;
    case "ABSENT":
    case "LEAVE":
    default:
      return 0;
  }
}

export interface OtMultiplierRates {
  otNormalMultiplier?: number;
  otWeekendMultiplier?: number;
  otHolidayMultiplier?: number;
  otRateWeekday?: number;
  otRateWeekend?: number;
  otRateHoliday?: number;
}

export function getOtMultiplier(
  otType: OtType,
  rates?: OtMultiplierRates,
): number {
  switch (otType) {
    case "WEEKEND":
      return (
        toNonNeg(rates?.otWeekendMultiplier ?? rates?.otRateWeekend, 2.0) || 2.0
      );
    case "HOLIDAY":
      return (
        toNonNeg(rates?.otHolidayMultiplier ?? rates?.otRateHoliday, 3.0) || 3.0
      );
    case "NORMAL":
    default:
      return (
        toNonNeg(rates?.otNormalMultiplier ?? rates?.otRateWeekday, 1.5) || 1.5
      );
  }
}

export function computeAttendanceCostPreview(input: {
  workUnits: number;
  dailyRate: number;
  otHours?: number;
  otType?: OtType;
  allowanceAmount?: number;
  otRates?: OtMultiplierRates;
}): AttendanceCostPreview {
  const workUnits = toNonNeg(input.workUnits, 0);
  const dailyRate = toNonNeg(input.dailyRate, 0);
  const otHours = toNonNeg(input.otHours, 0);
  const allowanceAmount = workUnits > 0 ? toNonNeg(input.allowanceAmount, 0) : 0;
  const otMultiplier = getOtMultiplier(input.otType ?? "NORMAL", input.otRates);
  const hourlyRate = dailyRate / 8;
  const baseCost = Math.round(workUnits * dailyRate);
  const otCost = Math.round(otHours * hourlyRate * otMultiplier);
  const computedCost = baseCost + otCost + Math.round(allowanceAmount);

  return {
    baseCost,
    hourlyRate: Math.round(hourlyRate),
    otMultiplier,
    otCost,
    allowanceAmount: Math.round(allowanceAmount),
    computedCost,
  };
}

export function computeSubcontractAcceptancePreview(input: {
  contractType: SubcontractType;
  contractValue: number;
  contractedQty?: number;
  unitRate?: number;
  retentionPct: number;
  completedQty?: number;
  completionPct?: number;
  grossAmount?: number;
}): SubcontractAcceptancePreview {
  const contractValue = toNonNeg(input.contractValue, 0);
  const retentionPct = Math.min(50, toNonNeg(input.retentionPct, 0));

  let grossAmount = 0;
  if (input.grossAmount !== undefined && Number.isFinite(input.grossAmount) && input.grossAmount >= 0) {
    grossAmount = Math.round(input.grossAmount);
  } else if (input.contractType === "UNIT_RATE") {
    const qty = toNonNeg(input.completedQty, 0);
    const rate = toNonNeg(input.unitRate, 0);
    grossAmount = Math.round(qty * rate);
  } else {
    const pct = Math.min(100, toNonNeg(input.completionPct, 0));
    grossAmount = Math.round((contractValue * pct) / 100);
  }

  const retentionAmount = Math.round((grossAmount * retentionPct) / 100);
  const netPayableAmount = Math.max(0, grossAmount - retentionAmount);
  const effectivePct =
    contractValue > 0
      ? Math.round((grossAmount / contractValue) * 1000) / 10
      : 0;

  return {
    grossAmount,
    retentionAmount,
    netPayableAmount,
    effectivePct,
  };
}

/**
 * Exact backend state machine transitions for Labor Settlements and Subcontract Acceptances:
 *   DRAFT    -> APPROVED | CANCELLED (NO direct DRAFT -> PAID)
 *   APPROVED -> PAID | CANCELLED
 *   PAID     -> CANCELLED (reverses ledger expense & unlocks attendance)
 *   CANCELLED -> (terminal)
 */
export function getAllowedPaymentStatusTransitions(
  status: LaborSettlementStatus | SubcontractAcceptanceStatus,
): Array<Exclude<LaborSettlementStatus, "DRAFT">> {
  switch (status) {
    case "DRAFT":
      return ["APPROVED", "CANCELLED"];
    case "APPROVED":
      return ["PAID", "CANCELLED"];
    case "PAID":
      return ["CANCELLED"];
    case "CANCELLED":
    default:
      return [];
  }
}

export function canCreateSubcontractAcceptance(subcontract: {
  status: SubcontractStatus;
  remainingContractValue: number;
}): boolean {
  return (
    subcontract.status === "ACTIVE" && subcontract.remainingContractValue > 0
  );
}

/**
 * Mirrors backend threshold check: requires ADMIN/director approval when
 * Math.max(grossAmount, netPayableAmount) exceeds approvalRequiredAbove.
 */
export function requiresDirectorApprovalForAmount(input: {
  grossAmount: number;
  netPayableAmount?: number;
  approvalRequiredAbove?: number | null;
}): boolean {
  const threshold = input.approvalRequiredAbove;
  if (
    threshold === null ||
    threshold === undefined ||
    !Number.isFinite(threshold) ||
    threshold <= 0
  ) {
    return false;
  }
  const gross = toNonNeg(input.grossAmount, 0);
  const net = toNonNeg(input.netPayableAmount ?? 0, 0);
  return Math.max(gross, net) > threshold;
}

export function getRemainingAcceptancePct(completionPct: number): number {
  const safe = toNonNeg(completionPct, 0);
  return Math.max(0, Math.round((100 - safe) * 10) / 10);
}

export interface SubcontractAcceptanceOutboundPayload {
  acceptanceDate: string;
  acceptedQty?: number | null;
  acceptedPct?: number | null;
  grossAmount?: number | null;
  milestoneId?: number | null;
  note?: string | null;
}

export function validateAndBuildSubcontractAcceptancePayload(input: {
  subcontract: {
    status: SubcontractStatus;
    contractType: SubcontractType;
    contractValue: number;
    unitRate: number;
    retentionPct: number;
    completionPct: number;
    remainingContractValue: number;
    milestoneId: number | null;
  };
  acceptanceDate: string;
  completedQtyRaw?: string | number | null;
  completionPctRaw?: string | number | null;
  grossAmountRaw?: string | number | null;
  milestoneId?: number | null;
  note?: string | null;
}):
  | { ok: true; payload: SubcontractAcceptanceOutboundPayload }
  | { ok: false; errorVi: string; errorEn: string } {
  const { subcontract } = input;
  if (!canCreateSubcontractAcceptance(subcontract)) {
    return {
      ok: false,
      errorVi:
        subcontract.status !== "ACTIVE"
          ? "Hợp đồng khoán không còn ở trạng thái Đang thực hiện."
          : "Hợp đồng khoán đã nghiệm thu hết giá trị còn lại.",
      errorEn:
        subcontract.status !== "ACTIVE"
          ? "Subcontract is not active."
          : "Subcontract has no remaining value to accept.",
    };
  }

  const dateStr = String(input.acceptanceDate ?? "").trim();
  if (!dateStr) {
    return {
      ok: false,
      errorVi: "Vui lòng chọn ngày nghiệm thu.",
      errorEn: "Please select an acceptance date.",
    };
  }

  if (subcontract.contractType === "UNIT_RATE") {
    const qty = Number(input.completedQtyRaw);
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        ok: false,
        errorVi:
          "Hợp đồng đơn giá khối lượng yêu cầu nhập khối lượng nghiệm thu > 0.",
        errorEn: "Unit-rate acceptance requires completed quantity greater than 0.",
      };
    }
    return {
      ok: true,
      payload: {
        acceptanceDate: dateStr,
        acceptedQty: qty,
        acceptedPct: null,
        grossAmount: null,
        milestoneId: input.milestoneId ?? null,
        note: toOptStr(input.note),
      },
    };
  }

  // LUMP_SUM
  const remainingPct = getRemainingAcceptancePct(subcontract.completionPct);
  const grossRawStr =
    input.grossAmountRaw === null || input.grossAmountRaw === undefined
      ? ""
      : String(input.grossAmountRaw).trim();

  if (grossRawStr !== "") {
    const gross = Number(grossRawStr);
    if (!Number.isFinite(gross) || gross <= 0) {
      return {
        ok: false,
        errorVi: "Giá trị nghiệm thu Gross phải lớn hơn 0.",
        errorEn: "Acceptance gross amount must be greater than 0.",
      };
    }
    if (gross > subcontract.remainingContractValue) {
      return {
        ok: false,
        errorVi: "Giá trị nghiệm thu vượt quá giá trị còn lại của hợp đồng.",
        errorEn: "Acceptance gross amount exceeds remaining contract value.",
      };
    }
    return {
      ok: true,
      payload: {
        acceptanceDate: dateStr,
        acceptedQty: null,
        acceptedPct: null,
        grossAmount: Math.round(gross),
        milestoneId: input.milestoneId ?? null,
        note: toOptStr(input.note),
      },
    };
  }

  const pct = Number(input.completionPctRaw);
  if (!Number.isFinite(pct) || pct <= 0) {
    return {
      ok: false,
      errorVi: "Vui lòng nhập % khối lượng nghiệm thu (> 0) hoặc giá trị Gross.",
      errorEn: "Please enter completion % (> 0) or direct gross amount.",
    };
  }
  if (pct > remainingPct) {
    return {
      ok: false,
      errorVi: `% nghiệm thu tối đa còn lại là ${remainingPct}%.`,
      errorEn: `Maximum remaining completion percentage is ${remainingPct}%.`,
    };
  }

  return {
    ok: true,
    payload: {
      acceptanceDate: dateStr,
      acceptedQty: null,
      acceptedPct: pct,
      grossAmount: null,
      milestoneId: input.milestoneId ?? null,
      note: toOptStr(input.note),
    },
  };
}

// ==================== MONTH & FORMAT HELPERS ====================

export function getCurrentYearMonth(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

export function getMonthDateBounds(yearMonth: string): {
  start: string;
  end: string;
} {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, "0");
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function formatYearMonthLabel(yearMonth: string, isEn = false): string {
  const [y, m] = yearMonth.split("-");
  if (!y || !m) return yearMonth;
  return isEn ? `${m}/${y}` : `Tháng ${Number(m)}/${y}`;
}

// ==================== LABELS & BADGE METADATA ====================

export function getWorkerTypeMeta(
  type: WorkerType,
  isEn = false,
): { label: string; shortLabel: string; tone: "blue" | "emerald" | "amber" } {
  switch (type) {
    case "INTERNAL_STAFF":
      return {
        label: isEn ? "Internal Staff / Engineer" : "Nhân sự biên chế / Kỹ sư",
        shortLabel: isEn ? "Staff" : "Biên chế",
        tone: "blue",
      };
    case "SUBCONTRACTOR_LEAD":
      return {
        label: isEn ? "Subcontractor / Crew Lead" : "Tổ đội khoán / Thầu phụ",
        shortLabel: isEn ? "Subcontract" : "Tổ đội khoán",
        tone: "amber",
      };
    case "DAILY_WORKER":
    default:
      return {
        label: isEn ? "Daily Field Worker" : "Công nhật hiện trường",
        shortLabel: isEn ? "Daily" : "Công nhật",
        tone: "emerald",
      };
  }
}

export function getPayModelMeta(
  model: PayModel,
  isEn = false,
): { label: string } {
  switch (model) {
    case "MONTHLY_ALLOCATED":
      return { label: isEn ? "Monthly Salary Allocation" : "Lương tháng phân bổ" };
    case "DAILY_WAGE":
    default:
      return { label: isEn ? "Daily Wage" : "Chấm công ngày" };
  }
}

export function getAttendanceStatusMeta(
  status: AttendanceStatusCode,
  isEn = false,
): { label: string; tone: "emerald" | "amber" | "blue" | "rose" | "slate" } {
  switch (status) {
    case "PRESENT":
      return { label: isEn ? "Present" : "Đủ công", tone: "emerald" };
    case "LATE":
      return { label: isEn ? "Late" : "Đi muộn", tone: "amber" };
    case "HALF_DAY":
      return { label: isEn ? "Half day" : "Nửa công", tone: "blue" };
    case "LEAVE":
      return { label: isEn ? "Leave" : "Nghỉ phép", tone: "slate" };
    case "ABSENT":
    default:
      return { label: isEn ? "Absent" : "Vắng mặt", tone: "rose" };
  }
}

export function getSettlementStatusMeta(
  status: LaborSettlementStatus,
  isEn = false,
): { label: string; tone: "draft" | "approved" | "paid" | "cancelled" } {
  switch (status) {
    case "APPROVED":
      return {
        label: isEn ? "Approved · Pending Pay" : "Đã duyệt · Chờ chi",
        tone: "approved",
      };
    case "PAID":
      return {
        label: isEn ? "Paid" : "Đã thanh toán",
        tone: "paid",
      };
    case "CANCELLED":
      return {
        label: isEn ? "Cancelled" : "Đã hủy",
        tone: "cancelled",
      };
    case "DRAFT":
    default:
      return {
        label: isEn ? "Draft" : "Nháp",
        tone: "draft",
      };
  }
}

export function getSubcontractTypeMeta(
  type: SubcontractType,
  isEn = false,
): { label: string } {
  return type === "UNIT_RATE"
    ? { label: isEn ? "Unit Rate (Measured)" : "Đơn giá khối lượng" }
    : { label: isEn ? "Lump Sum" : "Khoán trọn gói" };
}

export function getSubcontractStatusMeta(
  status: SubcontractStatus,
  isEn = false,
): { label: string; tone: "active" | "completed" | "cancelled" } {
  switch (status) {
    case "COMPLETED":
      return { label: isEn ? "Completed" : "Hoàn thành", tone: "completed" };
    case "TERMINATED":
      return { label: isEn ? "Terminated" : "Đã chấm dứt", tone: "cancelled" };
    case "ACTIVE":
    default:
      return { label: isEn ? "Active" : "Đang thực hiện", tone: "active" };
  }
}
