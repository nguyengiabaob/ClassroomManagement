import {
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "react-router";

import { useLanguage } from "@/features/Language/LanguageContext";
import { formatCompactVnd, type DashboardKpis } from "./useDashboardData";

interface DashboardKpiStripProps {
  kpis: DashboardKpis;
  projectsLoading: boolean;
  projectsError: string | null;
}

function MetricSkeleton() {
  return (
    <div
      className="mt-2 h-7 w-24 rounded bg-muted"
      aria-hidden="true"
    />
  );
}

export function DashboardKpiStrip({
  kpis,
  projectsLoading,
  projectsError,
}: DashboardKpiStripProps) {
  const { t, language } = useLanguage();
  const hasAlerts = kpis.urgentAlertsCount > 0;
  const clampedAvgProgress =
    kpis.averageProgress === null
      ? 0
      : Math.min(100, Math.max(0, kpis.averageProgress));
  const clampedAttendance = Math.min(100, Math.max(0, kpis.attendancePct));

  return (
    <section
      aria-label={t("Chỉ số tổng quan")}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {/* 1. Lead figure: Average project progress (Blue) */}
        <div className="flex flex-col justify-between border-t-[3px] border-t-[#2563eb] p-5 transition-colors hover:bg-[#eff6ff]/50 sm:border-b sm:border-r sm:border-border sm:border-t-[#2563eb] lg:border-b-0 lg:border-r-0 dark:hover:bg-[#132036]/40">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1d4ed8] dark:text-[#60a5fa]">
              {t("Tiến độ trung bình")}
            </span>
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#bfdbfe] bg-[#eff6ff] text-[#2563eb] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#60a5fa]"
            >
              <TrendingUp className="size-4" />
            </span>
          </div>
          {projectsLoading ? (
            <MetricSkeleton />
          ) : projectsError || kpis.averageProgress === null ? (
            <div className="mt-2 text-2xl font-normal tabular-nums text-muted-foreground">
              —
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <div className="text-[22px] font-bold leading-none tracking-tight tabular-nums text-[#1e3a8a] dark:text-[#93c5fd]">
                {kpis.averageProgress}%
              </div>
              <div
                aria-hidden="true"
                className="h-1.5 w-full overflow-hidden rounded-full bg-[#dbeafe] dark:bg-[#1e3a5f]"
              >
                <div
                  className="h-full rounded-full bg-[#2563eb] transition-[width] dark:bg-[#60a5fa]"
                  style={{ width: `${clampedAvgProgress}%` }}
                />
              </div>
            </div>
          )}
          <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
            {projectsLoading
              ? t("Đang đồng bộ dữ liệu dự án...")
              : projectsError
                ? t("Chưa kết nối API dự án")
                : `${kpis.activeProjectsCount ?? 0} / ${kpis.totalProjectsCount ?? 0} ${t("dự án đang thi công")}`}
          </p>
        </div>

        {/* 2. Total budget (Emerald) */}
        <div className="flex flex-col justify-between border-t-[3px] border-t-[#059669] p-5 transition-colors hover:bg-[#ecfdf5]/50 sm:border-b sm:border-border sm:border-t-[#059669] lg:border-b-0 dark:hover:bg-[#11261e]/40">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#047857] dark:text-[#34d399]">
              {t("Tổng ngân sách")}
            </span>
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#059669] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#34d399]"
            >
              <Wallet className="size-4" />
            </span>
          </div>
          {projectsLoading ? (
            <MetricSkeleton />
          ) : projectsError || kpis.totalBudget === null ? (
            <div className="mt-2 text-2xl font-normal tabular-nums text-muted-foreground">
              —
            </div>
          ) : (
            <div className="mt-2 text-xl font-bold leading-none tracking-tight tabular-nums text-[#065f46] dark:text-[#6ee7b7]">
              {formatCompactVnd(kpis.totalBudget, language)}
            </div>
          )}
          <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
            {projectsLoading
              ? t("Đang tính tổng ngân sách...")
              : projectsError
                ? t("Thử tải lại dữ liệu dự án")
                : `${t("Phân bổ trên")} ${kpis.scopedProjectsCount ?? 0} ${t("dự án")}`}
          </p>
        </div>

        {/* 3. Alerts & QA/QC attention (Rose when urgent, Teal when clear) */}
        <div
          className={`flex flex-col justify-between border-t-[3px] p-5 transition-colors sm:border-r sm:border-border lg:border-r-0 ${
            hasAlerts
              ? "border-t-[#e11d48] hover:bg-[#fff1f2]/60 sm:border-t-[#e11d48] dark:hover:bg-[#2c151b]/40"
              : "border-t-[#0d9488] hover:bg-[#f0fdfa]/60 sm:border-t-[#0d9488] dark:hover:bg-[#0f2926]/40"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                hasAlerts
                  ? "text-[#be123c] dark:text-[#fda4af]"
                  : "text-[#0f766e] dark:text-[#5eead4]"
              }`}
            >
              {t("Cảnh báo & QA/QC")}
            </span>
            <span
              aria-hidden="true"
              className={`grid size-8 shrink-0 place-items-center rounded-lg border ${
                hasAlerts
                  ? "border-[#fecdd3] bg-[#fff1f2] text-[#e11d48] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                  : "border-[#99f6e4] bg-[#f0fdfa] text-[#0d9488] dark:border-[#115e59] dark:bg-[#0f2926] dark:text-[#5eead4]"
              }`}
            >
              {hasAlerts ? (
                <ShieldAlert className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span
              className={`text-xl font-bold leading-none tracking-tight tabular-nums ${
                hasAlerts
                  ? "text-[#be123c] dark:text-[#fda4af]"
                  : "text-[#0f766e] dark:text-[#5eead4]"
              }`}
            >
              {kpis.urgentAlertsCount}
            </span>
            {hasAlerts && (
              <span className="inline-flex items-center rounded-full border border-[#fecdd3] bg-[#ffe4e6] px-2 py-0.5 text-[11px] font-semibold text-[#9f1239] dark:border-[#682135] dark:bg-[#2c1a20] dark:text-[#fda4af]">
                {t("Cần xử lý")}
              </span>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              {kpis.materialAlertsCount} {t("vật tư")} ·{" "}
              {kpis.pendingReviewTasksCount} {t("nghiệm thu")}
            </span>
            <Link
              to="/notifications"
              className="inline-flex min-h-6 items-center gap-1 text-xs font-semibold text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-[#deb975]"
            >
              <span>{t("Xem")}</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* 4. Site personnel (Amber) */}
        <div className="flex flex-col justify-between border-t-[3px] border-t-[#d97706] p-5 transition-colors hover:bg-[#fffbeb]/60 dark:hover:bg-[#2c210e]/40">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#b45309] dark:text-[#fbbf24]">
              {t("Nhân sự hiện trường")}
            </span>
            <span
              aria-hidden="true"
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#fde68a] bg-[#fffbeb] text-[#d97706] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fbbf24]"
            >
              <Users className="size-4" />
            </span>
          </div>
          <div className="mt-2 space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold leading-none tracking-tight tabular-nums text-[#92400e] dark:text-[#fcd34d]">
                {kpis.activePersonnelCount}
                <span className="text-sm font-medium text-muted-foreground">
                  /{kpis.totalPersonnelCount}
                </span>
              </span>
              <span className="rounded-full border border-[#fde68a] bg-[#fef3c7] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#92400e] dark:border-[#784910] dark:bg-[#332712] dark:text-[#fcd34d]">
                {kpis.attendancePct}%
              </span>
            </div>
            <div
              aria-hidden="true"
              className="h-1.5 w-full overflow-hidden rounded-full bg-[#fef3c7] dark:bg-[#3d2e14]"
            >
              <div
                className="h-full rounded-full bg-[#d97706] transition-[width] dark:bg-[#fbbf24]"
                style={{ width: `${clampedAttendance}%` }}
              />
            </div>
          </div>
          <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
            {kpis.expectedProjectPersonnel !== null
              ? `${t("Định biên dự án")}: ${kpis.expectedProjectPersonnel} ${t("người")}`
              : `${kpis.activePersonnelCount} ${t("nhân sự đang hoạt động")}`}
          </p>
        </div>
      </div>
    </section>
  );
}
