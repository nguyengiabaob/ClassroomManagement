import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Package,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { PortfolioKpis } from "./dashboardApiService";
import { formatCompactVnd } from "./useDashboardData";

interface DashboardKpiStripProps {
  kpis: PortfolioKpis;
  scopedOverdueTasks: number;
  isScoped?: boolean;
  loading: boolean;
  error: string | null;
}

function MetricSkeleton() {
  return (
    <div className="mt-2 h-7 w-28 rounded bg-muted" aria-hidden="true" />
  );
}

export function DashboardKpiStrip({
  kpis,
  scopedOverdueTasks,
  isScoped = false,
  loading,
  error,
}: DashboardKpiStripProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const unavailable = Boolean(error) && !loading;
  const hasRisk =
    kpis.atRiskProjectsCount > 0 || kpis.overBudgetProjectsCount > 0;
  const materialIssues = kpis.totalLowStockItems + kpis.totalOverPlanMaterials;
  const showContractKpi =
    loading || unavailable || kpis.totalContractValue !== null;
  const showMarginKpi =
    loading || unavailable || kpis.totalProjectedMargin !== null;
  const hideFinancialMargins = !showContractKpi && !showMarginKpi;

  return (
    <section
      aria-label={isEn ? "Portfolio Financial KPIs" : "Chỉ số tài chính danh mục"}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div
        className={`grid grid-cols-1 divide-y divide-border sm:grid-cols-2 lg:divide-y-0 ${
          hideFinancialMargins ? "lg:grid-cols-4" : "lg:grid-cols-3"
        }`}
      >
        {/* 1. Total Contract Value (hidden when omitted for SITE_ENGINEER) */}
        {showContractKpi && (
          <div className="flex flex-col justify-between border-b border-border p-4 sm:border-r">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {isScoped
                  ? isEn
                    ? "Project Contract Value (Net)"
                    : "Giá trị HĐ trước VAT (đang lọc)"
                  : isEn
                    ? "Total Contract Value (Net)"
                    : "Tổng giá trị HĐ (Trước VAT)"}
              </span>
              <Wallet
                className="size-4 text-[#855f1b] dark:text-[#deb975]"
                aria-hidden="true"
              />
            </div>
            {loading ? (
              <MetricSkeleton />
            ) : unavailable || kpis.totalContractValue === null ? (
              <div className="mt-2 text-[22px] text-muted-foreground">—</div>
            ) : (
              <div className="mt-2 text-[22px] font-bold tracking-tight text-foreground tabular-nums">
                {formatCompactVnd(kpis.totalContractValue, language)}
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              {!unavailable &&
              kpis.totalContractValueVat != null &&
              kpis.totalContractValueVat > 0 ? (
                <>
                  VAT: {formatCompactVnd(kpis.totalContractValueVat, language)}
                  {kpis.totalContractValueGross != null && (
                    <>
                      {" · "}
                      {isEn ? "Gross:" : "Gồm VAT:"}{" "}
                      <strong className="text-foreground">
                        {formatCompactVnd(kpis.totalContractValueGross, language)}
                      </strong>
                    </>
                  )}
                </>
              ) : (
                <>
                  {isEn ? "Budget baseline:" : "Dự toán gốc:"}{" "}
                  <strong className="text-foreground">
                    {unavailable
                      ? "—"
                      : formatCompactVnd(kpis.totalBudgetBaseline, language)}
                  </strong>{" "}
                  · {kpis.activeProjects}/{kpis.totalProjects}{" "}
                  {isEn ? "active" : "đang thi công"}
                </>
              )}
            </p>
          </div>
        )}

        {/* 2. Total Actual Spend & Committed */}
        <div
          className={`flex flex-col justify-between border-b border-border p-4 lg:border-r ${
            hideFinancialMargins ? "lg:border-b-0 sm:border-r" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {isScoped
                ? isEn
                  ? "Scoped Actual Cost (Net)"
                  : "Thực chi dự án (Trước VAT)"
                : isEn
                  ? "Total Actual Cost (Net)"
                  : "Tổng thực chi (Trước VAT)"}
            </span>
            <Coins
              className="size-4 text-[#2563eb] dark:text-[#60a5fa]"
              aria-hidden="true"
            />
          </div>
          {loading ? (
            <MetricSkeleton />
          ) : unavailable ? (
            <div className="mt-2 text-[22px] text-muted-foreground">—</div>
          ) : (
            <div className="mt-2 text-[22px] font-bold tracking-tight text-[#1d4ed8] tabular-nums dark:text-[#93c5fd]">
              {formatCompactVnd(kpis.totalActualCost, language)}
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">
            {isEn ? "Committed:" : "Chờ chi:"}{" "}
            <strong className="text-foreground">
              {unavailable
                ? "—"
                : formatCompactVnd(kpis.totalCommittedCost, language)}
            </strong>
            {!unavailable &&
            kpis.totalActualVat != null &&
            kpis.totalActualVat > 0 ? (
              <>
                {" · "}VAT:{" "}
                {formatCompactVnd(kpis.totalActualVat, language)}
              </>
            ) : (
              <>
                {" · "}
                {isEn ? "Avg progress:" : "Tiến độ TB:"} {kpis.averageProgress}%
              </>
            )}
          </p>
        </div>

        {/* 3. Total Projected Gross Margin (hidden when omitted for SITE_ENGINEER) */}
        {showMarginKpi && (
          <div className="flex flex-col justify-between border-b border-border p-4 sm:border-r lg:border-r-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {isEn ? "Projected Gross Margin (Net)" : "Lãi gộp dự kiến (Trước VAT)"}
              </span>
              {(kpis.totalProjectedMargin ?? 0) < 0 ? (
                <TrendingDown
                  className="size-4 text-[#e11d48] dark:text-[#fda4af]"
                  aria-hidden="true"
                />
              ) : (
                <TrendingUp
                  className="size-4 text-[#059669] dark:text-[#34d399]"
                  aria-hidden="true"
                />
              )}
            </div>
            {loading ? (
              <MetricSkeleton />
            ) : unavailable || kpis.totalProjectedMargin === null ? (
              <div className="mt-2 text-[22px] text-muted-foreground">—</div>
            ) : (
              <div
                className={`mt-2 text-[22px] font-bold tracking-tight tabular-nums ${
                  kpis.totalProjectedMargin < 0
                    ? "text-[#be123c] dark:text-[#fda4af]"
                    : "text-[#047857] dark:text-[#6ee7b7]"
                }`}
              >
                {kpis.totalProjectedMargin > 0 ? "+" : ""}
                {formatCompactVnd(kpis.totalProjectedMargin, language)}
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              {kpis.totalContractValue != null &&
              kpis.totalContractValue > 0 &&
              kpis.totalProjectedMargin !== null &&
              !unavailable
                ? `${Math.round((kpis.totalProjectedMargin / kpis.totalContractValue) * 1000) / 10}% ${isEn ? "of total contract value" : "trên tổng giá trị hợp đồng"}`
                : isEn
                  ? "Calculated from live EVM forecasts"
                  : "Tổng hợp từ dự báo EVM của các công trình"}
            </p>
          </div>
        )}

        {/* 4. At-Risk & Over-Budget Projects */}
        <div className="flex flex-col justify-between border-b border-border p-4 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "At-Risk / Over-Budget" : "Công trình nguy cơ lỗ / vượt ĐT"}
            </span>
            {hasRisk ? (
              <ShieldAlert
                className="size-4 text-[#e11d48] dark:text-[#fda4af]"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="size-4 text-[#059669] dark:text-[#34d399]"
                aria-hidden="true"
              />
            )}
          </div>
          {loading ? (
            <MetricSkeleton />
          ) : unavailable ? (
            <div className="mt-2 text-[22px] text-muted-foreground">—</div>
          ) : (
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span
                className={`text-[22px] font-bold tracking-tight ${
                  hasRisk
                    ? "text-[#be123c] dark:text-[#fda4af]"
                    : "text-[#047857] dark:text-[#6ee7b7]"
                }`}
              >
                {kpis.atRiskProjectsCount}
              </span>
              <span className="text-xs text-muted-foreground">
                {isEn ? "at risk" : "nguy cơ"} · {kpis.overBudgetProjectsCount}{" "}
                {isEn ? "over budget" : "vượt dự toán"}
              </span>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">
            {kpis.pendingApprovalCount}{" "}
            {isScoped
              ? isEn
                ? "pending approvals (portfolio-wide)"
                : "chờ duyệt (toàn danh mục)"
              : isEn
                ? "items pending approval"
                : "chứng từ / bảng công chờ duyệt"}
          </p>
        </div>

        {/* 5. Active Workforce */}
        <div
          className={`flex flex-col justify-between border-b border-border p-4 sm:border-b-0 sm:border-r ${
            hideFinancialMargins ? "lg:border-r" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Active Site Workforce" : "Tổng nhân công hiện trường"}
            </span>
            <Users
              className="size-4 text-[#d97706] dark:text-[#fbbf24]"
              aria-hidden="true"
            />
          </div>
          {loading ? (
            <MetricSkeleton />
          ) : unavailable ? (
            <div className="mt-2 text-[22px] text-muted-foreground">—</div>
          ) : (
            <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-[22px] font-bold tracking-tight text-foreground">
                {kpis.totalActiveWorkers}
              </span>
              <span className="text-xs text-muted-foreground">
                {isEn ? "assigned workers" : "nhân sự đang tham gia"}
              </span>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {isEn
              ? "Live assignments across active sites"
              : "Tổng hợp từ bảng phân công nhân sự các dự án"}
          </p>
        </div>

        {/* 6. Material & Overdue Task Alerts */}
        <div className="flex flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Materials & Schedule Alerts" : "Cảnh báo vật tư & trễ hạn"}
            </span>
            {materialIssues > 0 || scopedOverdueTasks > 0 ? (
              <AlertTriangle
                className="size-4 text-[#d97706] dark:text-[#fbbf24]"
                aria-hidden="true"
              />
            ) : (
              <Package
                className="size-4 text-[#059669] dark:text-[#34d399]"
                aria-hidden="true"
              />
            )}
          </div>
          {loading ? (
            <MetricSkeleton />
          ) : unavailable ? (
            <div className="mt-2 text-[22px] text-muted-foreground">—</div>
          ) : (
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span className="text-[22px] font-bold tracking-tight text-foreground">
                {materialIssues + scopedOverdueTasks}
              </span>
              <span className="text-xs text-muted-foreground">
                {isEn ? "active issues" : "cảnh báo mở"}
              </span>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">
            {kpis.totalLowStockItems} {isEn ? "low stock" : "sắp hết kho"} ·{" "}
            {kpis.totalOverPlanMaterials} {isEn ? "over BOQ" : "vượt ĐM"} ·{" "}
            {scopedOverdueTasks} {isEn ? "overdue tasks" : "việc trễ"}
          </p>
        </div>
      </div>
    </section>
  );
}
