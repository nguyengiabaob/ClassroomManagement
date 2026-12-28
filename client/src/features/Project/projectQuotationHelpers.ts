export type ProjectProfileCode =
  | "TOWNHOUSE_TURNKEY"
  | "CIVIL_INDUSTRIAL"
  | "ME_INTERIOR"
  | "CUSTOM";

export type QuotationPricingMode =
  | "DETAILED_BREAKDOWN"
  | "UNIT_RATE"
  | "AREA_PACKAGE";

export type MaterialCostPolicy = "ON_PURCHASE_DIRECT" | "ON_SITE_ISSUE";

export type QuotationStatus =
  | "DRAFT"
  | "SENT"
  | "APPROVED"
  | "REJECTED"
  | "SUPERSEDED";

export type QuotationBudgetBasis = "DIRECT_COST" | "SUBTOTAL_BEFORE_VAT";

export type QuotationAllocationMode = "REPLACE" | "MERGE";

export const PROJECT_PROFILE_CODES: ProjectProfileCode[] = [
  "TOWNHOUSE_TURNKEY",
  "CIVIL_INDUSTRIAL",
  "ME_INTERIOR",
  "CUSTOM",
];

export const QUOTATION_PRICING_MODES: QuotationPricingMode[] = [
  "DETAILED_BREAKDOWN",
  "UNIT_RATE",
  "AREA_PACKAGE",
];

export const MATERIAL_COST_POLICIES: MaterialCostPolicy[] = [
  "ON_PURCHASE_DIRECT",
  "ON_SITE_ISSUE",
];

export const QUOTATION_STATUSES: QuotationStatus[] = [
  "DRAFT",
  "SENT",
  "APPROVED",
  "REJECTED",
  "SUPERSEDED",
];

export interface ProjectCostConfigData {
  id?: number | null;
  projectId: number;
  profileCode: ProjectProfileCode;
  defaultPricingMode: QuotationPricingMode;
  materialCostPolicy: MaterialCostPolicy;
  enableCentralWarehouse: boolean;
  enableDailyAttendance: boolean;
  enableSubcontract: boolean;
  enableSalaryAllocation: boolean;
  defaultOverheadPct: number;
  defaultContingencyPct: number;
  defaultProfitPct: number;
  defaultVatPct: number;
  otNormalMultiplier: number;
  otWeekendMultiplier: number;
  otHolidayMultiplier: number;
  approvalRequiredAbove: number | null;
  materialPolicyLocked?: boolean;
  updatedAt?: string | null;
}

export interface ProjectQuotationOverviewSummary {
  totalCount: number;
  approvedCount: number;
  latestApprovedId: number | null;
  latestApprovedCode: string | null;
  latestApprovedGrandTotal: number | null;
  targetMargin: number | null;
  targetMarginPct: number | null;
}

export interface QuotationCategoryBreakdownItem {
  categoryCode: string;
  name: string;
  amount: number;
  pct: number;
}

export interface ProjectQuotationItemData {
  id?: number;
  clientKey?: string;
  sectionId?: number;
  sortOrder: number;
  code?: string | null;
  name: string;
  specification?: string | null;
  unit: string;
  quantity: number;
  areaFactor: number;
  materialUnitPrice: number;
  laborUnitPrice: number;
  machineUnitPrice: number;
  unitPrice: number;
  lineTotal: number;
  budgetCategoryCode?: string | null;
  materialCatalogId?: number | null;
  note?: string | null;
}

export interface ProjectQuotationSectionData {
  id?: number;
  clientKey?: string;
  quotationId?: number;
  sortOrder: number;
  code?: string | null;
  name: string;
  description?: string | null;
  pricingMode?: QuotationPricingMode | null;
  milestoneId?: number | null;
  budgetCategoryCode?: string | null;
  subtotal: number;
  items: ProjectQuotationItemData[];
}

