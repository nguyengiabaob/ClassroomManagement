import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import {
  getCurrentYearMonth,
  normalizeDailyAttendance,
  normalizeLaborAssignment,
  normalizeLaborSettlement,
  normalizeProjectLaborSummary,
  normalizeSubcontract,
  normalizeSubcontractAcceptance,
  normalizeWorkerItem,
  type AttendanceStatusCode,
  type DailyAttendanceItem,
  type LaborSettlementItem,
  type LaborSettlementStatus,
  type LaborSettlementType,
  type OtType,
  type PayModel,
  type ProjectLaborAssignmentItem,
  type ProjectLaborSummary,
  type SubcontractAcceptanceItem,
  type SubcontractAcceptanceStatus,
  type SubcontractItem,
  type SubcontractStatus,
  type SubcontractType,
  type WorkerItem,
  type WorkerType,
} from "./laborHelpers";

export * from "./laborHelpers";

const basePath = "/api/labor";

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
        : "Yêu cầu dữ liệu nhân công không thành công.",
    );
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (
      "data" in record &&
      record.data !== undefined &&
      !Array.isArray(record.data)
    ) {
      return record.data;
    }
  }
  return value;
}

function extractList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data;
    if (Array.isArray(record.items)) return record.items;
    if (
      record.data &&
      typeof record.data === "object" &&
      Array.isArray((record.data as Record<string, unknown>).data)
    ) {
      return (record.data as Record<string, unknown>).data as unknown[];
    }
  }
  return [];
}

// ==================== 1-4. COMPANY WORKERS ====================

export interface GetWorkersParams {
  search?: string;
  workerType?: WorkerType;
  activeOnly?: boolean;
}

export interface UpsertWorkerData {
  code?: string;
  fullName: string;
  workerType: WorkerType;
  role?: string;
  department?: string;
  phone?: string;
  email?: string;
  defaultDailyRate?: number;
  monthlySalary?: number;
  dailyAllowance?: number;
  idNumber?: string | null;
  bankAccount?: string | null;
  bankName?: string | null;
  isActive?: boolean;
  note?: string | null;
}

export async function getWorkers(
  params?: GetWorkersParams,
  signal?: AbortSignal,
): Promise<WorkerItem[]> {
  const cleanParams: Record<string, unknown> = {};
  if (params?.search?.trim()) cleanParams.search = params.search.trim();
  if (params?.workerType) cleanParams.workerType = params.workerType;
  if (params?.activeOnly !== undefined) cleanParams.activeOnly = params.activeOnly;

  const response = await AxiosClient.get<unknown>(`${basePath}/workers`, {
    params: cleanParams,
    signal,
  });
  return extractList(response.data).map(normalizeWorkerItem);
}

export async function createWorker(data: UpsertWorkerData): Promise<WorkerItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/workers/create`,
    data,
  );
  return normalizeWorkerItem(unwrap(response.data));
}

export async function updateWorker(
  id: number,
  data: Partial<UpsertWorkerData>,
): Promise<WorkerItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/workers/${id}/update`,
    data,
  );
  return normalizeWorkerItem(unwrap(response.data));
}

export async function deleteWorker(
  id: number,
): Promise<{ deleted: true; id: number; deactivated?: boolean }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/workers/${id}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? id) || id,
    deactivated: Boolean(raw?.deactivated),
  };
}

// ==================== 5-8. PROJECT SUMMARY & ASSIGNMENTS ====================

export async function getProjectLaborSummary(
  projectId: number,
  month = getCurrentYearMonth(),
  signal?: AbortSignal,
): Promise<ProjectLaborSummary> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/summary`,
    { params: { month }, signal },
  );
  return normalizeProjectLaborSummary(unwrap(response.data), projectId, month);
}

export interface CreateLaborAssignmentData {
  workerId: number;
  payModel: PayModel;
  roleOnProject?: string;
  teamName?: string;
  projectDailyRate?: number;
  dailyAllowance?: number;
  monthlyAllocationPct?: number;
  startDate?: string | null;
  endDate?: string | null;
  note?: string | null;
}

export type UpdateLaborAssignmentData = Partial<
  Omit<CreateLaborAssignmentData, "workerId"> & { isActive?: boolean }
>;

export async function createLaborAssignment(
  projectId: number,
  data: CreateLaborAssignmentData,
): Promise<ProjectLaborAssignmentItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/assignments/create`,
    data,
  );
  return normalizeLaborAssignment(unwrap(response.data));
}

export async function updateLaborAssignment(
  assignmentId: number,
  data: UpdateLaborAssignmentData,
): Promise<ProjectLaborAssignmentItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/assignments/${assignmentId}/update`,
    data,
  );
  return normalizeLaborAssignment(unwrap(response.data));
}

export async function deleteLaborAssignment(
  assignmentId: number,
): Promise<{ deleted: true; id: number; deactivated?: boolean }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/assignments/${assignmentId}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? assignmentId) || assignmentId,
    deactivated: Boolean(raw?.deactivated),
  };
}

// ==================== 9-11. DAILY ATTENDANCE ====================

export interface GetAttendanceParams {
  month?: string;
  assignmentId?: number;
}

export interface UpsertAttendanceRecordInput {
  assignmentId: number;
  workDate: string;
  status: AttendanceStatusCode;
  workUnits: number;
  otHours?: number;
  otType?: OtType;
  allowanceAmount?: number;
  milestoneId?: number | null;
  note?: string | null;
}

export async function getProjectAttendance(
  projectId: number,
  params?: GetAttendanceParams,
  signal?: AbortSignal,
): Promise<DailyAttendanceItem[]> {
  const cleanParams: Record<string, unknown> = {};
  if (params?.month) cleanParams.month = params.month;
  if (params?.assignmentId) cleanParams.assignmentId = params.assignmentId;

  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/attendance`,
    { params: cleanParams, signal },
  );
  return extractList(response.data).map(normalizeDailyAttendance);
}

