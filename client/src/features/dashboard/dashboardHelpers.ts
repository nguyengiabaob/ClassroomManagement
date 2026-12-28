import type { PnlAlertSeverity, PnlHealthStatus } from "../Project/projectPnlHelpers";

export interface PortfolioKpis {
  totalProjects: number;
  activeProjects: number;
  averageProgress: number;
  totalContractValue: number | null;
  totalContractValueVat?: number | null;
  totalContractValueGross?: number | null;
  totalBudgetBaseline: number;
  totalActualCost: number;
  totalActualVat?: number | null;
  totalCommittedCost: number;
  totalCommittedVat?: number | null;
  totalProjectedMargin: number | null;
  atRiskProjectsCount: number;
  overBudgetProjectsCount: number;
  totalActiveWorkers: number;
  totalLowStockItems: number;
  totalOverPlanMaterials: number;
  pendingApprovalCount: number;
}

export interface PortfolioCostBySource {
  material: number;
  labor: number;
  subcontractor: number;
  manual: number;
}

export interface PortfolioTaskSummary {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  done: number;
  overdue: number;
}

export interface PortfolioProjectRow {
  id: number;
  projectCode: string;
  name: string;
  location: string;
  status: string;
  progress: number;
  contractValue: number | null;
  contractValueVat?: number | null;
  contractValueGross?: number | null;
  budgetBaseline: number;
  actualCost: number;
  actualVatTotal?: number | null;
  committedCost: number;
  projectedMargin: number | null;
  projectedMarginPct: number | null;
  cpi: number | null;
  healthStatus: PnlHealthStatus;
  activeWorkersCount: number;
  lowStockCount: number;
  overPlanCount: number;
  overdueTasksCount: number;
}

export interface PortfolioAlertItem {
  id: string;
  severity: PnlAlertSeverity;
  category: string;
  code: string;
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  title: string;
  message: string;
  targetUrl: string;
}

