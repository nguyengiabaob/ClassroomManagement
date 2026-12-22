import { AlertTriangle, ArrowRight, RefreshCw } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import type { ProjectItem } from "@/features/Project/projectService";
import { formatCompactVnd } from "./useDashboardData";

interface DashboardProgressChartProps {
  projects: ProjectItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function DashboardProgressChart({
  projects,
  loading,
  error,
  onRetry,
}: DashboardProgressChartProps) {
  const { t, language } = useLanguage();

  const sortedProjects = [...projects]
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 5);

  return (
    <section
      aria-labelledby="dashboard-progress-heading"
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="dashboard-progress-heading"
            className="text-base font-semibold text-foreground"
          >
            {t("Tiến độ & ngân sách theo công trình")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("So sánh tỷ lệ hoàn thành và ngân sách dự kiến")}
          </p>
        </div>
        <Link
          to="/projects"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#855f1b] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#deb975]"
        >
          <span>{t("Xem tất cả")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label={t("Đang tải tiến độ dự án")}>
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div className="h-4 w-44 rounded bg-muted" />
                <div className="h-4 w-24 rounded bg-muted" />
              </div>
              <div className="h-2.5 w-full rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-[#c4242a] dark:text-[#f28b9c]"
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-medium text-foreground">
                {t("Không thể tải tiến độ dự án")}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{error}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="min-h-11 shrink-0 gap-1.5 sm:min-h-8"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{t("Thử lại")}</span>
          </Button>
        </div>
      ) : sortedProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground">
            {t("Chưa có dự án nào trong phạm vi lọc.")}
          </p>
          <Link
            to="/projects"
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-medium text-[#855f1b] hover:underline sm:min-h-8 dark:text-[#deb975]"
          >
            <span>{t("Quản lý dự án")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedProjects.map((project) => {
            const clamped = Math.min(100, Math.max(0, project.progress));
            return (
              <div key={project.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <Link
                    to={`/projects/${project.id}`}
                    state={{ project }}
                    className="min-w-0 truncate font-medium text-foreground hover:text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-[#deb975]"
                  >
                    {project.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {project.projectCode}
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
                    <span className="text-xs text-muted-foreground">
                      {formatCompactVnd(project.budget, language)}
                    </span>
                    <span className="w-10 text-right text-sm font-semibold text-foreground">
                      {clamped}%
                    </span>
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${t("Tiến độ")} ${project.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={clamped}
                  className="h-2 w-full overflow-hidden rounded-sm bg-[#e7e2d7] dark:bg-muted"
                >
                  <div
                    className="h-full rounded-sm bg-[#855f1b] transition-[width] dark:bg-[#deb975]"
                    style={{ width: `${clamped}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
