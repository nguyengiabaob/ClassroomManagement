export type PnlHealthStatus = "HEALTHY" | "WATCH" | "AT_RISK" | "NO_DATA";

export type PnlAlertSeverity = "CRITICAL" | "WARNING" | "INFO";

export interface PnlAlertItem {
  severity: PnlAlertSeverity;
  code: string;
  message: string;
}

export interface CostSourcePair {
  paid: number;
  approved: number;
}

export interface PnlCostBySource {
  material: CostSourcePair;
  labor: CostSourcePair;
  subcontractor: CostSourcePair;
  manual: CostSourcePair;
}

export interface PnlCategoryVarianceItem {
  allocationId: number | null;
  categoryCode: string;
  name: string;
  budgetAmount: number;
  actualAmount: number;
  approvedAmount: number;
  variance: number;
  variancePct: number;
  utilizationPct: number;
  isOverBudget: boolean;
}

export interface PnlMilestoneCostItem {
  milestoneId: number | null;
  code: string;
  title: string;
  progress: number;
  derivedStatus: string | null;
  isOverdue: boolean;
  spentAmount: number;
  approvedAmount: number;
  materialCost: number;
  laborCost: number;
  subcontractorCost: number;
  manualCost: number;
  totalCost: number;
}

export interface PnlMonthlySpendPoint {
  month: string;
  material: number;
  labor: number;
  subcontractor: number;
  manual: number;
  total: number;
}

export interface ProjectPnlData {
  projectId: number;
  projectName: string;
  projectCode: string;
  progress: number;
  currency: string;
  contractValue: number | null;
  contractValueVat?: number | null;
  contractValueGross?: number | null;
  budgetBaseline: number;
  actualCost: number;
  actualVatTotal?: number;
  committedCost: number;
  committedVatTotal?: number;
  subcontractRemaining: number;
  totalExposure: number;
  earnedValue: number;
  cpi: number | null;
  eac: number | null;
  costVariance: number;
  targetMargin: number | null;
  targetMarginPct: number | null;
  currentMargin: number | null;
  projectedMargin: number | null;
  projectedMarginPct: number | null;
  healthStatus: PnlHealthStatus;
  alerts: PnlAlertItem[];
  costBySource: PnlCostBySource;
  categoryVariance: PnlCategoryVarianceItem[];
  milestoneCostBreakdown: PnlMilestoneCostItem[];
  monthlySpendSeries: PnlMonthlySpendPoint[];
}

function toNum(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toOptStr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function normalizePnlHealthStatus(value: unknown): PnlHealthStatus {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "HEALTHY":
      return "HEALTHY";
    case "WATCH":
      return "WATCH";
    case "AT_RISK":
      return "AT_RISK";
    case "NO_DATA":
    default:
      return "NO_DATA";
  }
}

export function normalizeAlertSeverity(value: unknown): PnlAlertSeverity {
  switch (String(value ?? "").trim().toUpperCase()) {
    case "CRITICAL":
    case "DANGER":
    case "URGENT":
    case "ERROR":
    case "HIGH":
      return "CRITICAL";
    case "WARNING":
    case "WARN":
    case "MEDIUM":
      return "WARNING";
    case "INFO":
    default:
      return "INFO";
  }
}

function normalizeCostSourcePair(value: unknown): CostSourcePair {
  if (typeof value === "number") {
    return { paid: toNum(value, 0), approved: 0 };
  }
  if (!value || typeof value !== "object") {
    return { paid: 0, approved: 0 };
  }
  const raw = value as Record<string, unknown>;
  return {
    paid: toNum(raw.paid, 0),
    approved: toNum(raw.approved, 0),
  };
}

export function normalizePnlCostBySource(value: unknown): PnlCostBySource {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    material: normalizeCostSourcePair(raw.material),
    labor: normalizeCostSourcePair(raw.labor),
    subcontractor: normalizeCostSourcePair(raw.subcontractor),
    manual: normalizeCostSourcePair(raw.manual),
  };
}