export interface PortfolioSummaryData {
  kpis: PortfolioKpis;
  costBySource: PortfolioCostBySource;
  taskSummary: PortfolioTaskSummary;
  projects: PortfolioProjectRow[];
  alerts: PortfolioAlertItem[];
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

function normalizeHealth(value: unknown): PnlHealthStatus {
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

function normalizeSeverity(value: unknown): PnlAlertSeverity {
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

function normalizeSourceAmount(value: unknown): number {
  if (typeof value === "number") return toNum(value, 0);
  if (value && typeof value === "object") {
    const r = value as Record<string, unknown>;
    return toNum(r.paid ?? r.total ?? r.amount, 0);
  }
  return toNum(value, 0);
}

export function normalizePortfolioProjectRow(
  value: unknown,
): PortfolioProjectRow {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const id = Math.max(0, Math.trunc(toNum(raw.id ?? raw.projectId ?? raw.project_id, 0)));
  const budgetBaseline = toNum(
    raw.budgetBaseline ?? raw.budget_baseline ?? raw.budget,
    0,
  );
  const actualCost = toNum(
    raw.actualCost ?? raw.actual_cost ?? raw.disbursedTotal,
    0,
  );
  const contractValue = toNullableNum(raw.contractValue ?? raw.contract_value);
  const contractValueVat = toNullableNum(
    raw.contractValueVat ?? raw.contract_value_vat,
  );
  const contractValueGross = toNullableNum(
    raw.contractValueGross ?? raw.contract_value_gross,
  );
  const actualVatTotal = toNullableNum(
    raw.actualVatTotal ?? raw.actual_vat_total,
  );
  const projectedMargin = toNullableNum(
    raw.projectedMargin ?? raw.projected_margin,
  );
  const projectedMarginPct = toNullableNum(
    raw.projectedMarginPct ?? raw.projected_margin_pct,
  );

  return {
    id,
    projectCode:
      toOptStr(raw.projectCode ?? raw.project_code ?? raw.code) ??
      `PRJ-${id || 1}`,
    name: toOptStr(raw.name ?? raw.projectName ?? raw.project_name) ?? "Dự án",
    location: toOptStr(raw.location) ?? "",
    status: toOptStr(raw.status) ?? "Đang thi công",
    progress: Math.max(0, Math.min(100, Math.round(toNum(raw.progress, 0)))),
    contractValue,
    contractValueVat,
    contractValueGross,
    budgetBaseline,
    actualCost,
    actualVatTotal,
    committedCost: toNum(raw.committedCost ?? raw.committed_cost, 0),
    projectedMargin,
    projectedMarginPct,
    cpi: toNullableNum(raw.cpi),
    healthStatus: normalizeHealth(raw.healthStatus ?? raw.health_status),
    activeWorkersCount: Math.max(
      0,
      Math.trunc(
        toNum(
          raw.activeWorkersCount ??
            raw.active_workers_count ??
            raw.expectedPersonnel,
          0,
        ),
      ),
    ),
    lowStockCount: Math.max(
      0,
      Math.trunc(toNum(raw.lowStockCount ?? raw.low_stock_count, 0)),
    ),
    overPlanCount: Math.max(
      0,
      Math.trunc(toNum(raw.overPlanCount ?? raw.over_plan_count, 0)),
    ),
    overdueTasksCount: Math.max(
      0,
      Math.trunc(toNum(raw.overdueTasksCount ?? raw.overdue_tasks_count, 0)),
    ),
  };
}

export function normalizePortfolioAlert(
  value: unknown,
  index: number,
  projectCodeById?: ReadonlyMap<number, string>,
): PortfolioAlertItem {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const projectId = toNullableNum(raw.projectId ?? raw.project_id);
  const code = toOptStr(raw.code) ?? "ALERT";
  const rawCat = toOptStr(raw.category ?? raw.type)?.toUpperCase() ?? "";
  const category =
    rawCat === "MATERIAL" || code.includes("MATERIAL") || code.includes("STOCK")
      ? "material"
      : rawCat === "SCHEDULE" ||
          rawCat === "TASK" ||
          code.includes("TASK") ||
          code.includes("OVERDUE")
        ? "task"
        : rawCat === "APPROVAL" || code.includes("APPROVAL")
          ? "approval"
          : "pnl";
  const projectName = toOptStr(raw.projectName ?? raw.project_name);
  const projectCode =
    toOptStr(raw.projectCode ?? raw.project_code) ??
    (projectId !== null ? (projectCodeById?.get(projectId) ?? null) : null);
  const message = toOptStr(raw.message ?? raw.detail) ?? "";
  const title =
    toOptStr(raw.title) ??
    (projectName
      ? `${projectName}${projectCode ? ` (${projectCode})` : ""}`
      : message || "Cảnh báo danh mục");

  return {
    id:
      toOptStr(raw.id) ??
      `${code}-${projectId ?? "global"}-${index}`,
    severity: normalizeSeverity(raw.severity),
    category,
    code,
    projectId,
    projectCode,
    projectName,
    title,
    message: message || title,
    targetUrl:
      toOptStr(raw.targetUrl ?? raw.target_url) ??
      (projectId ? `/projects/${projectId}` : "/projects"),
  };
}

export function normalizePortfolioSummary(
  value: unknown,
): PortfolioSummaryData {
  const raw =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const rawKpis =
    raw.kpis && typeof raw.kpis === "object"
      ? (raw.kpis as Record<string, unknown>)
      : {};
  const rawCost =
    (raw.costBySource ?? raw.cost_by_source) &&
    typeof (raw.costBySource ?? raw.cost_by_source) === "object"
      ? ((raw.costBySource ?? raw.cost_by_source) as Record<string, unknown>)
      : {};
  const rawTasks =
    (raw.taskSummary ?? raw.task_summary) &&
    typeof (raw.taskSummary ?? raw.task_summary) === "object"
      ? ((raw.taskSummary ?? raw.task_summary) as Record<string, unknown>)
      : {};

  const projects = Array.isArray(raw.projects)
    ? raw.projects.map(normalizePortfolioProjectRow)
    : [];
  const projectCodeById = new Map<number, string>();
  for (const project of projects) {
    if (project.id > 0 && project.projectCode) {
      projectCodeById.set(project.id, project.projectCode);
    }
  }
  const alerts = Array.isArray(raw.alerts)
    ? raw.alerts
        .map((item, idx) => normalizePortfolioAlert(item, idx, projectCodeById))
        .filter((a) => Boolean(a.message || a.title))
    : [];

  return {
    kpis: {
      totalProjects: Math.max(
        0,
        Math.trunc(
          toNum(rawKpis.totalProjects ?? rawKpis.total_projects, projects.length),
        ),
      ),
      activeProjects: Math.max(
        0,
        Math.trunc(toNum(rawKpis.activeProjects ?? rawKpis.active_projects, 0)),
      ),
      averageProgress: Math.max(
        0,
        Math.min(
          100,
          Math.round(
            toNum(rawKpis.averageProgress ?? rawKpis.average_progress, 0),
          ),
        ),
      ),
      totalContractValue: toNullableNum(
        rawKpis.totalContractValue ?? rawKpis.total_contract_value,
      ),
      totalContractValueVat: toNullableNum(
        rawKpis.totalContractValueVat ?? rawKpis.total_contract_value_vat,
      ),
      totalContractValueGross: toNullableNum(
        rawKpis.totalContractValueGross ?? rawKpis.total_contract_value_gross,
      ),
      totalBudgetBaseline: toNum(
        rawKpis.totalBudgetBaseline ?? rawKpis.total_budget_baseline,
        0,
      ),
      totalActualCost: toNum(
        rawKpis.totalActualCost ?? rawKpis.total_actual_cost,
        0,
      ),
      totalActualVat: toNullableNum(
        rawKpis.totalActualVat ?? rawKpis.total_actual_vat,
      ),
      totalCommittedCost: toNum(
        rawKpis.totalCommittedCost ?? rawKpis.total_committed_cost,
        0,
      ),
      totalCommittedVat: toNullableNum(
        rawKpis.totalCommittedVat ?? rawKpis.total_committed_vat,
      ),
      totalProjectedMargin: toNullableNum(
        rawKpis.totalProjectedMargin ?? rawKpis.total_projected_margin,
      ),
      atRiskProjectsCount: Math.max(
        0,
        Math.trunc(
          toNum(rawKpis.atRiskProjectsCount ?? rawKpis.at_risk_projects_count, 0),
        ),
      ),
      overBudgetProjectsCount: Math.max(
        0,
        Math.trunc(
          toNum(
            rawKpis.overBudgetProjectsCount ??
              rawKpis.over_budget_projects_count,
            0,
          ),
        ),
      ),
      totalActiveWorkers: Math.max(
        0,
        Math.trunc(
          toNum(rawKpis.totalActiveWorkers ?? rawKpis.total_active_workers, 0),
        ),
      ),
      totalLowStockItems: Math.max(
        0,
        Math.trunc(
          toNum(rawKpis.totalLowStockItems ?? rawKpis.total_low_stock_items, 0),
        ),
      ),
      totalOverPlanMaterials: Math.max(
        0,
        Math.trunc(
          toNum(
            rawKpis.totalOverPlanMaterials ?? rawKpis.total_over_plan_materials,
            0,
          ),
        ),
      ),
      pendingApprovalCount: Math.max(
        0,
        Math.trunc(
          toNum(
            rawKpis.pendingApprovalCount ?? rawKpis.pending_approval_count,
            0,
          ),
        ),
      ),
    },
    costBySource: {
      material: normalizeSourceAmount(rawCost.material),
      labor: normalizeSourceAmount(rawCost.labor),
      subcontractor: normalizeSourceAmount(rawCost.subcontractor),
      manual: normalizeSourceAmount(rawCost.manual),
    },
    taskSummary: {
      total: Math.max(0, Math.trunc(toNum(rawTasks.total, 0))),
      todo: Math.max(0, Math.trunc(toNum(rawTasks.todo, 0))),
      inProgress: Math.max(
        0,
        Math.trunc(toNum(rawTasks.inProgress ?? rawTasks.in_progress, 0)),
      ),
      inReview: Math.max(
        0,
        Math.trunc(toNum(rawTasks.inReview ?? rawTasks.in_review, 0)),
      ),
      done: Math.max(0, Math.trunc(toNum(rawTasks.done, 0))),
      overdue: Math.max(0, Math.trunc(toNum(rawTasks.overdue, 0))),
    },
    projects,
    alerts,
  };
}

export function filterPortfolioAlerts(
  alerts: PortfolioAlertItem[],
  projects: PortfolioProjectRow[],
  projectScope: string,
  searchQuery = "",
): PortfolioAlertItem[] {
  const query = searchQuery.trim().toLocaleLowerCase("vi");
  const selectedProject =
    projectScope !== "all"
      ? (projects.find((p) => p.projectCode === projectScope) ?? null)
      : null;

  return alerts.filter((al) => {
    if (projectScope !== "all") {
      const matchesProjectId =
        selectedProject !== null &&
        al.projectId !== null &&
        al.projectId === selectedProject.id;
      const matchesProjectCode =
        Boolean(al.projectCode) && al.projectCode === projectScope;
      if (!matchesProjectId && !matchesProjectCode) {
        return false;
      }
    }
    if (query) {
      const hay =
        `${al.title} ${al.message} ${al.projectName ?? ""} ${al.projectCode ?? ""}`
          .trim()
          .toLocaleLowerCase("vi");
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

/**
 * Recomputes KPI aggregates strictly from the scoped projects list.
 * Contract value & projected margin stay `null` whenever none of the scoped
 * projects expose those fields (e.g. filtering to a SITE_ENGINEER-redacted project).
 */
export function computeScopedPortfolioKpis(
  baseKpis: PortfolioKpis,
  scopedProjects: ReadonlyArray<PortfolioProjectRow>,
): PortfolioKpis {
  const totalProjects = scopedProjects.length;
  const activeProjects = scopedProjects.filter((p) => {
    const s = p.status.trim().toLocaleLowerCase("vi");
    return (
      s.includes("đang thi công") ||
      s.includes("đang nghiệm thu") ||
      s.includes("active") ||
      s.includes("in progress")
    );
  }).length;
  const averageProgress =
    totalProjects > 0
      ? Math.round(
          scopedProjects.reduce((sum, p) => sum + p.progress, 0) / totalProjects,
        )
      : 0;
  const hasContractVal = scopedProjects.some((p) => p.contractValue !== null);
  const totalContractValue = hasContractVal
    ? scopedProjects.reduce((sum, p) => sum + (p.contractValue ?? 0), 0)
    : null;
  const hasContractVat = scopedProjects.some((p) => p.contractValueVat != null);
  const totalContractValueVat = hasContractVat
    ? scopedProjects.reduce((sum, p) => sum + (p.contractValueVat ?? 0), 0)
    : null;
  const hasContractGross = scopedProjects.some(
    (p) => p.contractValueGross != null,
  );
  const totalContractValueGross = hasContractGross
    ? scopedProjects.reduce((sum, p) => sum + (p.contractValueGross ?? 0), 0)
    : null;
  const totalBudgetBaseline = scopedProjects.reduce(
    (sum, p) => sum + p.budgetBaseline,
    0,
  );
  const totalActualCost = scopedProjects.reduce(
    (sum, p) => sum + p.actualCost,
    0,
  );
  const hasActualVat = scopedProjects.some((p) => p.actualVatTotal != null);
  const totalActualVat = hasActualVat
    ? scopedProjects.reduce((sum, p) => sum + (p.actualVatTotal ?? 0), 0)
    : null;
  const totalCommittedCost = scopedProjects.reduce(
    (sum, p) => sum + p.committedCost,
    0,
  );
  const hasMargin = scopedProjects.some((p) => p.projectedMargin !== null);
  const totalProjectedMargin = hasMargin
    ? scopedProjects.reduce((sum, p) => sum + (p.projectedMargin ?? 0), 0)
    : null;
  const atRiskProjectsCount = scopedProjects.filter(
    (p) => p.healthStatus === "AT_RISK",
  ).length;
  const overBudgetProjectsCount = scopedProjects.filter(
    (p) => p.budgetBaseline > 0 && p.actualCost > p.budgetBaseline,
  ).length;
  const totalActiveWorkers = scopedProjects.reduce(
    (sum, p) => sum + p.activeWorkersCount,
    0,
  );
  const totalLowStockItems = scopedProjects.reduce(
    (sum, p) => sum + p.lowStockCount,
    0,
  );
  const totalOverPlanMaterials = scopedProjects.reduce(
    (sum, p) => sum + p.overPlanCount,
    0,
  );

  return {
    totalProjects,
    activeProjects,
    averageProgress,
    totalContractValue,
    totalContractValueVat,
    totalContractValueGross,
    totalBudgetBaseline,
    totalActualCost,
    totalActualVat,
    totalCommittedCost,
    totalCommittedVat: null,
    totalProjectedMargin,
    atRiskProjectsCount,
    overBudgetProjectsCount,
    totalActiveWorkers,
    totalLowStockItems,
    totalOverPlanMaterials,
    pendingApprovalCount: baseKpis.pendingApprovalCount,
  };
}
