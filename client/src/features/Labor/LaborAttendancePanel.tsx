import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCheck,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatShortDate,
  formatVnd,
  type ProjectMilestoneItem,
} from "@/features/Project/projectOverviewHelpers";
import type { ProjectCostConfigData } from "@/features/Project/projectQuotationHelpers";
import {
  ATTENDANCE_STATUS_CODES,
  computeAttendanceCostPreview,
  deleteAttendanceRecord,
  deleteLaborAssignment,
  getAttendanceStatusMeta,
  getDefaultWorkUnitsForAttendance,
  getLaborError,
  getMonthDateBounds,
  getPayModelMeta,
  getWorkerTypeMeta,
  OT_TYPES,
  upsertProjectAttendance,
  type AttendanceStatusCode,
  type DailyAttendanceItem,
  type OtType,
  type ProjectLaborAssignmentItem,
  type UpsertAttendanceRecordInput,
} from "./laborApiService";

interface AttendanceDraftRow {
  status: AttendanceStatusCode;
  workUnits: number;
  otHours: number;
  otType: OtType;
  allowanceAmount: number;
  milestoneId: number | null;
  note: string;
}

interface LaborAttendancePanelProps {
  projectId: number;
  month: string;
  costConfig?: ProjectCostConfigData;
  assignments: ProjectLaborAssignmentItem[];
  attendanceRecords: DailyAttendanceItem[];
  milestones: ProjectMilestoneItem[];
  canManage: boolean;
  canWrite: boolean;
  isEn: boolean;
  onAssignNew: () => void;
  onEditAssignment: (assignment: ProjectLaborAssignmentItem) => void;
  onChanged: () => void;
}

function getDefaultDateForMonth(month: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (today.startsWith(month)) return today;
  return getMonthDateBounds(month).start;
}

function makeDraftKey(date: string, assignmentId: number): string {
  return `${date}:${assignmentId}`;
}

function resolveRowValues(
  assignment: ProjectLaborAssignmentItem,
  selectedDate: string,
  draftsByKey: Record<string, AttendanceDraftRow>,
  recordsForDate: Map<number, DailyAttendanceItem>,
): AttendanceDraftRow {
  const draft = draftsByKey[makeDraftKey(selectedDate, assignment.id)];
  if (draft) return draft;
  const existing = recordsForDate.get(assignment.id);
  if (existing) {
    return {
      status: existing.status,
      workUnits: existing.workUnits,
      otHours: existing.otHours,
      otType: existing.otType,
      allowanceAmount: existing.allowanceAmount,
      milestoneId: existing.milestoneId,
      note: existing.note ?? "",
    };
  }
  return {
    status: "PRESENT",
    workUnits: 1,
    otHours: 0,
    otType: "NORMAL",
    allowanceAmount: assignment.dailyAllowance,
    milestoneId: null,
    note: "",
  };
}

