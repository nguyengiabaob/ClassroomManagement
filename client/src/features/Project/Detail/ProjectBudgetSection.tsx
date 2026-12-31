import { type FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Pencil,
  Plus,
  Receipt,
  Sparkles,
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
import { Textarea } from "@/components/ui/textarea";
import {
  createBudgetAllocation,
  deleteBudgetAllocation,
  formatCompactVnd,
  formatVnd,
  getOverviewError,
  initDefaultBudgetAllocations,
  sortAllocations,
  updateBudgetAllocation,
  type ProjectBudgetAllocationItem,
  type ProjectBudgetSummary,
} from "../projectOverviewService";

interface ProjectBudgetSectionProps {
  projectId: number;
  budgetSummary: ProjectBudgetSummary;
  canManage: boolean;
  isEn: boolean;
  onChanged: () => void;
  onOpenExpenses: (allocationId?: number) => void;
}

const ALLOCATION_TONES = ["is-gold", "is-blue", "is-emerald", "is-teal"] as const;

export default function ProjectBudgetSection({
  projectId,
  budgetSummary,
  canManage,
  isEn,
  onChanged,
  onOpenExpenses,
}: ProjectBudgetSectionProps) {
  const sortedAllocations = useMemo(
    () => sortAllocations(budgetSummary.allocations),
    [budgetSummary.allocations],
  );

  const [isInitializing, setIsInitializing] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectBudgetAllocationItem | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [deleting, setDeleting] = useState<ProjectBudgetAllocationItem | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);

  // Form fields
  const [categoryCode, setCategoryCode] = useState("");
  const [name, setName] = useState("");
  const [allocatedAmount, setAllocatedAmount] = useState("");
  const [sortOrder, setSortOrder] = useState("1");
  const [note, setNote] = useState("");

  const openCreateModal = () => {
    const nextOrder =
      sortedAllocations.reduce((max, item) => Math.max(max, item.sortOrder), 0) +
      1;
    setEditing(null);
    setCategoryCode(`BUD-${String(nextOrder).padStart(2, "0")}`);
    setName("");
    setAllocatedAmount(
      budgetSummary.unallocatedBudget > 0
        ? String(Math.round(budgetSummary.unallocatedBudget))
        : "",
    );
    setSortOrder(String(nextOrder));
    setNote("");
    setIsFormOpen(true);
  };

  const openEditModal = (item: ProjectBudgetAllocationItem) => {
    setEditing(item);
    setCategoryCode(item.categoryCode);
    setName(item.name);
    setAllocatedAmount(String(Math.round(item.allocatedAmount)));
    setSortOrder(String(item.sortOrder));
    setNote(item.note ?? "");
    setIsFormOpen(true);
  };

  const handleInitDefaults = async () => {
    if (isInitializing) return;
    setIsInitializing(true);
    try {
      await initDefaultBudgetAllocations(projectId);
      toast.success(
        isEn
          ? "Initialized default budget structure"
          : "Đã khởi tạo cơ cấu ngân sách mẫu",
      );
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error(
        isEn ? "Please enter a category name." : "Vui lòng nhập tên hạng mục.",
      );
      return;
    }

    const parsedAmount = Number(allocatedAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      toast.error(
        isEn
          ? "Allocated amount must be a non-negative number."
          : "Hạn mức phân bổ phải là số không âm.",
      );
      return;
    }

    const parsedOrder = Number(sortOrder);
    const payload = {
      categoryCode: categoryCode.trim().toUpperCase() || undefined,
      name: trimmedName,
      allocatedAmount: parsedAmount,
      sortOrder: Number.isFinite(parsedOrder) ? Math.trunc(parsedOrder) : 0,
      note: note.trim() || null,
    };

    setIsSaving(true);
    try {
      if (editing) {
        await updateBudgetAllocation(editing.id, payload);
        toast.success(
          isEn
            ? `Updated allocation "${trimmedName}"`
            : `Đã cập nhật hạng mục "${trimmedName}"`,
        );
      } else {
        await createBudgetAllocation(projectId, payload);
        toast.success(
          isEn
            ? `Added allocation "${trimmedName}"`
            : `Đã thêm hạng mục "${trimmedName}"`,
        );
      }
      setIsFormOpen(false);
      setEditing(null);
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteBudgetAllocation(deleting.id);
      toast.success(
        isEn
          ? `Deleted allocation "${deleting.name}"`
          : `Đã xóa hạng mục "${deleting.name}"`,
      );
      setDeleting(null);
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <article className="project-overview-card is-emerald-accent">
      <div className="project-overview-section-header is-emerald">
        <div className="project-overview-section-title-group">
          <h3>
            <Banknote size={17} aria-hidden="true" />
            <span>
              {isEn ? "Budget Allocation & Spend" : "Cơ cấu phân bổ ngân sách"}
            </span>
          </h3>
        </div>

        <div className="project-overview-header-actions">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenExpenses(undefined)}
            className="h-8 gap-1.5 border-[#a7f3d0] bg-[#ecfdf5] px-2.5 text-[11.5px] font-semibold text-[#047857] hover:bg-[#d1fae5] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7] dark:hover:bg-[#16362a]"
          >
            <Receipt size={13} aria-hidden="true" />
            <span>
              {canManage
                ? isEn
                  ? "Expenses"
                  : "Chi phí / Giải ngân"
                : isEn
                  ? "View expenses"
                  : "Xem chi phí"}
            </span>
          </Button>
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreateModal}
              className="h-8 gap-1 px-2.5 text-[11.5px] font-semibold"
              title={isEn ? "Add budget category" : "Thêm hạng mục ngân sách"}
            >
              <Plus size={13} aria-hidden="true" />
              <span>{isEn ? "Add" : "Thêm"}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Real Budget Summary Strip */}
      <div className="project-budget-summary-strip">
        <div className="project-budget-kpi">
          <span>{isEn ? "Total budget" : "Tổng ngân sách"}</span>
          <strong className="tabular-nums">
            {formatCompactVnd(budgetSummary.totalBudget, isEn)}
          </strong>
        </div>
        <div className="project-budget-kpi">
          <span>{isEn ? "Allocated" : "Đã phân bổ"}</span>
          <strong className="tabular-nums">
            {formatCompactVnd(budgetSummary.allocatedTotal, isEn)}
          </strong>
        </div>
        <div
          className={`project-budget-kpi ${
            budgetSummary.isOverAllocated ? "is-danger" : ""
          }`}
        >
          <span>
            {budgetSummary.isOverAllocated
              ? isEn
                ? "Over-allocated"
                : "Vượt phân bổ"
              : isEn
                ? "Unallocated"
                : "Chưa phân bổ"}
          </span>
          <strong className="tabular-nums">
            {formatCompactVnd(
              budgetSummary.isOverAllocated
                ? Math.abs(budgetSummary.unallocatedBudget)
                : budgetSummary.unallocatedBudget,
              isEn,
            )}
          </strong>
        </div>
        <div
          className={`project-budget-kpi ${
            budgetSummary.isOverBudget ? "is-danger" : "is-emerald"
          }`}
        >
          <span>{isEn ? "Disbursed (Net)" : "Đã giải ngân (Net)"}</span>
          <strong className="tabular-nums">
            {formatCompactVnd(budgetSummary.disbursedTotal, isEn)}
          </strong>
          {(budgetSummary.disbursedVatTotal ?? 0) > 0 && (
            <small className="tabular-nums">
              VAT: {formatCompactVnd(budgetSummary.disbursedVatTotal ?? 0, isEn)}
            </small>
          )}
          {budgetSummary.approvedTotal > 0 && (
            <small className="tabular-nums">
              {isEn ? "Pending" : "Chờ chi"}:{" "}
              {formatCompactVnd(budgetSummary.approvedTotal, isEn)}
              {(budgetSummary.approvedVatTotal ?? 0) > 0
                ? ` (+VAT ${formatCompactVnd(budgetSummary.approvedVatTotal ?? 0, isEn)})`
                : ""}
            </small>
          )}
        </div>
      </div>

      {(budgetSummary.isOverBudget || budgetSummary.isOverAllocated) && (
        <div className="project-budget-alert" role="alert">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            {budgetSummary.isOverBudget
              ? isEn
                ? "Actual disbursed spend exceeds total project budget."
                : "Tổng chi phí đã giải ngân đang vượt quá tổng ngân sách dự án."
              : isEn
                ? "Total allocated amount exceeds total project budget."
                : "Tổng hạn mức phân bổ các hạng mục đang vượt quá tổng ngân sách dự kiến."}
          </span>
        </div>
      )}

      {!budgetSummary.hasAllocations || sortedAllocations.length === 0 ? (
        <div className="project-overview-empty">
          <div
            className="project-overview-empty-icon is-emerald"
            aria-hidden="true"
          >
            <Banknote size={20} />
          </div>
          <h4>
            {isEn
              ? "No budget categories allocated yet"
              : "Chưa thiết lập cơ cấu phân bổ ngân sách"}
          </h4>
          <p>
            {isEn
              ? "Define cost categories and record approved or paid disbursements to track real budget utilization."
              : "Phân chia ngân sách theo từng hạng mục vật tư, M&E, nhân công và ghi nhận chi phí thực tế thay vì ước tính."}
          </p>
          {canManage && (
            <div className="project-overview-empty-actions">
              <Button
                type="button"
                size="sm"
                disabled={isInitializing}
                onClick={handleInitDefaults}
                className="h-8.5 gap-1.5 bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {isInitializing
                    ? isEn
                      ? "Initializing..."
                      : "Đang khởi tạo..."
                    : isEn
                      ? "Initialize default structure"
                      : "Khởi tạo cơ cấu ngân sách mẫu"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isInitializing}
                onClick={openCreateModal}
                className="h-8.5 gap-1.5 text-xs font-semibold"
              >
                <Plus size={14} aria-hidden="true" />
                <span>
                  {isEn ? "Add budget category" : "Thêm hạng mục ngân sách"}
                </span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="project-overview-Allocations">
          {sortedAllocations.map((item, idx) => {
            const tone = item.isOverBudget
              ? "is-danger"
              : ALLOCATION_TONES[idx % ALLOCATION_TONES.length];
            const clampedAllocPct = Math.max(0, Math.min(100, item.allocationPct));
            const clampedUtilPct = Math.max(0, Math.min(100, item.utilizationPct));
            const approvedPct =
              item.allocatedAmount > 0
                ? Math.min(
                    Math.max(0, 100 - clampedUtilPct),
                    Math.round((item.approvedAmount / item.allocatedAmount) * 1000) /
                      10,
                  )
                : 0;

            return (
              <div
                key={item.id}
                className={`project-allocation-row ${
                  item.isOverBudget ? "is-over-budget" : ""
                }`}
              >
                <div className="project-allocation-copy">
                  <div className="project-allocation-name">
                    <span className="project-allocation-code tabular-nums">
                      {item.categoryCode}
                    </span>
                    <span className="project-allocation-label">{item.name}</span>
                  </div>

                  <div className="project-allocation-right">
                    <strong className={tone}>
                      {Math.round(item.allocationPct * 10) / 10}%
                    </strong>
                    <button
                      type="button"
                      className="project-inline-icon-btn"
                      onClick={() => onOpenExpenses(item.id)}
                      aria-label={`${isEn ? "Expenses for" : "Chi phí của"} ${item.name}`}
                      title={
                        isEn
                          ? "View / record expenses for this category"
                          : "Xem / ghi nhận chi phí hạng mục này"
                      }
                    >
                      <Receipt size={13} aria-hidden="true" />
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          className="project-inline-icon-btn"
                          onClick={() => openEditModal(item)}
                          aria-label={`${isEn ? "Edit" : "Sửa"} ${item.name}`}
                          title={isEn ? "Edit allocation" : "Sửa hạng mục"}
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="project-inline-icon-btn is-danger"
                          onClick={() => setDeleting(item)}
                          aria-label={`${isEn ? "Delete" : "Xóa"} ${item.name}`}
                          title={isEn ? "Delete allocation" : "Xóa hạng mục"}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Layer 1: Share of total project budget */}
                <div className="project-allocation-bar-group">
                  <div className="project-allocation-bar-label">
                    <span>{isEn ? "Allocated" : "Hạn mức phân bổ"}</span>
                    <span className="tabular-nums font-semibold">
                      {formatVnd(item.allocatedAmount)} ({Math.round(item.allocationPct * 10) / 10}%)
                    </span>
                  </div>
                  <div
                    className="project-milestone-bar is-thin"
                    aria-label={`${item.name} allocation share ${clampedAllocPct}%`}
                  >
                    <span
                      className={tone}
                      style={{ width: `${clampedAllocPct}%` }}
                    />
                  </div>
                </div>

                {/* Layer 2: Actual spent (PAID) + approved vs allocated */}
                <div className="project-allocation-bar-group">
                  <div className="project-allocation-bar-label">
                    <span>
                      {isEn ? "Disbursed vs allocated" : "Thực chi / Hạn mức"}
                    </span>
                    <span
                      className={`tabular-nums font-semibold ${
                        item.isOverBudget
                          ? "text-[#be123c] dark:text-[#fda4af]"
                          : ""
                      }`}
                    >
                      {formatVnd(item.spentAmount)} ·{" "}
                      {Math.round(item.utilizationPct * 10) / 10}%
                    </span>
                  </div>
                  <div
                    className="project-budget-dual-bar"
                    role="progressbar"
                    aria-label={`${item.name} utilization ${item.utilizationPct}%`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(clampedUtilPct)}
                  >
                    <span
                      className={`project-budget-dual-spent ${
                        item.isOverBudget ? "is-danger" : tone
                      }`}
                      style={{ width: `${clampedUtilPct}%` }}
                    />
                    {approvedPct > 0 && (
                      <span
                        className="project-budget-dual-approved"
                        style={{ width: `${approvedPct}%` }}
                        title={`${isEn ? "Approved pending payment" : "Đã duyệt chờ chi"}: ${formatVnd(item.approvedAmount)}`}
                      />
                    )}
                  </div>
                </div>

                <div className="project-allocation-sub">
                  <span>
                    {item.approvedAmount > 0
                      ? `${isEn ? "Approved" : "Chờ chi"}: ${formatCompactVnd(item.approvedAmount, isEn)}`
                      : item.note || (isEn ? "No pending approvals" : "Không có khoản chờ chi")}
                  </span>
                  <span
                    className={
                      item.isOverBudget
                        ? "font-semibold text-[#be123c] dark:text-[#fda4af]"
                        : undefined
                    }
                  >
                    {item.isOverBudget
                      ? `${isEn ? "Over" : "Vượt"}: ${formatCompactVnd(Math.abs(item.remainingAmount), isEn)}`
                      : `${isEn ? "Left" : "Còn lại"}: ${formatCompactVnd(item.remainingAmount, isEn)}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Budget Allocation Dialog */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setIsFormOpen(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isEn
                  ? "Edit Budget Category"
                  : "Chỉnh sửa hạng mục ngân sách"
                : isEn
                  ? "Add Budget Category"
                  : "Thêm hạng mục ngân sách"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? `Project total budget: ${formatVnd(budgetSummary.totalBudget)}`
                : `Tổng ngân sách dự án: ${formatVnd(budgetSummary.totalBudget)}`}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody>
              <fieldset
                disabled={isSaving}
                className="m-0 grid gap-3.5 border-0 p-0"
              >
                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="alloc-code">
                      {isEn ? "Category code" : "Mã hạng mục"}
                    </Label>
                    <Input
                      id="alloc-code"
                      value={categoryCode}
                      onChange={(e) =>
                        setCategoryCode(e.target.value.toUpperCase())
                      }
                      placeholder="STRUCT"
                      maxLength={24}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="grid gap-1.5 sm:col-span-2">
                    <Label htmlFor="alloc-name">
                      {isEn ? "Category name" : "Tên hạng mục"}
                    </Label>
                    <Input
                      id="alloc-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={
                        isEn
                          ? "e.g., Structural Materials (Concrete & Rebar)"
                          : "VD: Vật tư kết cấu (Bê tông & Cốt thép)"
                      }
                      maxLength={140}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="grid gap-1.5 sm:col-span-2">
                    <Label htmlFor="alloc-amount">
                      {isEn ? "Allocated amount (VND)" : "Hạn mức phân bổ (VNĐ)"}
                    </Label>
                    <Input
                      id="alloc-amount"
                      type="number"
                      min={0}
                      step="1000"
                      value={allocatedAmount}
                      onChange={(e) => setAllocatedAmount(e.target.value)}
                      placeholder="0"
                      className="tabular-nums"
                      required
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="alloc-order">
                      {isEn ? "Order" : "Thứ tự"}
                    </Label>
                    <Input
                      id="alloc-order"
                      type="number"
                      min={0}
                      max={999}
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="alloc-note">
                    {isEn ? "Note (optional)" : "Ghi chú (tùy chọn)"}
                  </Label>
                  <Textarea
                    id="alloc-note"
                    rows={2}
                    maxLength={400}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      isEn
                        ? "Cost scope, contract basis, or reserve notes..."
                        : "Phạm vi chi phí, căn cứ hợp đồng hoặc ghi chú dự phòng..."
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
                      ? "Add category"
                      : "Thêm hạng mục"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Allocation Dialog */}
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && !isDeleting && setDeleting(null)}
      >
        <DialogContent className="max-w-[430px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Delete budget category?" : "Xác nhận xóa hạng mục ngân sách"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Categories with recorded expenses may be blocked or require reassigning expenses first."
                : "Hành động này không thể hoàn tác. Các khoản chi gắn với hạng mục này có thể bị ảnh hưởng."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[13.5px] leading-relaxed">
              {isEn ? "Delete " : "Bạn có chắc chắn muốn xóa hạng mục "}
              <strong>
                {deleting?.categoryCode} · {deleting?.name}
              </strong>
              ?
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
                  : "Xóa hạng mục"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
