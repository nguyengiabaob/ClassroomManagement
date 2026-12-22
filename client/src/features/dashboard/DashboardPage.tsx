import { useMemo, useState } from "react";
import { LayoutDashboard, Plus, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/features/Language/LanguageContext";
import { CreateTaskDialog } from "@/features/Task/CreateTaskDialog";
import { TaskStatusDialog } from "@/features/Task/TaskStatusDialog";
import type { TaskWithProject } from "@/features/Task/detailTaskData";
import { DashboardAlerts } from "./DashboardAlerts";
import { DashboardKpiStrip } from "./DashboardKpiStrip";
import { DashboardProgressChart } from "./DashboardProgressChart";
import { DashboardProjects } from "./DashboardProjects";
import { DashboardTasks } from "./DashboardTasks";
import {
  useDashboardData,
  type DashboardTimeWindow,
} from "./useDashboardData";

const TIME_WINDOW_OPTIONS: Array<{ value: DashboardTimeWindow; labelKey: string }> = [
  { value: "all", labelKey: "Tất cả" },
  { value: "today", labelKey: "Hôm nay" },
  { value: "week", labelKey: "7 ngày tới" },
];

function formatFreshnessTime(date: Date, lang: string): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function DashboardPage() {
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("q") ?? "";

  const [projectScope, setProjectScope] = useState<string>("all");
  const [timeWindow, setTimeWindow] = useState<DashboardTimeWindow>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [statusTargetTask, setStatusTargetTask] =
    useState<TaskWithProject | null>(null);

  const {
    scopedProjects,
    projectsTotal,
    projectsLoading,
    projectsError,
    allTasks,
    scopedTasks,
    alerts,
    projectOptions,
    kpis,
    lastUpdated,
    isRefreshing,
    refresh,
    handleTaskCreated,
    handleUpdateTaskStatus,
  } = useDashboardData({
    projectScope,
    timeWindow,
    searchQuery,
  });

  const findingSummary = useMemo(() => {
    if (projectsLoading) {
      return t("Đang đồng bộ tiến độ công trình, công việc và cảnh báo hiện trường...");
    }
    if (projectsError) {
      return t("Không thể tải API dự án — đang hiển thị công việc, vật tư và nhân sự cục bộ.");
    }
    const parts: string[] = [];
    if (kpis.urgentAlertsCount > 0) {
      parts.push(`${kpis.urgentAlertsCount} ${t("cảnh báo cần xử lý")}`);
    }
    if (kpis.pendingReviewTasksCount > 0) {
      parts.push(`${kpis.pendingReviewTasksCount} ${t("hạng mục chờ nghiệm thu")}`);
    }
    if (parts.length === 0) {
      return `${kpis.activeProjectsCount ?? 0} ${t("công trình đang thi công")} · ${kpis.openTasksCount} ${t("công việc đang mở")}`;
    }
    return parts.join(" · ");
  }, [projectsLoading, projectsError, kpis, t]);

  const selectedProjectLabel =
    projectScope === "all"
      ? t("Tất cả dự án")
      : projectOptions.find((p) => p.code === projectScope)?.name ?? projectScope;

  const hasActiveFilter =
    projectScope !== "all" || timeWindow !== "all" || Boolean(searchQuery.trim());

  const clearFilters = () => {
    setProjectScope("all");
    setTimeWindow("all");
    if (searchQuery) {
      const next = new URLSearchParams(searchParams);
      next.delete("q");
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div className="w-full space-y-4 text-foreground">
      {/* Operational header: framed band with brand accent + icon mark + finding + actions */}
      <header className="flex flex-col justify-between gap-3 rounded-xl border border-border border-t-[3px] border-t-[#b88d3e] bg-[#fffefb] px-5 py-4 sm:flex-row sm:items-center dark:bg-card">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
          >
            <LayoutDashboard className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {t("Tổng quan công trường")}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">{findingSummary}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("Cập nhật")} {formatFreshnessTime(lastUpdated, language)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isRefreshing}
            aria-label={t("Làm mới dữ liệu")}
            className="min-h-11 gap-1.5 border-border bg-card text-foreground hover:bg-[#faf6ec] sm:min-h-9 dark:hover:bg-muted"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{t("Làm mới")}</span>
          </Button>
          <Button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="min-h-11 gap-1.5 bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] sm:min-h-9"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{t("Tạo công việc")}</span>
          </Button>
        </div>
      </header>

      {/* Compact scope filters: project selector + time window segmented control */}
      <div
        aria-label={t("Bộ lọc phạm vi")}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={projectScope}
            onValueChange={(value) => {
              if (value) setProjectScope(value);
            }}
          >
            <SelectTrigger
              aria-label={t("Lọc theo dự án")}
              className="min-h-11 w-full min-w-[200px] border-border bg-card text-xs text-foreground sm:min-h-9 sm:w-auto"
            >
              <SelectValue>
                <span className="inline-flex items-center gap-2 truncate">
                  <SlidersHorizontal
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate">{selectedProjectLabel}</span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start">
              <SelectItem value="all">{t("Tất cả dự án")}</SelectItem>
              {projectOptions.map((project) => (
                <SelectItem key={project.code} value={project.code}>
                  <span className="truncate">
                    {project.name} ({project.code})
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div
            role="group"
            aria-label={t("Khoảng thời gian công việc")}
            className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5"
          >
            {TIME_WINDOW_OPTIONS.map((option) => {
              const active = timeWindow === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTimeWindow(option.value)}
                  className={`min-h-10 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 ${
                    active
                      ? "border-[#fcd34d] bg-[#fffbeb] font-semibold text-[#92400e] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#f3c669]"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {hasActiveFilter && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="min-h-11 gap-1 text-xs text-muted-foreground hover:text-foreground sm:min-h-8"
          >
            <X className="size-3.5" aria-hidden="true" />
            <span>
              {searchQuery.trim()
                ? `${t("Xóa lọc")} (“${searchQuery.trim()}”)`
                : t("Xóa bộ lọc")}
            </span>
          </Button>
        )}
      </div>

      {/* Flat hairline-divided KPI strip */}
      <DashboardKpiStrip
        kpis={kpis}
        projectsLoading={projectsLoading}
        projectsError={projectsError}
      />

      {/* Balanced 2-column operational workspace (single 16px gutter, activates at lg) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
        <div className="min-w-0 space-y-4">
          <DashboardProgressChart
            projects={scopedProjects}
            loading={projectsLoading}
            error={projectsError}
            onRetry={refresh}
          />
          <DashboardProjects
            projects={scopedProjects}
            totalCount={projectsTotal}
            loading={projectsLoading}
            error={projectsError}
            onRetry={refresh}
          />
        </div>

        <div className="min-w-0 space-y-4">
          <DashboardTasks
            tasks={scopedTasks}
            openCount={kpis.openTasksCount}
            reviewCount={kpis.pendingReviewTasksCount}
            onCreateTask={() => setIsCreateOpen(true)}
            onSelectStatusTask={setStatusTargetTask}
          />
          <DashboardAlerts alerts={alerts} />
        </div>
      </div>

      <CreateTaskDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        projectOptions={projectOptions}
        fallbackTasks={allTasks}
        onCreated={handleTaskCreated}
      />

      <TaskStatusDialog
        task={statusTargetTask}
        onOpenChange={(open) => {
          if (!open) setStatusTargetTask(null);
        }}
        onConfirm={(nextStatus) => {
          if (statusTargetTask) {
            handleUpdateTaskStatus(statusTargetTask, nextStatus);
          }
        }}
      />
    </div>
  );
}

export default DashboardPage;
