import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useLocation, useParams } from "react-router";
import { toast } from "sonner";
import AddProjectModal, { type NewProjectValues } from "../AddProjectModal";
import {
  canManageProject,
  canWriteProjectTasks,
  getProjectById,
  getProjectError,
  resolveProjectFinancialPermissions,
  toProject,
  toProjectData,
  updateProject,
  type ProjectItem,
} from "../projectService";
import {
  buildFallbackOverview,
  formatDateRange,
  formatVnd,
  getOverviewError,
  getProjectOverview,
  type ProjectOverviewData,
} from "../projectOverviewService";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Calculator,
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  HardHat,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Package,
  Pencil,
  RefreshCw,
  Settings2,
  Share2,
  TrendingUp,
  UsersRound,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/features/Language/LanguageContext";
import MaterialsPage from "@/features/Materials/MaterialsPage";
import type { RootState } from "@/redux/store";
import { computeTargetMargin } from "../projectQuotationHelpers";
import {
  formatCpi,
  formatSignedVnd,
  getHealthStatusMeta,
} from "../projectPnlHelpers";
import EmployeeManager from "./employeeManager";
import PendingApprovalsPanel from "./PendingApprovalsPanel";
import ProjectBudgetSection from "./ProjectBudgetSection";
import ProjectExpensesSheet from "./ProjectExpensesSheet";
import ProjectMilestonesSection from "./ProjectMilestonesSection";
import ProjectPnlTab from "./ProjectPnlTab";
import ProjectQuotationTab from "./ProjectQuotationTab";
import ProjectSettingsTab from "./ProjectSettingsTab";
import ProjectTasksTab from "./ProjectTasksTab";
import "./ProjectDetail.css";

type ProjectTabId =
  | "overview"
  | "quotations"
  | "pnl"
  | "tasks"
  | "materials"
  | "people"
  | "files"
  | "settings";

type StatusTone = {
  accent: string;
  bg: string;
  border: string;
  ink: string;
  track: string;
};

interface SessionUserFallback {
  id?: number;
  role?: string;
}

function readStoredSessionUser(): SessionUserFallback {
  try {
    const raw = localStorage.getItem("user_session");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as SessionUserFallback)
      : {};
  } catch {
    return {};
  }
}

function getProjectStatusTone(status: string, progress: number): StatusTone {
  const s = status.toLowerCase();
  if (
    s.includes("hoàn thành") ||
    s.includes("bàn giao") ||
    s.includes("complete") ||
    progress >= 100
  ) {
    return {
      accent: "#059669",
      bg: "#ecfdf5",
      border: "#a7f3d0",
      ink: "#047857",
      track: "#d1fae5",
    };
  }
  if (
    s.includes("chậm") ||
    s.includes("trễ") ||
    s.includes("hủy") ||
    s.includes("delay") ||
    s.includes("cancel")
  ) {
    return {
      accent: "#e11d48",
      bg: "#fff1f2",
      border: "#fecdd3",
      ink: "#be123c",
      track: "#ffe4e6",
    };
  }
  if (
    s.includes("tạm dừng") ||
    s.includes("chờ") ||
    s.includes("chuẩn bị") ||
    s.includes("pause") ||
    s.includes("plan")
  ) {
    return {
      accent: "#d97706",
      bg: "#fffbeb",
      border: "#fde68a",
      ink: "#b45309",
      track: "#fef3c7",
    };
  }
  return {
    accent: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
    ink: "#1d4ed8",
    track: "#dbeafe",
  };
}

const VALID_PROJECT_TABS: ReadonlySet<ProjectTabId> = new Set([
  "overview",
  "quotations",
  "pnl",
  "tasks",
  "materials",
  "people",
  "files",
  "settings",
]);

function readTabFromSearch(search: string): ProjectTabId | null {
  const param = new URLSearchParams(search).get("tab")?.trim().toLowerCase();
  if (param && VALID_PROJECT_TABS.has(param as ProjectTabId)) {
    return param as ProjectTabId;
  }
  return null;
}

