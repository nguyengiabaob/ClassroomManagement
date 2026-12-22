import { useState } from "react";
import { AlertTriangle, ArrowRight, Building2, MapPin, RefreshCw, Users } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import type { ProjectItem } from "@/features/Project/projectService";

interface DashboardProjectsProps {
  projects: ProjectItem[];
  totalCount: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function getStatusPillClasses(status: string): string {
  const lower = status.toLocaleLowerCase("vi");
  if (lower.includes("hoàn thành")) {
    return "border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]";
  }
  if (lower.includes("nghiệm thu")) {
    return "border border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]";
  }
  if (lower.includes("đang thi công")) {
    return "border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]";
  }
  return "border border-border bg-muted text-muted-foreground";
}

function ProjectThumbnail({ project }: { project: ProjectItem }) {
  const [failed, setFailed] = useState(false);
  const src = project.image?.trim() || project.imageUrl?.trim();

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className="grid size-12 shrink-0 place-items-center rounded-lg border border-[#e6ce9e] bg-[#faf6ec] text-[#855f1b] sm:h-14 sm:w-20 dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
      >
        <Building2 className="size-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={project.name}
      onError={() => setFailed(true)}
      className="size-12 shrink-0 rounded-lg border border-border object-cover sm:h-14 sm:w-20"
    />
  );
}

export function DashboardProjects({
  projects,
  totalCount,
  loading,
  error,
  onRetry,
}: DashboardProjectsProps) {
  const { t } = useLanguage();
  const visibleProjects = projects.slice(0, 4);

  return (
    <section
      aria-labelledby="dashboard-projects-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#fffefb] px-5 py-4 dark:bg-card">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
          >
            <Building2 className="size-4" />
          </span>
          <div>
            <h2
              id="dashboard-projects-heading"
              className="text-sm font-semibold text-foreground"
            >
              {t("Công trường đang hoạt động")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {loading
                ? t("Đang tải danh sách công trình...")
                : error
                  ? t("Dữ liệu công trình tạm thời chưa khả dụng")
                  : `${projects.length} ${t("dự án trong phạm vi hiển thị")}`}
            </p>
          </div>
        </div>
        <Link
          to="/projects"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[#855f1b] hover:bg-[#faf6ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#deb975] dark:hover:bg-accent"
        >
          <span>{t("Xem tất cả")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div className="divide-y divide-border" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center gap-4 px-5 py-4">
              <div className="size-12 shrink-0 rounded-lg bg-muted sm:h-14 sm:w-20" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-48 rounded bg-muted" />
                <div className="h-3.5 w-36 rounded bg-muted" />
              </div>
              <div className="h-5 w-12 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="p-5">
          <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-4 sm:flex-row sm:items-center dark:border-[#682135] dark:bg-[#2c151b]/40">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[#e11d48] dark:text-[#fda4af]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  {t("Không thể tải danh sách dự án")}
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
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="p-5">
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t("Không có công trình nào khớp với bộ lọc hiện tại.")}
            </p>
            <Link
              to="/projects"
              className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-medium text-[#855f1b] hover:underline sm:min-h-8 dark:text-[#deb975]"
            >
              <span>{t("Quản lý dự án")}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {visibleProjects.map((project) => {
              const clamped = Math.min(100, Math.max(0, project.progress));
              return (
                <li key={project.id}>
                  <Link
                    to={`/projects/${project.id}`}
                    state={{ project }}
                    className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-[#faf6ec]/75 hover:shadow-[inset_3px_0_0_#b88d3e] focus-visible:bg-[#faf6ec]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-muted/40"
                  >
                    <ProjectThumbnail project={project} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[13px] font-semibold text-foreground">
                          {project.name}
                        </h3>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getStatusPillClasses(project.status)}`}
                        >
                          {project.status}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <MapPin className="size-3.5 shrink-0 text-[#b88d3e] dark:text-[#deb975]" aria-hidden="true" />
                          <span className="truncate">{project.location}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                          <Users className="size-3.5 shrink-0 text-[#059669] dark:text-[#34d399]" aria-hidden="true" />
                          <span>
                            {project.expectedPersonnel} {t("người")}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="w-16 shrink-0 text-right tabular-nums">
                      <div className="text-xs font-bold text-foreground">
                        {clamped}%
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className={`h-full rounded-full ${
                            clamped >= 80
                              ? "bg-[#059669] dark:bg-[#34d399]"
                              : clamped >= 50
                                ? "bg-[#2563eb] dark:bg-[#60a5fa]"
                                : "bg-[#d97706] dark:bg-[#fbbf24]"
                          }`}
                          style={{ width: `${clamped}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between border-t border-border bg-muted/25 px-5 py-3">
            <span className="text-xs text-muted-foreground tabular-nums">
              {t("Hiển thị")} {visibleProjects.length} / {totalCount || projects.length}{" "}
              {t("dự án")}
            </span>
            <Link
              to="/projects"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-foreground hover:text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7 dark:hover:text-[#deb975]"
            >
              <span>{t("Quản lý dự án")}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
