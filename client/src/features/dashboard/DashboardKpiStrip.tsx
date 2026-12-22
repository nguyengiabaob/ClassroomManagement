import { ArrowRight } from "lucide-react";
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

  return (
    <section
      aria-label={t("Chỉ số tổng quan")}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {/* 1. Lead figure: Average project progress */}
        <div className="flex flex-col justify-between p-5 sm:border-b sm:border-r sm:border-border lg:border-b-0 lg:border-r-0">
          <span className="text-[13px] font-medium text-muted-foreground">
            {t("Tiến độ trung bình")}
          </span>
          {projectsLoading ? (
            <MetricSkeleton />
          ) : projectsError || kpis.averageProgress === null ? (
            <div className="mt-2 text-2xl font-normal tabular-nums text-muted-foreground">
              —
            </div>
          ) : (
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                {kpis.averageProgress}%
              </span>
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

        {/* 2. Total budget */}
        <div className="flex flex-col justify-between p-5 sm:border-b sm:border-border lg:border-b-0">
          <span className="text-[13px] font-medium text-muted-foreground">
            {t("Tổng ngân sách")}
          </span>
          {projectsLoading ? (
            <MetricSkeleton />
          ) : projectsError || kpis.totalBudget === null ? (
            <div className="mt-2 text-2xl font-normal tabular-nums text-muted-foreground">
              —
            </div>
          ) : (
            <div className="mt-2 text-2xl font-semibold leading-none tracking-tight tabular-nums text-foreground">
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

        {/* 3. Alerts & QA/QC attention */}
        <div className="flex flex-col justify-between p-5 sm:border-r sm:border-border lg:border-r-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">
              {t("Cảnh báo & QA/QC")}
            </span>
            {hasAlerts && (
              <span className="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium bg-[#ffedea] text-[#831c1e] dark:bg-[#2c1a20] dark:text-[#f28b9c]">
                {t("Cần xử lý")}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold leading-none tracking-tight tabular-nums ${
                hasAlerts
                  ? "text-[#c4242a] dark:text-[#f28b9c]"
                  : "text-foreground"
              }`}
            >
              {kpis.urgentAlertsCount}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {kpis.materialAlertsCount} {t("vật tư")} ·{" "}
              {kpis.pendingReviewTasksCount} {t("nghiệm thu")}
            </span>
          </div>
          <div className="mt-2.5">
            <Link
              to="/notifications"
              className="inline-flex min-h-7 items-center gap-1 text-xs font-medium text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-[#deb975]"
            >
              <span>{t("Xem chi tiết")}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* 4. Site personnel */}
        <div className="flex flex-col justify-between p-5">
          <span className="text-[13px] font-medium text-muted-foreground">
            {t("Nhân sự hiện trường")}
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold leading-none tracking-tight tabular-nums text-foreground">
              {kpis.activePersonnelCount}
              <span className="text-base font-normal text-muted-foreground">
                /{kpis.totalPersonnelCount}
              </span>
            </span>
            <span className="text-xs font-medium tabular-nums text-muted-foreground">
              {kpis.attendancePct}%
            </span>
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