export interface ProjectQuotationSummary {
  id: number;
  projectId: number;
  code: string;
  version: number;
  title: string;
  status: QuotationStatus;
  pricingMode: QuotationPricingMode;
  isVariationOrder: boolean;
  parentQuotationId?: number | null;
  clientName?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  validUntil?: string | null;
  directCostTotal: number;
  overheadPct: number;
  overheadAmount: number;
  contingencyPct: number;
  contingencyAmount: number;
  profitPct: number;
  profitAmount: number;
  subtotalBeforeVat: number;
  vatPct: number;
  vatAmount: number;
  grandTotal: number;
  appliedToBudgetAt?: string | null;
  appliedBudgetBasis?: QuotationBudgetBasis | null;
  exportedFileId?: number | null;
  exportedFileName?: string | null;
  exportedAt?: string | null;
  needsDirectorApproval?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ProjectQuotationDetail extends ProjectQuotationSummary {
  note?: string | null;
  sections: ProjectQuotationSectionData[];
  categoryBreakdown: QuotationCategoryBreakdownItem[];
}

export interface QuotationTemplateItemData {
  sortOrder: number;
  code?: string | null;
  name: string;
  specification?: string | null;
  unit: string;
  quantity: number;
  areaFactor: number;
  materialUnitPrice: number;
  laborUnitPrice: number;
  machineUnitPrice: number;
  unitPrice: number;
  lineTotal?: number;
  budgetCategoryCode?: string | null;
  materialCatalogId?: number | null;
  note?: string | null;
}

export interface QuotationTemplateSectionData {
  sortOrder: number;
  code?: string | null;
  name: string;
  description?: string | null;
  pricingMode?: QuotationPricingMode | null;
  budgetCategoryCode?: string | null;
  items: QuotationTemplateItemData[];
}

export interface QuotationTemplatePayloadData {
  overheadPct: number;
  contingencyPct: number;
  profitPct: number;
  vatPct: number;
  sections: QuotationTemplateSectionData[];
}

export interface QuotationTemplateData {
  id: number | null;
  code: string;
  name: string;
  description?: string | null;
  profileCode?: ProjectProfileCode | null;
  pricingMode: QuotationPricingMode;
  isSystem: boolean;
  defaultOverheadPct: number;
  defaultContingencyPct: number;
  defaultProfitPct: number;
  defaultVatPct: number;
  sections: QuotationTemplateSectionData[];
  templateData?: QuotationTemplatePayloadData;
}

export interface ProjectProfilePreset {
  code: ProjectProfileCode;
  labelVi: string;
  labelEn: string;
  summaryVi: string;
  summaryEn: string;
  defaults: Omit<ProjectCostConfigData, "id" | "projectId" | "updatedAt">;
}

export const PROJECT_PROFILE_PRESETS: ProjectProfilePreset[] = [
  {
    code: "TOWNHOUSE_TURNKEY",
    labelVi: "Nhà phố / Biệt thự trọn gói",
    labelEn: "Townhouse / Villa Turnkey",
    summaryVi: "BOQ trọn gói theo m² · Vật tư tính thẳng khi mua",
    summaryEn: "Area-package BOQ (m²) · Direct material cost on purchase",
    defaults: {
      profileCode: "TOWNHOUSE_TURNKEY",
      defaultPricingMode: "AREA_PACKAGE",
      materialCostPolicy: "ON_PURCHASE_DIRECT",
      enableCentralWarehouse: false,
      enableDailyAttendance: true,
      enableSubcontract: true,
      enableSalaryAllocation: false,
      defaultOverheadPct: 5,
      defaultContingencyPct: 3,
      defaultProfitPct: 12,
      defaultVatPct: 8,
      otNormalMultiplier: 1.5,
      otWeekendMultiplier: 2.0,
      otHolidayMultiplier: 3.0,
      approvalRequiredAbove: 50_000_000,
    },
  },
  {
    code: "CIVIL_INDUSTRIAL",
    labelVi: "Công trình dân dụng / Nhà xưởng",
    labelEn: "Civil / Industrial Plant",
    summaryVi: "BOQ bóc tách định mức · Quản lý tồn kho xuất thi công",
    summaryEn: "Detailed breakdown BOQ · Inventory cost on site issue",
    defaults: {
      profileCode: "CIVIL_INDUSTRIAL",
      defaultPricingMode: "DETAILED_BREAKDOWN",
      materialCostPolicy: "ON_SITE_ISSUE",
      enableCentralWarehouse: true,
      enableDailyAttendance: true,
      enableSubcontract: true,
      enableSalaryAllocation: true,
      defaultOverheadPct: 6.5,
      defaultContingencyPct: 5,
      defaultProfitPct: 10,
      defaultVatPct: 8,
      otNormalMultiplier: 1.5,
      otWeekendMultiplier: 2.0,
      otHolidayMultiplier: 3.0,
      approvalRequiredAbove: 100_000_000,
    },
  },
  {
    code: "ME_INTERIOR",
    labelVi: "Cơ điện M&E / Nội thất",
    labelEn: "M&E / Interior Fit-out",
    summaryVi: "BOQ đơn giá tổng hợp · Quản lý tồn kho xuất lắp đặt",
    summaryEn: "Unit-rate BOQ · Inventory cost on site issue",
    defaults: {
      profileCode: "ME_INTERIOR",
      defaultPricingMode: "UNIT_RATE",
      materialCostPolicy: "ON_SITE_ISSUE",
      enableCentralWarehouse: true,
      enableDailyAttendance: true,
      enableSubcontract: true,
      enableSalaryAllocation: false,
      defaultOverheadPct: 6,
      defaultContingencyPct: 3,
      defaultProfitPct: 12,
      defaultVatPct: 8,
      otNormalMultiplier: 1.5,
      otWeekendMultiplier: 2.0,
      otHolidayMultiplier: 3.0,
      approvalRequiredAbove: 30_000_000,
    },
  },
  {
    code: "CUSTOM",
    labelVi: "Tùy chỉnh",
    labelEn: "Custom Profile",
    summaryVi: "BOQ đơn giá linh hoạt · Tự cấu hình vật tư & nhân công",
    summaryEn: "Flexible unit-rate BOQ · Custom material & labor rules",
    defaults: {
      profileCode: "CUSTOM",
      defaultPricingMode: "UNIT_RATE",
      materialCostPolicy: "ON_PURCHASE_DIRECT",
      enableCentralWarehouse: false,
      enableDailyAttendance: true,
      enableSubcontract: true,
      enableSalaryAllocation: false,
      defaultOverheadPct: 5,
      defaultContingencyPct: 3,
      defaultProfitPct: 10,
      defaultVatPct: 8,
      otNormalMultiplier: 1.5,
      otWeekendMultiplier: 2.0,
      otHolidayMultiplier: 3.0,
      approvalRequiredAbove: null,
    },
  },
];

export interface BudgetCategoryOption {
  code: string;
  nameVi: string;
  nameEn: string;
}

export const DEFAULT_BUDGET_CATEGORIES: BudgetCategoryOption[] = [
  { code: "STRUCTURE", nameVi: "Kết cấu & Phần thô", nameEn: "Structure & Core" },
  { code: "ME_FIRE", nameVi: "Cơ điện & PCCC (M&E)", nameEn: "M&E & Fire Safety" },
  { code: "LABOR_OPS", nameVi: "Nhân công & Tổ đội", nameEn: "Labor & Operations" },
  { code: "MACHINE", nameVi: "Máy thi công & Thiết bị", nameEn: "Machinery & Equipment" },
  { code: "CONTINGENCY", nameVi: "Dự phòng & Phát sinh", nameEn: "Contingency & Variation" },
  { code: "GENERAL", nameVi: "Chi phí chung & Khác", nameEn: "General & Preliminaries" },
];

export const SYSTEM_FALLBACK_TEMPLATES: QuotationTemplateData[] = [
  {
    id: null,
    code: "SYS_TOWNHOUSE",
    name: "Nhà phố trọn gói (Theo m²)",
    description: "Tính diện tích quy đổi hệ số móng, các tầng và mái theo đơn giá m².",
    profileCode: "TOWNHOUSE_TURNKEY",
    pricingMode: "AREA_PACKAGE",
    isSystem: true,
    defaultOverheadPct: 5,
    defaultContingencyPct: 3,
    defaultProfitPct: 10,
    defaultVatPct: 8,
    sections: [
      {
        sortOrder: 1,
        code: "I",
        name: "Phần móng & Ngầm",
        pricingMode: "AREA_PACKAGE",
        budgetCategoryCode: "STRUCTURE",
        items: [
          {
            sortOrder: 1,
            code: "M.01",
            name: "Móng băng bê tông cốt thép (hệ số 50%)",
            unit: "m²",
            quantity: 80,
            areaFactor: 0.5,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 5_800_000,
            budgetCategoryCode: "STRUCTURE",
          },
        ],
      },
      {
        sortOrder: 2,
        code: "II",
        name: "Phần thân & Hoàn thiện chìa khóa trao tay",
        pricingMode: "AREA_PACKAGE",
        budgetCategoryCode: "STRUCTURE",
        items: [
          {
            sortOrder: 1,
            code: "T.01",
            name: "Diện tích sàn các tầng (Trệt + Lầu 1-2)",
            unit: "m²",
            quantity: 240,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 6_200_000,
            budgetCategoryCode: "STRUCTURE",
          },
          {
            sortOrder: 2,
            code: "T.02",
            name: "Mái BTCT chống thấm (hệ số 50%)",
            unit: "m²",
            quantity: 80,
            areaFactor: 0.5,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 5_800_000,
            budgetCategoryCode: "STRUCTURE",
          },
        ],
      },
    ],
  },
  {
    id: null,
    code: "SYS_CIVIL",
    name: "Dân dụng / Nhà xưởng (Bóc tách định mức)",
    description: "Phân tách chi tiết đơn giá Vật tư, Nhân công và Máy thi công từng công tác.",
    profileCode: "CIVIL_INDUSTRIAL",
    pricingMode: "DETAILED_BREAKDOWN",
    isSystem: true,
    defaultOverheadPct: 6.5,
    defaultContingencyPct: 5,
    defaultProfitPct: 10,
    defaultVatPct: 8,
    sections: [
      {
        sortOrder: 1,
        code: "I",
        name: "Kết cấu móng & Khung thép",
        pricingMode: "DETAILED_BREAKDOWN",
        budgetCategoryCode: "STRUCTURE",
        items: [
          {
            sortOrder: 1,
            code: "KC.01",
            name: "Bê tông móng M300 đá 1x2",
            unit: "m³",
            quantity: 120,
            areaFactor: 1,
            materialUnitPrice: 1_350_000,
            laborUnitPrice: 320_000,
            machineUnitPrice: 180_000,
            unitPrice: 1_850_000,
            budgetCategoryCode: "STRUCTURE",
          },
          {
            sortOrder: 2,
            code: "KC.02",
            name: "Gia công lắp dựng cốt thép D>10mm",
            unit: "tấn",
            quantity: 18,
            areaFactor: 1,
            materialUnitPrice: 15_500_000,
            laborUnitPrice: 4_200_000,
            machineUnitPrice: 650_000,
            unitPrice: 20_350_000,
            budgetCategoryCode: "STRUCTURE",
          },
        ],
      },
    ],
  },
  {
    id: null,
    code: "SYS_ME_INTERIOR",
    name: "M&E / Nội thất (Đơn giá tổng hợp)",
    description: "Lập báo giá nhanh theo hạng mục thiết bị, lắp đặt M&E hoặc nội thất.",
    profileCode: "ME_INTERIOR",
    pricingMode: "UNIT_RATE",
    isSystem: true,
    defaultOverheadPct: 6,
    defaultContingencyPct: 3,
    defaultProfitPct: 12,
    defaultVatPct: 8,
    sections: [
      {
        sortOrder: 1,
        code: "I",
        name: "Hệ thống Điện & Chiếu sáng",
        pricingMode: "UNIT_RATE",
        budgetCategoryCode: "ME_FIRE",
        items: [
          {
            sortOrder: 1,
            code: "EL.01",
            name: "Cung cấp & lắp đặt tủ điện tổng MSB",
            unit: "tủ",
            quantity: 2,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 28_500_000,
            budgetCategoryCode: "ME_FIRE",
          },
          {
            sortOrder: 2,
            code: "EL.02",
            name: "Hệ thống đèn LED panel âm trần & dây nguồn",
            unit: "bộ",
            quantity: 85,
            areaFactor: 1,
            materialUnitPrice: 0,
            laborUnitPrice: 0,
            machineUnitPrice: 0,
            unitPrice: 620_000,
            budgetCategoryCode: "ME_FIRE",
          },
        ],
      },
    ],
  },
  {
    id: null,
    code: "SYS_BLANK",
    name: "Báo giá trống",
    description: "Khởi tạo bảng dự toán trắng với 1 chương mặc định để tự nhập hạng mục.",
    profileCode: "CUSTOM",
    pricingMode: "UNIT_RATE",
    isSystem: true,
    defaultOverheadPct: 5,
    defaultContingencyPct: 3,
    defaultProfitPct: 10,
    defaultVatPct: 8,
    sections: [
      {
        sortOrder: 1,
        code: "I",
        name: "Hạng mục chính",
        pricingMode: null,
        budgetCategoryCode: "STRUCTURE",
        items: [],
      },
    ],
  },
];

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  const num = toNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

function toNullableNonNegativeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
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

function roundCurrency(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}

function roundDecimal(value: number, places = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function normalizeProjectProfileCode(
  value: unknown,
): ProjectProfileCode {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "TOWNHOUSE_TURNKEY":
      return "TOWNHOUSE_TURNKEY";
    case "CIVIL_INDUSTRIAL":
      return "CIVIL_INDUSTRIAL";
    case "ME_INTERIOR":
      return "ME_INTERIOR";
    case "CUSTOM":
    default:
      return "CUSTOM";
  }
}

export function normalizeQuotationPricingMode(
  value: unknown,
): QuotationPricingMode {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "DETAILED_BREAKDOWN":
      return "DETAILED_BREAKDOWN";
    case "AREA_PACKAGE":
      return "AREA_PACKAGE";
    case "UNIT_RATE":
    default:
      return "UNIT_RATE";
  }
}

