import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Coins,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatCompactVnd,
  formatVnd,
} from "../projectOverviewHelpers";
import {
  formatCpi,
  formatMonthShort,
  formatSignedPct,
  formatSignedVnd,
  getCpiInterpretation,
  getHealthStatusMeta,
  getProjectPnl,
  getProjectPnlError,
  type ProjectPnlData,
} from "../projectPnlService";
import type { ProjectItem } from "../projectService";

interface ProjectPnlTabProps {
  project: ProjectItem;
  isEn: boolean;
}

export default function ProjectPnlTab({ project, isEn }: ProjectPnlTabProps) {
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${project.id}:${reloadTick}`;
  const [fetchState, setFetchState] = useState<{
    key: string;
    data: ProjectPnlData | null;
    error: string;
  }>();

  const loading = fetchState?.key !== requestKey;
  const pnl = fetchState?.key === requestKey ? fetchState.data : null;
  const error = fetchState?.key === requestKey ? fetchState.error : "";

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const res = await getProjectPnl(project.id, controller.signal);
        if (active && !controller.signal.aborted) {
          setFetchState({ key: requestKey, data: res, error: "" });
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setFetchState({
            key: requestKey,
            data: null,
            error: getProjectPnlError(err, isEn),
          });
        }
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [project.id, requestKey, isEn]);

  const sourceRows = useMemo(() => {
    if (!pnl) return [];
    const items = [
      {
        key: "material",
        label: isEn ? "Materials" : "Vật tư",
        paid: pnl.costBySource.material.paid,
        approved: pnl.costBySource.material.approved,
        barPaid: "bg-[#059669] dark:bg-[#34d399]",
        barApproved: "bg-[#a7f3d0] dark:bg-[#14533c]",
        dot: "bg-[#059669]",
      },
      {
        key: "labor",
        label: isEn ? "Labor & Salaries" : "Nhân công & Lương",
        paid: pnl.costBySource.labor.paid,
        approved: pnl.costBySource.labor.approved,
        barPaid: "bg-[#2563eb] dark:bg-[#60a5fa]",
        barApproved: "bg-[#bfdbfe] dark:bg-[#1e3a5f]",
        dot: "bg-[#2563eb]",
      },
      {
        key: "subcontractor",
        label: isEn ? "Subcontractors" : "Thầu phụ / Giao khoán",
        paid: pnl.costBySource.subcontractor.paid,
        approved: pnl.costBySource.subcontractor.approved,
        barPaid: "bg-[#d97706] dark:bg-[#fbbf24]",
        barApproved: "bg-[#fde68a] dark:bg-[#784910]",
        dot: "bg-[#d97706]",
      },
      {
        key: "manual",
        label: isEn ? "Manual / Other" : "Chi phí khác (Thủ công)",
        paid: pnl.costBySource.manual.paid,
        approved: pnl.costBySource.manual.approved,
        barPaid: "bg-[#64748b] dark:bg-[#94a3b8]",
        barApproved: "bg-[#cbd5e1] dark:bg-[#334155]",
        dot: "bg-[#64748b]",
      },
    ];
    const maxVal = Math.max(
      1,
      ...items.map((item) => Math.max(0, item.paid) + Math.max(0, item.approved)),
    );
    return items.map((item) => {
      const total = Math.max(0, item.paid) + Math.max(0, item.approved);
      return {
        ...item,
        total,
        paidPct: Math.min(100, Math.round((Math.max(0, item.paid) / maxVal) * 100)),
        approvedPct: Math.min(
          100,
          Math.round((Math.max(0, item.approved) / maxVal) * 100),
        ),
      };
    });
  }, [pnl, isEn]);

  const maxMonthlyTotal = useMemo(() => {
    if (!pnl || pnl.monthlySpendSeries.length === 0) return 1;
    return Math.max(1, ...pnl.monthlySpendSeries.map((pt) => Math.max(0, pt.total)));
  }, [pnl]);

  if (loading && !pnl) {
    return (
      <div
        role="status"
        className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground"
      >
        <BarChart3
          size={22}
          aria-hidden="true"
          className="mx-auto mb-2 animate-pulse"
        />
        {isEn
          ? "Calculating Project P&L & Earned Value Management (EVM)..."
          : "Đang tổng hợp báo cáo Lãi/Lỗ (P&L) & Hiệu suất chi phí (EVM)..."}
      </div>
    );
  }

  if (error || !pnl) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-5 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle size={16} aria-hidden="true" className="shrink-0" />
          <span>
            {error ||
              (isEn
                ? "Unable to load project P&L."
                : "Không thể tải báo cáo Lãi/Lỗ dự án.")}
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setReloadTick((n) => n + 1)}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{isEn ? "Retry" : "Thử lại"}</span>
        </Button>
      </div>
    );
  }

  const healthMeta = getHealthStatusMeta(pnl.healthStatus, isEn);
  const cpiMeta = getCpiInterpretation(pnl.cpi, isEn);

  const healthBannerStyles =
    healthMeta.tone === "healthy"
      ? "border-[#a7f3d0] bg-[#ecfdf5]/75 text-[#065f46] dark:border-[#14533c] dark:bg-[#11261e]/60 dark:text-[#6ee7b7]"
      : healthMeta.tone === "watch"
        ? "border-[#fde68a] bg-[#fffbeb]/80 text-[#92400e] dark:border-[#784910] dark:bg-[#2c210e]/60 dark:text-[#fcd34d]"
        : healthMeta.tone === "at_risk"
          ? "border-[#fecdd3] bg-[#fff1f2]/80 text-[#9f1239] dark:border-[#682135] dark:bg-[#2c151b]/60 dark:text-[#fda4af]"
          : "border-border bg-muted/40 text-foreground";

  return (
    <div className="space-y-4">
      {/* Health Banner & Actionable Alerts */}
      <section
        aria-label={isEn ? "Project Financial Health" : "Sức khỏe tài chính dự án"}
        className={`rounded-xl border p-4 ${healthBannerStyles}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-current/20 bg-background/70"
            >
              {healthMeta.tone === "healthy" ? (
                <CheckCircle2 size={18} />
              ) : healthMeta.tone === "at_risk" ? (
                <ShieldAlert size={18} />
              ) : healthMeta.tone === "watch" ? (
                <AlertTriangle size={18} />
              ) : (
                <AlertCircle size={18} />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight">
                  {healthMeta.label}
                </h2>
                <span className="rounded-full border border-current/25 bg-background/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                  {isEn ? "Progress" : "Tiến độ"}: {pnl.progress}%
                </span>
                {pnl.cpi !== null && (
                  <span className="rounded-full border border-current/25 bg-background/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                    CPI: {formatCpi(pnl.cpi, isEn)}
                  </span>
                )}
                <span className="rounded-full border border-current/25 bg-background/70 px-2 py-0.5 text-[11px] font-semibold">
                  {isEn ? "Cost Basis: Pre-VAT (Net)" : "Cơ sở tính: Trước VAT (Net)"}
                </span>
              </div>
              <p className="mt-0.5 text-xs opacity-90">{healthMeta.summary}</p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setReloadTick((n) => n + 1)}
            className="h-8 gap-1.5 bg-background/80 text-xs text-foreground"
          >
            <RefreshCw
              size={13}
              className={loading ? "animate-spin" : undefined}
              aria-hidden="true"
            />
            <span>{isEn ? "Recalculate" : "Cập nhật P&L"}</span>
          </Button>
        </div>

        {pnl.alerts.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-current/15 pt-3">
            {pnl.alerts.map((al, idx) => (
              <li
                key={`${al.code}-${idx}`}
                className="flex items-start gap-2 rounded-lg bg-background/75 px-3 py-2 text-xs text-foreground"
              >
                <span
                  className={`mt-0.5 inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    al.severity === "CRITICAL"
                      ? "bg-[#ffe4e6] text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]"
                      : al.severity === "WARNING"
                        ? "bg-[#fef3c7] text-[#b45309] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {al.severity === "CRITICAL"
                    ? isEn
                      ? "CRITICAL"
                      : "KHẨN CẤP"
                    : al.severity === "WARNING"
                      ? isEn
                        ? "WARNING"
                        : "CẢNH BÁO"
                      : isEn
                        ? "INFO"
                        : "LƯU Ý"}
                </span>
                <span>{al.message}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 6 Executive Financial & EVM KPI Cards */}
      <section
        aria-label={isEn ? "Executive P&L & EVM Metrics" : "Chỉ số tài chính & EVM"}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 lg:grid-cols-3 lg:divide-y-0">
          {/* 1. Contract Value */}
          <div className="border-b border-border p-4 sm:border-r">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn
                ? "Contract Value (Net Pre-VAT)"
                : "Giá trị hợp đồng (Trước VAT / Net)"}
            </span>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-foreground tabular-nums">
              {pnl.contractValue !== null ? formatVnd(pnl.contractValue) : "—"}
            </div>
            {(pnl.contractValueVat != null || pnl.contractValueGross != null) && (
              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                {pnl.contractValueVat != null
                  ? `VAT: ${formatCompactVnd(pnl.contractValueVat, isEn)}`
                  : ""}
                {pnl.contractValueVat != null && pnl.contractValueGross != null
                  ? " · "
                  : ""}
                {pnl.contractValueGross != null
                  ? `${isEn ? "Gross:" : "Gồm VAT:"} ${formatCompactVnd(pnl.contractValueGross, isEn)}`
                  : ""}
              </p>
            )}
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              {pnl.targetMargin !== null
                ? `${isEn ? "Target margin:" : "Lãi mục tiêu:"} ${formatSignedVnd(pnl.targetMargin)} (${formatSignedPct(pnl.targetMarginPct, isEn)})`
                : isEn
                  ? "Approve a quotation or set contract value"
                  : "Chưa khai báo giá trị hợp đồng"}
            </p>
          </div>

          {/* 2. Budget Baseline */}
          <div className="border-b border-border p-4 lg:border-r">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Budget Baseline (BAC · Net)" : "Dự toán gốc (BAC · Trước VAT)"}
            </span>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-foreground tabular-nums">
              {formatVnd(pnl.budgetBaseline)}
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              {pnl.budgetBaseline > 0
                ? `${isEn ? "Spent:" : "Đã thực chi:"} ${Math.round((pnl.actualCost / pnl.budgetBaseline) * 1000) / 10}%`
                : isEn
                  ? "No baseline budget set"
                  : "Chưa có dự toán gốc"}
            </p>
          </div>

          {/* 3. Actual Cost + Committed + Subcontract Remaining */}
          <div className="border-b border-border p-4 sm:border-r lg:border-r-0">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn
                ? "Actual & Committed Cost (AC · Net)"
                : "Thực chi & Cam kết (AC · Trước VAT)"}
            </span>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-[#1d4ed8] tabular-nums dark:text-[#93c5fd]">
              {formatVnd(pnl.actualCost)}
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn ? "Committed:" : "Chờ chi:"}{" "}
              {formatCompactVnd(pnl.committedCost, isEn)} ·{" "}
              {isEn ? "Subcontract rem:" : "Khoán còn:"}{" "}
              {formatCompactVnd(pnl.subcontractRemaining, isEn)}
            </p>
            {((pnl.actualVatTotal ?? 0) > 0 || (pnl.committedVatTotal ?? 0) > 0) && (
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {isEn ? "Actual VAT:" : "VAT thực chi:"}{" "}
                {formatCompactVnd(pnl.actualVatTotal ?? 0, isEn)}
                {(pnl.committedVatTotal ?? 0) > 0
                  ? ` · ${isEn ? "Committed VAT:" : "VAT chờ chi:"} ${formatCompactVnd(pnl.committedVatTotal ?? 0, isEn)}`
                  : ""}
              </p>
            )}
            <p className="mt-0.5 text-[11px] font-medium text-foreground tabular-nums">
              {isEn ? "Total exposure (Net):" : "Tổng nghĩa vụ chi (Net):"}{" "}
              {formatVnd(pnl.totalExposure)}
            </p>
          </div>

          {/* 4. Earned Value (EV) */}
          <div className="border-b border-border p-4 lg:border-b-0 lg:border-r">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Earned Value (EV)" : "Giá trị đạt được (EV)"}
            </span>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-foreground tabular-nums">
              {formatVnd(pnl.earnedValue)}
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn ? "Cost Variance (CV):" : "Chênh lệch chi phí (CV):"}{" "}
              <strong
                className={
                  pnl.costVariance < 0
                    ? "text-[#be123c] dark:text-[#fda4af]"
                    : "text-[#047857] dark:text-[#6ee7b7]"
                }
              >
                {formatSignedVnd(pnl.costVariance)}
              </strong>
            </p>
          </div>

          {/* 5. CPI & EAC */}
          <div className="border-b border-border p-4 sm:border-b-0 sm:border-r">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {isEn ? "Cost Performance (CPI) & EAC" : "Hiệu suất CPI & Dự báo EAC"}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  cpiMeta.tone === "healthy"
                    ? "bg-[#ecfdf5] text-[#047857] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                    : cpiMeta.tone === "watch"
                      ? "bg-[#fffbeb] text-[#b45309] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                      : cpiMeta.tone === "at_risk"
                        ? "bg-[#fff1f2] text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]"
                        : "bg-muted text-muted-foreground"
                }`}
              >
                {cpiMeta.label}
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2.5 tabular-nums">
              <span className="text-xl font-bold tracking-tight text-foreground">
                CPI {formatCpi(pnl.cpi, isEn)}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                EAC:{" "}
                <strong className="text-foreground">
                  {pnl.eac !== null ? formatCompactVnd(pnl.eac, isEn) : "—"}
                </strong>
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground">
              {isEn
                ? "CPI ≥ 1.00 means efficient spend vs physical progress."
                : "CPI ≥ 1,00 cho thấy chi phí đang tối ưu so với tiến độ thực tế."}
            </p>
          </div>

          {/* 6. Projected Margin */}
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {isEn ? "Projected Gross Margin" : "Lãi gộp dự kiến cuối kỳ"}
              </span>
              {pnl.projectedMargin !== null &&
                (pnl.projectedMargin >= 0 ? (
                  <TrendingUp
                    size={15}
                    aria-hidden="true"
                    className="text-[#059669] dark:text-[#34d399]"
                  />
                ) : (
                  <TrendingDown
                    size={15}
                    aria-hidden="true"
                    className="text-[#e11d48] dark:text-[#fda4af]"
                  />
                ))}
            </div>
            <div
              className={`mt-1.5 flex items-baseline gap-2 tabular-nums ${
                pnl.projectedMargin === null
                  ? "text-muted-foreground"
                  : pnl.projectedMargin < 0
                    ? "text-[#be123c] dark:text-[#fda4af]"
                    : "text-[#047857] dark:text-[#6ee7b7]"
              }`}
            >
              <span className="text-xl font-bold tracking-tight">
                {formatSignedVnd(pnl.projectedMargin)}
              </span>
              {pnl.projectedMarginPct !== null && (
                <span className="text-xs font-semibold">
                  ({formatSignedPct(pnl.projectedMarginPct, isEn)})
                </span>
              )}
            </div>
            <p className="mt-1 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn ? "Current realized margin:" : "Lãi tạm tính hiện tại:"}{" "}
              {formatSignedVnd(pnl.currentMargin)}
            </p>
          </div>
        </div>
      </section>

      {/* Row 2: Cost by 4 Sources + Monthly Spend Stacked Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 4-Source Cost Breakdown */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {isEn
                  ? "Cost Breakdown by Source (Paid vs Approved)"
                  : "Cơ cấu chi phí theo 4 nguồn (Thực chi & Chờ chi)"}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isEn
                  ? "Materials, Labor/Salaries, Subcontractors, and Manual entries"
                  : "So sánh thực chi đã giải ngân (PAID) và đã duyệt chờ chi (APPROVED)"}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#2563eb]" />
                {isEn ? "Paid" : "Thực chi"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#bfdbfe] dark:bg-[#1e3a5f]" />
                {isEn ? "Approved" : "Chờ chi"}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            {sourceRows.map((row) => (
              <div key={row.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className={`size-2 rounded-full ${row.dot}`}
                      aria-hidden="true"
                    />
                    {row.label}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <strong className="text-foreground">
                      {formatVnd(row.paid)}
                    </strong>
                    {row.approved > 0 && (
                      <span className="text-[11px] text-muted-foreground">
                        +{formatCompactVnd(row.approved, isEn)}{" "}
                        {isEn ? "appr." : "chờ"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {row.paidPct > 0 && (
                    <div
                      className={`h-full ${row.barPaid}`}
                      style={{ width: `${row.paidPct}%` }}
                    />
                  )}
                  {row.approvedPct > 0 && (
                    <div
                      className={`h-full ${row.barApproved}`}
                      style={{ width: `${row.approvedPct}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Monthly Spend Series Stacked Bars */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {isEn ? "Monthly Spend Trend" : "Biểu đồ chi phí theo tháng"}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isEn
                  ? "Stacked actual disbursement across months"
                  : "Phân bổ thực chi theo từng tháng và nguồn chi phí"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[10.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#059669]" />
                {isEn ? "Mat" : "Vật tư"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#2563eb]" />
                {isEn ? "Lab" : "Nhân công"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#d97706]" />
                {isEn ? "Sub" : "Thầu phụ"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-xs bg-[#64748b]" />
                {isEn ? "Other" : "Khác"}
              </span>
            </div>
          </div>

          {pnl.monthlySpendSeries.length === 0 ? (
            <div className="mt-4 flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              <Coins size={20} aria-hidden="true" className="mb-1.5 opacity-60" />
              <span>
                {isEn
                  ? "No monthly spend data recorded yet."
                  : "Chưa có dữ liệu chi phí theo tháng."}
              </span>
            </div>
          ) : (
            <div className="mt-5 flex h-48 items-end gap-2 overflow-x-auto pb-1">
              {pnl.monthlySpendSeries.map((pt) => {
                const heightPct = Math.max(
                  4,
                  Math.round((Math.max(0, pt.total) / maxMonthlyTotal) * 100),
                );
                const denom = Math.max(1, pt.total);
                const matShare = (Math.max(0, pt.material) / denom) * 100;
                const labShare = (Math.max(0, pt.labor) / denom) * 100;
                const subShare = (Math.max(0, pt.subcontractor) / denom) * 100;
                const manShare = Math.max(
                  0,
                  100 - matShare - labShare - subShare,
                );
                return (
                  <div
                    key={pt.month}
                    className="flex min-w-[46px] flex-1 flex-col items-center gap-1.5"
                    title={`${pt.month}: Tổng ${formatVnd(pt.total)} | Vật tư ${formatVnd(pt.material)} | Nhân công ${formatVnd(pt.labor)} | Thầu phụ ${formatVnd(pt.subcontractor)} | Khác ${formatVnd(pt.manual)}`}
                  >
                    <span className="text-[10px] font-medium text-muted-foreground tabular-nums">
                      {formatCompactVnd(pt.total, isEn)}
                    </span>
                    <div className="flex h-32 w-full max-w-[38px] items-end rounded-t bg-muted/40 p-0.5">
                      <div
                        className="flex w-full flex-col-reverse overflow-hidden rounded-t-xs"
                        style={{ height: `${heightPct}%` }}
                      >
                        {matShare > 0 && (
                          <div
                            className="w-full bg-[#059669]"
                            style={{ height: `${matShare}%` }}
                          />
                        )}
                        {labShare > 0 && (
                          <div
                            className="w-full bg-[#2563eb]"
                            style={{ height: `${labShare}%` }}
                          />
                        )}
                        {subShare > 0 && (
                          <div
                            className="w-full bg-[#d97706]"
                            style={{ height: `${subShare}%` }}
                          />
                        )}
                        {manShare > 0 && (
                          <div
                            className="w-full bg-[#64748b]"
                            style={{ height: `${manShare}%` }}
                          />
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-foreground tabular-nums">
                      {formatMonthShort(pt.month)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Category Variance Table */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-foreground">
            {isEn
              ? "Budget Category Variance"
              : "Chênh lệch chi phí theo Hạng mục ngân sách"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isEn
              ? "Compare allocated budget vs actual disbursed and approved commitments per cost category."
              : "Đối chiếu hạn mức dự toán, thực chi, chờ chi và mức vượt/tiết kiệm từng hạng mục."}
          </p>
        </div>

        {pnl.categoryVariance.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            {isEn
              ? "No budget categories configured yet."
              : "Chưa có hạng mục ngân sách để đối chiếu chênh lệch."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground">
                  <th className="px-4 py-2.5">
                    {isEn ? "Category" : "Hạng mục"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Budget" : "Dự toán"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Actual (Paid)" : "Thực chi"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Approved" : "Chờ chi"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Remaining / Variance" : "Còn lại / Chênh lệch"}
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    {isEn ? "Utilization" : "Tỷ lệ dùng"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {pnl.categoryVariance.map((row) => (
                  <tr
                    key={`${row.categoryCode}-${row.allocationId ?? row.name}`}
                    className={
                      row.isOverBudget
                        ? "bg-[#fff1f2]/50 dark:bg-[#2c151b]/25"
                        : "hover:bg-muted/20"
                    }
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10.5px] font-bold">
                        {row.categoryCode}
                      </span>
                      {row.name}
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {formatVnd(row.budgetAmount)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-foreground">
                      {formatVnd(row.actualAmount)}
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {formatVnd(row.approvedAmount)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-semibold ${
                        row.variance < 0
                          ? "text-[#be123c] dark:text-[#fda4af]"
                          : "text-[#047857] dark:text-[#6ee7b7]"
                      }`}
                    >
                      {formatSignedVnd(row.variance)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          row.isOverBudget
                            ? "bg-[#ffe4e6] text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]"
                            : row.utilizationPct >= 85
                              ? "bg-[#fef3c7] text-[#b45309] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                              : "bg-[#ecfdf5] text-[#047857] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                        }`}
                      >
                        {Math.round(row.utilizationPct * 10) / 10}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Milestone Cost Breakdown Table */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-foreground">
            {isEn
              ? "Cost Breakdown by Construction Milestone"
              : "Chi phí theo Mốc thi công (WBS)"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isEn
              ? "Track where materials, labor, and subcontract spend occur across project phases."
              : "Theo dõi phân bổ chi phí vật tư, nhân công và thầu phụ theo từng giai đoạn thi công."}
          </p>
        </div>

        {pnl.milestoneCostBreakdown.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            {isEn
              ? "No milestone-tagged expenses recorded yet."
              : "Chưa có chi phí gắn với mốc thi công."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground">
                  <th className="px-4 py-2.5">
                    {isEn ? "Milestone" : "Mốc thi công"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Progress" : "Tiến độ"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Actual Paid" : "Thực chi (PAID)"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Approved Pending" : "Đã duyệt chờ chi"}
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    {isEn ? "Total Exposure" : "Tổng chi phí mốc"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {pnl.milestoneCostBreakdown.map((ms, idx) => (
                  <tr
                    key={`${ms.milestoneId ?? "general"}-${idx}`}
                    className="hover:bg-muted/20"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      <span className="mr-2 rounded border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0.5 text-[10.5px] font-bold text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]">
                        {ms.code}
                      </span>
                      <span>{ms.title}</span>
                      {ms.isOverdue && ms.derivedStatus !== "COMPLETED" && (
                        <span className="ml-2 rounded-full bg-[#ffe4e6] px-1.5 py-0.5 text-[10px] font-semibold text-[#be123c] dark:bg-[#2c151b] dark:text-[#fda4af]">
                          {isEn ? "Overdue" : "Quá hạn"}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {ms.milestoneId ? `${ms.progress}%` : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-foreground">
                      {formatVnd(ms.spentAmount)}
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {formatVnd(ms.approvedAmount)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-foreground">
                      {formatVnd(ms.totalCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
