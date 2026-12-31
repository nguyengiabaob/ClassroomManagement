import { type FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  FileSignature,
  Pencil,
  Plus,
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  formatShortDate,
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "@/features/Project/projectOverviewHelpers";
import {
  canCreateSubcontractAcceptance,
  computeSubcontractAcceptancePreview,
  createSubcontract,
  createSubcontractAcceptance,
  deleteSubcontract,
  getAllowedPaymentStatusTransitions,
  getLaborError,
  getRemainingAcceptancePct,
  getSettlementStatusMeta,
  getSubcontractStatusMeta,
  getSubcontractTypeMeta,
  requiresDirectorApprovalForAmount,
  SUBCONTRACT_TYPES,
  updateSubcontract,
  updateSubcontractAcceptanceStatus,
  validateAndBuildSubcontractAcceptancePayload,
  type SubcontractAcceptanceItem,
  type SubcontractAcceptanceStatus,
  type SubcontractItem,
  type SubcontractType,
} from "./laborApiService";

interface LaborSubcontractsPanelProps {
  projectId: number;
  subcontracts: SubcontractItem[];
  allocations: ProjectBudgetAllocationItem[];
  milestones: ProjectMilestoneItem[];
  approvalRequiredAbove?: number | null;
  canManage: boolean;
  canApproveAboveThreshold?: boolean;
  isEn: boolean;
  onChanged: () => void;
}

export default function LaborSubcontractsPanel({
  projectId,
  subcontracts,
  allocations,
  milestones,
  approvalRequiredAbove = null,
  canManage,
  canApproveAboveThreshold = false,
  isEn,
  onChanged,
}: LaborSubcontractsPanelProps) {
  // Subcontract create/edit modal state
  const [isContractOpen, setIsContractOpen] = useState(false);
  const [editingContract, setEditingContract] =
    useState<SubcontractItem | null>(null);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [subcontractorName, setSubcontractorName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [contractType, setContractType] = useState<SubcontractType>("LUMP_SUM");
  const [unit, setUnit] = useState("Gói");
  const [contractedQty, setContractedQty] = useState("1");
  const [unitRate, setUnitRate] = useState("0");
  const [contractValue, setContractValue] = useState("");
  const [retentionPct, setRetentionPct] = useState("5");
  const [milestoneId, setMilestoneId] = useState<string>("none");
  const [allocationId, setAllocationId] = useState<string>("auto");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState("");
  const [note, setNote] = useState("");
  const [savingContract, setSavingContract] = useState(false);

  // Acceptance create modal state
  const [acceptanceTarget, setAcceptanceTarget] =
    useState<SubcontractItem | null>(null);
  const [accNo, setAccNo] = useState("");
  const [accDate, setAccDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [accPeriodLabel, setAccPeriodLabel] = useState("");
  const [accCompletedQty, setAccCompletedQty] = useState("");
  const [accCompletionPct, setAccCompletionPct] = useState("");
  const [accGrossAmount, setAccGrossAmount] = useState("");
  const [accMilestoneId, setAccMilestoneId] = useState<string>("inherit");
  const [accNote, setAccNote] = useState("");
  const [savingAcceptance, setSavingAcceptance] = useState(false);

  const [busyKey, setBusyKey] = useState<string | null>(null);

  const openCreateContract = () => {
    setEditingContract(null);
    setCode("");
    setTitle("");
    setSubcontractorName("");
    setContactName("");
    setPhone("");
    setContractType("LUMP_SUM");
    setUnit("Gói");
    setContractedQty("1");
    setUnitRate("0");
    setContractValue("");
    setRetentionPct("5");
    setMilestoneId("none");
    setAllocationId("auto");
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate("");
    setNote("");
    setIsContractOpen(true);
  };

  const openEditContract = (sc: SubcontractItem) => {
    setEditingContract(sc);
    setCode(sc.code);
    setTitle(sc.title);
    setSubcontractorName(sc.subcontractorName);
    setContactName(sc.contactName ?? "");
    setPhone(sc.phone ?? "");
    setContractType(sc.contractType);
    setUnit(sc.unit);
    setContractedQty(String(sc.contractedQty));
    setUnitRate(String(Math.round(sc.unitRate)));
    setContractValue(String(Math.round(sc.contractValue)));
    setRetentionPct(String(sc.retentionPct));
    setMilestoneId(sc.milestoneId ? String(sc.milestoneId) : "none");
    setAllocationId(sc.allocationId ? String(sc.allocationId) : "auto");
    setStartDate(sc.startDate ?? "");
    setEndDate(sc.endDate ?? "");
    setNote(sc.note ?? "");
    setIsContractOpen(true);
  };

  const computedUnitContractValue = useMemo(() => {
    if (contractType !== "UNIT_RATE") return Number(contractValue) || 0;
    return Math.round(
      Math.max(0, Number(contractedQty) || 0) * Math.max(0, Number(unitRate) || 0),
    );
  }, [contractType, contractedQty, unitRate, contractValue]);

  const handleSaveContract = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !subcontractorName.trim()) {
      toast.error(
        isEn
          ? "Please enter contract title and subcontractor name."
          : "Vui lòng nhập tên gói khoán và tên tổ đội / nhà thầu phụ.",
      );
      return;
    }

    const finalValue =
      contractType === "UNIT_RATE"
        ? computedUnitContractValue
        : Math.max(0, Number(contractValue) || 0);
    if (finalValue <= 0) {
      toast.error(
        isEn
          ? "Contract value must be greater than 0."
          : "Giá trị hợp đồng khoán phải lớn hơn 0.",
      );
      return;
    }

    setSavingContract(true);
    try {
      const payload = {
        code: code.trim() || undefined,
        scopeTitle: title.trim(),
        subcontractorName: subcontractorName.trim(),
        pricingType: contractType,
        unit: unit.trim() || "Gói",
        contractQty:
          contractType === "UNIT_RATE"
            ? Math.max(0, Number(contractedQty) || 0)
            : null,
        unitPrice:
          contractType === "UNIT_RATE"
            ? Math.max(0, Number(unitRate) || 0)
            : null,
        contractValue: finalValue,
        retentionPct: Math.max(0, Math.min(50, Number(retentionPct) || 0)),
        milestoneId: milestoneId === "none" ? null : Number(milestoneId),
        allocationId: allocationId === "auto" ? null : Number(allocationId),
        note: note.trim() || null,
      };

      if (editingContract) {
        await updateSubcontract(editingContract.id, payload);
        toast.success(
          isEn ? "Updated subcontract" : "Đã cập nhật hợp đồng khoán",
        );
      } else {
        await createSubcontract(projectId, payload);
        toast.success(
          isEn ? "Created subcontract" : "Đã tạo hợp đồng giao khoán",
        );
      }
      setIsContractOpen(false);
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setSavingContract(false);
    }
  };

  const handleDeleteContract = async (sc: SubcontractItem) => {
    setBusyKey(`del-${sc.id}`);
    try {
      await deleteSubcontract(sc.id);
      toast.success(
        isEn ? `Deleted ${sc.code}` : `Đã xóa hợp đồng khoán ${sc.code}`,
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setBusyKey(null);
    }
  };

  const openAcceptanceModal = (sc: SubcontractItem) => {
    setAcceptanceTarget(sc);
    setAccNo(`NT-${String(sc.acceptances.length + 1).padStart(2, "0")}`);
    setAccDate(new Date().toISOString().slice(0, 10));
    setAccPeriodLabel(`Đợt ${sc.acceptances.length + 1}`);
    setAccCompletedQty("");
    setAccCompletionPct("");
    setAccGrossAmount("");
    setAccMilestoneId("inherit");
    setAccNote("");
  };

  const remainingPct = useMemo(
    () =>
      acceptanceTarget
        ? getRemainingAcceptancePct(acceptanceTarget.completionPct)
        : 0,
    [acceptanceTarget],
  );

  const acceptancePreview = useMemo(() => {
    if (!acceptanceTarget) return null;
    const explicitGross =
      acceptanceTarget.contractType === "LUMP_SUM" &&
      accGrossAmount.trim() !== ""
        ? Number(accGrossAmount)
        : undefined;
    return computeSubcontractAcceptancePreview({
      contractType: acceptanceTarget.contractType,
      contractValue: acceptanceTarget.contractValue,
      contractedQty: acceptanceTarget.contractedQty,
      unitRate: acceptanceTarget.unitRate,
      retentionPct: acceptanceTarget.retentionPct,
      completedQty: Number(accCompletedQty) || 0,
      completionPct: Number(accCompletionPct) || 0,
      grossAmount: explicitGross,
    });
  }, [
    acceptanceTarget,
    accCompletedQty,
    accCompletionPct,
    accGrossAmount,
  ]);

  const handleCreateAcceptance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!acceptanceTarget) return;

    const noteParts = [
      accNo.trim() ? `[${accNo.trim()}]` : "",
      accPeriodLabel.trim(),
      accNote.trim(),
    ].filter(Boolean);

    const validated = validateAndBuildSubcontractAcceptancePayload({
      subcontract: acceptanceTarget,
      acceptanceDate: accDate,
      completedQtyRaw: accCompletedQty,
      completionPctRaw: accCompletionPct,
      grossAmountRaw:
        acceptanceTarget.contractType === "LUMP_SUM" ? accGrossAmount : null,
      milestoneId:
        accMilestoneId === "inherit"
          ? acceptanceTarget.milestoneId
          : accMilestoneId === "none"
            ? null
            : Number(accMilestoneId),
      note: noteParts.length > 0 ? noteParts.join(" · ") : null,
    });

    if (!validated.ok) {
      toast.error(isEn ? validated.errorEn : validated.errorVi);
      return;
    }

    setSavingAcceptance(true);
    try {
      await createSubcontractAcceptance(acceptanceTarget.id, validated.payload);
      toast.success(
        isEn
          ? "Recorded subcontract acceptance"
          : "Đã tạo biên bản nghiệm thu đợt mới",
      );
      setAcceptanceTarget(null);
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setSavingAcceptance(false);
    }
  };

  const handleAcceptanceStatus = async (
    acc: SubcontractAcceptanceItem,
    status: Exclude<SubcontractAcceptanceStatus, "DRAFT">,
  ) => {
    if (acc.status === "PAID" && status === "CANCELLED") {
      const confirmed = window.confirm(
        isEn
          ? `Cancel & reverse paid acceptance ${acc.acceptanceNo}? This will reverse the auto-posted Project Expense ledger entry and restore the subcontract remaining value.`
          : `Hủy & hoàn tác biên bản đã thanh toán ${acc.acceptanceNo}? Hệ thống sẽ đảo bút toán chi phí dự án (reversal) và hoàn lại giá trị còn lại cho hợp đồng khoán.`,
      );
      if (!confirmed) return;
    }

    setBusyKey(`acc-${acc.id}`);
    try {
      await updateSubcontractAcceptanceStatus(acc.id, status);
      toast.success(
        status === "APPROVED"
          ? isEn
            ? `Approved acceptance ${acc.acceptanceNo}`
            : `Đã duyệt nghiệm thu ${acc.acceptanceNo}`
          : status === "PAID"
            ? isEn
              ? `Paid ${acc.acceptanceNo} and posted to Project Expenses`
              : `Đã thanh toán ${acc.acceptanceNo} và hạch toán vào Chi phí dự án`
            : acc.status === "PAID"
              ? isEn
                ? `Cancelled & reversed ${acc.acceptanceNo}`
                : `Đã hủy & hoàn tác nghiệm thu ${acc.acceptanceNo}`
              : isEn
                ? `Cancelled ${acc.acceptanceNo}`
                : `Đã hủy nghiệm thu ${acc.acceptanceNo}`,
      );
      onChanged();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            {isEn
              ? "Subcontracts & Crew Work Packages"
              : "Hợp đồng giao khoán tổ đội / Thầu phụ"}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isEn
              ? "Track lump-sum or measured unit-rate packages, retention holdbacks, and progress acceptances."
              : "Quản lý gói khoán trọn gói hoặc theo đơn giá khối lượng, tỷ lệ giữ lại bảo hành và các đợt nghiệm thu thanh toán."}
          </p>
        </div>

        {canManage && (
          <Button
            type="button"
            size="sm"
            onClick={openCreateContract}
            className="h-9 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
          >
            <Plus size={14} aria-hidden="true" />
            <span>{isEn ? "New Subcontract" : "Tạo hợp đồng khoán"}</span>
          </Button>
        )}
      </div>

      {subcontracts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center">
          <FileSignature
            size={24}
            aria-hidden="true"
            className="mx-auto text-muted-foreground"
          />
          <p className="mt-2 text-sm font-semibold text-foreground">
            {isEn
              ? "No subcontracts recorded yet"
              : "Chưa có hợp đồng giao khoán nào"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isEn
              ? "Create a subcontract for masonry, MEP, formwork, or finishing crews to track committed liabilities and acceptances."
              : "Tạo hợp đồng khoán cho các tổ đội xây tô, cốt thép, M&E hoặc hoàn thiện để kiểm soát cam kết chi và nghiệm thu."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {subcontracts.map((sc) => {
            const stMeta = getSubcontractStatusMeta(sc.status, isEn);
            const clampedPct = Math.max(0, Math.min(100, Math.round(sc.completionPct)));
            return (
              <article
                key={sc.id}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-muted/20 px-4 py-3.5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-bold text-foreground tabular-nums">
                        {sc.code}
                      </span>
                      <h4 className="text-sm font-semibold text-foreground">
                        {sc.title}
                      </h4>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                          stMeta.tone === "completed"
                            ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                            : stMeta.tone === "cancelled"
                              ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                              : "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                        }`}
                      >
                        {stMeta.label}
                      </span>
                      <span className="rounded-md border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[10.5px] font-medium text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                        {getSubcontractTypeMeta(sc.contractType, isEn).label}
                      </span>
                      {sc.milestoneCode && (
                        <span className="rounded-md border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]">
                          {sc.milestoneCode}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <strong className="text-foreground">
                        {sc.subcontractorName}
                      </strong>
                      {sc.contactName && <span>· {sc.contactName}</span>}
                      {sc.phone && <span className="tabular-nums">· {sc.phone}</span>}
                      <span className="tabular-nums">
                        · {isEn ? "Retention" : "Giữ lại BH"} {sc.retentionPct}%
                      </span>
                      {sc.contractType === "UNIT_RATE" && (
                        <span className="tabular-nums">
                          · {sc.totalAcceptedQty}/{sc.contractedQty} {sc.unit} (
                          {formatVnd(sc.unitRate)}/{sc.unit})
                        </span>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(() => {
                        const canAccept = canCreateSubcontractAcceptance(sc);
                        return (
                          <Button
                            type="button"
                            size="sm"
                            disabled={!canAccept}
                            title={
                              canAccept
                                ? undefined
                                : sc.status !== "ACTIVE"
                                  ? isEn
                                    ? "Subcontract is no longer active."
                                    : "Hợp đồng khoán không còn hoạt động."
                                  : isEn
                                    ? "100% of contract value has been accepted."
                                    : "Đã nghiệm thu hết 100% giá trị hợp đồng."
                            }
                            onClick={() => openAcceptanceModal(sc)}
                            className="h-8 gap-1.5 bg-[var(--action)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)] disabled:opacity-45"
                          >
                            <Plus size={13} aria-hidden="true" />
                            <span>
                              {isEn ? "New Acceptance" : "Nghiệm thu đợt mới"}
                            </span>
                          </Button>
                        );
                      })()}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => openEditContract(sc)}
                        title={isEn ? "Edit contract" : "Sửa hợp đồng"}
                        className="size-8 p-0 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil size={13.5} aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyKey === `del-${sc.id}`}
                        onClick={() => handleDeleteContract(sc)}
                        title={isEn ? "Delete contract" : "Xóa hợp đồng"}
                        className="size-8 p-0 text-[#be123c] hover:bg-[#fff1f2] dark:text-[#fda4af]"
                      >
                        <Trash2 size={13.5} aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Financial progress & 4 metrics */}
                <div className="space-y-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-muted-foreground">
                        {isEn
                          ? "Accepted Progress"
                          : "Tiến độ nghiệm thu khối lượng"}
                      </span>
                      <span className="font-bold text-foreground tabular-nums">
                        {sc.completionPct}%
                      </span>
                    </div>
                    <Progress value={clampedPct} className="h-2" />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {isEn ? "Contract Value" : "Giá trị HĐ"}
                      </span>
                      <strong className="mt-0.5 block text-xs font-bold text-foreground tabular-nums">
                        {formatVnd(sc.contractValue)}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {isEn ? "Accepted (Gross)" : "Đã nghiệm thu (Gross)"}
                      </span>
                      <strong className="mt-0.5 block text-xs font-bold text-foreground tabular-nums">
                        {formatVnd(sc.totalAcceptedGross)}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {isEn ? "Retention Held" : "Giữ lại bảo hành"}
                      </span>
                      <strong className="mt-0.5 block text-xs font-bold text-[#b45309] tabular-nums dark:text-[#fcd34d]">
                        {formatVnd(sc.totalRetention)}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-[#a7f3d0] bg-[#ecfdf5]/60 px-3 py-2 dark:border-[#14533c] dark:bg-[#11261e]/40">
                      <span className="block text-[11px] text-[#047857] dark:text-[#6ee7b7]">
                        {isEn ? "Net Paid" : "Đã thanh toán (Net)"}
                      </span>
                      <strong className="mt-0.5 block text-xs font-bold text-[#047857] tabular-nums dark:text-[#6ee7b7]">
                        {formatVnd(sc.totalNetPaid)}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                      <span className="block text-[11px] text-muted-foreground">
                        {isEn ? "Remaining Value" : "Giá trị còn lại"}
                      </span>
                      <strong className="mt-0.5 block text-xs font-bold text-foreground tabular-nums">
                        {formatVnd(sc.remainingContractValue)}
                      </strong>
                    </div>
                  </div>

                  {/* Nested Acceptances List */}
                  <div className="pt-1">
                    <h5 className="mb-2 text-[11.5px] font-semibold text-muted-foreground">
                      {isEn
                        ? `Progress Acceptances (${sc.acceptances.length})`
                        : `Lịch sử các đợt nghiệm thu (${sc.acceptances.length})`}
                    </h5>
                    {sc.acceptances.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
                        {isEn
                          ? "No acceptances recorded for this subcontract yet."
                          : "Chưa có đợt nghiệm thu nào cho hợp đồng khoán này."}
                      </p>
                    ) : (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {sc.acceptances.map((acc) => {
                          const accMeta = getSettlementStatusMeta(
                            acc.status,
                            isEn,
                          );
                          const accBusy = busyKey === `acc-${acc.id}`;
                          const accTransitions =
                            getAllowedPaymentStatusTransitions(acc.status);
                          const needsDirectorApproval =
                            Boolean(acc.needsDirectorApproval) ||
                            acc.requiresDirectorApproval ||
                            requiresDirectorApprovalForAmount({
                              grossAmount: acc.grossAmount,
                              netPayableAmount: acc.netPayableAmount,
                              approvalRequiredAbove,
                            });
                          const approveBlockedByDirector =
                            needsDirectorApproval && !canApproveAboveThreshold;
                          return (
                            <div
                              key={acc.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-foreground tabular-nums">
                                    {acc.acceptanceNo}
                                  </span>
                                  {acc.periodLabel && (
                                    <span className="text-muted-foreground">
                                      · {acc.periodLabel}
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                                      accMeta.tone === "paid"
                                        ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                                        : accMeta.tone === "approved"
                                          ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                                          : accMeta.tone === "cancelled"
                                            ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                            : "border-border bg-muted/60 text-muted-foreground"
                                    }`}
                                  >
                                    {accMeta.label}
                                  </span>
                                  {needsDirectorApproval &&
                                    acc.status !== "PAID" &&
                                    acc.status !== "CANCELLED" && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                                        <AlertTriangle
                                          size={10}
                                          aria-hidden="true"
                                        />
                                        <span>
                                          {isEn
                                            ? "Director (ADMIN) Approval"
                                            : "Cần Giám đốc (ADMIN) duyệt"}
                                        </span>
                                      </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground tabular-nums">
                                  <span>{formatShortDate(acc.acceptanceDate)}</span>
                                  <span>
                                    Gross: {formatVnd(acc.grossAmount)}
                                  </span>
                                  <span>
                                    {isEn ? "Retention:" : "Giữ BH:"}{" "}
                                    {formatVnd(acc.retentionAmount)}
                                  </span>
                                  <strong className="text-foreground">
                                    Net: {formatVnd(acc.netPayableAmount)}
                                  </strong>
                                </div>
                              </div>

                              {canManage && accTransitions.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {accTransitions.includes("APPROVED") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={
                                        accBusy || approveBlockedByDirector
                                      }
                                      onClick={() =>
                                        handleAcceptanceStatus(acc, "APPROVED")
                                      }
                                      title={
                                        approveBlockedByDirector
                                          ? isEn
                                            ? "Director (ADMIN) approval required"
                                            : "Cần Giám đốc (ADMIN) duyệt"
                                          : undefined
                                      }
                                      className="h-7 gap-1 border-[#bfdbfe] bg-[#eff6ff] px-2 text-[11px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe] disabled:opacity-45 dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                                    >
                                      <Check size={12} aria-hidden="true" />
                                      <span>{isEn ? "Approve" : "Duyệt"}</span>
                                    </Button>
                                  )}
                                  {accTransitions.includes("PAID") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={
                                        accBusy || approveBlockedByDirector
                                      }
                                      title={
                                        approveBlockedByDirector
                                          ? isEn
                                            ? "Director (ADMIN) approval required"
                                            : "Cần Giám đốc (ADMIN) duyệt"
                                          : undefined
                                      }
                                      onClick={() =>
                                        handleAcceptanceStatus(acc, "PAID")
                                      }
                                      className="h-7 gap-1 border-[#a7f3d0] bg-[#ecfdf5] px-2 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-45 dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                                    >
                                      <CheckCircle2
                                        size={12}
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isEn ? "Pay" : "Thanh toán"}
                                      </span>
                                    </Button>
                                  )}
                                  {accTransitions.includes("CANCELLED") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={accBusy}
                                      onClick={() =>
                                        handleAcceptanceStatus(acc, "CANCELLED")
                                      }
                                      className="h-7 gap-1 border-[#fecdd3] bg-[#fff1f2] px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                                    >
                                      <Ban size={12} aria-hidden="true" />
                                      <span>
                                        {acc.status === "PAID"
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
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Subcontract Modal */}
      <Dialog open={isContractOpen} onOpenChange={setIsContractOpen}>
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>
              {editingContract
                ? isEn
                  ? `Edit Subcontract ${editingContract.code}`
                  : `Chỉnh sửa hợp đồng khoán ${editingContract.code}`
                : isEn
                  ? "Create Subcontract"
                  : "Tạo hợp đồng giao khoán"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Configure lump-sum or measured unit-rate subcontract with retention percentage."
                : "Khai báo hợp đồng khoán trọn gói hoặc đơn giá khối lượng cùng tỷ lệ giữ lại bảo hành."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveContract}>
            <DialogBody className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">
                    {isEn ? "Package title *" : "Tên gói giao khoán *"}
                  </Label>
                  <Input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Khoán nhân công xây tô tường tầng 1-5"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Subcontractor / Crew *" : "Tên tổ đội / Thầu phụ *"}
                  </Label>
                  <Input
                    required
                    value={subcontractorName}
                    onChange={(e) => setSubcontractorName(e.target.value)}
                    placeholder="Tổ đội Xây dựng Minh Phát"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Contract code" : "Mã hợp đồng (tự sinh nếu trống)"}
                  </Label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="HDK-001"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Contact person" : "Người đại diện / Tổ trưởng"}
                  </Label>
                  <Input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Anh Hùng"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Phone" : "Số điện thoại"}
                  </Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912 345 678"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Contract type" : "Hình thức khoán"}
                  </Label>
                  <Select
                    value={contractType}
                    onValueChange={(v) => setContractType(v as SubcontractType)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {getSubcontractTypeMeta(contractType, isEn).label}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {SUBCONTRACT_TYPES.map((ct) => (
                        <SelectItem key={ct} value={ct}>
                          {getSubcontractTypeMeta(ct, isEn).label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Retention %" : "Giữ lại bảo hành (%)"}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={retentionPct}
                    onChange={(e) => setRetentionPct(e.target.value)}
                  />
                </div>

                {contractType === "UNIT_RATE" ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs">{isEn ? "Unit" : "ĐVT"}</Label>
                        <Input
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder="m²"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {isEn ? "Qty *" : "Khối lượng *"}
                        </Label>
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          required
                          value={contractedQty}
                          onChange={(e) => setContractedQty(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {isEn ? "Unit rate (VNĐ) *" : "Đơn giá khoán (VNĐ) *"}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step={10000}
                        required
                        value={unitRate}
                        onChange={(e) => setUnitRate(e.target.value)}
                      />
                    </div>
                    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs sm:col-span-2">
                      <span className="text-muted-foreground">
                        {isEn ? "Computed contract value: " : "Tổng giá trị HĐ tạm tính: "}
                      </span>
                      <strong className="text-foreground tabular-nums">
                        {formatVnd(computedUnitContractValue)}
                      </strong>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs">
                      {isEn
                        ? "Lump-sum contract value (VNĐ) *"
                        : "Giá trị khoán trọn gói (VNĐ) *"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step={1000000}
                      required
                      value={contractValue}
                      onChange={(e) => setContractValue(e.target.value)}
                      placeholder="350000000"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Milestone" : "Mốc thi công"}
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
                            ? "Auto (Subcontract / Labor)"
                            : "Tự động (Thầu phụ / Nhân công)"
                          : allocations.find(
                              (a) => String(a.id) === allocationId,
                            )?.name ?? `#${allocationId}`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">
                        {isEn
                          ? "Auto (Subcontract / Labor)"
                          : "Tự động (Thầu phụ / Nhân công)"}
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
                    {isEn ? "Start date" : "Ngày bắt đầu"}
                  </Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "End date" : "Ngày kết thúc"}
                  </Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{isEn ? "Note" : "Ghi chú"}</Label>
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsContractOpen(false)}
                disabled={savingContract}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={savingContract}
                className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
              >
                {savingContract
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : editingContract
                    ? isEn
                      ? "Save changes"
                      : "Lưu thay đổi"
                    : isEn
                      ? "Create contract"
                      : "Tạo hợp đồng khoán"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Acceptance Modal */}
      <Dialog
        open={Boolean(acceptanceTarget)}
        onOpenChange={(open) => {
          if (!open) setAcceptanceTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {isEn
                ? `New Acceptance · ${acceptanceTarget?.code ?? ""}`
                : `Nghiệm thu đợt mới · ${acceptanceTarget?.code ?? ""}`}
            </DialogTitle>
            <DialogDescription>
              {acceptanceTarget?.title} ({acceptanceTarget?.subcontractorName})
            </DialogDescription>
          </DialogHeader>

          {acceptanceTarget && (
            <form onSubmit={handleCreateAcceptance}>
              <DialogBody className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {isEn ? "Acceptance No." : "Số biên bản"}
                    </Label>
                    <Input
                      value={accNo}
                      onChange={(e) => setAccNo(e.target.value)}
                      placeholder="NT-01"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {isEn ? "Acceptance date *" : "Ngày nghiệm thu *"}
                    </Label>
                    <Input
                      type="date"
                      required
                      value={accDate}
                      onChange={(e) => setAccDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs">
                      {isEn ? "Period / Stage label" : "Tên đợt nghiệm thu"}
                    </Label>
                    <Input
                      value={accPeriodLabel}
                      onChange={(e) => setAccPeriodLabel(e.target.value)}
                      placeholder="Đợt 1 · Hoàn thành sàn tầng 3"
                    />
                  </div>

                  {acceptanceTarget.contractType === "UNIT_RATE" ? (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs">
                        {isEn
                          ? `Completed qty (${acceptanceTarget.unit}) *`
                          : `Khối lượng nghiệm thu đợt này (${acceptanceTarget.unit}) *`}
                      </Label>
                      <Input
                        type="number"
                        min={0.01}
                        step="any"
                        required
                        value={accCompletedQty}
                        onChange={(e) => {
                          setAccCompletedQty(e.target.value);
                          setAccGrossAmount("");
                        }}
                        placeholder={
                          isEn
                            ? `Unit rate: ${formatVnd(acceptanceTarget.unitRate)}/${acceptanceTarget.unit}`
                            : `Đơn giá: ${formatVnd(acceptanceTarget.unitRate)}/${acceptanceTarget.unit}`
                        }
                      />
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {isEn ? "Accepted so far:" : "Đã nghiệm thu:"}{" "}
                        {acceptanceTarget.totalAcceptedQty}/
                        {acceptanceTarget.contractedQty} {acceptanceTarget.unit} ·{" "}
                        {isEn ? "Unit rate:" : "Đơn giá:"}{" "}
                        {formatVnd(acceptanceTarget.unitRate)}/
                        {acceptanceTarget.unit}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {isEn
                            ? `Completion % (max ${remainingPct}%)`
                            : `% khối lượng đợt này (tối đa ${remainingPct}%)`}
                        </Label>
                        <Input
                          type="number"
                          min={0}
                          max={remainingPct}
                          step={0.5}
                          value={accCompletionPct}
                          onChange={(e) => {
                            const rawVal = e.target.value;
                            if (rawVal === "") {
                              setAccCompletionPct("");
                            } else {
                              const parsed = Number(rawVal);
                              const clamped = Number.isFinite(parsed)
                                ? Math.min(remainingPct, Math.max(0, parsed))
                                : 0;
                              setAccCompletionPct(String(clamped));
                            }
                            setAccGrossAmount("");
                          }}
                        />
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {isEn ? "Remaining:" : "Còn lại:"} {remainingPct}% (
                          {formatVnd(acceptanceTarget.remainingContractValue)})
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {isEn
                            ? "Or direct gross amount (VNĐ)"
                            : "Hoặc nhập trực tiếp giá trị Gross (VNĐ)"}
                        </Label>
                        <Input
                          type="number"
                          min={0}
                          max={acceptanceTarget.remainingContractValue}
                          step={100000}
                          value={accGrossAmount}
                          onChange={(e) => setAccGrossAmount(e.target.value)}
                          placeholder={String(acceptancePreview?.grossAmount ?? 0)}
                        />
                      </div>
                    </>
                  )}
                </div>

                {acceptancePreview && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs tabular-nums">
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          {isEn ? "Gross Amount" : "Giá trị nghiệm thu"}
                        </span>
                        <strong className="text-foreground">
                          {formatVnd(acceptancePreview.grossAmount)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          {isEn
                            ? `Retention (${acceptanceTarget.retentionPct}%)`
                            : `Giữ BH (${acceptanceTarget.retentionPct}%)`}
                        </span>
                        <strong className="text-[#b45309] dark:text-[#fcd34d]">
                          -{formatVnd(acceptancePreview.retentionAmount)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          {isEn ? "Net Payable" : "Thực chi đợt này"}
                        </span>
                        <strong className="text-[#047857] dark:text-[#6ee7b7]">
                          {formatVnd(acceptancePreview.netPayableAmount)}
                        </strong>
                      </div>
                    </div>
                    {requiresDirectorApprovalForAmount({
                      grossAmount: acceptancePreview.grossAmount,
                      netPayableAmount: acceptancePreview.netPayableAmount,
                      approvalRequiredAbove,
                    }) && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[11.5px] font-medium text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                        <AlertTriangle
                          size={13}
                          className="shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {isEn
                            ? "Gross amount exceeds project approval threshold — requires ADMIN approval."
                            : "Giá trị nghiệm thu (Gross) vượt ngưỡng duyệt — cần ADMIN duyệt."}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Milestone" : "Mốc thi công"}
                  </Label>
                  <Select
                    value={accMilestoneId}
                    onValueChange={(v) => v && setAccMilestoneId(v)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {accMilestoneId === "inherit"
                          ? isEn
                            ? "Inherit from contract"
                            : "Theo hợp đồng khoán"
                          : accMilestoneId === "none"
                            ? isEn
                              ? "None"
                              : "Không gắn mốc"
                            : milestones.find(
                                (m) => String(m.id) === accMilestoneId,
                              )?.code ?? `#${accMilestoneId}`}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inherit">
                        {isEn ? "Inherit from contract" : "Theo hợp đồng khoán"}
                      </SelectItem>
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

                <div className="space-y-1.5">
                  <Label className="text-xs">{isEn ? "Note" : "Ghi chú"}</Label>
                  <Textarea
                    rows={2}
                    value={accNote}
                    onChange={(e) => setAccNote(e.target.value)}
                  />
                </div>
              </DialogBody>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAcceptanceTarget(null)}
                  disabled={savingAcceptance}
                >
                  {isEn ? "Cancel" : "Hủy"}
                </Button>
                <Button
                  type="submit"
                  disabled={savingAcceptance}
                  className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
                >
                  {savingAcceptance
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? "Create acceptance"
                      : "Tạo đợt nghiệm thu"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