export function normalizeNullablePricingMode(
  value: unknown,
): QuotationPricingMode | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  return normalizeQuotationPricingMode(value);
}

export function normalizeMaterialCostPolicy(
  value: unknown,
): MaterialCostPolicy {
  return String(value ?? "").trim().toUpperCase() === "ON_SITE_ISSUE"
    ? "ON_SITE_ISSUE"
    : "ON_PURCHASE_DIRECT";
}

export function normalizeQuotationStatus(value: unknown): QuotationStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "SENT":
      return "SENT";
    case "APPROVED":
      return "APPROVED";
    case "REJECTED":
      return "REJECTED";
    case "SUPERSEDED":
      return "SUPERSEDED";
    case "DRAFT":
    default:
      return "DRAFT";
  }
}

export function normalizeBudgetBasis(
  value: unknown,
): QuotationBudgetBasis | null {
  const upper = String(value ?? "").trim().toUpperCase();
  if (upper === "DIRECT_COST") return "DIRECT_COST";
  if (upper === "SUBTOTAL_BEFORE_VAT") return "SUBTOTAL_BEFORE_VAT";
  return null;
}

export function getProfilePreset(
  code: ProjectProfileCode,
): ProjectProfilePreset {
  return (
    PROJECT_PROFILE_PRESETS.find((preset) => preset.code === code) ??
    PROJECT_PROFILE_PRESETS[PROJECT_PROFILE_PRESETS.length - 1]
  );
}

export function buildDefaultCostConfig(
  projectId: number,
  profileCode: ProjectProfileCode = "CUSTOM",
): ProjectCostConfigData {
  const preset = getProfilePreset(profileCode);
  return {
    projectId,
    ...preset.defaults,
  };
}

export function normalizeProjectCostConfig(
  value: unknown,
  fallbackProjectId = 0,
): ProjectCostConfigData {
  if (!value || typeof value !== "object") {
    return buildDefaultCostConfig(fallbackProjectId, "CUSTOM");
  }
  const raw = value as Record<string, unknown>;
  const profileCode = normalizeProjectProfileCode(
    raw.profileCode ?? raw.profile_code,
  );
  const presetDefaults = getProfilePreset(profileCode).defaults;

  const projectId = Math.max(
    0,
    Math.trunc(toNumber(raw.projectId ?? raw.project_id, fallbackProjectId)),
  );
  const id = raw.id === null ? null : toNullablePositiveInt(raw.id);

  return {
    id,
    projectId,
    profileCode,
    defaultPricingMode: normalizeQuotationPricingMode(
      raw.defaultPricingMode ??
        raw.default_pricing_mode ??
        presetDefaults.defaultPricingMode,
    ),
    materialCostPolicy: normalizeMaterialCostPolicy(
      raw.materialCostPolicy ??
        raw.material_cost_policy ??
        presetDefaults.materialCostPolicy,
    ),
    enableCentralWarehouse: Boolean(
      raw.enableCentralWarehouse ??
        raw.enable_central_warehouse ??
        presetDefaults.enableCentralWarehouse,
    ),
    enableDailyAttendance: Boolean(
      raw.enableDailyAttendance ??
        raw.enable_daily_attendance ??
        presetDefaults.enableDailyAttendance,
    ),
    enableSubcontract: Boolean(
      raw.enableSubcontract ??
        raw.enable_subcontract ??
        presetDefaults.enableSubcontract,
    ),
    enableSalaryAllocation: Boolean(
      raw.enableSalaryAllocation ??
        raw.enable_salary_allocation ??
        presetDefaults.enableSalaryAllocation,
    ),
    defaultOverheadPct: toNonNegativeNumber(
      raw.defaultOverheadPct ?? raw.default_overhead_pct,
      presetDefaults.defaultOverheadPct,
    ),
    defaultContingencyPct: toNonNegativeNumber(
      raw.defaultContingencyPct ?? raw.default_contingency_pct,
      presetDefaults.defaultContingencyPct,
    ),
    defaultProfitPct: toNonNegativeNumber(
      raw.defaultProfitPct ?? raw.default_profit_pct,
      presetDefaults.defaultProfitPct,
    ),
    defaultVatPct: toNonNegativeNumber(
      raw.defaultVatPct ?? raw.default_vat_pct,
      presetDefaults.defaultVatPct,
    ),
    otNormalMultiplier: toNonNegativeNumber(
      raw.otNormalMultiplier ??
        raw.ot_normal_multiplier ??
        raw.otRateWeekday ??
        raw.ot_rate_weekday,
      presetDefaults.otNormalMultiplier,
    ),
    otWeekendMultiplier: toNonNegativeNumber(
      raw.otWeekendMultiplier ??
        raw.ot_weekend_multiplier ??
        raw.otRateWeekend ??
        raw.ot_rate_weekend,
      presetDefaults.otWeekendMultiplier,
    ),
    otHolidayMultiplier: toNonNegativeNumber(
      raw.otHolidayMultiplier ??
        raw.ot_holiday_multiplier ??
        raw.otRateHoliday ??
        raw.ot_rate_holiday,
      presetDefaults.otHolidayMultiplier,
    ),
    approvalRequiredAbove: toNullableNonNegativeNumber(
      raw.approvalRequiredAbove ?? raw.approval_required_above,
    ),
    materialPolicyLocked: Boolean(
      raw.materialPolicyLocked ?? raw.material_policy_locked ?? false,
    ),
    updatedAt: toOptionalString(raw.updatedAt ?? raw.updated_at),
  };
}

