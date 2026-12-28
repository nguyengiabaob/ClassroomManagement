import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import { parseFinancialApiError } from "./financialApprovalsService";
import {
  normalizeProjectCostConfig,
  normalizeQuotationDetail,
  normalizeQuotationSummary,
  normalizeQuotationTemplate,
  type CreateQuotationTemplateOutboundPayload,
  type MaterialCostPolicy,
  type ProjectCostConfigData,
  type ProjectProfileCode,
  type ProjectQuotationDetail,
  type ProjectQuotationSummary,
  type QuotationAllocationMode,
  type QuotationBudgetBasis,
  type QuotationPricingMode,
  type QuotationStatus,
  type QuotationTemplateData,
  type UpdateQuotationPayload,
} from "./projectQuotationHelpers";

export * from "./projectQuotationHelpers";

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
        : "Yêu cầu dữ liệu dự toán không thành công.",
    );
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("data" in record && record.data !== undefined && !Array.isArray(record.data)) {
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

// ==================== COST CONFIG ====================

export interface UpdateProjectCostConfigData {
  profileCode?: ProjectProfileCode;
  defaultPricingMode?: QuotationPricingMode;
  materialCostPolicy?: MaterialCostPolicy;
  enableCentralWarehouse?: boolean;
  enableDailyAttendance?: boolean;
  enableSubcontract?: boolean;
  enableSalaryAllocation?: boolean;
  defaultOverheadPct?: number;
  defaultContingencyPct?: number;
  defaultProfitPct?: number;
  defaultVatPct?: number;
  otNormalMultiplier?: number;
  otWeekendMultiplier?: number;
  otHolidayMultiplier?: number;
  approvalRequiredAbove?: number | null;
}

export async function getProjectCostConfig(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectCostConfigData> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/cost-config`,
    { signal },
  );
  return normalizeProjectCostConfig(unwrap(response.data), projectId);
}

export async function updateProjectCostConfig(
  projectId: number,
  data: UpdateProjectCostConfigData,
): Promise<ProjectCostConfigData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/cost-config/update`,
    data,
  );
  return normalizeProjectCostConfig(unwrap(response.data), projectId);
}

export async function applyProjectCostProfile(
  projectId: number,
  profileCode: ProjectProfileCode,
): Promise<ProjectCostConfigData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/cost-config/apply-profile`,
    { profileCode },
  );
  return normalizeProjectCostConfig(unwrap(response.data), projectId);
}

// ==================== QUOTATION TEMPLATES ====================

export type CreateQuotationTemplateData = CreateQuotationTemplateOutboundPayload;

export async function getQuotationTemplates(
  signal?: AbortSignal,
): Promise<QuotationTemplateData[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/quotation-templates`,
    { signal },
  );
  return extractList(response.data).map(normalizeQuotationTemplate);
}

export async function createQuotationTemplate(
  data: CreateQuotationTemplateData,
): Promise<QuotationTemplateData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotation-templates/create`,
    data,
  );
  return normalizeQuotationTemplate(unwrap(response.data));
}

export async function deleteQuotationTemplate(
  templateId: number,
): Promise<{ deleted: true; id: number }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotation-templates/${templateId}/delete`,
  );
  const data = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(data?.id ?? templateId) || templateId,
  };
}

// ==================== PROJECT QUOTATIONS ====================

export interface CreateProjectQuotationData {
  title: string;
  templateCode?: string;
  pricingMode?: QuotationPricingMode;
  isVariationOrder?: boolean;
  parentQuotationId?: number | null;
  clientName?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  validUntil?: string | null;
  overheadPct?: number;
  contingencyPct?: number;
  profitPct?: number;
  vatPct?: number;
  note?: string | null;
  sections?: UpdateQuotationPayload["sections"];
}

export interface ApplyQuotationBaselinePayload {
  budgetBasis?: QuotationBudgetBasis;
  allocationMode?: QuotationAllocationMode;
}

export interface AppliedBaselineProjectSummary {
  id: number;
  budget: number;
  contractValue: number | null;
  currency: string;
}

export interface ApplyQuotationBaselineResult {
  quotation: ProjectQuotationDetail;
  project?: AppliedBaselineProjectSummary;
  allocationsCreated: number;
  allocationsUpdated: number;
}

export interface ExportQuotationExcelResult {
  fileId: number;
  fileName: string;
  quotationId: number;
  exportedAt: string;
}