export default function ProjectDetail() {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const location = useLocation();
  const [tabState, setTabState] = useState<{
    search: string;
    tab: ProjectTabId;
  }>(() => ({
    search: location.search,
    tab: readTabFromSearch(location.search) ?? "overview",
  }));
  const activeTab: ProjectTabId =
    tabState.search === location.search
      ? tabState.tab
      : (readTabFromSearch(location.search) ?? tabState.tab);
  const setActiveTab = useCallback(
    (nextTab: ProjectTabId) => {
      setTabState({ search: location.search, tab: nextTab });
    },
    [location.search],
  );
  const { projectId } = useParams<{ projectId: string }>();
  const [milestoneFilterState, setMilestoneFilterState] = useState<{
    projectId: string;
    milestoneId: number | null;
  }>({ projectId: projectId ?? "", milestoneId: null });
  const selectedMilestoneId =
    milestoneFilterState.projectId === (projectId ?? "")
      ? milestoneFilterState.milestoneId
      : null;
  const setSelectedMilestoneId = useCallback(
    (milestoneId: number | null) => {
      setMilestoneFilterState({ projectId: projectId ?? "", milestoneId });
    },
    [projectId],
  );
  const [expensesSheetOpen, setExpensesSheetOpen] = useState(false);
  const [expensesAllocationFilter, setExpensesAllocationFilter] =
    useState<string>("ALL");

  const reduxUser = useSelector((state: RootState) => state.users);
  const currentUser = useMemo(() => {
    const fallback = readStoredSessionUser();
    return {
      id: reduxUser.id ?? fallback.id,
      role: reduxUser.role || fallback.role || "",
    };
  }, [reduxUser.id, reduxUser.role]);

  const projectTabs = useMemo<
    Array<{
      id: ProjectTabId;
      label: string;
      tone: "gold" | "blue" | "amber" | "emerald" | "teal" | "slate";
      icon: typeof LayoutDashboard;
    }>
  >(
    () => [
      {
        id: "overview",
        label: isEn ? "Overview" : "Tổng quan",
        tone: "gold",
        icon: LayoutDashboard,
      },
      {
        id: "quotations",
        label: isEn ? "Quotations & BOQ" : "Báo giá & Dự toán",
        tone: "emerald",
        icon: Calculator,
      },
      {
        id: "pnl",
        label: isEn ? "P&L / EVM" : "Lãi / Lỗ (P&L)",
        tone: "gold",
        icon: BarChart3,
      },
      {
        id: "tasks",
        label: isEn ? "Tasks" : "Công việc",
        tone: "blue",
        icon: ListChecks,
      },
      {
        id: "materials",
        label: isEn ? "Materials" : "Vật tư",
        tone: "amber",
        icon: Package,
      },
      {
        id: "people",
        label: isEn ? "Workforce" : "Nhân sự",
        tone: "emerald",
        icon: UsersRound,
      },
      {
        id: "files",
        label: isEn ? "Documents" : "Tài liệu",
        tone: "teal",
        icon: FileText,
      },
      {
        id: "settings",
        label: isEn ? "Permissions & Settings" : "Phân quyền & Cài đặt",
        tone: "slate",
        icon: Settings2,
      },
    ],
    [isEn],
  );

  const stateProject = useMemo(() => {
    const raw = (location.state as { project?: unknown } | null)?.project;
    if (!raw || typeof raw !== "object") return undefined;
    try {
      const item = toProject(raw);
      if (
        String(item.id) === String(projectId ?? "") ||
        item.projectCode.toLowerCase() === String(projectId ?? "").toLowerCase()
      ) {
        return item;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }, [location.state, projectId]);

  const [result, setResult] = useState<{
    id: string;
    overview?: ProjectOverviewData;
    error?: string;
    overviewWarning?: string;
  }>();
  const [reload, setReload] = useState(0);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const refreshOverview = useCallback(() => {
    setReload((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const normalizedId = projectId ?? "";

    const load = async () => {
      try {
        const overview = await getProjectOverview(
          normalizedId,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setResult({ id: normalizedId, overview });
        }
        return;
      } catch (overviewError: unknown) {
        if (controller.signal.aborted) return;

        // Graceful fallback to getProjectById / location.state without faking milestones or spend
        const warningMsg = getOverviewError(overviewError, isEn);
        try {
          const fallbackProject =
            (await getProjectById(normalizedId, controller.signal)) ??
            stateProject;
          if (!controller.signal.aborted) {
            if (fallbackProject) {
              setResult({
                id: normalizedId,
                overview: buildFallbackOverview(fallbackProject),
                overviewWarning: warningMsg,
              });
            } else {
              setResult({ id: normalizedId });
            }
          }
        } catch (projectError: unknown) {
          if (!controller.signal.aborted) {
            if (stateProject) {
              setResult({
                id: normalizedId,
                overview: buildFallbackOverview(stateProject),
                overviewWarning: warningMsg,
              });
            } else {
              setResult({
                id: normalizedId,
                error: getProjectError(projectError, isEn),
              });
            }
          }
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [projectId, reload, stateProject, isEn]);

  const retry = () => {
    setResult(undefined);
    setReload((value) => value + 1);
  };

  const isCurrentResult = result?.id === (projectId ?? "");
  const fallbackStateOverview = useMemo(
    () => (stateProject ? buildFallbackOverview(stateProject) : undefined),
    [stateProject],
  );
  const overview =
    (isCurrentResult ? result?.overview : undefined) ?? fallbackStateOverview;
  const project = overview?.project;
  const overviewWarning = isCurrentResult ? result?.overviewWarning : undefined;

  const canManage = useMemo(
    () => canManageProject(currentUser, project),
    [currentUser, project],
  );
  const canWrite = useMemo(
    () => canWriteProjectTasks(currentUser, project),
    [currentUser, project],
  );
  const finPerms = useMemo(
    () => resolveProjectFinancialPermissions(currentUser, project),
    [currentUser, project],
  );
  const visibleProjectTabs = useMemo(
    () =>
      projectTabs.filter((tab) => {
        if (tab.id === "quotations" && !finPerms.canViewQuotations) {
          return false;
        }
        if (tab.id === "pnl" && !finPerms.canViewPnl) {
          return false;
        }
        return true;
      }),
    [projectTabs, finPerms.canViewQuotations, finPerms.canViewPnl],
  );
  const effectiveActiveTab: ProjectTabId =
    (activeTab === "quotations" && !finPerms.canViewQuotations) ||
    (activeTab === "pnl" && !finPerms.canViewPnl)
      ? "overview"
      : activeTab;

  if (!project && !isCurrentResult) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <p role="status">
            {isEn ? "Loading project details..." : "Đang tải chi tiết dự án..."}
          </p>
        </main>
      </div>
    );
  }

  if (!project && result?.error) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <p role="alert">{result.error}</p>
          <div className="project-detail-state-actions">
            <Button onClick={retry}>{isEn ? "Retry" : "Thử lại"}</Button>
            <Link to="/projects" className="project-detail-back-link">
              <ArrowLeft size={15} aria-hidden="true" />
              {isEn ? "Back to Projects" : "Quay lại danh sách dự án"}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!project || !overview) {
    return (
      <div className="project-detail-app">
        <main className="project-detail-content">
          <h1>{isEn ? "Project not found" : "Không tìm thấy dự án"}</h1>
          <p role="alert">
            {isEn
              ? `Project code ${projectId} does not exist.`
              : `Mã dự án ${projectId} không tồn tại.`}
          </p>
          <Link to="/projects" className="project-detail-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            {isEn ? "Back to Projects" : "Quay lại danh sách dự án"}
          </Link>
        </main>
      </div>
    );
  }

  const {
    budgetSummary,
    milestones,
    taskSummary,
    progressSource,
    costConfig,
    quotationSummary,
    expenseBreakdownBySource,
    laborSummary,
    pnlSnapshot,
  } = overview;

  const hasSourceBreakdown = Boolean(
    expenseBreakdownBySource &&
      (expenseBreakdownBySource.material !== 0 ||
        expenseBreakdownBySource.manual !== 0 ||
        expenseBreakdownBySource.labor !== 0 ||
        expenseBreakdownBySource.subcontractor !== 0),
  );

  const contractValue =
    finPerms.canViewContractValue &&
    project.contractValue != null &&
    project.contractValue > 0
      ? project.contractValue
      : null;
  const computedMargin = computeTargetMargin(
    contractValue,
    budgetSummary.totalBudget,
  );
  const targetMargin = finPerms.canViewContractValue
    ? (quotationSummary?.targetMargin ?? computedMargin.targetMargin)
    : null;
  const targetMarginPct = finPerms.canViewContractValue
    ? (quotationSummary?.targetMarginPct ?? computedMargin.targetMarginPct)
    : null;

  const handleUpdate = async (values: NewProjectValues) => {
    try {
      await updateProject(project.id, toProjectData(values));
    } catch (error) {
      throw new Error(getProjectError(error, isEn));
    }
    setIsEditOpen(false);
    toast.success(isEn ? "Project updated" : "Đã cập nhật dự án");
    refreshOverview();
  };

  const handleExport = () => {
    const milestoneLines =
      milestones.length > 0
        ? milestones.map(
            (m) =>
              `  - ${m.code} ${m.title} (${m.weight}%): ${m.computedProgress}% (${m.doneTasks}/${m.totalTasks} tasks)`,
          )
        : ["  - Chưa thiết lập mốc thi công"];

    const allocationLines =
      budgetSummary.allocations.length > 0
        ? budgetSummary.allocations.map(
            (a) =>
              `  - ${a.categoryCode} ${a.name}: Phân bổ ${formatVnd(a.allocatedAmount)} | Thực chi ${formatVnd(a.spentAmount)} (${a.utilizationPct}%)`,
          )
        : ["  - Chưa thiết lập cơ cấu phân bổ ngân sách"];

    const report = [
      project.name,
      project.projectCode,
      project.location,
      project.status,
      `Tiến độ: ${project.progress}% (${progressSource === "MILESTONES" ? "Tự động từ mốc thi công" : "Cập nhật thủ công"})`,
      `Tổng ngân sách: ${formatVnd(budgetSummary.totalBudget)}`,
      `Đã giải ngân: ${formatVnd(budgetSummary.disbursedTotal)} (${budgetSummary.disbursementPct}%)`,
      `Hạn mức còn lại: ${formatVnd(budgetSummary.remainingBudget)}`,
      `${project.rightLabel}: ${project.rightValue}`,
      "Mốc thi công:",
      ...milestoneLines,
      "Cơ cấu phân bổ ngân sách:",
      ...allocationLines,
    ].join("\n");
    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = `${project.projectCode || project.id}-report.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectMilestoneTasks = (milestoneId: number) => {
    setSelectedMilestoneId(milestoneId);
    setActiveTab("tasks");
  };

  const handleOpenExpenses = (allocationId?: number) => {
    setExpensesAllocationFilter(allocationId ? String(allocationId) : "ALL");
    setExpensesSheetOpen(true);
  };

  const hasLiveLabor = Boolean(
    laborSummary && laborSummary.activeWorkersCount > 0,
  );
  const engineersCount = hasLiveLabor
    ? laborSummary!.internalStaffCount
    : Math.max(1, Math.round(project.expectedPersonnel * 0.18));
  const workersCount = hasLiveLabor
    ? laborSummary!.dailyWorkersCount + laborSummary!.subcontractorCount
    : Math.max(0, project.expectedPersonnel - engineersCount);
  const pnlHealthMeta = pnlSnapshot
    ? getHealthStatusMeta(pnlSnapshot.healthStatus, isEn)
    : null;

  const statusTone = getProjectStatusTone(project.status, project.progress);

  const defaultCover =
    "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1000&q=85";
  const coverImage =
    project.image?.trim() || project.imageUrl?.trim() || defaultCover;

  const progressSourceLabel =
    progressSource === "MILESTONES" && milestones.length > 0
      ? isEn
        ? `Auto from ${milestones.length} milestones`
        : `Tự động từ ${milestones.length} mốc`
      : isEn
        ? "Manual update"
        : "Cập nhật thủ công";

  const clampedDisbursementPct = Math.max(
    0,
    Math.min(100, Math.round(budgetSummary.disbursementPct)),
  );
  const scheduleLabel = formatDateRange(
    project.startDate,
    project.plannedEndDate,
    isEn,
  );

  return (
    <div
      className="project-detail-app"
      style={
        {
          "--pd-status-accent": statusTone.accent,
          "--pd-status-bg": statusTone.bg,
          "--pd-status-border": statusTone.border,
          "--pd-status-ink": statusTone.ink,
          "--pd-status-track": statusTone.track,
        } as React.CSSProperties
      }
    >
      <main className="project-detail-main">
        <section className="project-detail-content">
          <div className="project-detail-top-nav">
            <Link to="/projects" className="project-detail-back-link">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>
                {isEn ? "Back to Projects" : "Quay lại danh sách dự án"}
              </span>
            </Link>
          </div>

          {overviewWarning && (
            <div className="project-overview-warning-banner" role="alert">
              <div className="flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
                <span>
                  {isEn
                    ? `Live milestones & budget overview unavailable (${overviewWarning}). Showing base project info without estimated figures.`
                    : `Chưa tải được dữ liệu mốc thi công & ngân sách chi tiết (${overviewWarning}). Đang hiển thị thông tin dự án cơ bản.`}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={refreshOverview}
                className="h-7.5 shrink-0 gap-1.5 text-xs"
              >
                <RefreshCw size={12.5} aria-hidden="true" />
                <span>{isEn ? "Retry" : "Thử lại"}</span>
              </Button>
            </div>
          )}

          <div className="project-detail-title-row">
            <div className="project-detail-title-copy">
              <div className="project-detail-badges">
                <Badge
                  variant="secondary"
                  className="project-detail-code-badge"
                >
                  {project.projectCode}
                </Badge>
                <Badge
                  variant="outline"
                  className="project-detail-status-badge"
                >
                  <span
                    className="project-detail-status-dot"
                    aria-hidden="true"
                  />
                  {project.status}
                </Badge>
              </div>
              <h1>{project.name}</h1>
              <div className="project-detail-meta">
                <span>
                  <MapPin size={15} aria-hidden="true" />
                  {project.location}
                </span>
                {(project.startDate || project.plannedEndDate) && (
                  <span>
                    <CalendarDays size={15} aria-hidden="true" />
                    <span className="tabular-nums">{scheduleLabel}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="project-detail-title-actions">
              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  className="project-detail-edit-button"
                  onClick={() => setIsEditOpen(true)}
                >
                  <Pencil size={15} aria-hidden="true" />
                  {isEn ? "Edit" : "Chỉnh sửa"}
                </Button>
              )}
              <Button
                type="button"
                className="project-detail-export-button"
                onClick={handleExport}
              >
                <Share2 size={15} aria-hidden="true" />
                {isEn ? "Export report" : "Xuất báo cáo"}
              </Button>
            </div>
          </div>

          <div className="project-detail-summary-grid">
            <Card className="project-detail-progress-card block gap-0 py-0">
              <div className="project-detail-card-title">
                <div className="flex flex-wrap items-center gap-2">
                  <h2>{isEn ? "Overall Progress" : "Tiến độ tổng thể"}</h2>
                  <span
                    className={`project-progress-source-pill ${
                      progressSource === "MILESTONES" && milestones.length > 0
                        ? "is-auto"
                        : "is-manual"
                    }`}
                  >
                    {progressSourceLabel}
                  </span>
                </div>
                <span>
                  <TrendingUp size={18} aria-hidden="true" />
                </span>
              </div>

              <div className="project-detail-progress-body">
                <div
                  className="project-detail-progress-ring"
                  aria-label={`Tiến độ hoàn thành ${project.progress}%`}
                  style={{
                    background: `conic-gradient(from -90deg, ${statusTone.accent} 0 ${project.progress}%, ${statusTone.track} ${project.progress}% 100%)`,
                  }}
                >
                  <div>
                    <strong>{project.progress}%</strong>
                    <span>{isEn ? "Complete" : "Hoàn thành"}</span>
                  </div>
                </div>

                <div className="project-detail-progress-info">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {isEn ? "Actual Disbursed" : "Giải ngân thực tế"}
                      </span>
                      {budgetSummary.hasExpenses && (
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            budgetSummary.isOverBudget
                              ? "text-[#be123c] dark:text-[#fda4af]"
                              : "text-[#047857] dark:text-[#6ee7b7]"
                          }`}
                        >
                          {Math.round(budgetSummary.disbursementPct * 10) / 10}%
                        </span>
                      )}
                    </div>
                    <strong
                      className={
                        budgetSummary.isOverBudget
                          ? "text-[#be123c] dark:text-[#fda4af]"
                          : undefined
                      }
                    >
                      {budgetSummary.hasExpenses ? (
                        formatVnd(budgetSummary.disbursedTotal)
                      ) : (
                        <>
                          0 đ{" "}
                          <small className="font-normal text-[#6f6c76]">
                            (
                            {isEn
                              ? "No expenses recorded"
                              : "Chưa ghi nhận chi phí"}
                            )
                          </small>
                        </>
                      )}
                    </strong>
                    <Progress
                      value={
                        budgetSummary.hasExpenses ? clampedDisbursementPct : 0
                      }
                      className="project-detail-time-track"
                      indicatorClassName={
                        budgetSummary.isOverBudget
                          ? "bg-[#e11d48]"
                          : "project-detail-time-indicator"
                      }
                    />
                  </div>
                  <div className="project-detail-budget">
                    <span>{project.leftLabel}</span>
                    <strong>{formatVnd(budgetSummary.totalBudget)}</strong>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="project-detail-workforce-card block gap-0 py-0">
              <div className="project-detail-workforce-title">
                <h2>
                  <span className="project-detail-workforce-icon">
                    <UsersRound size={18} aria-hidden="true" />
                  </span>
                  {hasLiveLabor
                    ? isEn
                      ? `Active Workforce (${laborSummary!.activeWorkersCount})`
                      : `Nhân sự thực tế (${laborSummary!.activeWorkersCount})`
                    : project.rightLabel}
                </h2>
                <ChevronRight size={20} aria-hidden="true" />
              </div>

              <div className="project-detail-workforce-stats">
                <div className="is-blue">
                  <span>
                    {hasLiveLabor
                      ? isEn
                        ? "Staff & Engineers"
                        : "Kỹ sư / Biên chế"
                      : isEn
                        ? "Site Engineers (Est.)"
                        : "Kỹ sư giám sát (DK)"}
                  </span>
                  <strong>
                    {engineersCount}{" "}
                    <small>{isEn ? "people" : "người"}</small>
                  </strong>
                </div>
                <div className="is-emerald">
                  <span>
                    {hasLiveLabor
                      ? isEn
                        ? "Daily & Subcontract"
                        : "Công nhật & Tổ đội"
                      : isEn
                        ? "Field Workers (Est.)"
                        : "Công nhân (DK)"}
                  </span>
                  <strong>
                    {workersCount} <small>{isEn ? "people" : "người"}</small>
                  </strong>
                </div>
              </div>

              <Button type="button" onClick={() => setActiveTab("people")}>
                {isEn ? "Manage labor & subcontracts" : "Quản lý chấm công & khoán"}
              </Button>
            </Card>
          </div>

          <nav className="project-detail-tabs" aria-label="Nội dung dự án">
            {visibleProjectTabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  type="button"
                  variant="ghost"
                  data-tone={tab.tone}
                  className={effectiveActiveTab === tab.id ? "active" : ""}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <TabIcon
                    size={14}
                    className="mr-1.5 inline-block shrink-0"
                    aria-hidden="true"
                  />
                  {tab.label}
                </Button>
              );
            })}
          </nav>

          <section className="project-detail-tab-panel" aria-live="polite">
            <span className="sr-only">
              Đang xem mục{" "}
              {visibleProjectTabs.find((tab) => tab.id === effectiveActiveTab)
                ?.label ?? effectiveActiveTab}
            </span>

            {effectiveActiveTab === "overview" && (
              <div className="project-overview-grid">
                <div className="project-overview-stack">
                  <article className="project-overview-card is-status-accent">
                    <div className="project-overview-hero">
                      <img
                        src={coverImage}
                        alt={`Phối cảnh dự án ${project.name}`}
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = defaultCover;
                        }}
                      />
                      <div className="project-overview-hero-overlay">
                        <div className="project-overview-hero-top">
                          <span className="project-overview-pill">
                            <span className="project-overview-pill-dot" />
                            {project.status}
                          </span>
                          <span className="project-overview-pill">
                            {isEn ? "Code" : "Mã"}: {project.projectCode}
                          </span>
                        </div>
                        <div className="project-overview-hero-bottom">
                          <h3>{project.name}</h3>
                          <p>
                            <MapPin size={14} aria-hidden="true" />
                            {project.location}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="project-overview-dossier">
                      <p className="project-overview-description">
                        {project.description?.trim() ? (
                          project.description
                        ) : (
                          <>
                            Công trình <strong>{project.name}</strong> (
                            {project.projectCode}) đang ở trạng thái{" "}
                            <strong>{project.status.toLowerCase()}</strong> tại{" "}
                            <strong>{project.location}</strong> với mức hoàn
                            thành tổng thể{" "}
                            <strong>{project.progress}%</strong> (
                            {progressSourceLabel.toLowerCase()}).
                          </>
                        )}
                      </p>

                      <div className="project-overview-metrics">
                        {finPerms.canViewContractValue &&
                          contractValue !== null && (
                            <>
                              <div className="project-overview-metric-box is-gold">
                                <span>
                                  {isEn
                                    ? "Contract Value (Net Pre-VAT)"
                                    : "Giá trị hợp đồng (Trước VAT / Net)"}
                                </span>
                                <strong>{formatVnd(contractValue)}</strong>
                                {(project.contractValueVat != null ||
                                  project.contractValueGross != null) && (
                                  <small className="text-[10.5px] text-[#855f1b] tabular-nums">
                                    {project.contractValueVat != null
                                      ? `VAT: ${formatVnd(project.contractValueVat)}`
                                      : ""}
                                    {project.contractValueVat != null &&
                                    project.contractValueGross != null
                                      ? " · "
                                      : ""}
                                    {project.contractValueGross != null
                                      ? `${isEn ? "Gross:" : "Gồm VAT:"} ${formatVnd(project.contractValueGross)}`
                                      : ""}
                                  </small>
                                )}
                                {quotationSummary?.latestApprovedCode && (
                                  <small className="text-[10.5px] text-[#855f1b]">
                                    {isEn ? "From approved" : "Theo báo giá"}{" "}
                                    {quotationSummary.latestApprovedCode}
                                  </small>
                                )}
                              </div>
                              <div
                                className={`project-overview-metric-box ${
                                  targetMargin !== null && targetMargin < 0
                                    ? "is-danger"
                                    : "is-emerald"
                                }`}
                              >
                                <span>
                                  {isEn
                                    ? "Target Margin (Net)"
                                    : "Lãi gộp mục tiêu (Trước VAT)"}
                                </span>
                                <strong>
                                  {targetMargin !== null
                                    ? `${targetMargin >= 0 ? "+" : ""}${formatVnd(targetMargin)}`
                                    : "—"}
                                </strong>
                                {targetMarginPct !== null && (
                                  <small className="text-[10.5px] font-semibold text-[#047857]">
                                    {targetMarginPct}%{" "}
                                    {isEn
                                      ? "of contract value"
                                      : "giá trị hợp đồng"}
                                  </small>
                                )}
                              </div>
                            </>
                          )}
                        <div className="project-overview-metric-box is-gold">
                          <span>
                            {isEn
                              ? "Total Planned Budget"
                              : "Tổng ngân sách dự kiến"}
                          </span>
                          <strong>{formatVnd(budgetSummary.totalBudget)}</strong>
                        </div>
                        <div
                          className={`project-overview-metric-box ${
                            budgetSummary.isOverBudget
                              ? "is-danger"
                              : budgetSummary.isOverAllocated
                                ? "is-amber"
                                : "is-emerald"
                          }`}
                        >
                          <span>
                            {budgetSummary.isOverBudget
                              ? isEn
                                ? "Over Budget"
                                : "Vượt ngân sách"
                              : isEn
                                ? "Remaining Budget"
                                : "Hạn mức còn lại"}
                          </span>
                          <strong>
                            {budgetSummary.isOverBudget
                              ? formatVnd(
                                  Math.abs(budgetSummary.remainingBudget),
                                )
                              : formatVnd(budgetSummary.remainingBudget)}
                          </strong>
                          {!budgetSummary.hasExpenses && (
                            <small className="text-[10.5px] text-[#6f6c76]">
                              {isEn
                                ? "0 đ disbursed so far"
                                : "Chưa ghi nhận chi phí"}
                            </small>
                          )}
                        </div>
                        <div className="project-overview-metric-box is-blue">
                          <span>
                            {isEn ? "Task Completion" : "Tiến độ công việc"}
                          </span>
                          <strong>
                            {taskSummary.done} / {taskSummary.total}{" "}
                            {isEn ? "done" : "hoàn thành"}
                          </strong>
                          {taskSummary.overdue > 0 && (
                            <small className="text-[10.5px] font-semibold text-[#be123c] dark:text-[#fda4af]">
                              {taskSummary.overdue}{" "}
                              {isEn ? "overdue" : "công việc trễ hạn"}
                            </small>
                          )}
                        </div>
                        <div className="project-overview-metric-box is-teal">
                          <span>
                            {isEn ? "Planned Workforce" : "Quy mô nhân sự"}
                          </span>
                          <strong>{project.rightValue}</strong>
                        </div>
                      </div>
                    </div>
                  </article>

                  <ProjectMilestonesSection
                    projectId={project.id}
                    projectProgress={project.progress}
                    progressSource={progressSource}
                    milestones={milestones}
                    canManage={canManage}
                    isEn={isEn}
                    onChanged={refreshOverview}
                    onSelectMilestoneTasks={handleSelectMilestoneTasks}
                  />
                </div>

                <div className="project-overview-stack">
                  <PendingApprovalsPanel
                    projectId={project.id}
                    financialPermissions={finPerms}
                    isEn={isEn}
                    onDecisionCompleted={refreshOverview}
                  />

                  <ProjectBudgetSection
                    projectId={project.id}
                    budgetSummary={budgetSummary}
                    canManage={canManage}
                    isEn={isEn}
                    onChanged={refreshOverview}
                    onOpenExpenses={handleOpenExpenses}
                  />

                  {finPerms.canViewPnl && pnlSnapshot && pnlHealthMeta && (
                    <article className="project-overview-card is-status-accent">
                      <div className="project-overview-section-header">
                        <h3>
                          <BarChart3 size={16} aria-hidden="true" />
                          <span>
                            {isEn
                              ? "P&L & Cost Efficiency (EVM · Net)"
                              : "Hiệu quả tài chính & Lãi/Lỗ (P&L · Net)"}
                          </span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab("pnl")}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#855f1b] hover:underline dark:text-[#deb975]"
                        >
                          <span>{isEn ? "Full P&L" : "Chi tiết P&L"}</span>
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              pnlHealthMeta.tone === "healthy"
                                ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                                : pnlHealthMeta.tone === "watch"
                                  ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                                  : pnlHealthMeta.tone === "at_risk"
                                    ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                    : "border-border bg-muted text-muted-foreground"
                            }`}
                          >
                            {pnlHealthMeta.label}
                          </span>
                          <span className="text-xs font-bold text-foreground tabular-nums">
                            CPI: {formatCpi(pnlSnapshot.cpi, isEn)}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
                            <span className="block text-[10.5px] text-muted-foreground">
                              {isEn ? "Earned Value" : "Giá trị EV"}
                            </span>
                            <strong className="mt-0.5 block font-bold text-foreground">
                              {pnlSnapshot.earnedValue !== null
                                ? formatVnd(pnlSnapshot.earnedValue)
                                : "—"}
                            </strong>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
                            <span className="block text-[10.5px] text-muted-foreground">
                              {isEn ? "Forecast EAC" : "Dự báo EAC"}
                            </span>
                            <strong className="mt-0.5 block font-bold text-foreground">
                              {pnlSnapshot.eac !== null
                                ? formatVnd(pnlSnapshot.eac)
                                : "—"}
                            </strong>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
                            <span className="block text-[10.5px] text-muted-foreground">
                              {isEn ? "Proj. Margin" : "Lãi dự kiến"}
                            </span>
                            <strong
                              className={`mt-0.5 block font-bold ${
                                pnlSnapshot.projectedMargin !== null &&
                                pnlSnapshot.projectedMargin < 0
                                  ? "text-[#be123c] dark:text-[#fda4af]"
                                  : "text-[#047857] dark:text-[#6ee7b7]"
                              }`}
                            >
                              {formatSignedVnd(pnlSnapshot.projectedMargin)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </article>
                  )}

                  {hasSourceBreakdown && expenseBreakdownBySource && (
                    <article className="project-overview-card is-emerald-accent">
                      <div className="project-overview-section-header is-emerald">
                        <h3>
                          <Package size={16} aria-hidden="true" />
                          <span>
                            {isEn
                              ? "Actual Spend Breakdown by Source"
                              : "Cơ cấu thực chi theo nguồn phát sinh"}
                          </span>
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4">
                        <div className="rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] px-3 py-2">
                          <span className="block text-[11px] font-medium text-[#047857]">
                            {isEn ? "Materials" : "Vật tư"}
                          </span>
                          <strong className="mt-0.5 block text-[13.5px] font-bold text-[#111111] tabular-nums">
                            {formatVnd(expenseBreakdownBySource.material)}
                          </strong>
                        </div>
                        <div className="rounded-lg border border-[#e6e4de] bg-[#fcfbf8] px-3 py-2">
                          <span className="block text-[11px] font-medium text-[#5f6368]">
                            {isEn ? "Manual" : "Nhập thủ công"}
                          </span>
                          <strong className="mt-0.5 block text-[13.5px] font-bold text-[#111111] tabular-nums">
                            {formatVnd(expenseBreakdownBySource.manual)}
                          </strong>
                        </div>
                        <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2">
                          <span className="block text-[11px] font-medium text-[#1d4ed8]">
                            {isEn ? "Labor" : "Nhân công"}
                          </span>
                          <strong className="mt-0.5 block text-[13.5px] font-bold text-[#111111] tabular-nums">
                            {formatVnd(expenseBreakdownBySource.labor)}
                          </strong>
                        </div>
                        <div className="rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3 py-2">
                          <span className="block text-[11px] font-medium text-[#b45309]">
                            {isEn ? "Subcontractors" : "Thầu phụ"}
                          </span>
                          <strong className="mt-0.5 block text-[13.5px] font-bold text-[#111111] tabular-nums">
                            {formatVnd(expenseBreakdownBySource.subcontractor)}
                          </strong>
                        </div>
                      </div>
                    </article>
                  )}

                  <article className="project-overview-card is-amber-accent">
                    <div className="project-overview-section-header is-amber">
                      <h3>
                        <HardHat size={17} aria-hidden="true" />
                        <span>
                          {isEn
                            ? "Project Operations Snapshot"
                            : "Tình trạng vận hành dự án"}
                        </span>
                      </h3>
                    </div>

                    <div className="project-site-pulse">
                      <div className="project-pulse-item is-blue">
                        <div className="project-pulse-icon is-blue">
                          <ListChecks size={18} aria-hidden="true" />
                        </div>
                        <div className="project-pulse-copy">
                          <strong>
                            {isEn
                              ? `${taskSummary.inProgress + taskSummary.inReview} active tasks · ${taskSummary.todo} to do`
                              : `${taskSummary.inProgress} đang làm · ${taskSummary.inReview} chờ nghiệm thu`}
                          </strong>
                          <p>
                            {taskSummary.total === 0
                              ? isEn
                                ? "No tasks created yet for this project."
                                : "Chưa có hạng mục công việc nào được tạo trong dự án."
                              : isEn
                                ? `${taskSummary.done} completed out of ${taskSummary.total} total tasks (${taskSummary.overdue} overdue).`
                                : `Đã hoàn thành ${taskSummary.done}/${taskSummary.total} công việc, còn ${taskSummary.todo} cần làm và ${taskSummary.overdue} trễ hạn.`}
                          </p>
                        </div>
                      </div>

                      <div className="project-pulse-item is-amber">
                        <div className="project-pulse-icon is-amber">
                          <Clock size={18} aria-hidden="true" />
                        </div>
                        <div className="project-pulse-copy">
                          <strong>
                            {isEn ? "Master schedule" : "Kế hoạch tiến độ"}:{" "}
                            <span className="tabular-nums">{scheduleLabel}</span>
                          </strong>
                          <p>
                            {milestones.length > 0
                              ? isEn
                                ? `${milestones.filter((m) => m.derivedStatus === "COMPLETED").length}/${milestones.length} milestones completed · ${milestones.filter((m) => m.isOverdue && m.derivedStatus !== "COMPLETED").length} overdue.`
                                : `${milestones.filter((m) => m.derivedStatus === "COMPLETED").length}/${milestones.length} mốc đã hoàn thành · ${milestones.filter((m) => m.isOverdue && m.derivedStatus !== "COMPLETED").length} mốc quá hạn.`
                              : isEn
                                ? "Add milestones to automatically track phase completion."
                                : "Thiết lập các mốc thi công để tự động tổng hợp tiến độ theo giai đoạn."}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="project-quick-links">
                      <button
                        type="button"
                        className="project-quick-link-btn"
                        data-tone="blue"
                        onClick={() => {
                          setSelectedMilestoneId(null);
                          setActiveTab("tasks");
                        }}
                      >
                        <span>
                          {isEn ? "Project Tasks" : "Hạng mục công việc"}
                        </span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="project-quick-link-btn"
                        data-tone="amber"
                        onClick={() => setActiveTab("materials")}
                      >
                        <span>{isEn ? "Materials" : "Định mức vật tư"}</span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                      <Link
                        to="/files"
                        className="project-quick-link-btn"
                        data-tone="teal"
                      >
                        <span>
                          {isEn ? "Docs & CAD" : "Hồ sơ & Bản vẽ CAD"}
                        </span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                      <Link
                        to="/managed-fields"
                        className="project-quick-link-btn"
                        data-tone="emerald"
                      >
                        <span>
                          {isEn ? "Field Diary" : "Nhật ký hiện trường"}
                        </span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                </div>
              </div>
            )}

            {effectiveActiveTab === "quotations" &&
              finPerms.canViewQuotations && (
                <ProjectQuotationTab
                  key={project.id}
                  project={project}
                  costConfig={costConfig}
                  milestones={milestones}
                  allocations={budgetSummary.allocations}
                  canManage={canManage}
                  financialPermissions={finPerms}
                  isEn={isEn}
                  onOverviewChanged={refreshOverview}
                />
              )}

            {effectiveActiveTab === "pnl" && finPerms.canViewPnl && (
              <ProjectPnlTab key={project.id} project={project} isEn={isEn} />
            )}

            {effectiveActiveTab === "tasks" && (
              <ProjectTasksTab
                key={project.id}
                project={project}
                milestones={milestones}
                selectedMilestoneId={selectedMilestoneId}
                onMilestoneFilterChange={setSelectedMilestoneId}
                onTasksChanged={refreshOverview}
                onOpenSettings={() => setActiveTab("settings")}
              />
            )}

            {effectiveActiveTab === "people" && (
              <EmployeeManager
                key={project.id}
                project={project}
                costConfig={costConfig}
                milestones={milestones}
                allocations={budgetSummary.allocations}
                canManage={canManage}
                canWrite={canWrite}
                financialPermissions={finPerms}
                isEn={isEn}
                onLaborChanged={refreshOverview}
                onOpenSettings={() => setActiveTab("settings")}
              />
            )}

            {effectiveActiveTab === "materials" && (
              <MaterialsPage
                key={project.id}
                project={project}
                embedded
                milestones={milestones}
                allocations={budgetSummary.allocations}
                canManage={canManage}
                canWrite={canWrite}
                financialPermissions={finPerms}
                approvalRequiredAbove={costConfig?.approvalRequiredAbove ?? null}
                onMaterialsChanged={refreshOverview}
                onOpenSettings={() => setActiveTab("settings")}
              />
            )}

            {effectiveActiveTab === "settings" && (
              <ProjectSettingsTab
                key={project.id}
                project={project}
                costConfig={costConfig}
                financialPermissions={finPerms}
                onProjectUpdated={(updated) => {
                  if (updated) {
                    setResult((prev) =>
                      prev?.overview
                        ? {
                            ...prev,
                            overview: { ...prev.overview, project: updated },
                          }
                        : prev,
                    );
                  }
                  refreshOverview();
                }}
              />
            )}

            {effectiveActiveTab === "files" && (
              <article className="project-overview-card is-teal-accent">
                <div className="project-overview-section-header is-teal">
                  <h3>
                    <FileText size={17} aria-hidden="true" />
                    Phân hệ Tài liệu · {project.name}
                  </h3>
                  <span className="project-overview-eyebrow is-teal">
                    {project.projectCode}
                  </span>
                </div>
                <div className="project-overview-dossier">
                  <p className="project-overview-description">
                    Dữ liệu chi tiết mục <strong>Tài liệu</strong> của công
                    trình <strong>{project.name}</strong> đang được đồng bộ với
                    tiến độ <strong>{project.progress}%</strong>. Bạn có thể
                    quay lại tab <strong>Tổng quan</strong> hoặc mở trực tiếp
                    kho tài liệu và nhật ký hiện trường.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setActiveTab("overview")}
                    >
                      Xem Tổng quan dự án
                    </Button>
                    <Link to="/files" className="project-quick-link-btn">
                      <span>Mở trung tâm Tài liệu & Bản vẽ</span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            )}
          </section>
        </section>
      </main>

      <ProjectExpensesSheet
        key={project.id}
        open={expensesSheetOpen}
        onOpenChange={setExpensesSheetOpen}
        projectId={project.id}
        projectName={project.name}
        allocations={budgetSummary.allocations}
        milestones={milestones}
        allocationFilter={expensesAllocationFilter}
        onAllocationFilterChange={setExpensesAllocationFilter}
        canManage={canManage}
        financialPermissions={finPerms}
        approvalRequiredAbove={costConfig?.approvalRequiredAbove ?? null}
        isEn={isEn}
        onChanged={refreshOverview}
      />

      {isEditOpen && (
        <AddProjectModal
          key={project.id}
          open
          mode="edit"
          existingIds={[]}
          initialValues={{
            id: project.projectCode,
            name: project.name,
            location: project.location,
            status: project.status,
            progress: project.progress,
            budget: project.budget,
            contractValue: project.contractValue ?? null,
            currency: project.currency,
            teamSize: project.expectedPersonnel,
            startDate: project.startDate ?? "",
            plannedEndDate: project.plannedEndDate ?? "",
            image: project.image,
            managerIds: project.managerIds,
            participantIds: project.participantIds,
          }}
          onCancel={() => setIsEditOpen(false)}
          onCreate={handleUpdate}
        />
      )}
    </div>
  );
}