export interface ProjectCostConfigUpdatePayload {
  profileCode: ProjectProfileCode;
  defaultPricingMode: QuotationPricingMode;
  materialCostPolicy: MaterialCostPolicy;
  enableCentralWarehouse: boolean;
  enableDailyAttendance: boolean;
  enableSubcontract: boolean;
  enableSalaryAllocation: boolean;
  defaultOverheadPct: number;
  defaultContingencyPct: number;
  defaultProfitPct: number;
  defaultVatPct: number;
  otNormalMultiplier: number;
  otWeekendMultiplier: number;
  otHolidayMultiplier: number;
  approvalRequiredAbove: number | null;
}

export function buildProjectCostConfigUpdatePayload(
  config: ProjectCostConfigData,
): ProjectCostConfigUpdatePayload {
  return {
    profileCode: config.profileCode,
    defaultPricingMode: config.defaultPricingMode,
    materialCostPolicy: config.materialCostPolicy,
    enableCentralWarehouse: Boolean(config.enableCentralWarehouse),
    enableDailyAttendance: Boolean(config.enableDailyAttendance),
    enableSubcontract: Boolean(config.enableSubcontract),
    enableSalaryAllocation: Boolean(config.enableSalaryAllocation),
    defaultOverheadPct: toNonNegativeNumber(config.defaultOverheadPct, 0),
    defaultContingencyPct: toNonNegativeNumber(config.defaultContingencyPct, 0),
    defaultProfitPct: toNonNegativeNumber(config.defaultProfitPct, 0),
    defaultVatPct: toNonNegativeNumber(config.defaultVatPct, 0),
    otNormalMultiplier: toNonNegativeNumber(config.otNormalMultiplier, 1.5),
    otWeekendMultiplier: toNonNegativeNumber(config.otWeekendMultiplier, 2.0),
    otHolidayMultiplier: toNonNegativeNumber(config.otHolidayMultiplier, 3.0),
    approvalRequiredAbove: config.approvalRequiredAbove,
  };
}

export function normalizeQuotationOverviewSummary(
  value: unknown,
): ProjectQuotationOverviewSummary | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  return {
    totalCount: Math.max(
      0,
      Math.trunc(toNumber(raw.totalCount ?? raw.total_count, 0)),
    ),
    approvedCount: Math.max(
      0,
      Math.trunc(toNumber(raw.approvedCount ?? raw.approved_count, 0)),
    ),
    latestApprovedId: toNullablePositiveInt(
      raw.latestApprovedId ?? raw.latest_approved_id,
    ),
    latestApprovedCode: toOptionalString(
      raw.latestApprovedCode ?? raw.latest_approved_code,
    ),
    latestApprovedGrandTotal: toNullableNonNegativeNumber(
      raw.latestApprovedGrandTotal ?? raw.latest_approved_grand_total,
    ),
    targetMargin: toNullableNumber(raw.targetMargin ?? raw.target_margin),
    targetMarginPct: toNullableNumber(
      raw.targetMarginPct ?? raw.target_margin_pct,
    ),
  };
}

export function resolveSectionPricingMode(
  sectionPricingMode: QuotationPricingMode | null | undefined,
  quotationPricingMode: QuotationPricingMode,
): QuotationPricingMode {
  return sectionPricingMode ?? quotationPricingMode;
}

export function computeQuotationItem(
  item: ProjectQuotationItemData,
  effectiveMode: QuotationPricingMode,
): ProjectQuotationItemData {
  const quantity = toNonNegativeNumber(item.quantity, 0);
  const areaFactorRaw = item.areaFactor;
  const areaFactor =
    areaFactorRaw === undefined || areaFactorRaw === null || Number.isNaN(Number(areaFactorRaw))
      ? 1
      : Math.max(0, Number(areaFactorRaw));

  const materialUnitPrice = toNonNegativeNumber(item.materialUnitPrice, 0);
  const laborUnitPrice = toNonNegativeNumber(item.laborUnitPrice, 0);
  const machineUnitPrice = toNonNegativeNumber(item.machineUnitPrice, 0);

  let unitPrice = toNonNegativeNumber(item.unitPrice, 0);
  let lineTotal = 0;

  if (effectiveMode === "DETAILED_BREAKDOWN") {
    unitPrice = roundDecimal(
      materialUnitPrice + laborUnitPrice + machineUnitPrice,
      2,
    );
    lineTotal = roundCurrency(quantity * unitPrice);
  } else if (effectiveMode === "AREA_PACKAGE") {
    lineTotal = roundCurrency(quantity * areaFactor * unitPrice);
  } else {
    lineTotal = roundCurrency(quantity * unitPrice);
  }

  return {
    ...item,
    quantity,
    areaFactor,
    materialUnitPrice,
    laborUnitPrice,
    machineUnitPrice,
    unitPrice,
    lineTotal,
  };
}

export function computeCategoryBreakdown(
  sections: ProjectQuotationSectionData[],
  categoryNameMap?: Record<string, string>,
): QuotationCategoryBreakdownItem[] {
  const totalsByCode = new Map<string, number>();
  let grandDirect = 0;

  for (const section of sections) {
    const sectionCat = (section.budgetCategoryCode ?? "").trim().toUpperCase();
    for (const item of section.items) {
      const itemCat = (item.budgetCategoryCode ?? "").trim().toUpperCase();
      const code = itemCat || sectionCat || "GENERAL";
      const amt = toNonNegativeNumber(item.lineTotal, 0);
      totalsByCode.set(code, (totalsByCode.get(code) ?? 0) + amt);
      grandDirect += amt;
    }
  }

  const defaultLabels: Record<string, string> = {};
  for (const cat of DEFAULT_BUDGET_CATEGORIES) {
    defaultLabels[cat.code] = cat.nameVi;
  }

  const breakdown: QuotationCategoryBreakdownItem[] = [];
  for (const [categoryCode, amount] of totalsByCode.entries()) {
    const roundedAmt = roundCurrency(amount);
    const pct =
      grandDirect > 0 ? Math.round((roundedAmt / grandDirect) * 1000) / 10 : 0;
    breakdown.push({
      categoryCode,
      name:
        categoryNameMap?.[categoryCode] ??
        defaultLabels[categoryCode] ??
        categoryCode,
      amount: roundedAmt,
      pct,
    });
  }

  breakdown.sort((a, b) =>
    b.amount !== a.amount
      ? b.amount - a.amount
      : a.categoryCode.localeCompare(b.categoryCode),
  );
  return breakdown;
}

