import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { getExpenseSourceMeta } from "@/features/Materials/materialsHelpers";
import {
  computeExpenseSummaryTotals,
  createProjectExpense,
  deleteProjectExpense,
  EDITABLE_EXPENSE_STATUSES,
  EXPENSE_STATUSES,
  formatCompactVnd,
  formatShortDate,
  formatVnd,
  getExpenseRowActionState,
  getExpenseStatusMeta,
  getOverviewError,
  getProjectExpenses,
  isExpenseStatusBlockedByDirector,
  updateProjectExpense,
  voidProjectExpense,
  type ExpenseStatus,
  type ProjectBudgetAllocationItem,
  type ProjectExpenseItem,
  type ProjectMilestoneItem,
} from "../projectOverviewService";
import type { ProjectFinancialPermissions } from "../projectPermissionsHelpers";

interface ProjectExpensesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectName: string;
  allocations: ProjectBudgetAllocationItem[];
  milestones: ProjectMilestoneItem[];
  allocationFilter: string;
  onAllocationFilterChange: (next: string) => void;
  canManage: boolean;
  financialPermissions?: ProjectFinancialPermissions;
  approvalRequiredAbove?: number | null;
  isEn: boolean;
  onChanged: () => void;
}

export default function ProjectExpensesSheet({
  open,
  onOpenChange,
  projectId,
  projectName,
  allocations,
  milestones,
  allocationFilter,
  onAllocationFilterChange,
  canManage,
  financialPermissions,
  approvalRequiredAbove = null,
  isEn,
  onChanged,
}: ProjectExpensesSheetProps) {
  const canManageExpenses = financialPermissions?.canManageExpenses ?? canManage;
  const canApproveAbove = financialPermissions?.canApproveAboveThreshold ?? false;
  const canApproveBelow =
    financialPermissions?.canApproveBelowThreshold ?? canManage;

  const [milestoneFilter, setMilestoneFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ExpenseStatus>(
    "ALL",
  );
  const [showVoidedAndReversals, setShowVoidedAndReversals] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = `${projectId}:${allocationFilter}:${milestoneFilter}:${statusFilter}:${reloadTick}`;
  const [fetchState, setFetchState] = useState<{
    key: string;
    items: ProjectExpenseItem[];
    total: number;
    error: string;
  }>();

  const loading = open && fetchState?.key !== requestKey;
  const items = useMemo(
    () => (fetchState?.key === requestKey ? fetchState.items : []),
    [fetchState, requestKey],
  );
  const total = fetchState?.key === requestKey ? fetchState.total : 0;
  const error = fetchState?.key === requestKey ? fetchState.error : "";

  // Create / edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectExpenseItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleting, setDeleting] = useState<ProjectExpenseItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [voiding, setVoiding] = useState<ProjectExpenseItem | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [isVoiding, setIsVoiding] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  // Expense form fields
  const [formAllocationId, setFormAllocationId] = useState<string>("");
  const [formMilestoneId, setFormMilestoneId] = useState<string>("none");
  const [formAmount, setFormAmount] = useState("");
  const [formVatAmount, setFormVatAmount] = useState("0");
  const [formStatus, setFormStatus] =
    useState<Exclude<ExpenseStatus, "VOIDED">>("DRAFT");
  const [formSpentDate, setFormSpentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [formVendor, setFormVendor] = useState("");
  const [formDescription, setFormDescription] = useState("");

  const reloadList = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();

    getProjectExpenses(
      projectId,
      {
        allocationId:
          allocationFilter !== "ALL" ? Number(allocationFilter) : undefined,
        milestoneId:
          milestoneFilter !== "ALL" ? Number(milestoneFilter) : undefined,
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        page: 1,
        pageSize: 50,
      },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setFetchState({
            key: requestKey,
            items: res.items,
            total: res.total,
            error: "",
          });
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setFetchState({
            key: requestKey,
            items: [],
            total: 0,
            error: getOverviewError(err, isEn),
          });
        }
      });

    return () => controller.abort();
  }, [
    open,
    projectId,
    allocationFilter,
    milestoneFilter,
    statusFilter,
    requestKey,
    isEn,
  ]);

  const allocationMap = useMemo(() => {
    const map = new Map<number, ProjectBudgetAllocationItem>();
    for (const a of allocations) map.set(a.id, a);
    return map;
  }, [allocations]);

  const milestoneMap = useMemo(() => {
    const map = new Map<number, ProjectMilestoneItem>();
    for (const m of milestones) map.set(m.id, m);
    return map;
  }, [milestones]);

  const visibleItems = useMemo(() => {
    if (showVoidedAndReversals || statusFilter === "VOIDED") {
      return items;
    }
    return items.filter(
      (item) => item.status !== "VOIDED" && item.entryType !== "REVERSAL",
    );
  }, [items, showVoidedAndReversals, statusFilter]);

  const hiddenVoidReversalCount = items.length - visibleItems.length;

  const totals = useMemo(() => computeExpenseSummaryTotals(items), [items]);

  const parsedFormAmount = Number(formAmount);
  const formStatusGatedByDirector = isExpenseStatusBlockedByDirector(
    "APPROVED",
    parsedFormAmount,
    {
      canApproveAboveThreshold: canApproveAbove,
      approvalRequiredAbove,
      editingNeedsDirectorApproval: editing?.needsDirectorApproval,
    },
  );

  const openCreateForm = () => {
    const defaultAlloc =
      allocationFilter !== "ALL"
        ? allocationFilter
        : allocations[0]
          ? String(allocations[0].id)
          : "";
    setEditing(null);
    setFormAllocationId(defaultAlloc);
    setFormMilestoneId(milestoneFilter !== "ALL" ? milestoneFilter : "none");
    setFormAmount("");
    setFormVatAmount("0");
    setFormStatus("DRAFT");
    setFormSpentDate(new Date().toISOString().slice(0, 10));
    setFormVendor("");
    setFormDescription("");
    setIsFormOpen(true);
  };

  const openEditForm = (expense: ProjectExpenseItem) => {
    const initialNet = Math.round(expense.subtotalNet ?? expense.amount);
    const initialStatus: Exclude<ExpenseStatus, "VOIDED"> =
      expense.status === "VOIDED" ? "DRAFT" : expense.status;
    const gated = isExpenseStatusBlockedByDirector(initialStatus, initialNet, {
      canApproveAboveThreshold: canApproveAbove,
      approvalRequiredAbove,
      editingNeedsDirectorApproval: expense.needsDirectorApproval,
    });
    setEditing(expense);
    setFormAllocationId(String(expense.allocationId));
    setFormMilestoneId(
      expense.milestoneId ? String(expense.milestoneId) : "none",
    );
    setFormAmount(String(initialNet));
    setFormVatAmount(String(Math.round(expense.vatAmount ?? 0)));
    setFormStatus(gated ? "DRAFT" : initialStatus);
    setFormSpentDate(expense.spentDate.slice(0, 10));
    setFormVendor(expense.vendor ?? "");
    setFormDescription(expense.description ?? "");
    setIsFormOpen(true);
  };

  const handleSaveExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const allocId = Number(formAllocationId);
    if (!Number.isInteger(allocId) || allocId <= 0) {
      toast.error(
        isEn
          ? "Please select a budget category."
          : "Vui lòng chọn hạng mục ngân sách.",
      );
      return;
    }

    const amount = Number(formAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error(
        isEn
          ? "Net amount must be greater than 0."
          : "Giá trị trước VAT (Net) phải lớn hơn 0.",
      );
      return;
    }

    const vatAmount = Number(formVatAmount || 0);
    if (!Number.isFinite(vatAmount) || vatAmount < 0) {
      toast.error(
        isEn
          ? "VAT amount must be 0 or greater."
          : "Thuế VAT phải lớn hơn hoặc bằng 0.",
      );
      return;
    }

    if (!formSpentDate) {
      toast.error(
        isEn ? "Please choose a date." : "Vui lòng chọn ngày ghi nhận.",
      );
      return;
    }

    if (
      isExpenseStatusBlockedByDirector(formStatus, amount, {
        canApproveAboveThreshold: canApproveAbove,
        approvalRequiredAbove,
        editingNeedsDirectorApproval: editing?.needsDirectorApproval,
      })
    ) {
      toast.error(
        isEn
          ? "Director (ADMIN) approval is required for amounts at or above the threshold. Please save as Draft."
          : "Khoản chi vượt ngưỡng phê duyệt — cần Giám đốc (ADMIN) duyệt. Vui lòng lưu ở trạng thái Nháp (DRAFT).",
      );
      return;
    }

    const milestoneId =
      formMilestoneId !== "none" && Number.isInteger(Number(formMilestoneId))
        ? Number(formMilestoneId)
        : null;

    const payload = {
      allocationId: allocId,
      milestoneId,
      amount,
      subtotalNet: amount,
      vatAmount,
      status: formStatus,
      spentDate: formSpentDate,
      vendor: formVendor.trim() || null,
      description: formDescription.trim() || null,
    };

    setIsSaving(true);
    try {
      if (editing) {
        await updateProjectExpense(editing.id, payload);
        toast.success(
          isEn ? "Updated expense entry" : "Đã cập nhật khoản chi phí",
        );
      } else {
        await createProjectExpense(projectId, payload);
        toast.success(
          isEn ? "Recorded expense entry" : "Đã ghi nhận khoản chi phí",
        );
      }
      setIsFormOpen(false);
      setEditing(null);
      reloadList();
      onChanged();
    } catch (err) {
      toast.error(getOverviewError(err, isEn));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdvanceStatus = async (
    expense: ProjectExpenseItem,
    nextStatus: Exclude<ExpenseStatus, "VOIDED">,
  ) => {
    if (updatingStatusId === expense.id) return;
    setUpdatingStatusId(expense.id);
    try {
      await updateProjectExpense(expense.id, { status: nextStatus });
      const label = getExpenseStatusMeta(nextStatus, isEn).label;
      toast.success(
        isEn
          ? `Moved expense to ${label}`
          : `Đã chuyển trạng thái sang "${label}"`,
      );
      reloadList();
      onChanged();
    } catch (err) {
      toast.error(getOverviewError(err, isEn));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleConfirmVoid = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!voiding || isVoiding) return;
    const trimmedReason = voidReason.trim();
    if (!trimmedReason) {
      toast.error(
        isEn
          ? "Please enter a reason to void this expense."
          : "Vui lòng nhập lý do hủy bút toán.",
      );
      return;
    }
    setIsVoiding(true);
    try {
      await voidProjectExpense(projectId, voiding.id, trimmedReason);
      toast.success(
        isEn
          ? "Voided expense and posted reversal entry."
          : "Đã hủy bút toán (Void) và sinh bút toán đảo đối ứng.",
      );
      setVoiding(null);
      setVoidReason("");
      reloadList();
      onChanged();
    } catch (err) {
      toast.error(getOverviewError(err, isEn));
    } finally {
      setIsVoiding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteProjectExpense(deleting.id);
      toast.success(
        isEn ? "Deleted expense entry" : "Đã xóa khoản chi phí",
      );
      setDeleting(null);
      reloadList();
      onChanged();
    } catch (err) {
      toast.error(getOverviewError(err, isEn));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-[620px] dark:border-border dark:bg-card dark:text-foreground"
        >
          <SheetHeader className="border-b border-border px-5 py-4 pr-12">
            <div className="flex items-center gap-2">
              <Receipt size={17} className="text-[#059669]" aria-hidden="true" />
              <SheetTitle>
                {isEn
                  ? "Project Expenses & Disbursements"
                  : "Sổ chi phí & Giải ngân dự án"}
              </SheetTitle>
            </div>
            <SheetDescription>
              {projectName} ·{" "}
              {isEn
                ? `${total} recorded entries`
                : `${total} khoản chi phí được ghi nhận`}
            </SheetDescription>
          </SheetHeader>

          {/* Summary Strip (Net pre-VAT + VAT secondary) */}
          <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-[#f8fafc] dark:bg-muted/30">
            <div className="px-4 py-3">
              <span className="block text-[11px] font-medium text-muted-foreground">
                {isEn ? "Paid (Net)" : "Đã giải ngân (Net)"}
              </span>
              <strong className="mt-0.5 block text-[13.5px] font-bold tabular-nums text-[#047857] dark:text-[#6ee7b7]">
                {formatCompactVnd(totals.paid, isEn)}
              </strong>
              {totals.paidVat > 0 && (
                <span className="block text-[10.5px] text-muted-foreground tabular-nums">
                  VAT: {formatCompactVnd(totals.paidVat, isEn)}
                </span>
              )}
            </div>
            <div className="px-4 py-3">
              <span className="block text-[11px] font-medium text-muted-foreground">
                {isEn ? "Approved (Net)" : "Đã duyệt chi (Net)"}
              </span>
              <strong className="mt-0.5 block text-[13.5px] font-bold tabular-nums text-[#1d4ed8] dark:text-[#93c5fd]">
                {formatCompactVnd(totals.approved, isEn)}
              </strong>
              {totals.approvedVat > 0 && (
                <span className="block text-[10.5px] text-muted-foreground tabular-nums">
                  VAT: {formatCompactVnd(totals.approvedVat, isEn)}
                </span>
              )}
            </div>
            <div className="px-4 py-3">
              <span className="block text-[11px] font-medium text-muted-foreground">
                {isEn ? "Draft (Net)" : "Nháp (Net)"}
              </span>
              <strong className="mt-0.5 block text-[13.5px] font-bold tabular-nums text-foreground">
                {formatCompactVnd(totals.draft, isEn)}
              </strong>
            </div>
          </div>

          {/* Filter & Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
            <Select
              value={allocationFilter}
              onValueChange={(val) => val && onAllocationFilterChange(val)}
            >
              <SelectTrigger className="h-8.5 w-[170px] text-xs">
                <SelectValue>
                  {allocationFilter === "ALL"
                    ? isEn
                      ? "All categories"
                      : "Tất cả hạng mục"
                    : allocationMap.get(Number(allocationFilter))?.name ??
                      `#${allocationFilter}`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {isEn ? "All categories" : "Tất cả hạng mục"}
                </SelectItem>
                {allocations.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.categoryCode} · {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={milestoneFilter}
              onValueChange={(val) => val && setMilestoneFilter(val)}
            >
              <SelectTrigger className="h-8.5 w-[150px] text-xs">
                <SelectValue>
                  {milestoneFilter === "ALL"
                    ? isEn
                      ? "All milestones"
                      : "Tất cả mốc"
                    : (() => {
                        const m = milestoneMap.get(Number(milestoneFilter));
                        return m ? `${m.code} · ${m.title}` : `#${milestoneFilter}`;
                      })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {isEn ? "All milestones" : "Tất cả mốc"}
                </SelectItem>
                {milestones.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>
                    {m.code} · {m.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) =>
                val && setStatusFilter(val as "ALL" | ExpenseStatus)
              }
            >
              <SelectTrigger className="h-8.5 w-[130px] text-xs">
                <SelectValue>
                  {statusFilter === "ALL"
                    ? isEn
                      ? "All status"
                      : "Mọi trạng thái"
                    : getExpenseStatusMeta(statusFilter, isEn).label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {isEn ? "All status" : "Mọi trạng thái"}
                </SelectItem>
                {EXPENSE_STATUSES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {getExpenseStatusMeta(st, isEn).label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {canManageExpenses && (
              <Button
                type="button"
                size="sm"
                disabled={allocations.length === 0}
                onClick={openCreateForm}
                className="ml-auto h-8.5 gap-1.5 bg-[var(--action)] px-3 text-xs font-semibold text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
                title={
                  allocations.length === 0
                    ? isEn
                      ? "Create a budget category first"
                      : "Vui lòng tạo hạng mục ngân sách trước"
                    : undefined
                }
              >
                <Plus size={14} aria-hidden="true" />
                <span>{isEn ? "Record expense" : "Ghi nhận chi phí"}</span>
              </Button>
            )}

            <label className="flex w-full cursor-pointer items-center gap-2 pt-1 text-[11.5px] text-muted-foreground select-none">
              <input
                type="checkbox"
                checked={showVoidedAndReversals}
                onChange={(e) => setShowVoidedAndReversals(e.target.checked)}
                className="size-3.5 rounded border-border accent-[#855f1b]"
              />
              <span>
                {isEn
                  ? "Show voided & reversal entries (VOIDED & REVERSAL)"
                  : "Hiện bút toán đã hủy / đảo (VOIDED & REVERSAL)"}
                {hiddenVoidReversalCount > 0 && !showVoidedAndReversals
                  ? ` (${hiddenVoidReversalCount})`
                  : ""}
              </span>
            </label>
          </div>

          {/* List Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {allocations.length === 0 && (
              <div className="mb-3 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs text-[#92400e] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                {isEn
                  ? "Create at least one budget category before recording expenses."
                  : "Hãy khởi tạo hoặc thêm ít nhất một hạng mục ngân sách trước khi ghi nhận chi phí."}
              </div>
            )}

            {loading ? (
              <div
                role="status"
                className="rounded-lg border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground"
              >
                {isEn ? "Loading expenses..." : "Đang tải danh sách chi phí..."}
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-3.5 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={reloadList}
                  className="h-7.5 gap-1 text-xs"
                >
                  <RefreshCw size={12} aria-hidden="true" />
                  <span>{isEn ? "Retry" : "Thử lại"}</span>
                </Button>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-5 py-8 text-center">
                <p className="text-[13px] font-medium text-foreground">
                  {isEn
                    ? "No expenses recorded for this filter"
                    : "Chưa có khoản chi phí nào khớp bộ lọc"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn
                    ? "Expenses marked as Paid count toward actual project disbursement (Net pre-VAT)."
                    : "Các khoản ở trạng thái Đã giải ngân (PAID) sẽ được cộng trực tiếp vào tiến độ giải ngân thực tế (Trước VAT)."}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleItems.map((expense) => {
                  const statusMeta = getExpenseStatusMeta(expense.status, isEn);
                  const sourceMeta = getExpenseSourceMeta(
                    expense.sourceType,
                    expense.isAutoGenerated,
                    expense.amount,
                    isEn,
                  );
                  const {
                    isAutoLocked,
                    isReversal,
                    isVoided,
                    isPaid,
                    isApproved,
                    needsDirector,
                    approveBlockedByDirector,
                    canApproveThis,
                    canShowVoid,
                    voidBlockedByDirector,
                    canEditRow,
                    editBlockedByDirector,
                    canDeleteRow,
                  } = getExpenseRowActionState(expense, {
                    canManageExpenses,
                    canApproveAboveThreshold: canApproveAbove,
                    canApproveBelowThreshold: canApproveBelow,
                    approvalRequiredAbove,
                  });
                  const netValue = expense.subtotalNet ?? expense.amount;
                  const vatValue = expense.vatAmount ?? 0;

                  const immutableTooltip = isAutoLocked
                    ? expense.sourceType === "LABOR_TIMESHEET" ||
                      expense.sourceType === "SALARY_ALLOCATION"
                      ? isEn
                        ? "Auto-generated from labor settlement — cancel the source settlement in the Workforce tab to reverse."
                        : "Khoản chi tự động từ bảng công/lương — hủy bảng chốt ở tab Nhân sự để hoàn tác."
                      : expense.sourceType === "SUBCONTRACT_PAYMENT"
                        ? isEn
                          ? "Auto-generated from subcontract acceptance — cancel the acceptance in the Workforce tab to reverse."
                          : "Khoản chi tự động từ nghiệm thu giao khoán — hủy đợt nghiệm thu ở tab Nhân sự để hoàn tác."
                        : isEn
                          ? "Auto-generated expense — cancel the source material voucher to reverse."
                          : "Khoản chi tự động — hủy phiếu vật tư gốc để hoàn tác."
                    : isPaid
                      ? isEn
                        ? "Paid ledger entries cannot be edited or deleted — use Void to post a reversal entry."
                        : "Bút toán đã giải ngân (PAID) không thể sửa/xóa trực tiếp — hãy dùng Hủy bút toán (Void)."
                      : isEn
                        ? "Voided or reversal ledger entries are immutable."
                        : "Bút toán đã hủy hoặc bút toán đảo được khóa bất biến để giữ lịch sử kế toán.";
                  const approvedDeleteTooltip = isEn
                    ? "Approved ledger entries cannot be deleted directly — use Void to post a reversal entry."
                    : "Bút toán đã duyệt chi (APPROVED) không thể xóa trực tiếp — hãy dùng Hủy bút toán (Void).";
                  const directorTooltip = isEn
                    ? "Director (ADMIN) approval required"
                    : "Cần Giám đốc (ADMIN) duyệt";

                  const allocName =
                    expense.allocationName ??
                    allocationMap.get(expense.allocationId)?.name ??
                    `#${expense.allocationId}`;
                  const msCode =
                    expense.milestoneCode ??
                    (expense.milestoneId
                      ? milestoneMap.get(expense.milestoneId)?.code
                      : null);
                  const isBusy = updatingStatusId === expense.id;

                  return (
                    <div
                      key={expense.id}
                      className={`rounded-xl border border-border bg-background p-3.5 transition-colors hover:border-[#cbd5e1] dark:hover:border-muted-foreground/40 ${
                        isVoided ? "opacity-75" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`project-expense-badge is-${statusMeta.tone}`}
                            >
                              {statusMeta.label}
                            </span>
                            {isReversal && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#fecdd3] bg-[#fff1f2] px-2 py-0.5 text-[10.5px] font-semibold text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]">
                                <RotateCcw size={10} aria-hidden="true" />
                                {isEn ? "Reversal" : "Bút toán đảo"}
                              </span>
                            )}
                            {needsDirector &&
                              !isPaid &&
                              !isVoided &&
                              !isReversal && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[10.5px] font-semibold text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                                  <AlertTriangle size={10} aria-hidden="true" />
                                  {isEn
                                    ? "Director (ADMIN) Approval"
                                    : "Cần Giám đốc (ADMIN) duyệt"}
                                </span>
                              )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${
                                sourceMeta.tone === "return"
                                  ? "border-[#b2dcd6] bg-[#e6f4f2] text-[#00574f] dark:border-[#115e59] dark:bg-[#0f2926] dark:text-[#5eead4]"
                                  : sourceMeta.tone === "material"
                                    ? "border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
                                    : sourceMeta.tone === "labor"
                                      ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                                      : sourceMeta.tone === "salary"
                                        ? "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] dark:border-[#115e59] dark:bg-[#0f2926] dark:text-[#5eead4]"
                                        : sourceMeta.tone === "subcontract"
                                          ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                                          : "border-border bg-muted/40 text-muted-foreground"
                              }`}
                            >
                              {isAutoLocked && (
                                <Lock size={10} aria-hidden="true" />
                              )}
                              {sourceMeta.label}
                            </span>
                            {sourceMeta.isReturnCredit && !isReversal && (
                              <span className="rounded-md border border-[#a7f3d0] bg-[#ecfdf5] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#047857]">
                                {isEn ? "Return Credit" : "Hoàn kho"}
                              </span>
                            )}
                            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                              {allocName}
                            </span>
                            {msCode && (
                              <span className="rounded-md border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]">
                                {msCode}
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-1.5 text-[13px] font-semibold text-foreground ${
                              isVoided ? "line-through text-muted-foreground" : ""
                            }`}
                          >
                            {expense.description ||
                              expense.vendor ||
                              (isEn ? "Expense entry" : "Khoản chi công trình")}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CalendarDays size={12} aria-hidden="true" />
                              {formatShortDate(expense.spentDate)}
                            </span>
                            {expense.vendor && (
                              <span>
                                {isEn ? "Vendor" : "NCC"}: {expense.vendor}
                              </span>
                            )}
                          </div>
                          {expense.voidReason && (
                            <p className="mt-1 rounded bg-[#fff1f2] px-2 py-1 text-[11px] text-[#be123c] dark:bg-[#2c151b]/60 dark:text-[#fda4af]">
                              {isEn ? "Void reason: " : "Lý do hủy: "}
                              {expense.voidReason}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <strong
                            className={`block text-[14px] font-bold ${
                              isVoided
                                ? "text-muted-foreground line-through"
                                : sourceMeta.isReturnCredit
                                  ? "text-[#047857] dark:text-[#6ee7b7]"
                                  : "text-foreground"
                            }`}
                          >
                            {formatVnd(netValue)}
                          </strong>
                          <span className="block text-[10.5px] text-muted-foreground">
                            {isEn ? "Net pre-VAT" : "Trước VAT"}
                            {vatValue !== 0
                              ? ` · VAT ${formatCompactVnd(vatValue, isEn)}`
                              : ""}
                          </span>
                        </div>
                      </div>

                      {canManageExpenses && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isAutoLocked &&
                              !isReversal &&
                              expense.status === "DRAFT" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy || !canApproveThis}
                                  title={
                                    approveBlockedByDirector
                                      ? isEn
                                        ? "Director (ADMIN) approval required"
                                        : "Cần Giám đốc (ADMIN) duyệt"
                                      : undefined
                                  }
                                  onClick={() =>
                                    handleAdvanceStatus(expense, "APPROVED")
                                  }
                                  className="h-7 gap-1 border-[#bfdbfe] bg-[#eff6ff] px-2 text-[11px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe] disabled:opacity-45 dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                                >
                                  <Check size={12} aria-hidden="true" />
                                  <span>{isEn ? "Approve" : "Duyệt chi"}</span>
                                </Button>
                              )}
                            {!isAutoLocked &&
                              !isReversal &&
                              !isVoided &&
                              expense.status !== "PAID" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy || !canApproveThis}
                                  title={
                                    approveBlockedByDirector
                                      ? isEn
                                        ? "Director (ADMIN) approval required"
                                        : "Cần Giám đốc (ADMIN) duyệt"
                                      : undefined
                                  }
                                  onClick={() =>
                                    handleAdvanceStatus(expense, "PAID")
                                  }
                                  className="h-7 gap-1 border-[#a7f3d0] bg-[#ecfdf5] px-2 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-45 dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                                >
                                  <CheckCircle2 size={12} aria-hidden="true" />
                                  <span>
                                    {isEn ? "Mark Paid" : "Đánh dấu đã chi"}
                                  </span>
                                </Button>
                              )}
                            {canShowVoid && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy || voidBlockedByDirector}
                                title={
                                  voidBlockedByDirector
                                    ? directorTooltip
                                    : undefined
                                }
                                onClick={() => {
                                  if (voidBlockedByDirector) return;
                                  setVoiding(expense);
                                  setVoidReason("");
                                }}
                                className="h-7 gap-1 border-[#fecdd3] bg-[#fff1f2] px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] disabled:opacity-45 dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                              >
                                <Ban size={12} aria-hidden="true" />
                                <span>
                                  {isEn ? "Void Entry" : "Hủy bút toán (Void)"}
                                </span>
                              </Button>
                            )}
                            {isAutoLocked && (
                              <span className="text-[11px] text-muted-foreground">
                                {immutableTooltip}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canEditRow}
                              title={
                                !canEditRow
                                  ? editBlockedByDirector
                                    ? directorTooltip
                                    : immutableTooltip
                                  : isEn
                                    ? "Edit expense"
                                    : "Sửa khoản chi"
                              }
                              className="project-inline-icon-btn disabled:cursor-not-allowed disabled:opacity-35"
                              onClick={() =>
                                canEditRow && openEditForm(expense)
                              }
                              aria-label={isEn ? "Edit expense" : "Sửa khoản chi"}
                            >
                              <Pencil size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={!canDeleteRow}
                              title={
                                !canDeleteRow
                                  ? isApproved
                                    ? approvedDeleteTooltip
                                    : immutableTooltip
                                  : isEn
                                    ? "Delete expense"
                                    : "Xóa khoản chi"
                              }
                              className="project-inline-icon-btn is-danger disabled:cursor-not-allowed disabled:opacity-35"
                              onClick={() =>
                                canDeleteRow && setDeleting(expense)
                              }
                              aria-label={
                                isEn ? "Delete expense" : "Xóa khoản chi"
                              }
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Create / Edit Expense Dialog */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isSaving) {
            setIsFormOpen(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-[540px]">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isEn
                  ? "Edit Expense Entry"
                  : "Chỉnh sửa khoản chi phí"
                : isEn
                  ? "Record Expense / Disbursement"
                  : "Ghi nhận chi phí / Giải ngân"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Link this expense to a budget category and optionally a construction milestone."
                : "Gắn khoản chi vào hạng mục ngân sách tương ứng và mốc thi công (nếu có)."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveExpense}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody>
              <fieldset
                disabled={isSaving}
                className="m-0 grid gap-3.5 border-0 p-0"
              >
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-alloc">
                      {isEn ? "Budget category" : "Hạng mục ngân sách"}
                    </Label>
                    <Select
                      value={formAllocationId}
                      onValueChange={(val) => val && setFormAllocationId(val)}
                    >
                      <SelectTrigger id="exp-alloc" className="w-full">
                        <SelectValue>
                          {allocationMap.get(Number(formAllocationId))?.name ??
                            (isEn ? "Select category" : "Chọn hạng mục")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {allocations.map((a) => (
                          <SelectItem key={a.id} value={String(a.id)}>
                            {a.categoryCode} · {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-milestone">
                      {isEn ? "Milestone (optional)" : "Mốc thi công (tùy chọn)"}
                    </Label>
                    <Select
                      value={formMilestoneId}
                      onValueChange={(val) => val && setFormMilestoneId(val)}
                    >
                      <SelectTrigger id="exp-milestone" className="w-full">
                        <SelectValue>
                          {formMilestoneId === "none"
                            ? isEn
                              ? "None"
                              : "Không gắn mốc"
                            : (() => {
                                const m = milestoneMap.get(
                                  Number(formMilestoneId),
                                );
                                return m
                                  ? `${m.code} · ${m.title}`
                                  : `#${formMilestoneId}`;
                              })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          {isEn ? "None" : "Không gắn mốc"}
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

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-amount">
                      {isEn
                        ? "Net Amount Pre-VAT (VND)"
                        : "Giá trị trước VAT (Net · VNĐ)"}
                    </Label>
                    <Input
                      id="exp-amount"
                      type="number"
                      min={1}
                      step="1000"
                      value={formAmount}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setFormAmount(nextVal);
                        if (
                          isExpenseStatusBlockedByDirector(
                            formStatus,
                            Number(nextVal),
                            {
                              canApproveAboveThreshold: canApproveAbove,
                              approvalRequiredAbove,
                              editingNeedsDirectorApproval:
                                editing?.needsDirectorApproval,
                            },
                          )
                        ) {
                          setFormStatus("DRAFT");
                        }
                      }}
                      placeholder="0"
                      className="tabular-nums"
                      required
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-vat">
                      {isEn ? "VAT Amount (VND)" : "Thuế VAT (VNĐ)"}
                    </Label>
                    <Input
                      id="exp-vat"
                      type="number"
                      min={0}
                      step="1000"
                      value={formVatAmount}
                      onChange={(e) => setFormVatAmount(e.target.value)}
                      placeholder="0"
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-date">
                      {isEn ? "Date" : "Ngày chi"}
                    </Label>
                    <Input
                      id="exp-date"
                      type="date"
                      value={formSpentDate}
                      onChange={(e) => setFormSpentDate(e.target.value)}
                      className="tabular-nums"
                      required
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="exp-status">
                      {isEn ? "Status" : "Trạng thái"}
                    </Label>
                    <Select
                      value={formStatus}
                      onValueChange={(val) => {
                        if (!val) return;
                        const nextStatus = val as Exclude<
                          ExpenseStatus,
                          "VOIDED"
                        >;
                        if (
                          isExpenseStatusBlockedByDirector(
                            nextStatus,
                            parsedFormAmount,
                            {
                              canApproveAboveThreshold: canApproveAbove,
                              approvalRequiredAbove,
                              editingNeedsDirectorApproval:
                                editing?.needsDirectorApproval,
                            },
                          )
                        ) {
                          return;
                        }
                        setFormStatus(nextStatus);
                      }}
                    >
                      <SelectTrigger id="exp-status" className="w-full">
                        <SelectValue>
                          {getExpenseStatusMeta(formStatus, isEn).label}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {EDITABLE_EXPENSE_STATUSES.map((st) => {
                          const disabledByDirector =
                            isExpenseStatusBlockedByDirector(
                              st,
                              parsedFormAmount,
                              {
                                canApproveAboveThreshold: canApproveAbove,
                                approvalRequiredAbove,
                                editingNeedsDirectorApproval:
                                  editing?.needsDirectorApproval,
                              },
                            );
                          return (
                            <SelectItem
                              key={st}
                              value={st}
                              disabled={disabledByDirector}
                            >
                              {getExpenseStatusMeta(st, isEn).label}
                              {disabledByDirector
                                ? isEn
                                  ? " (ADMIN only)"
                                  : " (Cần Giám đốc duyệt)"
                                : ""}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    {formStatusGatedByDirector && (
                      <p className="text-[11px] text-[#b45309] dark:text-[#fcd34d]">
                        {isEn
                          ? "Amount meets/exceeds threshold — save as Draft for Director (ADMIN) approval."
                          : "Giá trị đạt/vượt ngưỡng duyệt — chỉ có thể lưu Nháp (DRAFT) để Giám đốc (ADMIN) duyệt."}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="exp-vendor">
                    {isEn ? "Vendor / Contractor" : "Nhà cung cấp / Tổ đội"}
                  </Label>
                  <Input
                    id="exp-vendor"
                    value={formVendor}
                    onChange={(e) => setFormVendor(e.target.value)}
                    maxLength={140}
                    placeholder={
                      isEn
                        ? "e.g., Hoa Phat Steel Co."
                        : "VD: Công ty TNHH Thép Hòa Phát"
                    }
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="exp-desc">
                    {isEn ? "Description" : "Nội dung khoản chi"}
                  </Label>
                  <Textarea
                    id="exp-desc"
                    rows={2}
                    maxLength={500}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder={
                      isEn
                        ? "Invoice number, payment batch, or delivery notes..."
                        : "Số hóa đơn, đợt thanh toán hoặc diễn giải chi tiết..."
                    }
                  />
                </div>
              </fieldset>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => {
                  setIsFormOpen(false);
                  setEditing(null);
                }}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
              >
                {isSaving
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : editing
                    ? isEn
                      ? "Save changes"
                      : "Lưu thay đổi"
                    : isEn
                      ? "Record expense"
                      : "Ghi nhận chi phí"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Void Expense Reason Dialog */}
      <Dialog
        open={Boolean(voiding)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isVoiding) {
            setVoiding(null);
            setVoidReason("");
          }
        }}
      >
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Void Expense Entry" : "Hủy bút toán (Void)"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Marks this expense as VOIDED and posts a balancing reversal entry for audit trail integrity."
                : "Đánh dấu bút toán này là Đã hủy (VOIDED) và sinh bút toán đảo đối ứng để đảm bảo tính bất biến của sổ kế toán."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmVoid}>
            <DialogBody className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <span className="block font-semibold text-foreground">
                  {voiding?.description ||
                    voiding?.vendor ||
                    (isEn ? "Expense entry" : "Khoản chi công trình")}
                </span>
                <span className="mt-1 block tabular-nums text-muted-foreground">
                  {isEn ? "Net amount:" : "Giá trị trước VAT:"}{" "}
                  <strong className="text-foreground">
                    {voiding ? formatVnd(voiding.subtotalNet ?? voiding.amount) : ""}
                  </strong>
                  {voiding && (voiding.vatAmount ?? 0) > 0
                    ? ` · VAT: ${formatVnd(voiding.vatAmount ?? 0)}`
                    : ""}
                </span>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="exp-void-reason">
                  {isEn ? "Reason for voiding *" : "Lý do hủy bút toán *"}
                </Label>
                <Textarea
                  id="exp-void-reason"
                  rows={3}
                  required
                  maxLength={400}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder={
                    isEn
                      ? "e.g., Duplicate invoice entry, wrong budget category..."
                      : "VD: Nhập trùng hóa đơn, sai hạng mục ngân sách hoặc hủy đợt thanh toán..."
                  }
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isVoiding}
                onClick={() => {
                  setVoiding(null);
                  setVoidReason("");
                }}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={isVoiding || !voidReason.trim()}
                className="bg-[#c4242a] text-white hover:bg-[#a61d22]"
              >
                {isVoiding
                  ? isEn
                    ? "Voiding..."
                    : "Đang hủy bút toán..."
                  : isEn
                    ? "Confirm Void"
                    : "Xác nhận hủy bút toán"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Expense Dialog */}
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(nextOpen) =>
          !nextOpen && !isDeleting && setDeleting(null)
        }
      >
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Delete expense entry?" : "Xác nhận xóa khoản chi"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "This action cannot be undone and will recalculate category totals."
                : "Hành động này không thể hoàn tác và sẽ tính lại số liệu giải ngân."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[13.5px] leading-relaxed">
              {isEn ? "Delete expense of " : "Bạn có chắc chắn muốn xóa khoản chi "}
              <strong className="tabular-nums">
                {deleting ? formatVnd(deleting.amount) : ""}
              </strong>
              {deleting?.description ? ` (${deleting.description})` : ""}?
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleting(null)}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="bg-[#c4242a] text-white hover:bg-[#a61d22]"
            >
              {isDeleting
                ? isEn
                  ? "Deleting..."
                  : "Đang xóa..."
                : isEn
                  ? "Delete"
                  : "Xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
