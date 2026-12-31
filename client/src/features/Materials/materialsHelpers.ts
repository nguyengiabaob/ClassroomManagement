import type { ExpenseSourceType } from "../Project/projectOverviewHelpers";
import type { MaterialCostPolicy } from "../Project/projectQuotationHelpers";

export type { ExpenseSourceType, MaterialCostPolicy };

export type MaterialTxType =
  | "PURCHASE_IMPORT"
  | "SITE_ISSUE"
  | "SITE_RETURN"
  | "ADJUSTMENT";

export type MaterialTxStatus = "DRAFT" | "APPROVED" | "POSTED" | "CANCELLED";

export type MaterialLocationType = "CENTRAL_WAREHOUSE" | "PROJECT_SITE";

export const MATERIAL_TX_TYPES: MaterialTxType[] = [
  "PURCHASE_IMPORT",
  "SITE_ISSUE",
  "SITE_RETURN",
  "ADJUSTMENT",
];

export const MATERIAL_TX_STATUSES: MaterialTxStatus[] = [
  "DRAFT",
  "APPROVED",
  "POSTED",
  "CANCELLED",
];

export const DEFAULT_MATERIAL_CATEGORIES = [
  "Cốt thép & Kết cấu",
  "Bê tông & Vữa",
  "Hệ thống M&E",
  "Hoàn thiện",
  "An toàn & Thiết bị",
  "Vật tư phụ & Khác",
];

export interface MaterialCatalogItem {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  referencePrice: number;
  defaultMinStock: number;
  specs?: string | null;
  isActive: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SupplierItem {
  id: number;
  code: string;
  name: string;
  taxCode?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  contactName?: string | null;
  note?: string | null;
  isActive: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MaterialLocationInfo {
  id: number;
  code: string;
  name: string;
  type: MaterialLocationType;
}

export interface ProjectMaterialRow {
  planId: number | null;
  projectId: number;
  materialId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  milestoneId: number | null;
  milestoneCode: string | null;
  milestoneTitle: string | null;
  allocationId: number | null;
  allocationName: string | null;
  plannedQty: number;
  plannedUnitPrice: number;
  plannedValue: number;
  purchasedQty: number;
  issuedQty: number;
  returnedQty: number;
  netConsumedQty: number;
  qtyOnHand: number;
  avgUnitCost: number;
  stockValue: number;
  consumedValue: number;
  minStockThreshold: number;
  isLowStock: boolean;
  isOverPlan: boolean;
  overPlanPct: number;
  zone: string | null;
  cocqVerified: boolean;
  etaDate: string | null;
  updatedAt: string | null;
}

export interface ProjectMaterialsCategoryBreakdown {
  category: string;
  plannedValue: number;
  stockValue: number;
  consumedValue: number;
  itemCount: number;
}

export interface ProjectMaterialsKpis {
  totalCatalogItems: number;
  plannedTotalValue: number;
  stockOnHandValue: number;
  purchasedTotalValue: number;
  consumedTotalValue: number;
  lowStockCount: number;
  overPlanCount: number;
}

export interface ProjectMaterialsSummary {
  projectId: number;
  materialCostPolicy: MaterialCostPolicy;
  location: MaterialLocationInfo;
  kpis: ProjectMaterialsKpis;
  items: ProjectMaterialRow[];
  categoryBreakdown: ProjectMaterialsCategoryBreakdown[];
}

export interface MaterialTransactionItemData {
  id?: number;
  materialId: number;
  materialCode?: string | null;
  materialName?: string | null;
  unit?: string | null;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  note?: string | null;
}

export interface MaterialTransactionData {
  id: number;
  code: string;
  projectId: number;
  type: MaterialTxType;
  status: MaterialTxStatus;
  transactionDate: string;
  supplierId: number | null;
  supplierName: string | null;
  milestoneId: number | null;
  milestoneCode: string | null;
  milestoneTitle: string | null;
  allocationId: number | null;
  allocationName: string | null;
  subtotalAmount: number;
  vatPct: number;
  vatAmount: number;
  freightCost: number;
  netAmount: number;
  totalAmount: number;
  needsDirectorApproval?: boolean;
  invoiceFileId: number | null;
  note: string | null;
  postedAt: string | null;
  cancelledAt: string | null;
  createdBy: number | null;
  createdAt: string | null;
  items: MaterialTransactionItemData[];
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = toNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

function toNullablePositiveInt(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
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

export function normalizeMaterialTxType(value: unknown): MaterialTxType {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "SITE_ISSUE":
      return "SITE_ISSUE";
    case "SITE_RETURN":
      return "SITE_RETURN";
    case "ADJUSTMENT":
      return "ADJUSTMENT";
    case "PURCHASE_IMPORT":
    default:
      return "PURCHASE_IMPORT";
  }
}

export function normalizeMaterialTxStatus(value: unknown): MaterialTxStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "APPROVED":
      return "APPROVED";
    case "POSTED":
      return "POSTED";
    case "CANCELLED":
      return "CANCELLED";
    case "DRAFT":
    default:
      return "DRAFT";
  }
}

export function normalizeMaterialCatalogItem(
  value: unknown,
): MaterialCatalogItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu danh mục vật tư không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  return {
    id,
    code: toOptionalString(raw.code) ?? `VT-${id || 1}`,
    name: toOptionalString(raw.name) ?? "Vật tư chưa đặt tên",
    category: toOptionalString(raw.category) ?? "Vật tư phụ & Khác",
    unit: toOptionalString(raw.unit) ?? "cái",
    referencePrice: toNonNegativeNumber(
      raw.referencePrice ??
        raw.reference_price ??
        raw.defaultUnitPrice ??
        raw.default_unit_price,
      0,
    ),
    defaultMinStock: toNonNegativeNumber(
      raw.defaultMinStock ?? raw.default_min_stock,
      0,
    ),
    specs: toOptionalString(raw.specs ?? raw.specification),
    isActive:
      typeof raw.isActive === "boolean"
        ? raw.isActive
        : typeof raw.is_active === "boolean"
          ? raw.is_active
          : true,
    createdAt: toOptionalString(raw.createdAt ?? raw.created_at),
    updatedAt: toOptionalString(raw.updatedAt ?? raw.updated_at),
  };
}

