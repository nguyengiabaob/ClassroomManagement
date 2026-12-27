import { useCallback, useEffect, useMemo, useState } from "react";
import {
  filterPortfolioAlerts,
  getDashboardError,
  getPortfolioSummary,
  type PortfolioAlertItem,
  type PortfolioCostBySource,
  type PortfolioKpis,
  type PortfolioProjectRow,
  type PortfolioSummaryData,
  type PortfolioTaskSummary,
} from "./dashboardApiService";

export interface DashboardProjectOption {
  id: number;
  code: string;
  name: string;
}

export interface DashboardDataResult {
  portfolio: PortfolioSummaryData | null;
  scopedProjects: PortfolioProjectRow[];
  scopedAlerts: PortfolioAlertItem[];
  projectOptions: DashboardProjectOption[];
  kpis: PortfolioKpis;
  costBySource: PortfolioCostBySource;
  taskSummary: PortfolioTaskSummary;
  scopedOverdueTasks: number;
  isScoped: boolean;
  loading: boolean;
  error: string | null;
  isRefreshing: boolean;
  lastUpdated: Date;
  refresh: () => void;
}

const EMPTY_KPIS: PortfolioKpis = {
  totalProjects: 0,
  activeProjects: 0,
  averageProgress: 0,
  totalContractValue: 0,
  totalBudgetBaseline: 0,
  totalActualCost: 0,
  totalCommittedCost: 0,
  totalProjectedMargin: 0,
  atRiskProjectsCount: 0,
  overBudgetProjectsCount: 0,
  totalActiveWorkers: 0,
  totalLowStockItems: 0,
  totalOverPlanMaterials: 0,
  pendingApprovalCount: 0,
};

const EMPTY_COST_BY_SOURCE: PortfolioCostBySource = {
  material: 0,
  labor: 0,
  subcontractor: 0,
  manual: 0,
};

const EMPTY_TASK_SUMMARY: PortfolioTaskSummary = {
  total: 0,
  todo: 0,
  inProgress: 0,
  inReview: 0,
  done: 0,
  overdue: 0,
};

export function formatCompactVnd(amount: number, lang: string): string {
  if (!Number.isFinite(amount) || amount === 0) return "0 đ";
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const isEn = lang.toLowerCase().startsWith("en");
  const locale = isEn ? "en-US" : "vi-VN";
  if (abs >= 1_000_000_000) {
    const billions = abs / 1_000_000_000;
    const formatted = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
    }).format(billions);
    return `${sign}${formatted}${isEn ? "B đ" : " tỷ đ"}`;
  }
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const formatted = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }).format(millions);
    return `${sign}${formatted}${isEn ? "M đ" : " tr đ"}`;
  }
  return `${sign}${new Intl.NumberFormat(locale).format(Math.round(abs))} đ`;
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase("vi");
}

export function useDashboardData({
  projectScope,
  searchQuery,
  isEn = false,
}: {
  projectScope: string;
  searchQuery: string;
  isEn?: boolean;
}): DashboardDataResult {
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState<{
    tick: number;
    portfolio: PortfolioSummaryData | null;
    error: string | null;
    lastUpdated: Date;
  }>({
    tick: -1,
    portfolio: null,
    error: null,
    lastUpdated: new Date(),
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const data = await getPortfolioSummary(controller.signal);
        if (active && !controller.signal.aborted) {
          setState({
            tick: reloadTick,
            portfolio: data,
            error: null,
            lastUpdated: new Date(),
          });
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setState((prev) => ({
            tick: reloadTick,
            portfolio: prev.portfolio,
            error: getDashboardError(err, isEn),
            lastUpdated: new Date(),
          }));
        }
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadTick, isEn]);

  const loading = state.tick !== reloadTick && !state.portfolio;
  const isRefreshing = state.tick !== reloadTick && Boolean(state.portfolio);

  const refresh = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  const query = normalizeText(searchQuery);
  const allProjects = useMemo(
    () => state.portfolio?.projects ?? [],
    [state.portfolio],
  );
  const allAlerts = useMemo(
    () => state.portfolio?.alerts ?? [],
    [state.portfolio],
  );

  const projectOptions = useMemo<DashboardProjectOption[]>(
    () =>
      allProjects.map((p) => ({
        id: p.id,
        code: p.projectCode,
        name: p.name,
      })),
    [allProjects],
  );

  const scopedProjects = useMemo(() => {
    return allProjects.filter((p) => {
      if (projectScope !== "all" && p.projectCode !== projectScope) return false;
      if (query) {
        const hay = normalizeText(
          `${p.name} ${p.projectCode} ${p.location} ${p.status}`,
        );
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [allProjects, projectScope, query]);

  const scopedAlerts = useMemo(
    () => filterPortfolioAlerts(allAlerts, allProjects, projectScope, searchQuery),
    [allAlerts, allProjects, projectScope, searchQuery],
  );

  const isScoped = projectScope !== "all" || Boolean(query);

  const scopedOverdueTasks = useMemo(() => {
    if (!state.portfolio) return 0;
    if (!isScoped) return state.portfolio.taskSummary.overdue;
    return scopedProjects.reduce((sum, p) => sum + p.overdueTasksCount, 0);
  }, [state.portfolio, isScoped, scopedProjects]);

  const kpis = useMemo<PortfolioKpis>(() => {
    if (!state.portfolio) return EMPTY_KPIS;
    const isUnfiltered = projectScope === "all" && !query;
    if (isUnfiltered) return state.portfolio.kpis;

    const totalProjects = scopedProjects.length;
    const activeProjects = scopedProjects.filter((p) => {
      const s = normalizeText(p.status);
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
            scopedProjects.reduce((sum, p) => sum + p.progress, 0) /
              totalProjects,
          )
        : 0;
    const totalContractValue = scopedProjects.reduce(
      (sum, p) => sum + (p.contractValue ?? 0),
      0,
    );
    const totalBudgetBaseline = scopedProjects.reduce(
      (sum, p) => sum + p.budgetBaseline,
      0,
    );
    const totalActualCost = scopedProjects.reduce(
      (sum, p) => sum + p.actualCost,
      0,
    );
    const totalCommittedCost = scopedProjects.reduce(
      (sum, p) => sum + p.committedCost,
      0,
    );
    const totalProjectedMargin = scopedProjects.reduce(
      (sum, p) => sum + (p.projectedMargin ?? 0),
      0,
    );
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
      totalBudgetBaseline,
      totalActualCost,
      totalCommittedCost,
      totalProjectedMargin,
      atRiskProjectsCount,
      overBudgetProjectsCount,
      totalActiveWorkers,
      totalLowStockItems,
      totalOverPlanMaterials,
      pendingApprovalCount: state.portfolio.kpis.pendingApprovalCount,
    };
  }, [state.portfolio, projectScope, query, scopedProjects]);

  return {
    portfolio: state.portfolio,
    scopedProjects,
    scopedAlerts,
    projectOptions,
    kpis,
    costBySource: state.portfolio?.costBySource ?? EMPTY_COST_BY_SOURCE,
    taskSummary: state.portfolio?.taskSummary ?? EMPTY_TASK_SUMMARY,
    scopedOverdueTasks,
    isScoped,
    loading,
    error: state.error,
    isRefreshing,
    lastUpdated: state.lastUpdated,
    refresh,
  };
}