export interface ComputedQuotationTotals {
  sections: ProjectQuotationSectionData[];
  directCostTotal: number;
  overheadAmount: number;
  contingencyAmount: number;
  profitAmount: number;
  subtotalBeforeVat: number;
  vatAmount: number;
  grandTotal: number;
  categoryBreakdown: QuotationCategoryBreakdownItem[];
}

/**
 * Computes live BOQ totals across all 3 pricing modes (including mixed-mode sections).
 * Formula:
 *   directCostTotal   = sum(section subtotals)
 *   overheadAmount    = round(directCostTotal * overheadPct / 100)
 *   contingencyAmount = round(directCostTotal * contingencyPct / 100)
 *   profitAmount      = round((directCostTotal + overheadAmount + contingencyAmount) * profitPct / 100)
 *   subtotalBeforeVat = directCostTotal + overheadAmount + contingencyAmount + profitAmount
 *   vatAmount         = round(subtotalBeforeVat * vatPct / 100)
 *   grandTotal        = subtotalBeforeVat + vatAmount
 */
export function computeQuotationTotals(
  input: {
    pricingMode: QuotationPricingMode;
    overheadPct: number;
    contingencyPct: number;
    profitPct: number;
    vatPct: number;
    sections: ProjectQuotationSectionData[];
  },
  categoryNameMap?: Record<string, string>,
): ComputedQuotationTotals {
  const computedSections: ProjectQuotationSectionData[] = input.sections.map(
    (section, sectionIndex) => {
      const effectiveMode = resolveSectionPricingMode(
        section.pricingMode,
        input.pricingMode,
      );
      const computedItems = section.items.map((item, itemIndex) => ({
        ...computeQuotationItem(item, effectiveMode),
        sortOrder: itemIndex + 1,
      }));
      const subtotal = roundCurrency(
        computedItems.reduce((sum, item) => sum + item.lineTotal, 0),
      );
      return {
        ...section,
        sortOrder: sectionIndex + 1,
        subtotal,
        items: computedItems,
      };
    },
  );

  const directCostTotal = roundCurrency(
    computedSections.reduce((sum, sec) => sum + sec.subtotal, 0),
  );
  const overheadPct = toNonNegativeNumber(input.overheadPct, 0);
  const contingencyPct = toNonNegativeNumber(input.contingencyPct, 0);
  const profitPct = toNonNegativeNumber(input.profitPct, 0);
  const vatPct = toNonNegativeNumber(input.vatPct, 0);

  const overheadAmount = roundCurrency(directCostTotal * (overheadPct / 100));
  const contingencyAmount = roundCurrency(
    directCostTotal * (contingencyPct / 100),
  );
  const profitBase = directCostTotal + overheadAmount + contingencyAmount;
  const profitAmount = roundCurrency(profitBase * (profitPct / 100));
  const subtotalBeforeVat =
    directCostTotal + overheadAmount + contingencyAmount + profitAmount;
  const vatAmount = roundCurrency(subtotalBeforeVat * (vatPct / 100));
  const grandTotal = subtotalBeforeVat + vatAmount;

  const categoryBreakdown = computeCategoryBreakdown(
    computedSections,
    categoryNameMap,
  );

  return {
    sections: computedSections,
    directCostTotal,
    overheadAmount,
    contingencyAmount,
    profitAmount,
    subtotalBeforeVat,
    vatAmount,
    grandTotal,
    categoryBreakdown,
  };
}

export function computeTargetMargin(
  contractValue: number | null | undefined,
  budget: number,
): { targetMargin: number | null; targetMarginPct: number | null } {
  if (
    contractValue === null ||
    contractValue === undefined ||
    !Number.isFinite(contractValue) ||
    contractValue <= 0
  ) {
    return { targetMargin: null, targetMarginPct: null };
  }
  const safeBudget = Number.isFinite(budget) && budget >= 0 ? budget : 0;
  const targetMargin = roundCurrency(contractValue - safeBudget);
  const targetMarginPct =
    Math.round((targetMargin / contractValue) * 1000) / 10;
  return { targetMargin, targetMarginPct };
}

export function normalizeQuotationItem(
  value: unknown,
  fallbackIndex = 0,
  effectiveMode?: QuotationPricingMode,
): ProjectQuotationItemData {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu công tác báo giá không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = toNullablePositiveInt(raw.id) ?? undefined;
  const item: ProjectQuotationItemData = {
    id,
    clientKey:
      toOptionalString(raw.clientKey) ??
      (id ? `item-${id}` : `item-idx-${fallbackIndex + 1}`),
    sectionId: toNullablePositiveInt(raw.sectionId ?? raw.section_id) ?? undefined,
    sortOrder: Math.max(
      1,
      Math.trunc(toNumber(raw.sortOrder ?? raw.sort_order, fallbackIndex + 1)),
    ),
    code: toOptionalString(raw.code),
    name: toOptionalString(raw.name) ?? "",
    specification: toOptionalString(raw.specification),
    unit: toOptionalString(raw.unit) ?? "m²",
    quantity: toNonNegativeNumber(raw.quantity, 0),
    areaFactor: toNonNegativeNumber(
      raw.areaFactor ?? raw.area_factor,
      1,
    ),
    materialUnitPrice: toNonNegativeNumber(
      raw.materialUnitPrice ?? raw.material_unit_price,
      0,
    ),
    laborUnitPrice: toNonNegativeNumber(
      raw.laborUnitPrice ?? raw.labor_unit_price,
      0,
    ),
    machineUnitPrice: toNonNegativeNumber(
      raw.machineUnitPrice ??
        raw.machine_unit_price ??
        raw.equipmentUnitPrice ??
        raw.equipment_unit_price,
      0,
    ),
    unitPrice: toNonNegativeNumber(raw.unitPrice ?? raw.unit_price, 0),
    lineTotal: toNonNegativeNumber(
      raw.lineTotal ?? raw.line_total ?? raw.amount,
      0,
    ),
    budgetCategoryCode: toOptionalString(
      raw.budgetCategoryCode ?? raw.budget_category_code,
    ),
    materialCatalogId: toNullablePositiveInt(
      raw.materialCatalogId ?? raw.material_catalog_id,
    ),
    note: toOptionalString(raw.note),
  };

  const hasExplicitTotal =
    raw.lineTotal !== undefined ||
    raw.line_total !== undefined ||
    raw.amount !== undefined;
  if (effectiveMode && !hasExplicitTotal) {
    return computeQuotationItem(item, effectiveMode);
  }
  return item;
}

