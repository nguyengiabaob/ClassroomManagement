import { AlertTriangle, ArrowRight, Building2, RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  formatCpi,
  getHealthStatusMeta,
} from "@/features/Project/projectPnlHelpers";
import type { PortfolioProjectRow } from "./dashboardApiService";
import { formatCompactVnd } from "./useDashboardData";

interface DashboardProjectsProps {
  projects: PortfolioProjectRow[];
  showFinancialColumns?: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function DashboardProjects({
  projects,
  showFinancialColumns,
  loading,
  error,
  onRetry,
}: DashboardProjectsProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const navigate = useNavigate();
  const canShowContractAndMargin =
    showFinancialColumns ??
    projects.some(
      (p) => p.contractValue !== null || p.projectedMargin !== null,
    );

  return (
    <section
      aria-labelledby="dashboard-projects-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Building2
            className="size-4 text-[#855f1b] dark:text-[#deb975]"
            aria-hidden="true"
          />
          <div>
            <h2
              id="dashboard-projects-heading"
              className="text-sm font-semibold text-foreground"
            >
              {isEn
                ? "Portfolio Project P&L & Health"
                : "Bảng theo dõi Lãi/Lỗ (P&L) & Sức khỏe Công trình"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {loading
                ? isEn
                  ? "Loading live project portfolio..."
                  : "Đang tải danh sách công trình..."
                : `${projects.length} ${isEn ? "projects in view — click any row to inspect details" : "dự án — nhấn vào từng dòng để mở chi tiết dự án"}`}
            </p>
          </div>
        </div>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#855f1b] hover:underline dark:text-[#deb975]"
        >
          <span>{isEn ? "All projects" : "Xem tất cả"}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3 p-5" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded bg-muted" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-4 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]">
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
        </div>
      ) : projects.length === 0 ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          {isEn
            ? "No projects match the current filter."
            : "Không có công trình nào khớp bộ lọc hiện tại."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground">
                <th className="px-4 py-2.5">
                  {isEn ? "Project" : "Công trình"}
                </th>
                <th className="px-3 py-2.5">
                  {isEn ? "Health" : "Sức khỏe"}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {isEn ? "Progress" : "Tiến độ"}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {canShowContractAndMargin
                    ? isEn
                      ? "Contract (Net) / Budget"
                      : "HĐ (Net) / Dự toán"
                    : isEn
                      ? "Budget Baseline"
                      : "Dự toán gốc"}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {isEn ? "Actual Cost (Net)" : "Thực chi (Net)"}
                </th>
                {canShowContractAndMargin && (
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Proj. Margin" : "Lãi dự kiến"}
                  </th>
                )}
                {canShowContractAndMargin && (
                  <th className="px-3 py-2.5 text-right">CPI</th>
                )}
                <th className="px-4 py-2.5 text-right">
                  {isEn ? "Crew" : "Nhân sự"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {projects.map((p) => {
                const healthMeta = getHealthStatusMeta(p.healthStatus, isEn);
                return (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    role="link"
                    onClick={() => navigate(`/projects/${p.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/projects/${p.id}`);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-muted/30 focus-visible:bg-muted/40 focus-visible:outline-none"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {p.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{p.projectCode}</span>
                        <span>·</span>
                        <span>{p.status}</span>
                        {p.overdueTasksCount > 0 && (
                          <span className="font-semibold text-[#be123c] dark:text-[#fda4af]">
                            · {p.overdueTasksCount}{" "}
                            {isEn ? "overdue" : "trễ hạn"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                          healthMeta.tone === "healthy"
                            ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                            : healthMeta.tone === "watch"
                              ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                              : healthMeta.tone === "at_risk"
                                ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                : "border-border bg-muted text-muted-foreground"
                        }`}
                      >
                        {healthMeta.shortLabel}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-foreground">
                      {p.progress}%
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {canShowContractAndMargin ? (
                        <>
                          <div className="text-foreground">
                            {p.contractValue !== null
                              ? formatCompactVnd(p.contractValue, language)
                              : "—"}
                          </div>
                          <div className="text-[10.5px]">
                            {isEn ? "Bud:" : "ĐT:"}{" "}
                            {formatCompactVnd(p.budgetBaseline, language)}
                          </div>
                        </>
                      ) : (
                        <div className="text-foreground">
                          {formatCompactVnd(p.budgetBaseline, language)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-foreground">
                      <div>{formatCompactVnd(p.actualCost, language)}</div>
                      {p.actualVatTotal != null && p.actualVatTotal > 0 && (
                        <div className="text-[10.5px] font-normal text-muted-foreground">
                          VAT: {formatCompactVnd(p.actualVatTotal, language)}
                        </div>
                      )}
                    </td>
                    {canShowContractAndMargin && (
                      <td
                        className={`px-3 py-3 text-right font-semibold ${
                          p.projectedMargin === null
                            ? "text-muted-foreground"
                            : p.projectedMargin < 0
                              ? "text-[#be123c] dark:text-[#fda4af]"
                              : "text-[#047857] dark:text-[#6ee7b7]"
                        }`}
                      >
                        {p.projectedMargin !== null
                          ? `${p.projectedMargin > 0 ? "+" : ""}${formatCompactVnd(p.projectedMargin, language)}`
                          : "—"}
                      </td>
                    )}
                    {canShowContractAndMargin && (
                      <td className="px-3 py-3 text-right font-semibold text-foreground">
                        {formatCpi(p.cpi, isEn)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right text-muted-foreground">
                      {p.activeWorkersCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