export function normalizeCategoryVarianceItem(
  value: unknown,
): PnlCategoryVarianceItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const budgetAmount = toNum(
    raw.budgetAmount ??
      raw.budget_amount ??
      raw.allocatedAmount ??
      raw.allocated_amount,
    0,
  );
  const actualAmount = toNum(
    raw.actualAmount ?? raw.actual_amount ?? raw.spentAmount ?? raw.spent_amount,
    0,
  );
  const approvedAmount = toNum(raw.approvedAmount ?? raw.approved_amount, 0);
  const variance = toNum(raw.variance, budgetAmount - actualAmount);
  const utilizationPct =
    raw.utilizationPct !== undefined || raw.utilization_pct !== undefined
      ? toNum(raw.utilizationPct ?? raw.utilization_pct, 0)
      : budgetAmount > 0
        ? Math.round((actualAmount / budgetAmount) * 1000) / 10
        : 0;
  const variancePct =
    raw.variancePct !== undefined || raw.variance_pct !== undefined
      ? toNum(raw.variancePct ?? raw.variance_pct, 0)
      : budgetAmount > 0
        ? Math.round(((actualAmount - budgetAmount) / budgetAmount) * 1000) / 10
        : 0;

  return {
    allocationId: toNullableNum(raw.allocationId ?? raw.allocation_id ?? raw.id),
    categoryCode:
      toOptStr(raw.categoryCode ?? raw.category_code ?? raw.code) ?? "CAT",
    name: toOptStr(raw.name ?? raw.categoryName) ?? "Hạng mục ngân sách",
    budgetAmount,
    actualAmount,
    approvedAmount,
    variance,
    variancePct,
    utilizationPct,
    isOverBudget: Boolean(
      raw.isOverBudget ??
        raw.is_over_budget ??
        (budgetAmount > 0 ? actualAmount > budgetAmount : actualAmount > 0),
    ),
  };
}

export function normalizeMilestoneCostItem(value: unknown): PnlMilestoneCostItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const materialCost = toNum(
    raw.materialCost ?? raw.material_cost ?? raw.material,
    0,
  );
  const laborCost = toNum(raw.laborCost ?? raw.labor_cost ?? raw.labor, 0);
  const subcontractorCost = toNum(
    raw.subcontractorCost ?? raw.subcontractor_cost ?? raw.subcontractor,
    0,
  );
  const manualCost = toNum(raw.manualCost ?? raw.manual_cost ?? raw.manual, 0);
  const sourceSum = materialCost + laborCost + subcontractorCost + manualCost;
  const spentAmount = toNum(
    raw.spentAmount ?? raw.spent_amount ?? raw.totalCost ?? raw.total_cost,
    sourceSum,
  );
  const approvedAmount = toNum(raw.approvedAmount ?? raw.approved_amount, 0);
  const totalCost = toNum(
    raw.totalCost ?? raw.total_cost ?? raw.total,
    spentAmount + approvedAmount,
  );

  return {
    milestoneId: toNullableNum(raw.milestoneId ?? raw.milestone_id ?? raw.id),
    code: toOptStr(raw.code ?? raw.milestoneCode ?? raw.milestone_code) ?? "CHUNG",
    title:
      toOptStr(raw.title ?? raw.milestoneTitle ?? raw.milestone_title) ??
      "Chi phí chung dự án",
    progress: Math.max(
      0,
      Math.min(
        100,
        Math.round(
          toNum(
            raw.computedProgress ?? raw.computed_progress ?? raw.progress,
            0,
          ),
        ),
      ),
    ),
    derivedStatus: toOptStr(raw.derivedStatus ?? raw.derived_status),
    isOverdue: Boolean(raw.isOverdue ?? raw.is_overdue ?? false),
    spentAmount,
    approvedAmount,
    materialCost,
    laborCost,
    subcontractorCost,
    manualCost,
    totalCost,
  };
}

export function normalizeMonthlySpendPoint(
  value: unknown,
): PnlMonthlySpendPoint {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const material = toNum(raw.material, 0);
  const labor = toNum(raw.labor, 0);
  const subcontractor = toNum(raw.subcontractor, 0);
  const manual = toNum(raw.manual, 0);
  return {
    month: toOptStr(raw.month) ?? "",
    material,
    labor,
    subcontractor,
    manual,
    total: toNum(raw.total, material + labor + subcontractor + manual),
  };
}