export default function LaborAttendancePanel({
  projectId,
  month,
  costConfig,
  assignments,
  attendanceRecords,
  milestones,
  canManage,
  canWrite,
  isEn,
  onAssignNew,
  onEditAssignment,
  onChanged,
}: LaborAttendancePanelProps) {
  const bounds = useMemo(() => getMonthDateBounds(month), [month]);
  const [dateState, setDateState] = useState<{ month: string; date: string }>(
    () => ({ month, date: getDefaultDateForMonth(month) }),
  );
  const selectedDate =
    dateState.month === month ? dateState.date : getDefaultDateForMonth(month);
  const setSelectedDate = (nextDate: string) =>
    setDateState({ month, date: nextDate });

  const [searchQuery, setSearchQuery] = useState("");
  const [draftsByKey, setDraftsByKey] = useState<
    Record<string, AttendanceDraftRow>
  >({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const activeAssignments = useMemo(
    () => assignments.filter((a) => a.isActive),
    [assignments],
  );

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");
    if (!q) return activeAssignments;
    return activeAssignments.filter((a) =>
      `${a.workerCode} ${a.workerName} ${a.roleOnProject} ${a.teamName} ${a.workerPhone}`
        .toLocaleLowerCase("vi")
        .includes(q),
    );
  }, [activeAssignments, searchQuery]);

  const recordsForDate = useMemo(() => {
    const map = new Map<number, DailyAttendanceItem>();
    for (const rec of attendanceRecords) {
      if (rec.workDate === selectedDate) {
        map.set(rec.assignmentId, rec);
      }
    }
    return map;
  }, [attendanceRecords, selectedDate]);

  const monthlyTotalsByAssignment = useMemo(() => {
    const map = new Map<
      number,
      { workUnits: number; otHours: number; cost: number; lockedDays: number }
    >();
    for (const rec of attendanceRecords) {
      const prev = map.get(rec.assignmentId) ?? {
        workUnits: 0,
        otHours: 0,
        cost: 0,
        lockedDays: 0,
      };
      prev.workUnits += rec.workUnits;
      prev.otHours += rec.otHours;
      prev.cost += rec.computedCost;
      if (rec.isLocked) prev.lockedDays += 1;
      map.set(rec.assignmentId, prev);
    }
    return map;
  }, [attendanceRecords]);

  const getRowValues = (
    assignment: ProjectLaborAssignmentItem,
  ): AttendanceDraftRow =>
    resolveRowValues(assignment, selectedDate, draftsByKey, recordsForDate);

  const patchRow = (
    assignment: ProjectLaborAssignmentItem,
    patch: Partial<AttendanceDraftRow>,
  ) => {
    const current = resolveRowValues(
      assignment,
      selectedDate,
      draftsByKey,
      recordsForDate,
    );
    setDraftsByKey((prev) => ({
      ...prev,
      [makeDraftKey(selectedDate, assignment.id)]: { ...current, ...patch },
    }));
  };

  const dirtyCount = useMemo(() => {
    return activeAssignments.filter((a) => {
      const existing = recordsForDate.get(a.id);
      if (existing?.isLocked) return false;
      return Boolean(draftsByKey[makeDraftKey(selectedDate, a.id)]);
    }).length;
  }, [activeAssignments, recordsForDate, draftsByKey, selectedDate]);

  const daySummary = useMemo(() => {
    let totalUnits = 0;
    let totalCost = 0;
    let recordedCount = 0;
    for (const a of activeAssignments) {
      const existing = recordsForDate.get(a.id);
      const draft = draftsByKey[makeDraftKey(selectedDate, a.id)];
      if (!existing && !draft) continue;
      recordedCount += 1;
      if (existing && !draft) {
        totalUnits += existing.workUnits;
        totalCost += existing.computedCost;
      } else {
        const row = resolveRowValues(a, selectedDate, draftsByKey, recordsForDate);
        totalUnits += row.workUnits;
        totalCost += computeAttendanceCostPreview({
          workUnits: row.workUnits,
          dailyRate: a.projectDailyRate,
          otHours: row.otHours,
          otType: row.otType,
          allowanceAmount: row.allowanceAmount,
          otRates: costConfig,
        }).computedCost;
      }
    }
    return { totalUnits, totalCost, recordedCount };
  }, [activeAssignments, recordsForDate, draftsByKey, selectedDate, costConfig]);

  const handleMarkAllPresent = () => {
    const nextDrafts: Record<string, AttendanceDraftRow> = { ...draftsByKey };
    let touched = 0;
    for (const a of filteredAssignments) {
      const existing = recordsForDate.get(a.id);
      if (existing?.isLocked) continue;
      const cur = resolveRowValues(a, selectedDate, draftsByKey, recordsForDate);
      nextDrafts[makeDraftKey(selectedDate, a.id)] = {
        ...cur,
        status: "PRESENT",
        workUnits: 1,
        allowanceAmount: a.dailyAllowance,
      };
      touched += 1;
    }
    setDraftsByKey(nextDrafts);
    if (touched > 0) {
      toast.info(
        isEn
          ? `Prepared ${touched} rows as Present. Click Save to persist.`
          : `Đã đánh dấu đủ công cho ${touched} nhân sự. Nhấn Lưu để ghi nhận.`,
      );
    }
  };

  const handleSaveBatch = async () => {
    const records: UpsertAttendanceRecordInput[] = [];
    for (const a of activeAssignments) {
      const existing = recordsForDate.get(a.id);
      if (existing?.isLocked) continue;
      const draft = draftsByKey[makeDraftKey(selectedDate, a.id)];
      if (!draft) continue;
      records.push({
        assignmentId: a.id,
        workDate: selectedDate,
        status: draft.status,
        workUnits: draft.workUnits,
        otHours: draft.otHours,
        otType: draft.otType,
        allowanceAmount: draft.allowanceAmount,
        milestoneId: draft.milestoneId,
        note: draft.note.trim() || null,
      });
    }

    if (records.length === 0) {
      toast.info(
        isEn
          ? "No unsaved attendance changes for this date."
          : "Không có thay đổi chấm công mới trong ngày này.",
      );
      return;
    }

    setSavingBatch(true);
    try {
      await upsertProjectAttendance(projectId, records);
      setDraftsByKey((prev) => {
        const next = { ...prev };
        for (const r of records) {
          delete next[`${selectedDate}:${r.assignmentId}`];
        }
        return next;
      });
      toast.success(
        isEn
          ? `Saved ${records.length} attendance records for ${formatShortDate(selectedDate)}`
          : `Đã lưu ${records.length} bản ghi chấm công ngày ${formatShortDate(selectedDate)}`,
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setSavingBatch(false);
    }
  };

  const handleDeleteAttendance = async (rec: DailyAttendanceItem) => {
    if (rec.isLocked) return;
    setBusyId(rec.id);
    try {
      await deleteAttendanceRecord(rec.id);
      toast.success(
        isEn ? "Deleted attendance record" : "Đã xóa bản ghi chấm công",
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveAssignment = async (
    assignment: ProjectLaborAssignmentItem,
  ) => {
    setBusyId(assignment.id);
    try {
      const res = await deleteLaborAssignment(assignment.id);
      toast.success(
        res.deactivated
          ? isEn
            ? `Deactivated ${assignment.workerName} (historical records kept)`
            : `Đã ngừng phân công ${assignment.workerName} (giữ lại lịch sử chấm công)`
          : isEn
            ? `Removed ${assignment.workerName} from project`
            : `Đã gỡ ${assignment.workerName} khỏi dự án`,
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setBusyId(null);
    }
  };

  const canEditAttendance = canWrite || canManage;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground">
            <CalendarDays
              size={14}
              aria-hidden="true"
              className="text-[#855f1b] dark:text-[#deb975]"
            />
            <span className="text-muted-foreground">
              {isEn ? "Work date" : "Ngày chấm công"}
            </span>
            <input
              type="date"
              value={selectedDate}
              min={bounds.start}
              max={bounds.end}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent font-semibold text-foreground outline-none tabular-nums"
            />
          </label>

          <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn ? "Search assigned workers..." : "Tìm tên, mã NV, tổ đội..."
              }
              className="h-9 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditAttendance && filteredAssignments.length > 0 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleMarkAllPresent}
                className="h-9 gap-1.5 text-xs"
              >
                <CheckCheck size={14} aria-hidden="true" />
                <span>{isEn ? "Mark all present" : "Đủ công tất cả"}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingBatch || dirtyCount === 0}
                onClick={handleSaveBatch}
                className="h-9 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
              >
                <Save size={14} aria-hidden="true" />
                <span>
                  {savingBatch
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? `Save (${dirtyCount})`
                      : `Lưu chấm công (${dirtyCount})`}
                </span>
              </Button>
            </>
          )}
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onAssignNew}
              className="h-9 gap-1.5 border-[#e6ce9e] bg-[#faf6ec] text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
            >
              <UserPlus size={14} aria-hidden="true" />
              <span>
                {isEn ? "Assign worker" : "Phân công nhân sự vào dự án"}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Day summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
          <span>
            {isEn ? "Date:" : "Ngày:"}{" "}
            <strong className="text-foreground tabular-nums">
              {formatShortDate(selectedDate)}
            </strong>
          </span>
          <span>
            {isEn ? "Recorded / Draft:" : "Đã chấm / đang nhập:"}{" "}
            <strong className="text-foreground tabular-nums">
              {daySummary.recordedCount}/{activeAssignments.length}
            </strong>
          </span>
          <span>
            {isEn ? "Total work units:" : "Tổng công ngày:"}{" "}
            <strong className="text-foreground tabular-nums">
              {Math.round(daySummary.totalUnits * 100) / 100}
            </strong>
          </span>
        </div>
        <div className="tabular-nums">
          <span className="text-muted-foreground">
            {isEn ? "Estimated daily cost: " : "Chi phí công ngày: "}
          </span>
          <strong className="text-[#047857] dark:text-[#6ee7b7]">
            {formatVnd(daySummary.totalCost)}
          </strong>
        </div>
      </div>

      {/* Assignments & Daily Attendance Table */}
      {activeAssignments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <p className="text-sm font-semibold text-foreground">
            {isEn
              ? "No workers assigned to this project yet"
              : "Chưa có nhân sự nào được phân công vào dự án"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isEn
              ? "Assign engineers, daily field workers, or crew leads from the company directory to start tracking daily attendance and costs."
              : "Phân công kỹ sư, công nhật hoặc tổ đội từ danh bạ công ty để bắt đầu chấm công ngày và hạch toán chi phí nhân công."}
          </p>
          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={onAssignNew}
              className="mt-4 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
            >
              <Plus size={14} aria-hidden="true" />
              <span>
                {isEn ? "Assign first worker" : "Phân công nhân sự đầu tiên"}
              </span>
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/35 text-[11px] font-semibold text-muted-foreground">
                <th className="px-3.5 py-2.5">
                  {isEn ? "Worker & Pay Model" : "Nhân sự & Cơ chế"}
                </th>
                <th className="px-2.5 py-2.5">
                  {isEn ? "Status" : "Trạng thái"}
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  {isEn ? "Units" : "Công"}
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  {isEn ? "OT (hrs / type)" : "Tăng ca (giờ / loại)"}
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  {isEn ? "Allowance" : "Phụ cấp"}
                </th>
                <th className="px-2.5 py-2.5">
                  {isEn ? "Milestone" : "Mốc thi công"}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {isEn ? "Day Cost / Month" : "Chi phí ngày / Tháng"}
                </th>
                <th className="px-3 py-2.5 text-right">
                  {isEn ? "Actions" : "Thao tác"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredAssignments.map((assignment) => {
                const existing = recordsForDate.get(assignment.id);
                const isLocked = Boolean(existing?.isLocked);
                const hasDraft = Boolean(
                  draftsByKey[makeDraftKey(selectedDate, assignment.id)],
                );
                const row = getRowValues(assignment);
                const preview =
                  existing && !hasDraft
                    ? { computedCost: existing.computedCost }
                    : computeAttendanceCostPreview({
                        workUnits: row.workUnits,
                        dailyRate: assignment.projectDailyRate,
                        otHours: row.otHours,
                        otType: row.otType,
                        allowanceAmount: row.allowanceAmount,
                        otRates: costConfig,
                      });
                const monthTotal = monthlyTotalsByAssignment.get(assignment.id);
                const typeMeta = getWorkerTypeMeta(assignment.workerType, isEn);
                const statusMeta = getAttendanceStatusMeta(row.status, isEn);

                return (
                  <tr
                    key={assignment.id}
                    className={`transition-colors ${
                      hasDraft
                        ? "bg-[#fffbeb]/50 dark:bg-[#2c210e]/25"
                        : "hover:bg-muted/20"
                    }`}
                  >
                    <td className="px-3.5 py-3 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10.5px] font-bold text-foreground tabular-nums">
                          {assignment.workerCode}
                        </span>
                        <span className="font-semibold text-foreground">
                          {assignment.workerName}
                        </span>
                        {isLocked && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]">
                            <Lock size={9.5} aria-hidden="true" />
                            <span>{isEn ? "Settled" : "Đã chốt"}</span>
                          </span>
                        )}
                        {!isLocked && existing && !hasDraft && (
                          <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0.5 text-[10px] font-medium text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]">
                            {isEn ? "Saved" : "Đã lưu"}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span>{assignment.roleOnProject}</span>
                        <span>·</span>
                        <span>{typeMeta.shortLabel}</span>
                        <span>·</span>
                        <span>
                          {getPayModelMeta(assignment.payModel, isEn).label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {assignment.payModel === "MONTHLY_ALLOCATED"
                          ? `${isEn ? "Alloc" : "Phân bổ"} ${assignment.monthlyAllocationPct}% (${formatVnd(assignment.monthlySalary)}/th)`
                          : `${formatVnd(assignment.projectDailyRate)}/${isEn ? "day" : "công"}`}
                      </div>
                    </td>

                    <td className="px-2.5 py-3 align-top">
                      <Select
                        disabled={isLocked || !canEditAttendance}
                        value={row.status}
                        onValueChange={(val) => {
                          const nextStatus = val as AttendanceStatusCode;
                          patchRow(assignment, {
                            status: nextStatus,
                            workUnits:
                              getDefaultWorkUnitsForAttendance(nextStatus),
                            allowanceAmount:
                              nextStatus === "ABSENT" || nextStatus === "LEAVE"
                                ? 0
                                : assignment.dailyAllowance,
                          });
                        }}
                      >
                        <SelectTrigger className="h-8 w-[112px] text-[11.5px]">
                          <SelectValue>{statusMeta.label}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {ATTENDANCE_STATUS_CODES.map((st) => (
                            <SelectItem key={st} value={st}>
                              {getAttendanceStatusMeta(st, isEn).label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>

                    <td className="px-2.5 py-3 align-top text-right">
                      <Input
                        type="number"
                        min={0}
                        max={2}
                        step={0.25}
                        disabled={isLocked || !canEditAttendance}
                        value={row.workUnits}
                        onChange={(e) =>
                          patchRow(assignment, {
                            workUnits: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="ml-auto h-8 w-16 text-right text-xs tabular-nums"
                        aria-label={isEn ? "Work units" : "Số công"}
                      />
                    </td>

                    <td className="px-2.5 py-3 align-top text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Input
                          type="number"
                          min={0}
                          max={12}
                          step={0.5}
                          disabled={isLocked || !canEditAttendance}
                          value={row.otHours}
                          onChange={(e) =>
                            patchRow(assignment, {
                              otHours: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="h-8 w-14 text-right text-xs tabular-nums"
                          aria-label={isEn ? "OT hours" : "Giờ tăng ca"}
                        />
                        <Select
                          disabled={isLocked || !canEditAttendance}
                          value={row.otType}
                          onValueChange={(val) =>
                            patchRow(assignment, { otType: val as OtType })
                          }
                        >
                          <SelectTrigger className="h-8 w-[84px] text-[11px]">
                            <SelectValue>
                              {row.otType === "WEEKEND"
                                ? isEn
                                  ? "Wknd"
                                  : "Cuối tuần"
                                : row.otType === "HOLIDAY"
                                  ? isEn
                                    ? "Holiday"
                                    : "Lễ"
                                  : isEn
                                    ? "Wkday"
                                    : "Ngày thường"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {OT_TYPES.map((ot) => (
                              <SelectItem key={ot} value={ot}>
                                {ot === "WEEKEND"
                                  ? isEn
                                    ? "Weekend"
                                    : "Cuối tuần"
                                  : ot === "HOLIDAY"
                                    ? isEn
                                      ? "Holiday"
                                      : "Ngày lễ"
                                    : isEn
                                      ? "Weekday"
                                      : "Ngày thường"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </td>

                    <td className="px-2.5 py-3 align-top text-right">
                      <Input
                        type="number"
                        min={0}
                        step={10000}
                        disabled={isLocked || !canEditAttendance}
                        value={row.allowanceAmount}
                        onChange={(e) =>
                          patchRow(assignment, {
                            allowanceAmount: Math.max(
                              0,
                              Number(e.target.value) || 0,
                            ),
                          })
                        }
                        className="ml-auto h-8 w-24 text-right text-xs tabular-nums"
                        aria-label={isEn ? "Allowance" : "Phụ cấp"}
                      />
                    </td>

                    <td className="px-2.5 py-3 align-top">
                      <Select
                        disabled={isLocked || !canEditAttendance}
                        value={row.milestoneId ? String(row.milestoneId) : "none"}
                        onValueChange={(val) =>
                          patchRow(assignment, {
                            milestoneId: val === "none" ? null : Number(val),
                          })
                        }
                      >
                        <SelectTrigger className="h-8 w-[124px] text-[11px]">
                          <SelectValue>
                            {row.milestoneId
                              ? milestones.find((m) => m.id === row.milestoneId)
                                  ?.code ?? `#${row.milestoneId}`
                              : isEn
                                ? "None"
                                : "Chung dự án"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">
                            {isEn ? "General" : "Chung dự án"}
                          </SelectItem>
                          {milestones.map((m) => (
                            <SelectItem key={m.id} value={String(m.id)}>
                              {m.code} · {m.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>

                    <td className="px-3 py-3 align-top text-right tabular-nums">
                      <div className="font-bold text-foreground">
                        {formatVnd(preview.computedCost)}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-muted-foreground">
                        {isEn ? "Month:" : "Tháng:"}{" "}
                        {Math.round((monthTotal?.workUnits ?? 0) * 100) / 100}{" "}
                        {isEn ? "u" : "công"} ·{" "}
                        {formatVnd(monthTotal?.cost ?? 0)}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top text-right">
                      <div className="inline-flex items-center gap-1">
                        {canManage && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onEditAssignment(assignment)}
                            title={isEn ? "Edit assignment" : "Sửa phân công"}
                            className="size-7 p-0 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil size={13} aria-hidden="true" />
                          </Button>
                        )}
                        {canEditAttendance && existing && !isLocked && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busyId === existing.id}
                            onClick={() => handleDeleteAttendance(existing)}
                            title={
                              isEn
                                ? "Delete today's attendance"
                                : "Xóa chấm công ngày này"
                            }
                            className="size-7 p-0 text-[#b45309] hover:bg-[#fffbeb] dark:text-[#fcd34d]"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </Button>
                        )}
                        {canManage && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busyId === assignment.id}
                            onClick={() => handleRemoveAssignment(assignment)}
                            title={
                              isEn
                                ? "Remove worker from project"
                                : "Gỡ nhân sự khỏi dự án"
                            }
                            className="size-7 p-0 text-[#be123c] hover:bg-[#fff1f2] dark:text-[#fda4af]"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