export function normalizeQuotationSection(
  value: unknown,
  fallbackIndex = 0,
  quotationPricingMode: QuotationPricingMode = "UNIT_RATE",
): ProjectQuotationSectionData {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu chương báo giá không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = toNullablePositiveInt(raw.id) ?? undefined;
  const pricingMode = normalizeNullablePricingMode(
    raw.pricingMode ?? raw.pricing_mode,
  );
  const effectiveMode = resolveSectionPricingMode(
    pricingMode,
    quotationPricingMode,
  );
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems
    .map((entry, idx) => normalizeQuotationItem(entry, idx, effectiveMode))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const computedSubtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);

  return {
    id,
    clientKey:
      toOptionalString(raw.clientKey) ??
      (id ? `sec-${id}` : `sec-idx-${fallbackIndex + 1}`),
    quotationId:
      toNullablePositiveInt(raw.quotationId ?? raw.quotation_id) ?? undefined,
    sortOrder: Math.max(
      1,
      Math.trunc(toNumber(raw.sortOrder ?? raw.sort_order, fallbackIndex + 1)),
    ),
    code: toOptionalString(raw.code),
    name:
      toOptionalString(raw.title ?? raw.name) ?? `Chương ${fallbackIndex + 1}`,
    description: toOptionalString(raw.description),
    pricingMode,
    milestoneId: toNullablePositiveInt(raw.milestoneId ?? raw.milestone_id),
    budgetCategoryCode: toOptionalString(
      raw.budgetCategoryCode ?? raw.budget_category_code,
    ),
    subtotal: toNonNegativeNumber(
      raw.sectionTotal ?? raw.section_total ?? raw.subtotal,
      computedSubtotal,
    ),
    items,
  };
}

export function normalizeQuotationSummary(
  value: unknown,
): ProjectQuotationSummary {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu báo giá không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const id = Math.max(0, Math.trunc(toNumber(raw.id, 0)));
  const projectId = Math.max(
    0,
    Math.trunc(toNumber(raw.projectId ?? raw.project_id, 0)),
  );
  const version = Math.max(1, Math.trunc(toNumber(raw.version, 1)));

  return {
    id,
    projectId,
    code: toOptionalString(raw.code) ?? `BG-${id || 1}-V${version}`,
    version,
    title: toOptionalString(raw.title) ?? "Bảng báo giá dự toán",
    status: normalizeQuotationStatus(raw.status),
    pricingMode: normalizeQuotationPricingMode(
      raw.pricingMode ?? raw.pricing_mode,
    ),
    isVariationOrder: Boolean(
      raw.isVariationOrder ?? raw.is_variation_order ?? false,
    ),
    parentQuotationId: toNullablePositiveInt(
      raw.parentQuotationId ?? raw.parent_quotation_id,
    ),
    clientName: toOptionalString(raw.clientName ?? raw.client_name),
    clientPhone: toOptionalString(raw.clientPhone ?? raw.client_phone),
    clientAddress: toOptionalString(raw.clientAddress ?? raw.client_address),
    validUntil: toNullableIsoDate(raw.validUntil ?? raw.valid_until),
    directCostTotal: toNonNegativeNumber(
      raw.directCostTotal ?? raw.direct_cost_total,
      0,
    ),
    overheadPct: toNonNegativeNumber(raw.overheadPct ?? raw.overhead_pct, 0),
    overheadAmount: toNonNegativeNumber(
      raw.overheadAmount ?? raw.overhead_amount,
      0,
    ),
    contingencyPct: toNonNegativeNumber(
      raw.contingencyPct ?? raw.contingency_pct,
      0,
    ),
    contingencyAmount: toNonNegativeNumber(
      raw.contingencyAmount ?? raw.contingency_amount,
      0,
    ),
    profitPct: toNonNegativeNumber(raw.profitPct ?? raw.profit_pct, 0),
    profitAmount: toNonNegativeNumber(
      raw.profitAmount ?? raw.profit_amount,
      0,
    ),
    subtotalBeforeVat: toNonNegativeNumber(
      raw.subtotalBeforeVat ?? raw.subtotal_before_vat,
      0,
    ),
    vatPct: toNonNegativeNumber(raw.vatPct ?? raw.vat_pct, 0),
    vatAmount: toNonNegativeNumber(raw.vatAmount ?? raw.vat_amount, 0),
    grandTotal: toNonNegativeNumber(raw.grandTotal ?? raw.grand_total, 0),
    appliedToBudgetAt: toOptionalString(
      raw.appliedToBudgetAt ?? raw.applied_to_budget_at,
    ),
    appliedBudgetBasis: normalizeBudgetBasis(
      raw.appliedBudgetBasis ?? raw.applied_budget_basis,
    ),
    exportedFileId: toNullablePositiveInt(
      raw.exportedFileId ?? raw.exported_file_id,
    ),
    exportedFileName: toOptionalString(
      raw.exportedFileName ?? raw.exported_file_name,
    ),
    exportedAt: toOptionalString(raw.exportedAt ?? raw.exported_at),
    needsDirectorApproval: Boolean(
      raw.needsDirectorApproval ?? raw.needs_director_approval ?? false,
    ),
    createdAt: toOptionalString(raw.createdAt ?? raw.created_at),
    updatedAt: toOptionalString(raw.updatedAt ?? raw.updated_at),
  };
}