export async function getProjectQuotations(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectQuotationSummary[]> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/quotations`,
    { signal },
  );
  return extractList(response.data).map(normalizeQuotationSummary);
}

export async function getProjectQuotationDetail(
  quotationId: number,
  signal?: AbortSignal,
): Promise<ProjectQuotationDetail> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/quotations/${quotationId}`,
    { signal },
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function createProjectQuotation(
  projectId: number,
  data: CreateProjectQuotationData,
): Promise<ProjectQuotationDetail> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/quotations/create`,
    data,
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function updateProjectQuotation(
  quotationId: number,
  data: UpdateQuotationPayload,
): Promise<ProjectQuotationDetail> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/update`,
    data,
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function updateProjectQuotationStatus(
  quotationId: number,
  status: QuotationStatus,
): Promise<ProjectQuotationDetail> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/status`,
    { status },
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function cloneProjectQuotation(
  quotationId: number,
  options?: { title?: string; markPreviousSuperseded?: boolean },
): Promise<ProjectQuotationDetail> {
  const body: { title?: string; markPreviousSuperseded?: boolean } = {
    markPreviousSuperseded: options?.markPreviousSuperseded ?? true,
  };
  if (options?.title?.trim()) {
    body.title = options.title.trim();
  }
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/clone`,
    body,
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function applyQuotationBaseline(
  quotationId: number,
  payload?: ApplyQuotationBaselinePayload,
): Promise<ApplyQuotationBaselineResult> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/apply-baseline`,
    payload ?? {},
  );
  const raw = unwrap(response.data) as Record<string, unknown>;
  const quotation = normalizeQuotationDetail(raw.quotation ?? raw);
  let project: AppliedBaselineProjectSummary | undefined;
  if (raw.project && typeof raw.project === "object") {
    const p = raw.project as Record<string, unknown>;
    const rawCv = p.contractValue ?? p.contract_value;
    const cvNum =
      rawCv === null || rawCv === undefined || rawCv === ""
        ? null
        : Number(rawCv);
    project = {
      id: Number(p.id ?? 0) || 0,
      budget: Number(p.budget ?? 0) || 0,
      contractValue:
        cvNum !== null && Number.isFinite(cvNum) && cvNum >= 0 ? cvNum : null,
      currency:
        typeof p.currency === "string" && p.currency.trim()
          ? p.currency.trim().toUpperCase()
          : "VND",
    };
  }
  return {
    quotation,
    project,
    allocationsCreated: Number(raw.allocationsCreated ?? 0) || 0,
    allocationsUpdated: Number(raw.allocationsUpdated ?? 0) || 0,
  };
}

export async function exportQuotationExcel(
  quotationId: number,
): Promise<ExportQuotationExcelResult> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/export-excel`,
  );
  const raw = unwrap(response.data) as Record<string, unknown>;
  const fileId = Number(raw.fileId ?? raw.file_id ?? 0);
  if (!Number.isInteger(fileId) || fileId <= 0) {
    throw new Error("Không nhận được mã tệp Excel hợp lệ từ máy chủ.");
  }
  return {
    fileId,
    fileName:
      typeof raw.fileName === "string" && raw.fileName.trim()
        ? raw.fileName.trim()
        : typeof raw.file_name === "string" && raw.file_name.trim()
          ? raw.file_name.trim()
          : `bao-gia-${quotationId}.xlsx`,
    quotationId: Number(raw.quotationId ?? raw.quotation_id ?? quotationId) || quotationId,
    exportedAt:
      typeof raw.exportedAt === "string" && raw.exportedAt.trim()
        ? raw.exportedAt.trim()
        : new Date().toISOString(),
  };
}

export interface ImportQuotationItemsPayload {
  mode: "REPLACE" | "APPEND";
  sections: UpdateQuotationPayload["sections"];
}

export async function importProjectQuotationItems(
  projectId: number,
  quotationId: number,
  payload: ImportQuotationItemsPayload,
): Promise<ProjectQuotationDetail> {
  const response = await AxiosClient.post<unknown>(
    `/api/projects/${projectId}/quotations/${quotationId}/import-items`,
    payload,
  );
  return normalizeQuotationDetail(unwrap(response.data));
}

export async function deleteProjectQuotation(
  quotationId: number,
): Promise<{ deleted: true; id: number }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/quotations/${quotationId}/delete`,
  );
  const data = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(data?.id ?? quotationId) || quotationId,
  };
}

export function getQuotationError(error: unknown, isEn = false): string {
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
        ? "You do not have permission to edit quotations or cost settings."
        : "Bạn không có quyền chỉnh sửa báo giá hoặc cấu hình chi phí dự án.";
    }
    if (status === 404) {
      return isEn
        ? "Quotation or template was not found."
        : "Không tìm thấy báo giá hoặc mẫu dự toán yêu cầu.";
    }
    if (status === 409) {
      return isEn
        ? "This quotation state conflicts with the requested action."
        : "Trạng thái báo giá hiện tại không cho phép thực hiện thao tác này.";
    }
    return isEn
      ? "Unable to connect to the quotation API. Please try again."
      : "Không thể kết nối API báo giá & dự toán. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process quotation data."
      : "Không thể xử lý dữ liệu báo giá.";
}