export interface MaterialCatalogOutboundPayload {
  code?: string;
  name: string;
  category?: string;
  unit: string;
  referencePrice?: number;
  defaultMinStock?: number;
  specs?: string | null;
  isActive?: boolean;
}

export function buildMaterialCatalogPayload(input: {
  code?: string | null;
  name: string;
  category?: string | null;
  unit: string;
  referencePrice?: number;
  defaultMinStock?: number;
  specs?: string | null;
  isActive?: boolean;
}): MaterialCatalogOutboundPayload {
  const cleanCode = input.code?.trim();
  return {
    ...(cleanCode ? { code: cleanCode } : {}),
    name: input.name.trim(),
    ...(input.category?.trim() ? { category: input.category.trim() } : {}),
    unit: input.unit.trim(),
    referencePrice: toNonNegativeNumber(input.referencePrice, 0),
    defaultMinStock: toNonNegativeNumber(input.defaultMinStock, 0),
    specs: toOptionalString(input.specs),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };
}

export interface SupplierOutboundPayload {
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

export function buildSupplierPayload(input: {
  code?: string | null;
  name: string;
  taxCode?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  contactName?: string | null;
  note?: string | null;
  isActive?: boolean;
}): SupplierOutboundPayload {
  const cleanCode = input.code?.trim();
  return {
    ...(cleanCode ? { code: cleanCode } : {}),
    name: input.name.trim(),
    ...(input.taxCode !== undefined ? { taxCode: toOptionalString(input.taxCode) } : {}),
    phone: toOptionalString(input.phone),
    email: toOptionalString(input.email),
    address: toOptionalString(input.address),
    contactName: toOptionalString(input.contactName),
    ...(input.note !== undefined ? { note: toOptionalString(input.note) } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };
}

export function normalizeSupplierItem(value: unknown): SupplierItem {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu nhà cung cấp không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  return {
    id,
    code: toOptionalString(raw.code) ?? `NCC-${id || 1}`,
    name: toOptionalString(raw.name) ?? "Nhà cung cấp",
    taxCode: toOptionalString(raw.taxCode ?? raw.tax_code),
    phone: toOptionalString(raw.phone),
    email: toOptionalString(raw.email),
    address: toOptionalString(raw.address),
    contactName: toOptionalString(raw.contactName ?? raw.contact_name),
    note: toOptionalString(raw.note),
    isActive:
      typeof raw.isActive === "boolean"
        ? raw.isActive
        : typeof raw.is_active === "boolean"
          ? raw.is_active
          : true,
    createdAt: toOptionalString(raw.createdAt ?? raw.created_at),
    updatedAt: toOptionalString(raw.updatedAt ?? raw.updated_at),
  };
}

export function computeMaterialControlFlags(input: {
  plannedQty: number;
  netConsumedQty: number;
  qtyOnHand: number;
  minStockThreshold: number;
}): {
  isLowStock: boolean;
  isOverPlan: boolean;
  overPlanPct: number;
  consumedPctOfPlan: number;
} {
  const plannedQty = toNonNegativeNumber(input.plannedQty, 0);
  const netConsumedQty = toNumber(input.netConsumedQty, 0);
  const qtyOnHand = toNumber(input.qtyOnHand, 0);
  const minStockThreshold = toNonNegativeNumber(input.minStockThreshold, 0);

  const isLowStock = minStockThreshold > 0 && qtyOnHand <= minStockThreshold;
  const isOverPlan = plannedQty > 0 && netConsumedQty > plannedQty;
  const consumedPctOfPlan =
    plannedQty > 0
      ? Math.round((Math.max(0, netConsumedQty) / plannedQty) * 1000) / 10
      : 0;
  // Mirrors backend overPlanPct = total % of plan (e.g. 120 means 120% of plan = +20% over)
  const overPlanPct = isOverPlan ? consumedPctOfPlan : 0;

  return { isLowStock, isOverPlan, overPlanPct, consumedPctOfPlan };
}

/**
 * Converts backend overPlanPct (total % of plan, e.g. 120 = 120% of plan)
 * into the excess percentage over plan (e.g. 20 -> "+20%").
 */
export function getOverPlanExcessPct(input: {
  isOverPlan: boolean;
  overPlanPct: number;
  plannedQty?: number;
  netConsumedQty?: number;
}): number {
  if (!input.isOverPlan) return 0;
  const rawPct = toNonNegativeNumber(input.overPlanPct, 0);
  if (rawPct > 100) {
    return Math.round((rawPct - 100) * 10) / 10;
  }
  if (
    input.plannedQty !== undefined &&
    input.plannedQty > 0 &&
    input.netConsumedQty !== undefined &&
    input.netConsumedQty > input.plannedQty
  ) {
    return (
      Math.round(
        ((input.netConsumedQty - input.plannedQty) / input.plannedQty) * 1000,
      ) / 10
    );
  }
  return rawPct;
}

export function normalizeProjectMaterialRow(
  value: unknown,
): ProjectMaterialRow {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu vật tư công trình không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const plannedQty = toNonNegativeNumber(raw.plannedQty ?? raw.planned_qty, 0);
  const plannedUnitPrice = toNonNegativeNumber(
    raw.plannedUnitPrice ?? raw.planned_unit_price,
    0,
  );
  const plannedValue = toNonNegativeNumber(
    raw.plannedValue ?? raw.planned_value,
    Math.round(plannedQty * plannedUnitPrice),
  );
  const purchasedQty = toNonNegativeNumber(
    raw.purchasedQty ?? raw.purchased_qty,
    0,
  );
  const issuedQty = toNonNegativeNumber(raw.issuedQty ?? raw.issued_qty, 0);
  const returnedQty = toNonNegativeNumber(
    raw.returnedQty ?? raw.returned_qty,
    0,
  );
  const netConsumedQty = toNumber(
    raw.netConsumedQty ?? raw.net_consumed_qty,
    issuedQty - returnedQty,
  );
  const qtyOnHand = toNumber(raw.qtyOnHand ?? raw.qty_on_hand, 0);
  const avgUnitCost = toNonNegativeNumber(
    raw.avgUnitCost ?? raw.avg_unit_cost,
    0,
  );
  const stockValue = toNonNegativeNumber(
    raw.stockValue ?? raw.stock_value,
    Math.round(Math.max(0, qtyOnHand) * avgUnitCost),
  );
  const consumedValue = toNumber(
    raw.consumedValue ?? raw.consumed_value,
    Math.round(netConsumedQty * avgUnitCost),
  );
  const minStockThreshold = toNonNegativeNumber(
    raw.minStockThreshold ?? raw.min_stock_threshold,
    0,
  );

  const flags = computeMaterialControlFlags({
    plannedQty,
    netConsumedQty,
    qtyOnHand,
    minStockThreshold,
  });

  const materialId = Math.max(
    0,
    Math.trunc(toNumber(raw.materialId ?? raw.material_id, 0)),
  );

  return {
    planId: toNullablePositiveInt(raw.planId ?? raw.plan_id),
    projectId: Math.max(
      0,
      Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
    ),
    materialId,
    code: toOptionalString(raw.code) ?? `VT-${materialId || 1}`,
    name: toOptionalString(raw.name) ?? "Vật tư công trình",
    category: toOptionalString(raw.category) ?? "Vật tư phụ & Khác",
    unit: toOptionalString(raw.unit) ?? "cái",
    milestoneId: toNullablePositiveInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptionalString(raw.milestoneCode ?? raw.milestone_code),
    milestoneTitle: toOptionalString(raw.milestoneTitle ?? raw.milestone_title),
    allocationId: toNullablePositiveInt(raw.allocationId ?? raw.allocation_id),
    allocationName: toOptionalString(raw.allocationName ?? raw.allocation_name),
    plannedQty,
    plannedUnitPrice,
    plannedValue,
    purchasedQty,
    issuedQty,
    returnedQty,
    netConsumedQty,
    qtyOnHand,
    avgUnitCost,
    stockValue,
    consumedValue,
    minStockThreshold,
    isLowStock:
      typeof raw.isLowStock === "boolean"
        ? raw.isLowStock
        : typeof raw.is_low_stock === "boolean"
          ? raw.is_low_stock
          : flags.isLowStock,
    isOverPlan:
      typeof raw.isOverPlan === "boolean"
        ? raw.isOverPlan
        : typeof raw.is_over_plan === "boolean"
          ? raw.is_over_plan
          : flags.isOverPlan,
    overPlanPct: toNonNegativeNumber(
      raw.overPlanPct ?? raw.over_plan_pct,
      flags.overPlanPct,
    ),
    zone: toOptionalString(raw.zone),
    cocqVerified: Boolean(raw.cocqVerified ?? raw.cocq_verified ?? false),
    etaDate: toNullableIsoDate(raw.etaDate ?? raw.eta_date),
    updatedAt: toOptionalString(raw.updatedAt ?? raw.updated_at),
  };
}

export function normalizeProjectMaterialsSummary(
  value: unknown,
  fallbackProjectId = 0,
): ProjectMaterialsSummary {
  if (!value || typeof value !== "object") {
    return {
      projectId: fallbackProjectId,
      materialCostPolicy: "ON_PURCHASE_DIRECT",
      location: {
        id: 0,
        code: `SITE-${fallbackProjectId}`,
        name: "Kho công trường",
        type: "PROJECT_SITE",
      },
      kpis: {
        totalCatalogItems: 0,
        plannedTotalValue: 0,
        stockOnHandValue: 0,
        purchasedTotalValue: 0,
        consumedTotalValue: 0,
        lowStockCount: 0,
        overPlanCount: 0,
      },
      items: [],
      categoryBreakdown: [],
    };
  }

  const raw = value as Record<string, unknown>;
  const projectId = Math.max(
    0,
    Math.trunc(toNumber(raw.projectId ?? raw.project_id, fallbackProjectId)),
  );
  const policyRaw = String(
    raw.materialCostPolicy ?? raw.material_cost_policy ?? "",
  )
    .trim()
    .toUpperCase();
  const materialCostPolicy: MaterialCostPolicy =
    policyRaw === "ON_SITE_ISSUE" ? "ON_SITE_ISSUE" : "ON_PURCHASE_DIRECT";

  const rawLoc =
    raw.location && typeof raw.location === "object"
      ? (raw.location as Record<string, unknown>)
      : {};
  const locTypeRaw = String(rawLoc.type ?? "").trim().toUpperCase();
  const location: MaterialLocationInfo = {
    id: Math.max(0, Math.trunc(toNumber(rawLoc.id, 0))),
    code: toOptionalString(rawLoc.code) ?? `SITE-${projectId}`,
    name: toOptionalString(rawLoc.name) ?? "Kho công trường",
    type:
      locTypeRaw === "CENTRAL_WAREHOUSE" ? "CENTRAL_WAREHOUSE" : "PROJECT_SITE",
  };

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems.map(normalizeProjectMaterialRow);

  const rawKpis =
    raw.kpis && typeof raw.kpis === "object"
      ? (raw.kpis as Record<string, unknown>)
      : {};
  const kpis: ProjectMaterialsKpis = {
    totalCatalogItems: Math.max(
      0,
      Math.trunc(
        toNumber(rawKpis.totalCatalogItems ?? rawKpis.total_catalog_items, items.length),
      ),
    ),
    plannedTotalValue: toNonNegativeNumber(
      rawKpis.plannedTotalValue ?? rawKpis.planned_total_value,
      items.reduce((s, i) => s + i.plannedValue, 0),
    ),
    stockOnHandValue: toNonNegativeNumber(
      rawKpis.stockOnHandValue ?? rawKpis.stock_on_hand_value,
      items.reduce((s, i) => s + i.stockValue, 0),
    ),
    purchasedTotalValue: toNonNegativeNumber(
      rawKpis.purchasedTotalValue ?? rawKpis.purchased_total_value,
      0,
    ),
    consumedTotalValue: toNumber(
      rawKpis.consumedTotalValue ?? rawKpis.consumed_total_value,
      items.reduce((s, i) => s + i.consumedValue, 0),
    ),
    lowStockCount: Math.max(
      0,
      Math.trunc(
        toNumber(
          rawKpis.lowStockCount ?? rawKpis.low_stock_count,
          items.filter((i) => i.isLowStock).length,
        ),
      ),
    ),
    overPlanCount: Math.max(
      0,
      Math.trunc(
        toNumber(
          rawKpis.overPlanCount ?? rawKpis.over_plan_count,
          items.filter((i) => i.isOverPlan).length,
        ),
      ),
    ),
  };

  const rawCats = Array.isArray(raw.categoryBreakdown ?? raw.category_breakdown)
    ? ((raw.categoryBreakdown ?? raw.category_breakdown) as unknown[])
    : [];
  const categoryBreakdown: ProjectMaterialsCategoryBreakdown[] = rawCats
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((entry) => ({
      category: toOptionalString(entry.category) ?? "Khác",
      plannedValue: toNonNegativeNumber(
        entry.plannedValue ?? entry.planned_value,
        0,
      ),
      stockValue: toNonNegativeNumber(entry.stockValue ?? entry.stock_value, 0),
      consumedValue: toNumber(entry.consumedValue ?? entry.consumed_value, 0),
      itemCount: Math.max(
        0,
        Math.trunc(toNumber(entry.itemCount ?? entry.item_count, 0)),
      ),
    }));

  return {
    projectId,
    materialCostPolicy,
    location,
    kpis,
    items,
    categoryBreakdown,
  };
}

export function normalizeMaterialTransactionItem(
  value: unknown,
): MaterialTransactionItemData {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu chi tiết phiếu vật tư không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const matObj =
    raw.material && typeof raw.material === "object"
      ? (raw.material as Record<string, unknown>)
      : null;
  const quantity = toNumber(raw.quantity, 0);
  const unitCost = toNonNegativeNumber(raw.unitCost ?? raw.unit_cost, 0);
  const lineTotal = toNumber(
    raw.lineTotal ?? raw.line_total,
    Math.round(quantity * unitCost),
  );

  return {
    id: toNullablePositiveInt(raw.id) ?? undefined,
    materialId: Math.max(
      0,
      Math.trunc(toNumber(raw.materialId ?? raw.material_id ?? matObj?.id, 0)),
    ),
    materialCode: toOptionalString(
      raw.materialCode ?? raw.material_code ?? matObj?.code,
    ),
    materialName: toOptionalString(
      raw.materialName ?? raw.material_name ?? matObj?.name,
    ),
    unit: toOptionalString(raw.unit ?? matObj?.unit),
    quantity,
    unitCost,
    lineTotal,
    note: toOptionalString(raw.note),
  };
}

export function normalizeMaterialTransaction(
  value: unknown,
): MaterialTransactionData {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu phiếu vật tư không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const supplierObj =
    raw.supplier && typeof raw.supplier === "object"
      ? (raw.supplier as Record<string, unknown>)
      : null;
  const milestoneObj =
    raw.milestone && typeof raw.milestone === "object"
      ? (raw.milestone as Record<string, unknown>)
      : null;
  const allocObj =
    raw.allocation && typeof raw.allocation === "object"
      ? (raw.allocation as Record<string, unknown>)
      : null;

  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems.map(normalizeMaterialTransactionItem);
  const subtotalAmount = toNumber(
    raw.subtotalAmount ?? raw.subtotal_amount,
    items.reduce((sum, item) => sum + item.lineTotal, 0),
  );
  const vatPct = toNonNegativeNumber(raw.vatPct ?? raw.vat_pct, 0);
  const vatAmount = toNumber(
    raw.vatAmount ?? raw.vat_amount,
    Math.round(subtotalAmount * (vatPct / 100)),
  );
  const freightCost = toNonNegativeNumber(
    raw.freightCost ?? raw.freight_cost,
    0,
  );
  const netAmount = toNumber(
    raw.netAmount ?? raw.net_amount,
    subtotalAmount + freightCost,
  );
  const totalAmount = toNumber(
    raw.totalAmount ?? raw.total_amount,
    subtotalAmount + vatAmount + freightCost,
  );
  const needsDirectorApproval = Boolean(
    raw.needsDirectorApproval ?? raw.needs_director_approval ?? false,
  );

  return {
    id,
    code: toOptionalString(raw.code) ?? `MTX-${id || 1}`,
    projectId: Math.max(
      0,
      Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
    ),
    type: normalizeMaterialTxType(raw.type),
    status: normalizeMaterialTxStatus(raw.status),
    transactionDate:
      toNullableIsoDate(raw.transactionDate ?? raw.transaction_date) ??
      new Date().toISOString().slice(0, 10),
    supplierId: toNullablePositiveInt(raw.supplierId ?? raw.supplier_id),
    supplierName: toOptionalString(
      raw.supplierName ?? raw.supplier_name ?? supplierObj?.name,
    ),
    milestoneId: toNullablePositiveInt(raw.milestoneId ?? raw.milestone_id),
    milestoneCode: toOptionalString(
      raw.milestoneCode ?? raw.milestone_code ?? milestoneObj?.code,
    ),
    milestoneTitle: toOptionalString(
      raw.milestoneTitle ?? raw.milestone_title ?? milestoneObj?.title,
    ),
    allocationId: toNullablePositiveInt(raw.allocationId ?? raw.allocation_id),
    allocationName: toOptionalString(
      raw.allocationName ?? raw.allocation_name ?? allocObj?.name,
    ),
    subtotalAmount,
    vatPct,
    vatAmount,
    freightCost,
    netAmount,
    totalAmount,
    needsDirectorApproval,
    invoiceFileId: toNullablePositiveInt(
      raw.invoiceFileId ?? raw.invoice_file_id,
    ),
    note: toOptionalString(raw.note),
    postedAt: toOptionalString(raw.postedAt ?? raw.posted_at),
    cancelledAt: toOptionalString(raw.cancelledAt ?? raw.cancelled_at),
    createdBy: toNullablePositiveInt(raw.createdBy ?? raw.created_by),
    createdAt: toOptionalString(raw.createdAt ?? raw.created_at),
    items,
  };
}

export interface TransactionPreviewLineInput {
  quantity: number;
  unitCost: number;
}

export interface TransactionPreviewResult {
  subtotalAmount: number;
  vatAmount: number;
  freightCost: number;
  netAmount: number;
  totalAmount: number;
  lines: Array<{
    lineTotal: number;
    allocatedVat: number;
    allocatedFreight: number;
    landedUnitCost: number;
    netLandedUnitCost: number;
  }>;
}

/**
 * Computes transaction subtotal, VAT, freight, grand total, and per-line landed unit cost preview.
 * Mirrors backend computePurchaseLandedCosts (subtotal + vat + freight): VAT and freight are
 * allocated proportionally by line value (or by quantity if subtotal is 0).
 */
export function computeTransactionPreview(input: {
  items: TransactionPreviewLineInput[];
  vatPct?: number;
  freightCost?: number;
}): TransactionPreviewResult {
  const vatPct = toNonNegativeNumber(input.vatPct, 0);
  const freightCost = toNonNegativeNumber(input.freightCost, 0);

  const lineTotals = input.items.map((item) => {
    const qty = toNumber(item.quantity, 0);
    const cost = toNonNegativeNumber(item.unitCost, 0);
    return Math.round(qty * cost);
  });

  const subtotalAmount = lineTotals.reduce((sum, val) => sum + val, 0);
  const vatAmount = Math.round(subtotalAmount * (vatPct / 100));
  const netAmount = subtotalAmount + freightCost;
  const totalAmount = subtotalAmount + vatAmount + freightCost;

  const absSubtotal = lineTotals.reduce((sum, val) => sum + Math.abs(val), 0);
  const absTotalQty = input.items.reduce(
    (sum, item) => sum + Math.abs(toNumber(item.quantity, 0)),
    0,
  );

  const lines = input.items.map((item, idx) => {
    const qty = toNumber(item.quantity, 0);
    const unitCost = toNonNegativeNumber(item.unitCost, 0);
    const lineTotal = lineTotals[idx];

    let allocatedVat = 0;
    if (vatAmount > 0 && absSubtotal > 0) {
      allocatedVat = Math.round((Math.abs(lineTotal) / absSubtotal) * vatAmount);
    }

    let allocatedFreight = 0;
    if (freightCost > 0) {
      if (absSubtotal > 0) {
        allocatedFreight = Math.round(
          (Math.abs(lineTotal) / absSubtotal) * freightCost,
        );
      } else if (absTotalQty > 0) {
        allocatedFreight = Math.round(
          (Math.abs(qty) / absTotalQty) * freightCost,
        );
      }
    }

    const absQty = Math.abs(qty);
    const landedLineTotal = Math.abs(lineTotal) + allocatedVat + allocatedFreight;
    const landedUnitCost =
      absQty > 0
        ? Math.round((landedLineTotal / absQty) * 100) / 100
        : unitCost;
    const netLandedLineTotal = Math.abs(lineTotal) + allocatedFreight;
    const netLandedUnitCost =
      absQty > 0
        ? Math.round((netLandedLineTotal / absQty) * 100) / 100
        : unitCost;

    return {
      lineTotal,
      allocatedVat,
      allocatedFreight,
      landedUnitCost,
      netLandedUnitCost,
    };
  });

  return {
    subtotalAmount,
    vatAmount,
    freightCost,
    netAmount,
    totalAmount,
    lines,
  };
}

export function getMaterialTxTypeMeta(
  type: MaterialTxType,
  isEn = false,
): {
  label: string;
  shortLabel: string;
  tone: "import" | "issue" | "return" | "adjust";
} {
  switch (type) {
    case "SITE_ISSUE":
      return {
        label: isEn ? "Site Issue" : "Xuất thi công",
        shortLabel: isEn ? "Issue" : "Xuất",
        tone: "issue",
      };
    case "SITE_RETURN":
      return {
        label: isEn ? "Site Return" : "Hoàn kho",
        shortLabel: isEn ? "Return" : "Hoàn",
        tone: "return",
      };
    case "ADJUSTMENT":
      return {
        label: isEn ? "Stock Adjustment" : "Kiểm kê / Điều chỉnh",
        shortLabel: isEn ? "Adjust" : "Kiểm kê",
        tone: "adjust",
      };
    case "PURCHASE_IMPORT":
    default:
      return {
        label: isEn ? "Purchase Import" : "Nhập mua",
        shortLabel: isEn ? "Import" : "Nhập",
        tone: "import",
      };
  }
}

export function getMaterialTxStatusMeta(
  status: MaterialTxStatus,
  isEn = false,
): {
  label: string;
  tone: "draft" | "approved" | "posted" | "cancelled";
} {
  switch (status) {
    case "POSTED":
      return {
        label: isEn ? "Posted" : "Đã ghi sổ",
        tone: "posted",
      };
    case "APPROVED":
      return {
        label: isEn ? "Approved" : "Đã duyệt",
        tone: "approved",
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

export function getExpenseSourceMeta(
  sourceType?: ExpenseSourceType,
  isAutoGenerated?: boolean,
  amount = 0,
  isEn = false,
): {
  label: string;
  tone: "manual" | "material" | "return" | "labor" | "salary" | "subcontract";
  isReturnCredit: boolean;
} {
  const isReturnCredit = amount < 0;
  if (!isAutoGenerated && (!sourceType || sourceType === "MANUAL")) {
    return {
      label: isEn ? "Manual entry" : "Nhập thủ công",
      tone: "manual",
      isReturnCredit,
    };
  }

  switch (sourceType) {
    case "MATERIAL_PURCHASE":
      return {
        label: isReturnCredit
          ? isEn
            ? "Auto · Material Return"
            : "Tự động · Hoàn kho"
          : isEn
            ? "Materials · Purchase"
            : "Vật tư · Nhập mua",
        tone: isReturnCredit ? "return" : "material",
        isReturnCredit,
      };
    case "MATERIAL_ISSUE":
      return {
        label: isReturnCredit
          ? isEn
            ? "Auto · Material Return"
            : "Tự động · Hoàn kho"
          : isEn
            ? "Materials · Issue/Return"
            : "Vật tư · Xuất/Hoàn",
        tone: isReturnCredit ? "return" : "material",
        isReturnCredit,
      };
    case "MATERIAL_ADJUSTMENT":
      return {
        label: isEn
          ? "Materials · Adjustment"
          : "Vật tư · Kiểm kê / Điều chỉnh",
        tone: "material",
        isReturnCredit,
      };
    case "LABOR_TIMESHEET":
      return {
        label: isEn ? "Labor · Settlement" : "Nhân công · Chốt công",
        tone: "labor",
        isReturnCredit,
      };
    case "SALARY_ALLOCATION":
      return {
        label: isEn ? "Salary Allocation" : "Lương phân bổ",
        tone: "salary",
        isReturnCredit,
      };
    case "SUBCONTRACT_PAYMENT":
      return {
        label: isEn ? "Subcontract · Acceptance" : "Thầu phụ · Giao khoán",
        tone: "subcontract",
        isReturnCredit,
      };
    default:
      return {
        label: isEn ? "Manual entry" : "Nhập thủ công",
        tone: "manual",
        isReturnCredit,
      };
  }
}

export function formatMaterialQty(qty: number): string {
  if (!Number.isFinite(qty)) return "0";
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 2,
  }).format(qty);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildProjectMaterialsCsv(rows: ProjectMaterialRow[]): string {
  const headers = [
    "Mã VT",
    "Tên vật tư",
    "Nhóm",
    "ĐVT",
    "Định mức BOQ",
    "Giá trị định mức (VNĐ)",
    "Tồn kho",
    "Giá BQGQ (VNĐ)",
    "Giá trị tồn kho (VNĐ)",
    "Thực xuất ròng",
    "Giá trị tiêu thụ (VNĐ)",
    "Mốc thi công",
    "Hạng mục ngân sách",
    "Cảnh báo",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    const alerts: string[] = [];
    if (row.isLowStock) alerts.push("Sắp hết kho");
    if (row.isOverPlan) {
      const excessPct = getOverPlanExcessPct(row);
      alerts.push(
        excessPct > 0 ? `Vượt định mức +${excessPct}%` : "Vượt định mức",
      );
    }
    lines.push(
      [
        row.code,
        row.name,
        row.category,
        row.unit,
        row.plannedQty,
        Math.round(row.plannedValue),
        row.qtyOnHand,
        Math.round(row.avgUnitCost),
        Math.round(row.stockValue),
        row.netConsumedQty,
        Math.round(row.consumedValue),
        row.milestoneCode ?? "",
        row.allocationName ?? "",
        alerts.join(" | "),
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}
