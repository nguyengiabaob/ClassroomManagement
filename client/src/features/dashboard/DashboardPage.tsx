import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/features/Language/LanguageContext";
import { getApprovalEntityMeta } from "@/features/Project/financialApprovalsService";
import { formatVnd } from "@/features/Project/projectOverviewHelpers";
import { DashboardAlerts } from "./DashboardAlerts";
import { DashboardKpiStrip } from "./DashboardKpiStrip";
import { DashboardProgressChart } from "./DashboardProgressChart";
import { DashboardProjects } from "./DashboardProjects";
import { useDashboardData } from "./useDashboardData";

function formatFreshnessTime(date: Date, lang: string): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function DashboardPage() {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("q") ?? "";
  const [projectScope, setProjectScope] = useState<string>("all");

  const {
    scopedProjects,
    scopedAlerts,
    pendingApprovals,
    pendingApprovalsTotal,
    projectOptions,
    kpis,
    costBySource,
    taskSummary,
    scopedOverdueTasks,
    isScoped,
    loading,
    error,
    isRefreshing,
    lastUpdated,
    refresh,
  } = useDashboardData({
    projectScope,
    searchQuery,
    isEn,
  });

  const scopedPendingApprovals =
    projectScope === "all"
      ? pendingApprovals
      : pendingApprovals.filter(
          (item) =>
            item.projectCode === projectScope ||
            scopedProjects.some((p) => p.id === item.projectId),
        );
  const effectivePendingTotal =
    projectScope === "all"
      ? pendingApprovalsTotal
      : scopedPendingApprovals.length;
  const showFinancialColumns =
    kpis.totalContractValue !== null || kpis.totalProjectedMargin !== null;

  const buildFindingSummary = (): string => {
    if (loading) {
      return isEn
        ? "Syncing live portfolio P&L, workforce, materials, and alerts..."
        : "Đang đồng bộ tổng hợp tài chính, P&L, nhân công, vật tư và cảnh báo toàn danh mục...";
    }
    if (error) {
      return isEn
        ? "Unable to reach portfolio summary API — click Retry to reload."
        : "Chưa kết nối được API tổng hợp danh mục — nhấn Thử lại để tải dữ liệu thực.";
    }
    const parts: string[] = [];
    if (kpis.atRiskProjectsCount > 0) {
      parts.push(
        isEn
          ? `${kpis.atRiskProjectsCount} projects at risk`
          : `${kpis.atRiskProjectsCount} công trình nguy cơ lỗ`,
      );
    }
    if (kpis.overBudgetProjectsCount > 0) {
      parts.push(
        isEn
          ? `${kpis.overBudgetProjectsCount} over budget`
          : `${kpis.overBudgetProjectsCount} vượt dự toán`,
      );
    }
    if (kpis.pendingApprovalCount > 0) {
      parts.push(
        isEn
          ? `${kpis.pendingApprovalCount} pending approvals`
          : `${kpis.pendingApprovalCount} mục chờ phê duyệt`,
      );
    }
    if (parts.length === 0) {
      return isEn
        ? `${kpis.activeProjects}/${kpis.totalProjects} active sites · ${kpis.totalActiveWorkers} workers · ${taskSummary.inProgress} tasks in progress`
        : `${kpis.activeProjects}/${kpis.totalProjects} công trình đang thi công · ${kpis.totalActiveWorkers} nhân sự · ${taskSummary.inProgress} công việc đang chạy`;
    }
    return parts.join(" · ");
  };
  const findingSummary = buildFindingSummary();

  const selectedProjectLabel =
    projectScope === "all"
      ? isEn
        ? "All projects"
        : "Tất cả dự án"
      : projectOptions.find((p) => p.code === projectScope)?.name ??
        projectScope;

  const hasActiveFilter =
    projectScope !== "all" || Boolean(searchQuery.trim());

  const clearFilters = () => {
    setProjectScope("all");
    if (searchQuery) {
      const next = new URLSearchParams(searchParams);
      next.delete("q");
      setSearchParams(next, { replace: true });
    }
  };

  return (
    <div className="w-full space-y-4 text-foreground">
      {/* Executive Header */}
      <header className="flex flex-col justify-between gap-3 rounded-xl border border-border border-t-[3px] border-t-[#b88d3e] bg-card px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
          >
            <LayoutDashboard className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold tracking-tight text-foreground">
              {isEn
                ? "Executive Portfolio Dashboard"
                : "Tổng quan Danh mục Công trình"}
            </h1>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {findingSummary}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {isEn ? "Updated" : "Cập nhật"}{" "}
            {formatFreshnessTime(lastUpdated, language)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={isRefreshing}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing || loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isEn ? "Refresh" : "Làm mới"}</span>
          </Button>
          <Link
            to="/projects"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--action)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--action-hover)]"
          >
            <span>{isEn ? "Manage Projects" : "Quản lý dự án"}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Error banner with retry */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={refresh}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{isEn ? "Retry" : "Thử lại"}</span>
          </Button>
        </div>
      )}

      {/* Scope Filter Row */}
      <div
        aria-label={isEn ? "Portfolio filters" : "Bộ lọc phạm vi"}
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
              aria-label={isEn ? "Filter by project" : "Lọc theo dự án"}
              className="h-9 min-w-[220px] border-border bg-card text-xs text-foreground sm:w-auto"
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
              <SelectItem value="all">
                {isEn ? "All projects" : "Tất cả dự án"}
              </SelectItem>
              {projectOptions.map((project) => (
                <SelectItem key={project.code} value={project.code}>
                  <span className="truncate">
                    {project.name} ({project.code})
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilter && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
            <span>
              {searchQuery.trim()
                ? `${isEn ? "Clear filter" : "Xóa lọc"} (“${searchQuery.trim()}”)`
                : isEn
                  ? "Clear filters"
                  : "Xóa bộ lọc"}
            </span>
          </Button>
        )}
      </div>

      {/* 6 Executive Portfolio KPIs */}
      <DashboardKpiStrip
        kpis={kpis}
        scopedOverdueTasks={scopedOverdueTasks}
        isScoped={isScoped}
        loading={loading}
        error={error}
      />

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        <div className="min-w-0 space-y-4">
          <DashboardProjects
            projects={scopedProjects}
            showFinancialColumns={showFinancialColumns}
            loading={loading}
            error={error}
            onRetry={refresh}
          />
          <DashboardProgressChart
            projects={scopedProjects}
            costBySource={costBySource}
            isScoped={isScoped}
            loading={loading}
            error={error}
            onRetry={refresh}
          />
        </div>

        <div className="min-w-0 space-y-4">
          {/* Live Task Summary Card */}
          <section
            aria-labelledby="dashboard-task-summary-heading"
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck
                  className="size-4 text-[#0f766e] dark:text-[#5eead4]"
                  aria-hidden="true"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2
                      id="dashboard-task-summary-heading"
                      className="text-sm font-semibold text-foreground"
                    >
                      {isEn
                        ? "Portfolio Task Execution"
                        : "Tình hình công việc toàn hệ thống"}
                    </h2>
                    {isScoped && (
                      <span className="rounded-full border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {isEn ? "Portfolio-wide" : "Toàn hệ thống"}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {taskSummary.done}/{taskSummary.total}{" "}
                    {isEn ? "completed" : "đã hoàn thành"}
                  </p>
                </div>
              </div>
              <Link
                to="/tasks"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f766e] hover:underline dark:text-[#5eead4]"
              >
                <span>{isEn ? "Tasks" : "Công việc"}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-4 text-xs tabular-nums sm:grid-cols-5 lg:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                <span className="block text-[11px] text-muted-foreground">
                  {isEn ? "To do" : "Cần làm"}
                </span>
                <strong className="mt-0.5 block text-base font-bold text-foreground">
                  {taskSummary.todo}
                </strong>
              </div>
              <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff]/60 px-3 py-2 dark:border-[#1e3a5f] dark:bg-[#132036]/40">
                <span className="block text-[11px] text-[#1d4ed8] dark:text-[#93c5fd]">
                  {isEn ? "In Progress" : "Đang làm"}
                </span>
                <strong className="mt-0.5 block text-base font-bold text-[#1d4ed8] dark:text-[#93c5fd]">
                  {taskSummary.inProgress}
                </strong>
              </div>
              <div className="rounded-lg border border-[#fde68a] bg-[#fffbeb]/60 px-3 py-2 dark:border-[#784910] dark:bg-[#2c210e]/40">
                <span className="block text-[11px] text-[#b45309] dark:text-[#fcd34d]">
                  {isEn ? "In Review" : "Nghiệm thu"}
                </span>
                <strong className="mt-0.5 block text-base font-bold text-[#b45309] dark:text-[#fcd34d]">
                  {taskSummary.inReview}
                </strong>
              </div>
              <div className="rounded-lg border border-[#a7f3d0] bg-[#ecfdf5]/60 px-3 py-2 dark:border-[#14533c] dark:bg-[#11261e]/40">
                <span className="block text-[11px] text-[#047857] dark:text-[#6ee7b7]">
                  {isEn ? "Done" : "Hoàn thành"}
                </span>
                <strong className="mt-0.5 block text-base font-bold text-[#047857] dark:text-[#6ee7b7]">
                  {taskSummary.done}
                </strong>
              </div>
              <div className="rounded-lg border border-[#fecdd3] bg-[#fff1f2]/60 px-3 py-2 dark:border-[#682135] dark:bg-[#2c151b]/40">
                <span className="block text-[11px] text-[#be123c] dark:text-[#fda4af]">
                  {isEn ? "Overdue" : "Trễ hạn"}
                </span>
                <strong className="mt-0.5 block text-base font-bold text-[#be123c] dark:text-[#fda4af]">
                  {taskSummary.overdue}
                </strong>
              </div>
            </div>
          </section>

          {effectivePendingTotal > 0 && (
            <section
              aria-labelledby="dashboard-pending-approvals-heading"
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck
                    className="size-4 text-[#b45309] dark:text-[#fcd34d]"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2
                        id="dashboard-pending-approvals-heading"
                        className="text-sm font-semibold text-foreground"
                      >
                        {isEn ? "Pending Approvals" : "Chứng từ chờ phê duyệt"}
                      </h2>
                      <span className="rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                        {effectivePendingTotal}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isEn
                        ? "Open a project to approve or reject pending items"
                        : "Mở công trình để phê duyệt hoặc từ chối chứng từ"}
                    </p>
                  </div>
                </div>
              </div>

              <ul className="divide-y divide-border">
                {scopedPendingApprovals.slice(0, 5).map((item) => {
                  const meta = getApprovalEntityMeta(item.entityType, isEn);
                  return (
                    <li
                      key={`${item.entityType}-${item.entityId}`}
                    >
                      <Link
                        to={`/projects/${item.projectId}`}
                        className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                              {meta.label}
                            </span>
                            {item.needsDirectorApproval && (
                              <span className="rounded-full border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                                {isEn ? "ADMIN" : "Cần ADMIN"}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs font-semibold text-foreground">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.projectCode ? `${item.projectCode} · ` : ""}
                            {item.projectName}
                          </p>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <strong className="block text-xs font-bold text-foreground">
                            {formatVnd(item.amountNet)}
                          </strong>
                          <span className="text-[10.5px] text-muted-foreground">
                            {isEn ? "Net" : "Trước VAT"}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <DashboardAlerts
            alerts={scopedAlerts}
            scopeLabel={projectScope !== "all" ? selectedProjectLabel : undefined}
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