export function normalizeProjectPnl(value: unknown): ProjectPnlData {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  const rawAlerts = Array.isArray(raw.alerts) ? raw.alerts : [];
  const alerts: PnlAlertItem[] = rawAlerts
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const r = item as Record<string, unknown>;
      return {
        severity: normalizeAlertSeverity(r.severity),
        code: toOptStr(r.code) ?? "ALERT",
        message: toOptStr(r.message) ?? "",
      };
    })
    .filter((a) => Boolean(a.message));

  const rawCategories =
    raw.categoryVariance ?? raw.category_variance ?? [];
  const rawMilestones =
    raw.milestoneCostBreakdown ?? raw.milestone_cost_breakdown ?? [];
  const rawMonthly =
    raw.monthlySpendSeries ?? raw.monthly_spend_series ?? [];

  const actualCost = toNum(raw.actualCost ?? raw.actual_cost, 0);
  const committedCost = toNum(raw.committedCost ?? raw.committed_cost, 0);
  const subcontractRemaining = toNum(
    raw.subcontractRemaining ?? raw.subcontract_remaining,
    0,
  );
  const totalExposure = toNum(
    raw.totalExposure ?? raw.total_exposure,
    actualCost + committedCost + subcontractRemaining,
  );

  return {
    projectId: Math.max(
      0,
      Math.trunc(toNum(raw.projectId ?? raw.project_id, 0)),
    ),
    projectName:
      toOptStr(raw.projectName ?? raw.project_name) ?? "Dự án công trình",
    projectCode: toOptStr(raw.projectCode ?? raw.project_code) ?? "",
    progress: Math.max(0, Math.min(100, Math.round(toNum(raw.progress, 0)))),
    currency: toOptStr(raw.currency) ?? "VND",
    contractValue: toNullableNum(raw.contractValue ?? raw.contract_value),
    contractValueVat: toNullableNum(
      raw.contractValueVat ?? raw.contract_value_vat,
    ),
    contractValueGross: toNullableNum(
      raw.contractValueGross ?? raw.contract_value_gross,
    ),
    budgetBaseline: toNum(raw.budgetBaseline ?? raw.budget_baseline, 0),
    actualCost,
    actualVatTotal: toNum(raw.actualVatTotal ?? raw.actual_vat_total, 0),
    committedCost,
    committedVatTotal: toNum(
      raw.committedVatTotal ?? raw.committed_vat_total,
      0,
    ),
    subcontractRemaining,
    totalExposure,
    earnedValue: toNum(raw.earnedValue ?? raw.earned_value, 0),
    cpi: toNullableNum(raw.cpi),
    eac: toNullableNum(raw.eac),
    costVariance: toNum(raw.costVariance ?? raw.cost_variance, 0),
    targetMargin: toNullableNum(raw.targetMargin ?? raw.target_margin),
    targetMarginPct: toNullableNum(raw.targetMarginPct ?? raw.target_margin_pct),
    currentMargin: toNullableNum(raw.currentMargin ?? raw.current_margin),
    projectedMargin: toNullableNum(raw.projectedMargin ?? raw.projected_margin),
    projectedMarginPct: toNullableNum(
      raw.projectedMarginPct ?? raw.projected_margin_pct,
    ),
    healthStatus: normalizePnlHealthStatus(
      raw.healthStatus ?? raw.health_status,
    ),
    alerts,
    costBySource: normalizePnlCostBySource(
      raw.costBySource ?? raw.cost_by_source,
    ),
    categoryVariance: Array.isArray(rawCategories)
      ? rawCategories.map(normalizeCategoryVarianceItem)
      : [],
    milestoneCostBreakdown: Array.isArray(rawMilestones)
      ? rawMilestones.map(normalizeMilestoneCostItem)
      : [],
    monthlySpendSeries: Array.isArray(rawMonthly)
      ? rawMonthly
          .map(normalizeMonthlySpendPoint)
          .filter((pt) => Boolean(pt.month))
      : [],
  };
}

