import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import type { TaskPriority } from "@/features/Project/Detail/ProjectTasksTab";
import {
  formatShortDateVi,
  getStatusDotColor,
  type TaskWithProject,
} from "@/features/Task/detailTaskData";

interface DashboardTasksProps {
  tasks: TaskWithProject[];
  openCount: number;
  reviewCount: number;
  onCreateTask: () => void;
  onSelectStatusTask: (task: TaskWithProject) => void;
}

function getPriorityBadgeClasses(priority: TaskPriority): string {
  switch (priority) {
    case "Cao":
      return "bg-[#ffedea] text-[#831c1e] dark:bg-[#2c1a20] dark:text-[#f28b9c]";
    case "Trung bình":
      return "bg-[#fffbeb] text-[#92400e] dark:bg-[#332712] dark:text-[#f3c669]";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function DashboardTasks({
  tasks,
  openCount,
  reviewCount,
  onCreateTask,
  onSelectStatusTask,
}: DashboardTasksProps) {
  const { t } = useLanguage();
  const visibleTasks = tasks.slice(0, 5);

  return (
    <section
      aria-labelledby="dashboard-tasks-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h2
            id="dashboard-tasks-heading"
            className="text-base font-semibold text-foreground"
          >
            {t("Công việc sắp tới")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {openCount} {t("cần xử lý")} · {reviewCount} {t("chờ nghiệm thu")}
          </p>
        </div>
        <Link
          to="/tasks"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#855f1b] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#deb975]"
        >
          <span>{t("Xem tất cả")}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {visibleTasks.length === 0 ? (
        <div className="p-5">
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t("Không có công việc nào trong phạm vi lọc.")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCreateTask}
              className="mt-3 min-h-11 gap-1.5 sm:min-h-8"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t("Tạo công việc")}</span>
            </Button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {visibleTasks.map((task) => {
            const stableKey = `${task.projectId}-${task.id}-${task.code}`;
            const isDone = task.status === "Hoàn thành";
            return (
              <li
                key={stableKey}
                className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-muted/35"
              >
                <div className="mt-0.5 flex w-12 shrink-0 flex-col items-center rounded-md border border-border bg-muted/40 py-1.5 text-center tabular-nums">
                  <span className="text-xs font-semibold text-foreground">
                    {formatShortDateVi(task.dueDate)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    to={`/tasks/${task.code}`}
                    state={{ task }}
                    className="block truncate text-sm font-medium text-foreground hover:text-[#855f1b] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-[#deb975]"
                  >
                    <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                      {task.code}
                    </span>
                    {task.title}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {task.assignee} · {task.projectName}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: getStatusDotColor(task.status) }}
                        aria-hidden="true"
                      />
                      <span>{task.status}</span>
                    </span>
                    <span
                      className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${getPriorityBadgeClasses(task.priority)}`}
                    >
                      {task.priority}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelectStatusTask(task)}
                  aria-label={`${t("Cập nhật trạng thái")} ${task.code}`}
                  className="min-h-11 shrink-0 px-2 text-xs text-muted-foreground hover:text-foreground sm:min-h-8"
                >
                  <CheckCircle2
                    className={`size-4 ${isDone ? "text-[#247b50] dark:text-[#3fc07a]" : ""}`}
                    aria-hidden="true"
                  />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
