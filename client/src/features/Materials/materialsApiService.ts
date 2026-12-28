import { isAxiosError } from "axios";
import { AxiosClient } from "@/shared/axios.client";
import { parseFinancialApiError } from "../Project/financialApprovalsService";
import {
  normalizeMaterialCatalogItem,
  normalizeMaterialTransaction,
  normalizeProjectMaterialRow,
  normalizeProjectMaterialsSummary,
  normalizeSupplierItem,
  type MaterialCatalogItem,
  type MaterialTransactionData,
  type MaterialTxStatus,
  type MaterialTxType,
  type ProjectMaterialRow,
  type ProjectMaterialsSummary,
  type SupplierItem,
} from "./materialsHelpers";

export * from "./materialsHelpers";

const basePath = "/api/materials";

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
        : "Yêu cầu dữ liệu vật tư không thành công.",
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

// ==================== MATERIAL CATALOG ====================

export interface GetMaterialCatalogParams {
  search?: string;
  category?: string;
  activeOnly?: boolean;
}

export interface UpsertMaterialCatalogData {
  code?: string;
  name: string;
  category?: string;
  unit: string;
  referencePrice?: number;
  defaultMinStock?: number;
  specs?: string | null;
  isActive?: boolean;
}

function stripBlankCode<T extends { code?: string }>(data: T): T {
  const clean = { ...data };
  if (typeof clean.code === "string") {
    const trimmed = clean.code.trim();
    if (trimmed) {
      clean.code = trimmed;
    } else {
      delete clean.code;
    }
  }
  return clean;
}

export async function getMaterialCatalog(
  params?: GetMaterialCatalogParams,
  signal?: AbortSignal,
): Promise<MaterialCatalogItem[]> {
  const cleanParams: Record<string, unknown> = {};
  if (params?.search?.trim()) cleanParams.search = params.search.trim();
  if (params?.category?.trim()) cleanParams.category = params.category.trim();
  if (params?.activeOnly !== undefined) {
    cleanParams.activeOnly = params.activeOnly;
  }

  const response = await AxiosClient.get<unknown>(`${basePath}/catalog`, {
    params: cleanParams,
    signal,
  });
  return extractList(response.data).map(normalizeMaterialCatalogItem);
}

export async function createMaterialCatalogItem(
  data: UpsertMaterialCatalogData,
): Promise<MaterialCatalogItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/catalog/create`,
    stripBlankCode(data),
  );
  return normalizeMaterialCatalogItem(unwrap(response.data));
}

export async function updateMaterialCatalogItem(
  id: number,
  data: Partial<UpsertMaterialCatalogData>,
): Promise<MaterialCatalogItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/catalog/${id}/update`,
    stripBlankCode(data),
  );
  return normalizeMaterialCatalogItem(unwrap(response.data));
}

export async function deleteMaterialCatalogItem(
  id: number,
): Promise<{ deleted: true; id: number; deactivated?: boolean }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/catalog/${id}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? id) || id,
    deactivated: Boolean(raw?.deactivated),
  };
}

// ==================== SUPPLIERS ====================

export interface GetSuppliersParams {
  search?: string;
  activeOnly?: boolean;
}

export interface UpsertSupplierData {
  code?: string;
  name: string;
  taxCode?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  contactName?: string | null;
  note?: string | null;
  isActive?: boolean;
}

export async function getSuppliers(
  params?: GetSuppliersParams,
  signal?: AbortSignal,
): Promise<SupplierItem[]> {
  const cleanParams: Record<string, unknown> = {};
  if (params?.search?.trim()) cleanParams.search = params.search.trim();
  if (params?.activeOnly !== undefined) {
    cleanParams.activeOnly = params.activeOnly;
  }

  const response = await AxiosClient.get<unknown>(`${basePath}/suppliers`, {
    params: cleanParams,
    signal,
  });
  return extractList(response.data).map(normalizeSupplierItem);
}

export async function createSupplier(
  data: UpsertSupplierData,
): Promise<SupplierItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/suppliers/create`,
    stripBlankCode(data),
  );
  return normalizeSupplierItem(unwrap(response.data));
}

export async function updateSupplier(
  id: number,
  data: Partial<UpsertSupplierData>,
): Promise<SupplierItem> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/suppliers/${id}/update`,
    stripBlankCode(data),
  );
  return normalizeSupplierItem(unwrap(response.data));
}

export async function deleteSupplier(
  id: number,
): Promise<{ deleted: true; id: number; deactivated?: boolean }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/suppliers/${id}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? id) || id,
    deactivated: Boolean(raw?.deactivated),
  };
}

// ==================== PROJECT MATERIALS SUMMARY & PLANS ====================