export function normalizeQuotationDetail(
  value: unknown,
): ProjectQuotationDetail {
  const summary = normalizeQuotationSummary(value);
  const raw = value as Record<string, unknown>;
  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const sections = rawSections
    .map((entry, idx) =>
      normalizeQuotationSection(entry, idx, summary.pricingMode),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const rawBreakdown = Array.isArray(
    raw.categoryBreakdown ?? raw.category_breakdown,
  )
    ? ((raw.categoryBreakdown ?? raw.category_breakdown) as unknown[])
    : [];

  const categoryBreakdown: QuotationCategoryBreakdownItem[] =
    rawBreakdown.length > 0
      ? rawBreakdown
          .filter((entry): entry is Record<string, unknown> =>
            Boolean(entry && typeof entry === "object"),
          )
          .map((entry) => ({
            categoryCode:
              toOptionalString(entry.categoryCode ?? entry.category_code) ??
              "OTHER",
            name:
              toOptionalString(entry.name) ??
              toOptionalString(entry.categoryCode ?? entry.category_code) ??
              "Khác",
            amount: toNonNegativeNumber(entry.amount, 0),
            pct: toNonNegativeNumber(
              entry.pct ?? entry.sharePct ?? entry.share_pct,
              0,
            ),
          }))
      : computeCategoryBreakdown(sections);

  return {
    ...summary,
    note: toOptionalString(raw.note ?? raw.notes),
    sections,
    categoryBreakdown,
  };
}

export function normalizeQuotationTemplate(
  value: unknown,
): QuotationTemplateData {
  if (!value || typeof value !== "object") {
    throw new Error("Dữ liệu mẫu báo giá không hợp lệ.");
  }
  const raw = value as Record<string, unknown>;
  const pricingMode = normalizeQuotationPricingMode(
    raw.pricingMode ?? raw.pricing_mode,
  );
  const rawProfile = raw.profileCode ?? raw.profile_code;
  const profileCode =
    rawProfile === null || rawProfile === undefined || String(rawProfile).trim() === ""
      ? null
      : normalizeProjectProfileCode(rawProfile);

  const rawTemplateData = raw.templateData ?? raw.template_data;
  const templateDataObj =
    rawTemplateData &&
    typeof rawTemplateData === "object" &&
    !Array.isArray(rawTemplateData)
      ? (rawTemplateData as Record<string, unknown>)
      : null;

  const rawSections = Array.isArray(templateDataObj?.sections)
    ? (templateDataObj.sections as unknown[])
    : Array.isArray(rawTemplateData)
      ? (rawTemplateData as unknown[])
      : Array.isArray(raw.sections)
        ? raw.sections
        : Array.isArray(raw.sectionsJson ?? raw.sections_json)
          ? ((raw.sectionsJson ?? raw.sections_json) as unknown[])
          : [];

  const sections: QuotationTemplateSectionData[] = rawSections
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((sec, sIdx) => {
      const secItems = Array.isArray(sec.items) ? sec.items : [];
      return {
        sortOrder: Math.max(
          1,
          Math.trunc(toNumber(sec.sortOrder ?? sec.sort_order, sIdx + 1)),
        ),
        code: toOptionalString(sec.code),
        name: toOptionalString(sec.title ?? sec.name) ?? `Chương ${sIdx + 1}`,
        description: toOptionalString(sec.description),
        pricingMode: normalizeNullablePricingMode(
          sec.pricingMode ?? sec.pricing_mode,
        ),
        budgetCategoryCode: toOptionalString(
          sec.budgetCategoryCode ?? sec.budget_category_code,
        ),
        items: secItems
          .filter((entry): entry is Record<string, unknown> =>
            Boolean(entry && typeof entry === "object"),
          )
          .map((item, iIdx) => ({
            sortOrder: Math.max(
              1,
              Math.trunc(toNumber(item.sortOrder ?? item.sort_order, iIdx + 1)),
            ),
            code: toOptionalString(item.code),
            name: toOptionalString(item.name) ?? "",
            specification: toOptionalString(item.specification),
            unit: toOptionalString(item.unit) ?? "m²",
            quantity: toNonNegativeNumber(item.quantity, 1),
            areaFactor: toNonNegativeNumber(item.areaFactor ?? item.area_factor, 1),
            materialUnitPrice: toNonNegativeNumber(
              item.materialUnitPrice ?? item.material_unit_price,
              0,
            ),
            laborUnitPrice: toNonNegativeNumber(
              item.laborUnitPrice ?? item.labor_unit_price,
              0,
            ),
            machineUnitPrice: toNonNegativeNumber(
              item.machineUnitPrice ??
                item.machine_unit_price ??
                item.equipmentUnitPrice ??
                item.equipment_unit_price,
              0,
            ),
            unitPrice: toNonNegativeNumber(item.unitPrice ?? item.unit_price, 0),
            lineTotal: toNonNegativeNumber(
              item.lineTotal ?? item.line_total ?? item.amount,
              0,
            ),
            budgetCategoryCode: toOptionalString(
              item.budgetCategoryCode ?? item.budget_category_code,
            ),
            materialCatalogId: toNullablePositiveInt(
              item.materialCatalogId ?? item.material_catalog_id,
            ),
            note: toOptionalString(item.note),
          })),
      };
    });

  const id = toNullablePositiveInt(raw.id);
  const code = toOptionalString(raw.code) ?? `TPL-${id ?? 1}`;
  const defaultOverheadPct = toNonNegativeNumber(
    templateDataObj?.overheadPct ??
      templateDataObj?.defaultOverheadPct ??
      raw.defaultOverheadPct ??
      raw.default_overhead_pct,
    5,
  );
  const defaultContingencyPct = toNonNegativeNumber(
    templateDataObj?.contingencyPct ??
      templateDataObj?.defaultContingencyPct ??
      raw.defaultContingencyPct ??
      raw.default_contingency_pct,
    3,
  );
  const defaultProfitPct = toNonNegativeNumber(
    templateDataObj?.profitPct ??
      templateDataObj?.defaultProfitPct ??
      raw.defaultProfitPct ??
      raw.default_profit_pct,
    10,
  );
  const defaultVatPct = toNonNegativeNumber(
    templateDataObj?.vatPct ??
      templateDataObj?.defaultVatPct ??
      raw.defaultVatPct ??
      raw.default_vat_pct,
    8,
  );

  return {
    id,
    code,
    name: toOptionalString(raw.name) ?? "Mẫu báo giá",
    description: toOptionalString(raw.description),
    profileCode,
    pricingMode,
    isSystem: Boolean(
      raw.isSystem ?? raw.is_system ?? code.toUpperCase().startsWith("SYS_"),
    ),
    defaultOverheadPct,
    defaultContingencyPct,
    defaultProfitPct,
    defaultVatPct,
    sections,
    templateData: {
      overheadPct: defaultOverheadPct,
      contingencyPct: defaultContingencyPct,
      profitPct: defaultProfitPct,
      vatPct: defaultVatPct,
      sections,
    },
  };
}

export function getPricingModeLabel(
  mode: QuotationPricingMode,
  isEn = false,
): string {
  switch (mode) {
    case "DETAILED_BREAKDOWN":
      return isEn ? "Detailed Breakdown" : "Bóc tách định mức";
    case "AREA_PACKAGE":
      return isEn ? "Area Package (m²)" : "Trọn gói theo m²";
    case "UNIT_RATE":
    default:
      return isEn ? "Unit Rate" : "Đơn giá tổng hợp";
  }
}

export function getMaterialPolicyLabel(
  policy: MaterialCostPolicy,
  isEn = false,
): string {
  if (policy === "ON_SITE_ISSUE") {
    return isEn
      ? "Inventory & cost on site issue"
      : "Quản lý tồn kho & tính khi xuất thi công";
  }
  return isEn
    ? "Direct cost on purchase"
    : "Tính chi phí ngay khi nhập mua";
}

export function getQuotationStatusMeta(
  status: QuotationStatus,
  isEn = false,
): {
  label: string;
  tone: "draft" | "sent" | "approved" | "rejected" | "superseded";
} {
  switch (status) {
    case "SENT":
      return {
        label: isEn ? "Sent" : "Đã gửi",
        tone: "sent",
      };
    case "APPROVED":
      return {
        label: isEn ? "Approved" : "Đã duyệt",
        tone: "approved",
      };
    case "REJECTED":
      return {
        label: isEn ? "Rejected" : "Từ chối",
        tone: "rejected",
      };
    case "SUPERSEDED":
      return {
        label: isEn ? "Superseded" : "Thay thế",
        tone: "superseded",
      };
    case "DRAFT":
    default:
      return {
        label: isEn ? "Draft" : "Nháp",
        tone: "draft",
      };
  }
}

let tempKeyCounter = 0;

function nextClientKey(prefix: string): string {
  tempKeyCounter += 1;
  return `${prefix}-${Date.now()}-${tempKeyCounter}`;
}

export function createEmptyQuotationItem(
  sortOrder: number,
  effectiveMode: QuotationPricingMode = "UNIT_RATE",
  budgetCategoryCode?: string | null,
): ProjectQuotationItemData {
  return {
    clientKey: nextClientKey("item"),
    sortOrder,
    code: null,
    name: "",
    specification: null,
    unit: effectiveMode === "AREA_PACKAGE" ? "m²" : "m³",
    quantity: 1,
    areaFactor: 1,
    materialUnitPrice: 0,
    laborUnitPrice: 0,
    machineUnitPrice: 0,
    unitPrice: 0,
    lineTotal: 0,
    budgetCategoryCode: budgetCategoryCode ?? null,
    materialCatalogId: null,
    note: null,
  };
}

export function createEmptyQuotationSection(
  sortOrder: number,
  pricingMode: QuotationPricingMode | null = null,
  budgetCategoryCode: string | null = "STRUCTURE",
): ProjectQuotationSectionData {
  return {
    clientKey: nextClientKey("sec"),
    sortOrder,
    code: String(sortOrder).padStart(2, "0"),
    name: `Hạng mục ${sortOrder}`,
    description: null,
    pricingMode,
    milestoneId: null,
    budgetCategoryCode,
    subtotal: 0,
    items: [],
  };
}

export interface UpdateQuotationPayload {
  title: string;
  pricingMode: QuotationPricingMode;
  clientName?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  validUntil?: string | null;
  overheadPct: number;
  contingencyPct: number;
  profitPct: number;
  vatPct: number;
  note?: string | null;
  sections: Array<{
    id?: number;
    sortOrder: number;
    code: string;
    title: string;
    description?: string | null;
    pricingMode?: QuotationPricingMode | null;
    milestoneId?: number | null;
    budgetCategoryCode?: string | null;
    items: Array<{
      id?: number;
      sortOrder: number;
      code?: string | null;
      name: string;
      specification?: string | null;
      unit: string;
      quantity: number;
      areaFactor: number;
      materialUnitPrice: number;
      laborUnitPrice: number;
      machineUnitPrice: number;
      unitPrice: number;
      lineTotal: number;
      budgetCategoryCode?: string | null;
      materialCatalogId?: number | null;
      note?: string | null;
    }>;
  }>;
}

export function buildQuotationUpdatePayload(
  detail: ProjectQuotationDetail,
): UpdateQuotationPayload {
  const computed = computeQuotationTotals(detail);
  return {
    title: detail.title.trim() || "Bảng báo giá dự toán",
    pricingMode: detail.pricingMode,
    clientName: detail.clientName?.trim() || null,
    clientPhone: detail.clientPhone?.trim() || null,
    clientAddress: detail.clientAddress?.trim() || null,
    validUntil: detail.validUntil?.trim() || null,
    overheadPct: toNonNegativeNumber(detail.overheadPct, 0),
    contingencyPct: toNonNegativeNumber(detail.contingencyPct, 0),
    profitPct: toNonNegativeNumber(detail.profitPct, 0),
    vatPct: toNonNegativeNumber(detail.vatPct, 0),
    note: detail.note?.trim() || null,
    sections: computed.sections.map((section, sIdx) => ({
      ...(section.id ? { id: section.id } : {}),
      sortOrder: sIdx + 1,
      code: section.code?.trim() || String(sIdx + 1).padStart(2, "0"),
      title: section.name.trim() || `Chương ${sIdx + 1}`,
      description: section.description?.trim() || null,
      pricingMode: section.pricingMode ?? null,
      milestoneId: section.milestoneId ?? null,
      budgetCategoryCode: section.budgetCategoryCode?.trim() || null,
      items: section.items.map((item, iIdx) => ({
        ...(item.id ? { id: item.id } : {}),
        sortOrder: iIdx + 1,
        code: item.code?.trim() || null,
        name: item.name.trim() || "Công tác chưa đặt tên",
        specification: item.specification?.trim() || null,
        unit: item.unit.trim() || "cái",
        quantity: item.quantity,
        areaFactor: item.areaFactor,
        materialUnitPrice: item.materialUnitPrice,
        laborUnitPrice: item.laborUnitPrice,
        machineUnitPrice: item.machineUnitPrice,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        budgetCategoryCode: item.budgetCategoryCode?.trim() || null,
        materialCatalogId: item.materialCatalogId ?? null,
        note: item.note?.trim() || null,
      })),
    })),
  };
}

export interface CreateQuotationTemplateOutboundPayload {
  code: string;
  name: string;
  description?: string | null;
  profileCode: ProjectProfileCode;
  pricingMode: QuotationPricingMode;
  templateData: {
    overheadPct: number;
    contingencyPct: number;
    profitPct: number;
    vatPct: number;
    sections: Array<{
      sortOrder: number;
      code: string;
      title: string;
      description?: string | null;
      pricingMode?: QuotationPricingMode | null;
      budgetCategoryCode?: string | null;
      items: Array<{
        sortOrder: number;
        code?: string | null;
        name: string;
        specification?: string | null;
        unit: string;
        quantity: number;
        areaFactor: number;
        materialUnitPrice: number;
        laborUnitPrice: number;
        machineUnitPrice: number;
        unitPrice: number;
        lineTotal: number;
        budgetCategoryCode?: string | null;
        materialCatalogId?: number | null;
        note?: string | null;
      }>;
    }>;
  };
}

export function generateQuotationTemplateCode(
  name: string,
  timestamp = Date.now(),
): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);
  const suffix = String(timestamp).slice(-4);
  return ascii ? `TPL-${ascii}-${suffix}` : `TPL-${suffix}`;
}

