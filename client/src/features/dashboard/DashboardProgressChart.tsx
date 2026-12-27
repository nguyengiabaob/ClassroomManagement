import { AlertTriangle, BarChart3, RefreshCw } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import { getHealthStatusMeta } from "@/features/Project/projectPnlHelpers";
import type {
  PortfolioCostBySource,
  PortfolioProjectRow,
} from "./dashboardApiService";
import { formatCompactVnd } from "./useDashboardData";

interface DashboardProgressChartProps {
  projects: PortfolioProjectRow[];
  costBySource: PortfolioCostBySource;
  isScoped?: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function DashboardProgressChart({
  projects,
  costBySource,
  isScoped = false,
  loading,
  error,
  onRetry,
}: DashboardProgressChartProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const sources = [
    {
      key: "material",
      label: isEn ? "Materials" : "Vật tư",
      amount: Math.max(0, costBySource.material),
      color: "bg-[#059669]",
      dot: "bg-[#059669]",
    },
    {
      key: "labor",
      label: isEn ? "Labor & Salary" : "Nhân công & Lương",
      amount: Math.max(0, costBySource.labor),
      color: "bg-[#2563eb]",
      dot: "bg-[#2563eb]",
    },
    {
      key: "subcontractor",
      label: isEn ? "Subcontractors" : "Thầu phụ / Khoán",
      amount: Math.max(0, costBySource.subcontractor),
      color: "bg-[#d97706]",
      dot: "bg-[#d97706]",
    },
    {
      key: "manual",
      label: isEn ? "Manual / Other" : "Chi phí khác",
      amount: Math.max(0, costBySource.manual),
      color: "bg-[#64748b]",
      dot: "bg-[#64748b]",
    },
  ];
  const totalCost = sources.reduce((sum, s) => sum + s.amount, 0);

  const topProjects = [...projects]
    .sort((a, b) => b.actualCost - a.actualCost || b.progress - a.progress)
    .slice(0, 5);

  return (
    <section
      aria-labelledby="dashboard-cost-source-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <BarChart3
            className="size-4 text-[#2563eb] dark:text-[#60a5fa]"
            aria-hidden="true"
          />
          <div>
            <h2
              id="dashboard-cost-source-heading"
              className="text-sm font-semibold text-foreground"
            >
              {isEn
                ? "Portfolio Cost Breakdown & Site Progress"
                : "Cơ cấu chi phí 4 nguồn & Tiến độ công trình"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isEn
                ? "Live spend distribution across Materials, Labor, Subcontractors, and Manual expenses"
                : "Tỷ trọng thực chi toàn danh mục theo Vật tư, Nhân công, Thầu phụ và Thủ công"}
            </p>
          </div>
        </div>
        {isScoped && (
          <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
            {isEn ? "Cost breakdown: Portfolio-wide" : "Cơ cấu chi phí: Toàn danh mục"}
          </span>
        )}
      </div>

      <div className="space-y-5 p-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-3 w-full rounded-full bg-muted" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-muted" />
              ))}
            </div>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-4 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>{isEn ? "Retry" : "Thử lại"}</span>
            </Button>
          </div>
        ) : (
          <>
            {/* 100% Stacked 4-Source Bar */}
            <div className="space-y-3">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                {totalCost > 0 &&
                  sources.map((src) => {
                    const pct = (src.amount / totalCost) * 100;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={src.key}
                        className={`h-full ${src.color}`}
                        style={{ width: `${pct}%` }}
                        title={`${src.label}: ${formatCompactVnd(src.amount, language)} (${Math.round(pct)}%)`}
                      />
                    );
                  })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {sources.map((src) => {
                  const pct =
                    totalCost > 0
                      ? Math.round((src.amount / totalCost) * 1000) / 10
                      : 0;
                  return (
                    <div
                      key={src.key}
                      className="rounded-lg border border-border bg-muted/20 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <span
                            className={`size-2 shrink-0 rounded-full ${src.dot}`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{src.label}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{pct}%</span>
                      </div>
                      <strong className="mt-1 block text-xs font-bold text-foreground tabular-nums">
                        {formatCompactVnd(src.amount, language)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Projects Progress Bars */}
            {topProjects.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="text-xs font-semibold text-muted-foreground">
                  {isEn
                    ? "Top Projects by Actual Cost & Progress"
                    : "Tiến độ & Thực chi các công trình nổi bật"}
                </h3>
                {topProjects.map((project) => {
                  const healthMeta = getHealthStatusMeta(
                    project.healthStatus,
                    isEn,
                  );
                  const clamped = Math.max(0, Math.min(100, project.progress));
                  return (
                    <div key={project.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <Link
                          to={`/projects/${project.id}`}
                          className="min-w-0 truncate font-medium text-foreground hover:text-[#1d4ed8] hover:underline dark:hover:text-[#60a5fa]"
                        >
                          {project.name}
                          <span className="ml-1.5 text-[11px] text-muted-foreground">
                            {project.projectCode}
                          </span>
                        </Link>
                        <div className="flex shrink-0 items-center gap-2 tabular-nums">
                          <span className="text-[11px] text-muted-foreground">
                            {formatCompactVnd(project.actualCost, language)} /{" "}
                            {formatCompactVnd(project.budgetBaseline, language)}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${
                              healthMeta.tone === "healthy"
                                ? "bg-[#ecfdf5] text-[#047857] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                                : healthMeta.tone === "watch"
                                  ? "bg-[#fffbeb] text-[#b45309] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                                  : healthMeta.tone === "at_risk"
                                    ? "bg-[#fff1f2] text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                    : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {clamped}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${
                            healthMeta.tone === "at_risk"
                              ? "bg-[#e11d48]"
                              : healthMeta.tone === "watch"
                                ? "bg-[#d97706]"
                                : "bg-[#2563eb]"
                          }`}
                          style={{ width: `${clamped}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