export interface UpsertProjectMaterialPlanData {
  materialId: number;
  plannedQty: number;
  plannedUnitPrice?: number;
  minStockThreshold?: number;
  milestoneId?: number | null;
  allocationId?: number | null;
  zone?: string | null;
  cocqVerified?: boolean;
  etaDate?: string | null;
}

export async function getProjectMaterialsSummary(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectMaterialsSummary> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/summary`,
    { signal },
  );
  return normalizeProjectMaterialsSummary(unwrap(response.data), projectId);
}

export async function upsertProjectMaterialPlan(
  projectId: number,
  data: UpsertProjectMaterialPlanData,
): Promise<ProjectMaterialRow> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/plans/upsert`,
    data,
  );
  return normalizeProjectMaterialRow(unwrap(response.data));
}

export async function deleteProjectMaterialPlan(
  projectId: number,
  planId: number,
): Promise<{ deleted: true; id: number }> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/plans/${planId}/delete`,
  );
  const raw = unwrap(response.data) as Record<string, unknown> | undefined;
  return {
    deleted: true,
    id: Number(raw?.id ?? planId) || planId,
  };
}

// ==================== MATERIAL TRANSACTIONS ====================

export interface GetMaterialTransactionsParams {
  type?: MaterialTxType;
  status?: MaterialTxStatus;
  milestoneId?: number;
  page?: number;
  pageSize?: number;
}

export interface ListMaterialTransactionsResponse {
  items: MaterialTransactionData[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateMaterialTransactionData {
  type: MaterialTxType;
  transactionDate: string;
  supplierId?: number | null;
  milestoneId?: number | null;
  allocationId?: number | null;
  vatPct?: number;
  freightCost?: number;
  invoiceFileId?: number | null;
  note?: string | null;
  postImmediately?: boolean;
  items: Array<{
    materialId: number;
    quantity: number;
    unitCost?: number;
    note?: string | null;
  }>;
}

export async function getProjectMaterialTransactions(
  projectId: number,
  params?: GetMaterialTransactionsParams,
  signal?: AbortSignal,
): Promise<ListMaterialTransactionsResponse> {
  const cleanParams: Record<string, unknown> = {
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? 50,
  };
  if (params?.type) cleanParams.type = params.type;
  if (params?.status) cleanParams.status = params.status;
  if (params?.milestoneId) cleanParams.milestoneId = params.milestoneId;

  const response = await AxiosClient.get<unknown>(
    `${basePath}/projects/${projectId}/transactions`,
    { params: cleanParams, signal },
  );
  const unwrapped = unwrap(response.data);
  if (Array.isArray(unwrapped)) {
    const items = unwrapped.map(normalizeMaterialTransaction);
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
      : [];
  const items = rawItems.map(normalizeMaterialTransaction);

  return {
    items,
    total: Number(record.total ?? items.length) || items.length,
    page: Number(record.page ?? cleanParams.page ?? 1) || 1,
    pageSize: Number(record.pageSize ?? cleanParams.pageSize ?? 50) || 50,
  };
}

export async function createProjectMaterialTransaction(
  projectId: number,
  data: CreateMaterialTransactionData,
): Promise<MaterialTransactionData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/projects/${projectId}/transactions/create`,
    data,
  );
  return normalizeMaterialTransaction(unwrap(response.data));
}

export async function postMaterialTransaction(
  txId: number,
): Promise<MaterialTransactionData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/transactions/${txId}/post`,
  );
  return normalizeMaterialTransaction(unwrap(response.data));
}

export async function cancelMaterialTransaction(
  txId: number,
): Promise<MaterialTransactionData> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/transactions/${txId}/cancel`,
  );
  return normalizeMaterialTransaction(unwrap(response.data));
}

export function getMaterialsError(error: unknown, isEn = false): string {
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
        ? "You do not have permission to perform this materials action."
        : "Bạn không có quyền thực hiện thao tác vật tư này.";
    }
    if (status === 404) {
      return isEn
        ? "Material, plan, or transaction was not found."
        : "Không tìm thấy vật tư, định mức hoặc phiếu yêu cầu.";
    }
    if (status === 409 || status === 400) {
      return isEn
        ? "Invalid stock quantity or transaction state."
        : "Số lượng tồn kho hoặc trạng thái phiếu không hợp lệ.";
    }
    return isEn
      ? "Unable to connect to the materials API. Please try again."
      : "Không thể kết nối API vật tư. Vui lòng thử lại.";
  }
  return error instanceof Error
    ? error.message
    : isEn
      ? "Unable to process materials data."
      : "Không thể xử lý dữ liệu vật tư.";
}