export function buildQuotationTemplatePayload(input: {
  code?: string | null;
  name: string;
  description?: string | null;
  profileCode: ProjectProfileCode;
  quotation: ProjectQuotationDetail;
  timestamp?: number;
}): CreateQuotationTemplateOutboundPayload {
  const cleanName = input.name.trim() || "Mẫu báo giá công ty";
  const cleanCode =
    input.code?.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, "-") ||
    generateQuotationTemplateCode(cleanName, input.timestamp);
  const computed = computeQuotationTotals(input.quotation);

  return {
    code: cleanCode,
    name: cleanName,
    description: input.description?.trim() || null,
    profileCode: input.profileCode,
    pricingMode: input.quotation.pricingMode,
    templateData: {
      overheadPct: toNonNegativeNumber(input.quotation.overheadPct, 0),
      contingencyPct: toNonNegativeNumber(input.quotation.contingencyPct, 0),
      profitPct: toNonNegativeNumber(input.quotation.profitPct, 0),
      vatPct: toNonNegativeNumber(input.quotation.vatPct, 0),
      sections: computed.sections.map((sec, sIdx) => ({
        sortOrder: sIdx + 1,
        code: sec.code?.trim() || String(sIdx + 1).padStart(2, "0"),
        title: sec.name.trim() || `Chương ${sIdx + 1}`,
        description: sec.description?.trim() || null,
        pricingMode: sec.pricingMode ?? null,
        budgetCategoryCode: sec.budgetCategoryCode?.trim() || null,
        items: sec.items.map((item, iIdx) => ({
          sortOrder: iIdx + 1,
          code: item.code?.trim() || null,
          name: item.name.trim() || "Công tác chưa đặt tên",
          specification: item.specification?.trim() || null,
          unit: item.unit.trim() || "cái",
          quantity: item.quantity,
          areaFactor: item.areaFactor,
          materialUnitPrice: item.materialUnitPrice,
          laborUnitPrice: item.laborUnitPrice,
          machineUnitPrice: item.machineUnitPrice,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          budgetCategoryCode: item.budgetCategoryCode?.trim() || null,
          materialCatalogId: item.materialCatalogId ?? null,
          note: item.note?.trim() || null,
        })),
      })),
    },
  };
}
