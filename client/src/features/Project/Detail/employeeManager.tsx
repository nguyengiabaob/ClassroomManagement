import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coins,
  FileSignature,
  RefreshCw,
  Settings2,
  UsersRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatYearMonthLabel,
  getCurrentYearMonth,
  getLaborError,
  getProjectAttendance,
  getProjectLaborSummary,
  shiftYearMonth,
  type DailyAttendanceItem,
  type ProjectLaborAssignmentItem,
  type ProjectLaborSummary,
} from "@/features/Labor/laborApiService";
import LaborAssignmentModal from "@/features/Labor/LaborAssignmentModal";
import LaborAttendancePanel from "@/features/Labor/LaborAttendancePanel";
import LaborSettlementsPanel from "@/features/Labor/LaborSettlementsPanel";
import LaborSubcontractsPanel from "@/features/Labor/LaborSubcontractsPanel";
import {
  formatCompactVnd,
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "../projectOverviewHelpers";
import type { ProjectCostConfigData } from "../projectQuotationHelpers";
import type { ProjectFinancialPermissions } from "../projectPermissionsHelpers";
import type { ProjectItem } from "../projectService";

type LaborSubTab = "attendance" | "settlements" | "subcontracts";

interface EmployeeManagerProps {
  project: ProjectItem;
  costConfig?: ProjectCostConfigData;
  milestones?: ProjectMilestoneItem[];
  allocations?: ProjectBudgetAllocationItem[];
  canManage?: boolean;
  canWrite?: boolean;
  financialPermissions?: ProjectFinancialPermissions;
  isEn?: boolean;
  onLaborChanged?: () => void;
  onOpenSettings?: () => void;
}

export default function EmployeeManager({
  project,
  costConfig: propCostConfig,
  milestones = [],
  allocations = [],
  canManage = true,
  canWrite = true,
  financialPermissions,
  isEn = false,
  onLaborChanged,
  onOpenSettings,
}: EmployeeManagerProps) {
  const canManageLaborFinancials =
    financialPermissions?.canManageLaborFinancials ?? canManage;
  const canApproveAboveThreshold =
    financialPermissions?.canApproveAboveThreshold ?? false;
  const [month, setMonth] = useState<string>(() => getCurrentYearMonth());
  const [activeSubTab, setActiveSubTab] = useState<LaborSubTab>("attendance");
  const [reloadTick, setReloadTick] = useState(0);

  const requestKey = `${project.id}:${month}:${reloadTick}`;
  const [fetchState, setFetchState] = useState<{
    key: string;
    summary: ProjectLaborSummary | null;
    attendance: DailyAttendanceItem[];
    error: string;
  }>();

  const loading = fetchState?.key !== requestKey;
  const summary = fetchState?.key === requestKey ? fetchState.summary : null;
  const attendance = useMemo(
    () => (fetchState?.key === requestKey ? fetchState.attendance : []),
    [fetchState, requestKey],
  );
  const error = fetchState?.key === requestKey ? fetchState.error : "";

  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<ProjectLaborAssignmentItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const [sum, att] = await Promise.all([
          getProjectLaborSummary(project.id, month, controller.signal),
          getProjectAttendance(project.id, { month }, controller.signal),
        ]);
        if (active && !controller.signal.aborted) {
          setFetchState({
            key: requestKey,
            summary: sum,
            attendance: att,
            error: "",
          });
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          setFetchState({
            key: requestKey,
            summary: null,
            attendance: [],
            error: getLaborError(err, isEn),
          });
        }
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [project.id, month, requestKey, isEn]);

  const handleChanged = useCallback(() => {
    setReloadTick((n) => n + 1);
    onLaborChanged?.();
  }, [onLaborChanged]);

  const effectiveConfig = summary?.costConfig ?? propCostConfig;
  const enableDailyAttendance = effectiveConfig?.enableDailyAttendance ?? true;
  const enableSubcontract = effectiveConfig?.enableSubcontract ?? true;
  const enableSalaryAllocation = effectiveConfig?.enableSalaryAllocation ?? true;

  const kpis = summary?.kpis;
  const assignments = useMemo(
    () => summary?.assignments ?? [],
    [summary],
  );
  const settlements = summary?.settlements ?? [];
  const subcontracts = summary?.subcontracts ?? [];

  const existingWorkerIds = useMemo(
    () => assignments.filter((a) => a.isActive).map((a) => a.workerId),
    [assignments],
  );

  return (
    <div className="space-y-4">
      {/* Header & Cost Mode Flags */}
      <section className="rounded-xl border border-border border-t-[3px] border-t-[#059669] bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              {isEn
                ? `Hybrid Workforce & Subcontracting · ${project.name}`
                : `Quản lý Nhân sự, Chấm công & Giao khoán · ${project.name}`}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`rounded-full border px-2 py-0.5 font-semibold ${
                  enableDailyAttendance
                    ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                    : "border-border bg-muted text-muted-foreground line-through"
                }`}
              >
                {isEn ? "Daily Attendance" : "Chấm công ngày"}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-semibold ${
                  enableSalaryAllocation
                    ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                    : "border-border bg-muted text-muted-foreground line-through"
                }`}
              >
                {isEn ? "Salary Allocation" : "Phân bổ lương tháng"}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-semibold ${
                  enableSubcontract
                    ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                    : "border-border bg-muted text-muted-foreground line-through"
                }`}
              >
                {isEn ? "Subcontracting" : "Giao khoán tổ đội"}
              </span>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 font-medium text-muted-foreground transition-colors hover:border-[#b88d3e] hover:text-foreground"
                >
                  <Settings2 size={11} aria-hidden="true" />
                  <span>{isEn ? "Configure modes" : "Bật/tắt chế độ"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-border bg-background">
              <button
                type="button"
                aria-label={isEn ? "Previous month" : "Tháng trước"}
                onClick={() => setMonth((m) => shiftYearMonth(m, -1))}
                className="grid size-8 place-items-center text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span className="px-2 text-xs font-semibold text-foreground tabular-nums">
                {formatYearMonthLabel(month, isEn)}
              </span>
              <button
                type="button"
                aria-label={isEn ? "Next month" : "Tháng sau"}
                onClick={() => setMonth((m) => shiftYearMonth(m, 1))}
                className="grid size-8 place-items-center text-muted-foreground hover:text-foreground"
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setReloadTick((n) => n + 1)}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                size={13}
                className={loading ? "animate-spin" : undefined}
                aria-hidden="true"
              />
              <span>{isEn ? "Refresh" : "Làm mới"}</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Top 4 Real KPI Strip */}
      <section
        aria-label={isEn ? "Labor KPIs" : "Chỉ số nhân công"}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="p-4 sm:border-b sm:border-r sm:border-border lg:border-b-0 lg:border-r-0">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Active Project Workforce" : "Nhân sự đang tham gia"}
            </span>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-foreground tabular-nums">
              {loading ? "—" : kpis?.activeWorkersCount ?? 0}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                {isEn ? "people" : "người"}
              </span>
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn
                ? `${kpis?.internalStaffCount ?? 0} staff · ${kpis?.dailyWorkersCount ?? 0} daily · ${kpis?.subcontractorCount ?? 0} crew`
                : `${kpis?.internalStaffCount ?? 0} kỹ sư · ${kpis?.dailyWorkersCount ?? 0} công nhật · ${kpis?.subcontractorCount ?? 0} tổ đội`}
            </p>
          </div>

          <div className="p-4 sm:border-b sm:border-border lg:border-b-0">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn
                ? `Attendance (${formatYearMonthLabel(month, true)})`
                : `Công & Chi phí (${formatYearMonthLabel(month, false)})`}
            </span>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#1d4ed8] tabular-nums dark:text-[#93c5fd]">
              {loading
                ? "—"
                : formatCompactVnd(kpis?.monthAttendanceCost ?? 0, isEn)}
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-foreground tabular-nums">
              {Math.round((kpis?.monthWorkUnits ?? 0) * 100) / 100}{" "}
              {isEn ? "work units" : "ngày công"} ·{" "}
              {isEn ? "Unsettled:" : "Chưa chốt:"}{" "}
              {formatVnd(kpis?.unsettledAttendanceCost ?? 0)}
            </p>
          </div>

          <div className="p-4 sm:border-r sm:border-border lg:border-r-0">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Settled Labor / Payroll" : "Đã chốt lương / công"}
            </span>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#047857] tabular-nums dark:text-[#6ee7b7]">
              {loading
                ? "—"
                : formatCompactVnd(kpis?.settledLaborPaid ?? 0, isEn)}
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn ? "Approved pending pay:" : "Đã duyệt chờ chi:"}{" "}
              {formatVnd(kpis?.settledLaborApproved ?? 0)}
            </p>
          </div>

          <div className="p-4">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Subcontracts" : "Hợp đồng giao khoán"}
            </span>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-[#b45309] tabular-nums dark:text-[#fcd34d]">
              {loading
                ? "—"
                : formatCompactVnd(kpis?.subcontractAcceptedPaid ?? 0, isEn)}
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted-foreground tabular-nums">
              {isEn ? "Total:" : "Tổng HĐ:"}{" "}
              {formatCompactVnd(kpis?.subcontractTotalValue ?? 0, isEn)} ·{" "}
              {isEn ? "Remaining:" : "Còn lại:"}{" "}
              {formatCompactVnd(kpis?.subcontractCommittedRemaining ?? 0, isEn)}
            </p>
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setReloadTick((n) => n + 1)}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw size={12.5} aria-hidden="true" />
            <span>{isEn ? "Retry" : "Thử lại"}</span>
          </Button>
        </div>
      )}

      {/* 3 Sub-tabs */}
      <div
        role="tablist"
        aria-label={isEn ? "Labor sections" : "Phân mục quản lý nhân công"}
        className="flex flex-wrap items-center gap-1 border-b border-border pb-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === "attendance"}
          onClick={() => setActiveSubTab("attendance")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeSubTab === "attendance"
              ? "border-[#059669] text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <CalendarDays size={14} aria-hidden="true" />
          <span>
            {isEn ? "Workforce & Daily Attendance" : "Nhân sự & Chấm công ngày"}
          </span>
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] tabular-nums">
            {assignments.filter((a) => a.isActive).length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === "settlements"}
          onClick={() => setActiveSubTab("settlements")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeSubTab === "settlements"
              ? "border-[#1d4ed8] text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Coins size={14} aria-hidden="true" />
          <span>{isEn ? "Labor Settlements" : "Chốt bảng công kỳ"}</span>
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] tabular-nums">
            {settlements.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === "subcontracts"}
          onClick={() => setActiveSubTab("subcontracts")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            activeSubTab === "subcontracts"
              ? "border-[#d97706] text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileSignature size={14} aria-hidden="true" />
          <span>
            {isEn ? "Subcontracts" : "Giao khoán tổ đội / Thầu phụ"}
          </span>
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] tabular-nums">
            {subcontracts.length}
          </span>
        </button>
      </div>

      {/* Mode Disabled Hint */}
      {activeSubTab === "attendance" && !enableDailyAttendance && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-4 py-2.5 text-xs text-[#92400e] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
          <span>
            {isEn
              ? "Daily attendance mode is currently turned off in Project Cost Config."
              : "Chế độ Chấm công ngày đang tắt trong Cấu hình Chi phí dự án."}
          </span>
          {onOpenSettings && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenSettings}
              className="h-7 text-xs"
            >
              {isEn ? "Open Settings" : "Mở Cài đặt"}
            </Button>
          )}
        </div>
      )}
      {activeSubTab === "subcontracts" && !enableSubcontract && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-4 py-2.5 text-xs text-[#92400e] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
          <span>
            {isEn
              ? "Subcontracting mode is currently turned off in Project Cost Config."
              : "Chế độ Giao khoán tổ đội đang tắt trong Cấu hình Chi phí dự án."}
          </span>
          {onOpenSettings && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenSettings}
              className="h-7 text-xs"
            >
              {isEn ? "Open Settings" : "Mở Cài đặt"}
            </Button>
          )}
        </div>
      )}

      {/* Sub-tab Content */}
      {loading && !summary ? (
        <div
          role="status"
          className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground"
        >
          <UsersRound
            size={20}
            aria-hidden="true"
            className="mx-auto mb-2 animate-pulse"
          />
          {isEn
            ? "Loading project labor & subcontracts..."
            : "Đang tải dữ liệu nhân sự, chấm công và giao khoán..."}
        </div>
      ) : (
        <>
          {activeSubTab === "attendance" && (
            <LaborAttendancePanel
              projectId={project.id}
              month={month}
              costConfig={effectiveConfig}
              assignments={assignments}
              attendanceRecords={attendance}
              milestones={milestones}
              canManage={canManage}
              canWrite={canWrite}
              isEn={isEn}
              onAssignNew={() => {
                setEditingAssignment(null);
                setIsAssignOpen(true);
              }}
              onEditAssignment={(assignment) => {
                setEditingAssignment(assignment);
                setIsAssignOpen(true);
              }}
              onChanged={handleChanged}
            />
          )}

          {activeSubTab === "settlements" && (
            <LaborSettlementsPanel
              projectId={project.id}
              month={month}
              settlements={settlements}
              allocations={allocations}
              milestones={milestones}
              enableSalaryAllocation={enableSalaryAllocation}
              approvalRequiredAbove={effectiveConfig?.approvalRequiredAbove ?? null}
              canManage={canManageLaborFinancials}
              canApproveAboveThreshold={canApproveAboveThreshold}
              isEn={isEn}
              onChanged={handleChanged}
            />
          )}

          {activeSubTab === "subcontracts" && (
            <LaborSubcontractsPanel
              projectId={project.id}
              subcontracts={subcontracts}
              allocations={allocations}
              milestones={milestones}
              approvalRequiredAbove={effectiveConfig?.approvalRequiredAbove ?? null}
              canManage={canManageLaborFinancials}
              canApproveAboveThreshold={canApproveAboveThreshold}
              isEn={isEn}
              onChanged={handleChanged}
            />
          )}
        </>
      )}

      <LaborAssignmentModal
        key={`${editingAssignment?.id ?? "new"}-${isAssignOpen ? "open" : "closed"}`}
        open={isAssignOpen}
        onOpenChange={setIsAssignOpen}
        projectId={project.id}
        editing={editingAssignment}
        existingWorkerIds={existingWorkerIds}
        isEn={isEn}
        onSaved={handleChanged}
      />
    </div>
  );
}
