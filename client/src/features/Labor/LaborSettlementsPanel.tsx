import { type FormEvent, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Coins,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  formatDateRange,
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "@/features/Project/projectOverviewHelpers";
import {
  createLaborSettlement,
  getAllowedPaymentStatusTransitions,
  getLaborError,
  getMonthDateBounds,
  getSettlementStatusMeta,
  requiresDirectorApprovalForAmount,
  updateLaborSettlementStatus,
  type LaborSettlementItem,
  type LaborSettlementStatus,
  type LaborSettlementType,
} from "./laborApiService";

interface LaborSettlementsPanelProps {
  projectId: number;
  month: string;
  settlements: LaborSettlementItem[];
  allocations: ProjectBudgetAllocationItem[];
  milestones: ProjectMilestoneItem[];
  enableSalaryAllocation: boolean;
  approvalRequiredAbove?: number | null;
  canManage: boolean;
  canApproveAboveThreshold?: boolean;
  isEn: boolean;
  onChanged: () => void;
}

export default function LaborSettlementsPanel({
  projectId,
  month,
  settlements,
  allocations,
  milestones,
  enableSalaryAllocation,
  approvalRequiredAbove = null,
  canManage,
  canApproveAboveThreshold = false,
  isEn,
  onChanged,
}: LaborSettlementsPanelProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [settlementType, setSettlementType] =
    useState<LaborSettlementType>("DAILY_WAGE");
  const [periodStart, setPeriodStart] = useState(
    () => getMonthDateBounds(month).start,
  );
  const [periodEnd, setPeriodEnd] = useState(
    () => getMonthDateBounds(month).end,
  );
  const [allocationId, setAllocationId] = useState<string>("auto");
  const [milestoneId, setMilestoneId] = useState<string>("none");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const openModal = () => {
    const bounds = getMonthDateBounds(month);
    setSettlementType("DAILY_WAGE");
    setPeriodStart(bounds.start);
    setPeriodEnd(bounds.end);
    setAllocationId("auto");
    setMilestoneId("none");
    setNote("");
    setIsModalOpen(true);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!periodStart || !periodEnd) {
      toast.error(
        isEn
          ? "Please select both start and end dates."
          : "Vui lòng chọn đầy đủ ngày bắt đầu và kết thúc kỳ.",
      );
      return;
    }
    setCreating(true);
    try {
      await createLaborSettlement(projectId, {
        settlementType,
        periodStart,
        periodEnd,
        allocationId: allocationId === "auto" ? null : Number(allocationId),
        milestoneId: milestoneId === "none" ? null : Number(milestoneId),
        note: note.trim() || null,
      });
      toast.success(
        isEn
          ? "Created labor settlement batch"
          : "Đã tạo bảng chốt công / phân bổ lương kỳ",
      );
      setIsModalOpen(false);
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (
    item: LaborSettlementItem,
    status: Exclude<LaborSettlementStatus, "DRAFT">,
  ) => {
    if (item.status === "PAID" && status === "CANCELLED") {
      const confirmed = window.confirm(
        isEn
          ? `Cancel & reverse paid settlement ${item.code}? This will reverse the auto-posted Project Expense ledger entry and unlock all daily attendance records in this batch.`
          : `Hủy & hoàn tác bảng công đã thanh toán ${item.code}? Hệ thống sẽ đảo bút toán chi phí dự án (reversal) và mở khóa toàn bộ bản ghi chấm công trong đợt này.`,
      );
      if (!confirmed) return;
    }

    setBusyId(item.id);
    try {
      await updateLaborSettlementStatus(item.id, status);
      toast.success(
        status === "APPROVED"
          ? isEn
            ? `Approved settlement ${item.code}`
            : `Đã duyệt bảng công ${item.code}`
          : status === "PAID"
            ? isEn
              ? `Marked ${item.code} as Paid and synced to Project Expenses`
              : `Đã thanh toán ${item.code} và hạch toán vào Chi phí dự án`
            : item.status === "PAID"
              ? isEn
                ? `Cancelled ${item.code}, reversed expense ledger, and unlocked attendance`
                : `Đã hủy & hoàn tác ${item.code}, đảo sổ chi phí và mở khóa chấm công`
              : isEn
                ? `Cancelled settlement ${item.code}`
                : `Đã hủy bảng công ${item.code}`,
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {isEn
              ? "Periodic Labor Settlements & Salary Allocation"
              : "Chốt bảng công kỳ & Phân bổ lương nhân sự"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isEn
              ? "Lock daily attendance into a payroll batch or allocate monthly staff salaries. Approving/Paying automatically posts to Project Expenses."
              : "Khóa chấm công ngày thành bảng công kỳ hoặc phân bổ lương nhân sự biên chế. Khi duyệt/thanh toán sẽ tự động ghi sổ Chi phí dự án."}
          </p>
        </div>

        {canManage && (
          <Button
            type="button"
            size="sm"
            onClick={openModal}
            className="h-9 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
          >
            <Plus size={14} aria-hidden="true" />
            <span>
              {isEn
                ? "Create Settlement / Salary Allocation"
                : "Chốt công / Phân bổ lương"}
            </span>
          </Button>
        )}
      </div>

      {settlements.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <Coins
            size={24}
            aria-hidden="true"
            className="mx-auto text-muted-foreground"
          />
          <p className="mt-2 text-sm font-semibold text-foreground">
            {isEn
              ? "No labor settlements created yet"
              : "Chưa có bảng chốt công / phân bổ lương nào"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isEn
              ? "Record daily attendance first, then create a settlement batch to lock records and post costs to P&L."
              : "Chấm công ngày ở tab bên cạnh, sau đó tạo đợt chốt công kỳ để khóa công và hạch toán vào ngân sách dự án."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {settlements.map((item) => {
            const stMeta = getSettlementStatusMeta(item.status, isEn);
            const isBusy = busyId === item.id;
            const allowedTransitions = getAllowedPaymentStatusTransitions(
              item.status,
            );
            const needsDirectorApproval =
              Boolean(item.needsDirectorApproval) ||
              item.requiresDirectorApproval ||
              requiresDirectorApprovalForAmount({
                grossAmount: item.totalAmount,
                approvalRequiredAbove,
              });
            const approveBlockedByDirector =
              needsDirectorApproval && !canApproveAboveThreshold;
            return (
              <article
                key={item.id}
                className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-[#cbd5e1] dark:hover:border-muted-foreground/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-bold text-foreground tabular-nums">
                        {item.code}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          stMeta.tone === "paid"
                            ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                            : stMeta.tone === "approved"
                              ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                              : stMeta.tone === "cancelled"
                                ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                : "border-border bg-muted/60 text-muted-foreground"
                        }`}
                      >
                        {stMeta.label}
                      </span>
                      <span className="rounded-md border border-[#e6ce9e] bg-[#faf6ec] px-2 py-0.5 text-[11px] font-medium text-[#855f1b] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]">
                        {item.settlementType === "MONTHLY_ALLOCATED"
                          ? isEn
                            ? "Monthly Salary Allocation"
                            : "Lương phân bổ"
                          : isEn
                            ? "Daily Wage Batch"
                            : "Chốt công nhật"}
                      </span>
                      {needsDirectorApproval &&
                        item.status !== "PAID" &&
                        item.status !== "CANCELLED" && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                            <AlertTriangle size={11} aria-hidden="true" />
                            <span>
                              {isEn
                                ? "Director (ADMIN) Approval"
                                : "Cần Giám đốc (ADMIN) duyệt"}
                            </span>
                          </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {isEn ? "Period:" : "Kỳ:"}{" "}
                        <strong className="text-foreground">
                          {formatDateRange(item.periodStart, item.periodEnd, isEn)}
                        </strong>
                      </span>
                      {item.workerCount > 0 && (
                        <span>
                          {item.workerCount} {isEn ? "workers" : "nhân sự"} ·
                        </span>
                      )}
                      <span>
                        {Math.round(item.totalWorkUnits * 100) / 100}{" "}
                        {isEn ? "work units" : "công"}
                      </span>
                      {item.allocationName && (
                        <span>
                          {isEn ? "Category:" : "Hạng mục:"}{" "}
                          <strong className="text-foreground">
                            {item.allocationName}
                          </strong>
                        </span>
                      )}
                    </div>

                    {(item.totalBaseCost > 0 ||
                      item.totalOtCost > 0 ||
                      item.totalAllowance > 0) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground tabular-nums">
                        <span>
                          {isEn ? "Base:" : "Công chính:"}{" "}
                          {formatVnd(item.totalBaseCost)}
                        </span>
                        <span>
                          {isEn ? "OT:" : "Tăng ca:"}{" "}
                          {formatVnd(item.totalOtCost)}
                        </span>
                        <span>
                          {isEn ? "Allowance:" : "Phụ cấp:"}{" "}
                          {formatVnd(item.totalAllowance)}
                        </span>
                      </div>
                    )}

                    {item.note && (
                      <p className="text-xs text-muted-foreground">{item.note}</p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <div className="text-right tabular-nums">
                      <span className="block text-[11px] text-muted-foreground">
                        {isEn ? "Total Settlement" : "Tổng giá trị chốt"}
                      </span>
                      <strong className="text-base font-bold text-foreground">
                        {formatVnd(item.totalAmount)}
                      </strong>
                    </div>

                    {canManage && allowedTransitions.length > 0 && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {allowedTransitions.includes("APPROVED") && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy || approveBlockedByDirector}
                            onClick={() => handleStatusChange(item, "APPROVED")}
                            title={
                              approveBlockedByDirector
                                ? isEn
                                  ? "Director (ADMIN) approval required"
                                  : "Cần Giám đốc (ADMIN) duyệt"
                                : undefined
                            }
                            className="h-7.5 gap-1 border-[#bfdbfe] bg-[#eff6ff] px-2.5 text-[11.5px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe] disabled:opacity-45 dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                          >
                            <Check size={12.5} aria-hidden="true" />
                            <span>{isEn ? "Approve" : "Duyệt"}</span>
                          </Button>
                        )}
                        {allowedTransitions.includes("PAID") && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy || approveBlockedByDirector}
                            title={
                              approveBlockedByDirector
                                ? isEn
                                  ? "Director (ADMIN) approval required"
                                  : "Cần Giám đốc (ADMIN) duyệt"
                                : undefined
                            }
                            onClick={() => handleStatusChange(item, "PAID")}
                            className="h-7.5 gap-1 border-[#a7f3d0] bg-[#ecfdf5] px-2.5 text-[11.5px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-45 dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                          >
                            <CheckCircle2 size={12.5} aria-hidden="true" />
                            <span>{isEn ? "Mark Paid" : "Thanh toán"}</span>
                          </Button>
                        )}
                        {allowedTransitions.includes("CANCELLED") && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(item, "CANCELLED")}
                            className="h-7.5 gap-1 border-[#fecdd3] bg-[#fff1f2] px-2.5 text-[11.5px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                          >
                            <Ban size={12.5} aria-hidden="true" />
                            <span>
                              {item.status === "PAID"
                                ? isEn
                                  ? "Cancel & Reverse"
                                  : "Hủy & hoàn tác"
                                : isEn
                                  ? "Cancel"
                                  : "Hủy"}
                            </span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Settlement Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {isEn
                ? "Create Labor Settlement / Salary Allocation"
                : "Chốt bảng công kỳ / Phân bổ lương"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Aggregate unlocked daily attendance records in the selected period, or allocate monthly salaries of internal staff."
                : "Tổng hợp các bản ghi chấm công chưa chốt trong kỳ hoặc tính phân bổ lương tháng cho nhân sự biên chế."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate}>
            <DialogBody className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {isEn ? "Settlement type" : "Loại bảng chốt"}
                </Label>
                <Select
                  value={settlementType}
                  onValueChange={(v) =>
                    setSettlementType(v as LaborSettlementType)
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue>
                      {settlementType === "MONTHLY_ALLOCATED"
                        ? isEn
                          ? "Monthly Salary Allocation (Internal Staff)"
                          : "Phân bổ lương tháng (Nhân sự biên chế)"
                        : isEn
                          ? "Daily Wage Settlement (From Attendance)"
                          : "Chốt bảng công nhật (Từ chấm công ngày)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAILY_WAGE">
                      {isEn
                        ? "Daily Wage Settlement (From Attendance)"
                        : "Chốt bảng công nhật (Từ chấm công ngày)"}
                    </SelectItem>
                    <SelectItem
                      value="MONTHLY_ALLOCATED"
                      disabled={!enableSalaryAllocation}
                    >
                      {isEn
                        ? "Monthly Salary Allocation (Internal Staff)"
                        : "Phân bổ lương tháng (Nhân sự biên chế)"}
                      {!enableSalaryAllocation
                        ? isEn
                          ? " — disabled in Settings"
                          : " — đang tắt trong Cài đặt"
                        : ""}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Period start *" : "Từ ngày *"}
                  </Label>
                  <Input
                    type="date"
                    required
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Period end *" : "Đến ngày *"}
                  </Label>
                  <Input
                    type="date"
                    required
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Budget category" : "Hạng mục ngân sách"}
                  </Label>
                  <Select
                    value={allocationId}
                    onValueChange={(v) => v && setAllocationId(v)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {allocationId === "auto"
                          ? isEn
                            ? "Auto (Labor category)"
                            : "Tự động (Hạng mục Nhân công)"
                          : allocations.find(
                              (a) => String(a.id) === allocationId,
                            )?.name ?? `#${allocationId}`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">
                        {isEn
                          ? "Auto (Labor category)"
                          : "Tự động (Hạng mục Nhân công)"}
                      </SelectItem>
                      {allocations.map((a) => (
                        <SelectItem key={a.id} value={String(a.id)}>
                          {a.categoryCode} · {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Milestone (optional)" : "Mốc thi công (tùy chọn)"}
                  </Label>
                  <Select
                    value={milestoneId}
                    onValueChange={(v) => v && setMilestoneId(v)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {milestoneId === "none"
                          ? isEn
                            ? "Project-wide"
                            : "Chung dự án"
                          : milestones.find((m) => String(m.id) === milestoneId)
                              ?.code ?? `#${milestoneId}`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">
                        {isEn ? "Project-wide" : "Chung dự án"}
                      </SelectItem>
                      {milestones.map((m) => (
                        <SelectItem key={m.id} value={String(m.id)}>
                          {m.code} · {m.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{isEn ? "Note" : "Ghi chú"}</Label>
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    isEn
                      ? "Payroll batch note..."
                      : "VD: Chốt công đợt 1 tháng 12, tổ kết cấu + M&E..."
                  }
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                disabled={creating}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
              >
                {creating
                  ? isEn
                    ? "Creating..."
                    : "Đang chốt..."
                  : isEn
                    ? "Create settlement"
                    : "Tạo bảng chốt công"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
