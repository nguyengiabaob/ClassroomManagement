import { ArrowRight, CheckCircle2, ClipboardCheck, Plus } from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { UserBadge } from "@/components/ui/user-badge";
import { useLanguage } from "@/features/Language/LanguageContext";
import type {
  TaskPriority,
  TaskStatus,
} from "@/features/Project/Detail/ProjectTasksTab";
import {
  formatShortDateVi,
  type TaskWithProject,
} from "@/features/Task/detailTaskData";
import { lookupEmployeeMeta } from "@/features/UserManagement/UserManagementService";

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
      return "border border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c1a20] dark:text-[#fda4af]";
    case "Trung bình":
      return "border border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#332712] dark:text-[#fcd34d]";
    default:
      return "border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#7dd3fc]";
  }
}

function getDateChipClasses(priority: TaskPriority, isDone: boolean): string {
  if (isDone) {
    return "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]";
  }
  switch (priority) {
    case "Cao":
      return "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]";
    case "Trung bình":
      return "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]";
    default:
      return "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]";
  }
}

function getTaskStatusDotColor(status: TaskStatus): string {
  switch (status) {
    case "Hoàn thành":
      return "#059669";
    case "Đang thực hiện":
      return "#2563eb";
    case "Chờ nghiệm thu":
      return "#d97706";
    default:
      return "#64748b";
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#f4fbf9] px-5 py-4 dark:bg-card">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] dark:border-[#115e59] dark:bg-[#0f2926] dark:text-[#5eead4]"
          >
            <ClipboardCheck className="size-4" />
          </span>
          <div>
            <h2
              id="dashboard-tasks-heading"
              className="text-sm font-semibold text-foreground"
            >
              {t("Công việc sắp tới")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {openCount} {t("cần xử lý")} · {reviewCount} {t("chờ nghiệm thu")}
            </p>
          </div>
        </div>
        <Link
          to="/tasks"
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[#0f766e] hover:bg-[#f0fdfa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 dark:text-[#5eead4] dark:hover:bg-accent"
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
              className="mt-3 min-h-11 gap-1.5 text-xs sm:min-h-8"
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
                className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-[#faf6ec]/70 hover:shadow-[inset_3px_0_0_#0f766e] dark:hover:bg-muted/35"
              >
                <div
                  className={`mt-0.5 flex w-13 shrink-0 flex-col items-center rounded-lg border py-1.5 text-center tabular-nums ${getDateChipClasses(task.priority, isDone)}`}
                >
                  <span className="text-[11px] font-bold">
                    {formatShortDateVi(task.dueDate)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    to={`/tasks/${task.code}`}
                    state={{ task }}
                    className="block truncate text-[13px] font-medium text-foreground hover:text-[#0f766e] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-[#5eead4]"
                  >
                    <span className="mr-1.5 text-[11px] font-semibold tabular-nums text-[#6d4d13] dark:text-[#deb975]">
                      {task.code}
                    </span>
                    {task.title}
                  </Link>
                  <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <UserBadge
                      name={task.assignee}
                      role={lookupEmployeeMeta(task.assignee)?.role}
                      department={lookupEmployeeMeta(task.assignee)?.department}
                      size="xs"
                      nameClassName="text-xs font-medium text-muted-foreground"
                    />
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{task.projectName}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: getTaskStatusDotColor(task.status) }}
                        aria-hidden="true"
                      />
                      <span>{task.status}</span>
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getPriorityBadgeClasses(task.priority)}`}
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
                  className="min-h-11 shrink-0 px-2 text-xs text-muted-foreground hover:bg-[#ecfdf5] hover:text-[#059669] sm:min-h-8 dark:hover:bg-accent"
                >
                  <CheckCircle2
                    className={`size-4 ${isDone ? "text-[#059669] dark:text-[#34d399]" : ""}`}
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
