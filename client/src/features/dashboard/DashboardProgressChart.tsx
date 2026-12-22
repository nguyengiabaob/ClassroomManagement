import { AlertTriangle, ArrowRight, BarChart3, RefreshCw } from "lucide-react";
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

function getProgressTone(progress: number) {
  if (progress >= 80) {
    return {
      bar: "bg-[#059669] dark:bg-[#34d399]",
      track: "bg-[#d1fae5] dark:bg-[#11261e]",
      badge: "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0] dark:bg-[#11261e] dark:text-[#6ee7b7] dark:border-[#14533c]",
    };
  }
  if (progress >= 50) {
    return {
      bar: "bg-[#2563eb] dark:bg-[#60a5fa]",
      track: "bg-[#dbeafe] dark:bg-[#132036]",
      badge: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe] dark:bg-[#132036] dark:text-[#93c5fd] dark:border-[#1e3a5f]",
    };
  }
  if (progress >= 25) {
    return {
      bar: "bg-[#d97706] dark:bg-[#fbbf24]",
      track: "bg-[#fef3c7] dark:bg-[#2c210e]",
      badge: "bg-[#fffbeb] text-[#b45309] border-[#fde68a] dark:bg-[#2c210e] dark:text-[#fcd34d] dark:border-[#784910]",
    };
  }
  return {
    bar: "bg-[#e11d48] dark:bg-[#fb7185]",
    track: "bg-[#ffe4e6] dark:bg-[#2c151b]",
    badge: "bg-[#fff1f2] text-[#be123c] border-[#fecdd3] dark:bg-[#2c151b] dark:text-[#fda4af] dark:border-[#682135]",
  };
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
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#f8fbff] px-5 py-4 dark:bg-card">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#bfdbfe] bg-[#eff6ff] text-[#2563eb] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#60a5fa]"
          >
            <BarChart3 className="size-4" />
          </span>
          <div>
            <h2
              id="dashboard-progress-heading"
              className="text-sm font-semibold text-foreground"
            >
              {t("Tiến độ & ngân sách theo công trình")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("So sánh tỷ lệ hoàn thành và ngân sách dự kiến")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {!loading && !error && sortedProjects.length > 0 && (
            <div className="hidden items-center gap-2.5 text-[11px] text-muted-foreground sm:flex">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-[#059669]" aria-hidden="true" />
                ≥80%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-[#2563eb]" aria-hidden="true" />
                50–79%
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-[#d97706]" aria-hidden="true" />
                &lt;50%
              </span>
            </div>
          )}
          <Link
            to="/projects"
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[#1d4ed8] hover:bg-[#eff6ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#60a5fa] dark:hover:bg-accent"
          >
            <span>{t("Xem tất cả")}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="p-5">
        {loading ? (
          <div className="space-y-4" aria-busy="true" aria-label={t("Đang tải tiến độ dự án")}>
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="h-4 w-44 rounded bg-muted" />
                  <div className="h-4 w-24 rounded bg-muted" />
                </div>
                <div className="h-2.5 w-full rounded-full bg-muted" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-4 sm:flex-row sm:items-center dark:border-[#682135] dark:bg-[#2c151b]/40"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[#e11d48] dark:text-[#fda4af]"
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
              const tone = getProgressTone(clamped);
              return (
                <div key={project.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-[13px]">
                    <Link
                      to={`/projects/${project.id}`}
                      state={{ project }}
                      className="min-w-0 truncate font-medium text-foreground hover:text-[#1d4ed8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-[#60a5fa]"
                    >
                      {project.name}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {project.projectCode}
                      </span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                      <span className="text-xs font-medium text-muted-foreground">
                        {formatCompactVnd(project.budget, language)}
                      </span>
                      <span
                        className={`inline-flex w-11 items-center justify-center rounded-full border px-1.5 py-0.5 text-[11px] font-bold ${tone.badge}`}
                      >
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
                    className={`h-2.5 w-full overflow-hidden rounded-full ${tone.track}`}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] ${tone.bar}`}
                      style={{ width: `${clamped}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