export async function upsertProjectAttendance(
  projectId: number,
  records: UpsertAttendanceRecordInput[],
): Promise<DailyAttendanceItem[]> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/attendance/upsert`,
    { records },
  );
  return extractList(response.data).map(normalizeDailyAttendance);
}

export async function deleteAttendanceRecord(
  attendanceId: number,
): Promise<{ deleted: true; id: number }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/attendance/${attendanceId}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? attendanceId) || attendanceId,
  };
}

// ==================== 12-14. LABOR SETTLEMENTS ====================

export interface CreateLaborSettlementData {
  settlementType: LaborSettlementType;
  periodStart: string;
  periodEnd: string;
  allocationId?: number | null;
  milestoneId?: number | null;
  note?: string | null;
}

export async function getProjectSettlements(
  projectId: number,
  signal?: AbortSignal,
): Promise<LaborSettlementItem[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/settlements`,
    { signal },
  );
  return extractList(response.data).map(normalizeLaborSettlement);
}

export async function createLaborSettlement(
  projectId: number,
  data: CreateLaborSettlementData,
): Promise<LaborSettlementItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/settlements/create`,
    data,
  );
  return normalizeLaborSettlement(unwrap(response.data));
}

export async function updateLaborSettlementStatus(
  settlementId: number,
  status: Exclude<LaborSettlementStatus, "DRAFT">,
): Promise<LaborSettlementItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/settlements/${settlementId}/status`,
    { status },
  );
  return normalizeLaborSettlement(unwrap(response.data));
}

// ==================== 15-20. SUBCONTRACTS & ACCEPTANCES ====================

export interface UpsertSubcontractData {
  code?: string;
  title: string;
  subcontractorName: string;
  contactName?: string | null;
  phone?: string | null;
  workerId?: number | null;
  contractType: SubcontractType;
  unit?: string;
  contractedQty?: number;
  unitRate?: number;
  contractValue: number;
  retentionPct?: number;
  startDate?: string | null;
  endDate?: string | null;
  milestoneId?: number | null;
  allocationId?: number | null;
  status?: SubcontractStatus;
  note?: string | null;
}

export interface CreateSubcontractAcceptanceData {
  acceptanceNo?: string;
  acceptanceDate: string;
  periodLabel?: string | null;
  completedQty?: number;
  completionPct?: number;
  grossAmount?: number;
  milestoneId?: number | null;
  allocationId?: number | null;
  note?: string | null;
}

export async function getProjectSubcontracts(
  projectId: number,
  signal?: AbortSignal,
): Promise<SubcontractItem[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/subcontracts`,
    { signal },
  );
  return extractList(response.data).map(normalizeSubcontract);
}

export async function createSubcontract(
  projectId: number,
  data: UpsertSubcontractData,
): Promise<SubcontractItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/subcontracts/create`,
    data,
  );
  return normalizeSubcontract(unwrap(response.data));
}

export async function updateSubcontract(
  subcontractId: number,
  data: Partial<UpsertSubcontractData>,
): Promise<SubcontractItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/subcontracts/${subcontractId}/update`,
    data,
  );
  return normalizeSubcontract(unwrap(response.data));
}

export async function deleteSubcontract(
  subcontractId: number,
): Promise<{ deleted: true; id: number }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/subcontracts/${subcontractId}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? subcontractId) || subcontractId,
  };
}

export async function createSubcontractAcceptance(
  subcontractId: number,
  data: CreateSubcontractAcceptanceData,
): Promise<SubcontractAcceptanceItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/subcontracts/${subcontractId}/acceptances/create`,
    data,
  );
  return normalizeSubcontractAcceptance(unwrap(response.data));
}

export async function updateSubcontractAcceptanceStatus(
  acceptanceId: number,
  status: Exclude<SubcontractAcceptanceStatus, "DRAFT">,
): Promise<SubcontractAcceptanceItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/acceptances/${acceptanceId}/status`,
    { status },
  );
  return normalizeSubcontractAcceptance(unwrap(response.data));
}

export function getLaborError(error: unknown, isEn = false): string {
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
        ? "You do not have permission to manage labor or subcontracts."
        : "Bạn không có quyền thực hiện thao tác nhân công hoặc giao khoán này.";
    }
    if (status === 404) {
      return isEn
        ? "Requested worker, settlement, or subcontract was not found."
        : "Không tìm thấy nhân sự, bảng công hoặc hợp đồng khoán yêu cầu.";
    }
    if (status === 400 || status === 409) {
      return isEn
        ? "Invalid input or record is locked by a settlement."
        : "Dữ liệu không hợp lệ hoặc bản ghi đã được chốt khóa.";
    }
    return isEn
      ? "Unable to connect to the labor API. Please try again."
      : "Không thể kết nối API nhân công. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process labor data."
      : "Không thể xử lý dữ liệu nhân công.";
}