// ==================== DISPLAY & FORMATTING HELPERS ====================

export function getHealthStatusMeta(
  status: PnlHealthStatus,
  isEn = false,
): {
  label: string;
  shortLabel: string;
  tone: "healthy" | "watch" | "at_risk" | "no_data";
  summary: string;
} {
  switch (status) {
    case "HEALTHY":
      return {
        label: isEn ? "Healthy · On Budget" : "Khỏe mạnh · Đúng dự toán",
        shortLabel: isEn ? "Healthy" : "Tốt",
        tone: "healthy",
        summary: isEn
          ? "Cost performance and projected margin are within target thresholds."
          : "Hiệu suất chi phí và biên lợi nhuận dự kiến đang trong ngưỡng mục tiêu.",
      };
    case "WATCH":
      return {
        label: isEn ? "Watch · Margin Pressure" : "Cần theo dõi · Áp lực chi phí",
        shortLabel: isEn ? "Watch" : "Theo dõi",
        tone: "watch",
        summary: isEn
          ? "Spend rate or category variance is approaching baseline limits."
          : "Tốc độ chi phí hoặc chênh lệch hạng mục đang tiệm cận giới hạn dự toán.",
      };
    case "AT_RISK":
      return {
        label: isEn ? "At Risk · Cost Overrun" : "Nguy cơ lỗ · Vượt dự toán",
        shortLabel: isEn ? "At Risk" : "Nguy cơ",
        tone: "at_risk",
        summary: isEn
          ? "Projected final cost exceeds baseline or erodes target profit margin."
          : "Chi phí dự báo cuối kỳ vượt dự toán gốc hoặc có nguy cơ lỗ hợp đồng.",
      };
    case "NO_DATA":
    default:
      return {
        label: isEn ? "Insufficient Data" : "Chưa đủ dữ liệu P&L",
        shortLabel: isEn ? "No Data" : "Chưa có",
        tone: "no_data",
        summary: isEn
          ? "Record expenses, labor settlements, or progress to calculate EVM & P&L."
          : "Cần ghi nhận chi phí thực tế, tiến độ hoặc giá trị hợp đồng để tính EVM & P&L.",
      };
  }
}

export function formatCpi(cpi: number | null, isEn = false): string {
  if (cpi === null || !Number.isFinite(cpi)) return "—";
  return new Intl.NumberFormat(isEn ? "en-US" : "vi-VN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cpi);
}

export function getCpiInterpretation(
  cpi: number | null,
  isEn = false,
): { label: string; tone: "healthy" | "watch" | "at_risk" | "no_data" } {
  if (cpi === null || !Number.isFinite(cpi)) {
    return {
      label: isEn ? "No baseline/spend yet" : "Chưa đủ dữ liệu tính CPI",
      tone: "no_data",
    };
  }
  if (cpi >= 1.0) {
    return {
      label: isEn ? "Under budget (efficient)" : "Tiết kiệm chi phí (hiệu quả)",
      tone: "healthy",
    };
  }
  if (cpi >= 0.9) {
    return {
      label: isEn ? "Slightly over pace" : "Chi phí hơi cao hơn tiến độ",
      tone: "watch",
    };
  }
  return {
    label: isEn ? "Significant cost overrun" : "Chi phí vượt mạnh so với tiến độ",
    tone: "at_risk",
  };
}

export function formatSignedPct(pct: number | null, isEn = false): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  const prefix = pct > 0 ? "+" : "";
  const formatted = new Intl.NumberFormat(isEn ? "en-US" : "vi-VN", {
    maximumFractionDigits: 1,
  }).format(pct);
  return `${prefix}${formatted}%`;
}

export function formatSignedVnd(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return "—";
  const rounded = Math.round(amount);
  const prefix = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return `${prefix}${new Intl.NumberFormat("vi-VN").format(Math.abs(rounded))} đ`;
}

export function formatMonthShort(yearMonth: string): string {
  const [y, m] = yearMonth.split("-");
  if (!y || !m) return yearMonth;
  return `T${Number(m)}/${y.slice(-2)}`;
}
