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
    return "bg-[#dcfae5] text-[#04250e] dark:bg-[#172a1d] dark:text-[#3fc07a]";
  }
  if (lower.includes("đang thi công") || lower.includes("đang nghiệm thu")) {
    return "bg-[#f6ebd5] text-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]";
  }
  return "bg-muted text-muted-foreground";
}

function ProjectThumbnail({ project }: { project: ProjectItem }) {
  const [failed, setFailed] = useState(false);
  const src = project.image?.trim() || project.imageUrl?.trim();

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-muted text-muted-foreground sm:h-14 sm:w-20"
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h2
            id="dashboard-projects-heading"
            className="text-base font-semibold text-foreground"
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
        <Link
          to="/projects"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#855f1b] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#deb975]"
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
          <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-[#c4242a] dark:text-[#f28b9c]"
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
            {visibleProjects.map((project) => (
              <li key={project.id}>
                <Link
                  to={`/projects/${project.id}`}
                  state={{ project }}
                  className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <ProjectThumbnail project={project} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {project.name}
                      </h3>
                      <span
                        className={`inline-flex shrink-0 items-center rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${getStatusPillClasses(project.status)}`}
                      >
                        {project.status}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{project.location}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                        <Users className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {project.expectedPersonnel} {t("người")}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-sm font-semibold text-foreground">
                      {project.progress}%
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t("Hoàn thành")}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between border-t border-border bg-muted/25 px-5 py-3">
            <span className="text-xs text-muted-foreground tabular-nums">
              {t("Hiển thị")} {visibleProjects.length} / {totalCount || projects.length}{" "}
              {t("dự án")}
            </span>
            <Link
              to="/projects"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-foreground hover:text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7 dark:hover:text-[#deb975]"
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
