import { type FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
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
import { Textarea } from "@/components/ui/textarea";
import {
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "../Project/projectOverviewHelpers";
import {
  computeTransactionPreview,
  createProjectMaterialTransaction,
  formatMaterialQty,
  getMaterialsError,
  getMaterialTxTypeMeta,
  MATERIAL_TX_TYPES,
  type MaterialCatalogItem,
  type MaterialCostPolicy,
  type MaterialTxType,
  type ProjectMaterialRow,
  type SupplierItem,
} from "./materialsApiService";

interface MaterialTransactionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectName: string;
  materialCostPolicy: MaterialCostPolicy;
  initialType?: MaterialTxType;
  initialMaterialId?: number | null;
  projectRows: ProjectMaterialRow[];
  catalog: MaterialCatalogItem[];
  suppliers: SupplierItem[];
  milestones: ProjectMilestoneItem[];
  allocations: ProjectBudgetAllocationItem[];
  canManage: boolean;
  canApproveAboveThreshold?: boolean;
  approvalRequiredAbove?: number | null;
  isEn: boolean;
  onCompleted: () => void;
}

interface DraftLine {
  key: string;
  materialId: string;
  quantity: string;
  unitCost: string;
  note: string;
}

const TX_TYPE_ICONS: Record<MaterialTxType, typeof ArrowDownLeft> = {
  PURCHASE_IMPORT: ArrowDownLeft,
  SITE_ISSUE: ArrowUpRight,
  SITE_RETURN: RotateCcw,
  ADJUSTMENT: SlidersHorizontal,
};

let lineCounter = 0;
function nextLineKey(): string {
  lineCounter += 1;
  return `tx-line-${Date.now()}-${lineCounter}`;
}

export default function MaterialTransactionModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  materialCostPolicy,
  initialType = "PURCHASE_IMPORT",
  initialMaterialId = null,
  projectRows,
  catalog,
  suppliers,
  milestones,
  allocations,
  canManage,
  canApproveAboveThreshold = false,
  approvalRequiredAbove = null,
  isEn,
  onCompleted,
}: MaterialTransactionModalProps) {
  const rowByMaterialId = useMemo(() => {
    const map = new Map<number, ProjectMaterialRow>();
    for (const row of projectRows) {
      map.set(row.materialId, row);
    }
    return map;
  }, [projectRows]);

  const catalogById = useMemo(() => {
    const map = new Map<number, MaterialCatalogItem>();
    for (const item of catalog) {
      map.set(item.id, item);
    }
    return map;
  }, [catalog]);

  const resolveSuggestedUnitCost = (
    type: MaterialTxType,
    materialId: number,
  ): number => {
    const row = rowByMaterialId.get(materialId);
    const cat = catalogById.get(materialId);
    if (type === "SITE_ISSUE" || type === "SITE_RETURN") {
      return row?.avgUnitCost || row?.plannedUnitPrice || cat?.referencePrice || 0;
    }
    if (type === "PURCHASE_IMPORT") {
      return cat?.referencePrice || row?.plannedUnitPrice || row?.avgUnitCost || 0;
    }
    return row?.avgUnitCost || cat?.referencePrice || row?.plannedUnitPrice || 0;
  };

  const materialOptions = useMemo(() => {
    const map = new Map<
      number,
      { id: number; code: string; name: string; unit: string; defaultPrice: number }
    >();
    for (const row of projectRows) {
      map.set(row.materialId, {
        id: row.materialId,
        code: row.code,
        name: row.name,
        unit: row.unit,
        defaultPrice: row.avgUnitCost || row.plannedUnitPrice || 0,
      });
    }
    for (const item of catalog) {
      if (!item.isActive && !map.has(item.id)) continue;
      if (!map.has(item.id)) {
        map.set(item.id, {
          id: item.id,
          code: item.code,
          name: item.name,
          unit: item.unit,
          defaultPrice: item.referencePrice,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [projectRows, catalog]);

  const [txType, setTxType] = useState<MaterialTxType>(initialType);
  const [transactionDate, setTransactionDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [supplierId, setSupplierId] = useState<string>("NONE");
  const [milestoneId, setMilestoneId] = useState<string>(() => {
    if (initialMaterialId) {
      const row = rowByMaterialId.get(initialMaterialId);
      if (row?.milestoneId) return String(row.milestoneId);
    }
    return "NONE";
  });
  const [allocationId, setAllocationId] = useState<string>(() => {
    if (initialMaterialId) {
      const row = rowByMaterialId.get(initialMaterialId);
      if (row?.allocationId) return String(row.allocationId);
    }
    return allocations[0] ? String(allocations[0].id) : "NONE";
  });
  const [vatPct, setVatPct] = useState("8");
  const [freightCost, setFreightCost] = useState("0");
  const [note, setNote] = useState("");
  const [postImmediately, setPostImmediately] = useState(canManage);
  const [submitting, setSubmitting] = useState(false);

  const [lines, setLines] = useState<DraftLine[]>(() => {
    const firstId = initialMaterialId
      ? String(initialMaterialId)
      : materialOptions[0]
        ? String(materialOptions[0].id)
        : "";
    const defaultCost = firstId
      ? resolveSuggestedUnitCost(initialType, Number(firstId))
      : 0;
    return [
      {
        key: nextLineKey(),
        materialId: firstId,
        quantity: "1",
        unitCost: defaultCost > 0 ? String(Math.round(defaultCost)) : "",
        note: "",
      },
    ];
  });

  const isPurchase = txType === "PURCHASE_IMPORT";
  const isIssue = txType === "SITE_ISSUE";
  const isAdjustment = txType === "ADJUSTMENT";

  const preview = useMemo(() => {
    return computeTransactionPreview({
      items: lines.map((line) => ({
        quantity: Number(line.quantity) || 0,
        unitCost: Number(line.unitCost) || 0,
      })),
      vatPct: isPurchase ? Number(vatPct) || 0 : 0,
      freightCost: isPurchase ? Number(freightCost) || 0 : 0,
    });
  }, [lines, vatPct, freightCost, isPurchase]);

  const exceedsDirectorThreshold =
    approvalRequiredAbove != null &&
    approvalRequiredAbove > 0 &&
    preview.netAmount > approvalRequiredAbove;
  const postBlockedByDirector =
    exceedsDirectorThreshold && !canApproveAboveThreshold;
  const effectivePostImmediately =
    canManage && postImmediately && !postBlockedByDirector;

  const handleChangeTxType = (nextType: MaterialTxType) => {
    if (nextType === txType) return;
    setTxType(nextType);
    setLines((prev) =>
      prev.map((line) => {
        const matId = Number(line.materialId);
        if (!Number.isInteger(matId) || matId <= 0) return line;
        const suggested = resolveSuggestedUnitCost(nextType, matId);
        return {
          ...line,
          unitCost: suggested > 0 ? String(Math.round(suggested)) : "",
        };
      }),
    );
  };

  const handleSelectMaterial = (lineIdx: number, nextMatId: string) => {
    const suggestedCost = resolveSuggestedUnitCost(txType, Number(nextMatId));
    setLines((prev) =>
      prev.map((line, idx) =>
        idx === lineIdx
          ? {
              ...line,
              materialId: nextMatId,
              unitCost:
                suggestedCost > 0 ? String(Math.round(suggestedCost)) : "",
            }
          : line,
      ),
    );
  };

  const handleAddLine = () => {
    const unused = materialOptions.find(
      (opt) => !lines.some((l) => l.materialId === String(opt.id)),
    );
    const picked = unused ?? materialOptions[0];
    const suggestedCost = picked
      ? resolveSuggestedUnitCost(txType, picked.id)
      : 0;
    setLines((prev) => [
      ...prev,
      {
        key: nextLineKey(),
        materialId: picked ? String(picked.id) : "",
        quantity: "1",
        unitCost: suggestedCost > 0 ? String(Math.round(suggestedCost)) : "",
        note: "",
      },
    ]);
  };

  const handleRemoveLine = (idx: number) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const overStockLines = useMemo(() => {
    if (!isIssue) return new Set<number>();
    const set = new Set<number>();
    lines.forEach((line, idx) => {
      const matId = Number(line.materialId);
      const qty = Number(line.quantity) || 0;
      const row = rowByMaterialId.get(matId);
      const onHand = row?.qtyOnHand ?? 0;
      if (matId > 0 && qty > onHand) {
        set.add(idx);
      }
    });
    return set;
  }, [isIssue, lines, rowByMaterialId]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const validItems: Array<{
      materialId: number;
      quantity: number;
      unitCost?: number;
      note?: string | null;
    }> = [];

    for (const line of lines) {
      const matId = Number(line.materialId);
      const qty = Number(line.quantity);
      if (!Number.isInteger(matId) || matId <= 0) {
        toast.error(
          isEn
            ? "Please select a material on every row."
            : "Vui lòng chọn vật tư cho tất cả các dòng.",
        );
        return;
      }
      if (!Number.isFinite(qty) || (isAdjustment ? qty === 0 : qty <= 0)) {
        toast.error(
          isEn
            ? isAdjustment
              ? "Adjustment quantity must be non-zero."
              : "Quantity must be greater than 0."
            : isAdjustment
              ? "Số lượng điều chỉnh phải khác 0."
              : "Số lượng vật tư phải lớn hơn 0.",
        );
        return;
      }
      const rawCost = line.unitCost.trim();
      const parsedCost = rawCost !== "" ? Number(rawCost) : undefined;
      if (
        isPurchase &&
        (parsedCost === undefined || !Number.isFinite(parsedCost) || parsedCost < 0)
      ) {
        toast.error(
          isEn
            ? "Purchase import requires a valid unit price."
            : "Phiếu nhập mua cần nhập đơn giá hợp lệ.",
        );
        return;
      }

      validItems.push({
        materialId: matId,
        quantity: qty,
        ...(parsedCost !== undefined && Number.isFinite(parsedCost) && parsedCost >= 0
          ? { unitCost: parsedCost }
          : {}),
        note: line.note.trim() || null,
      });
    }

    if (validItems.length === 0) {
      toast.error(isEn ? "Add at least one line item." : "Cần ít nhất một dòng vật tư.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createProjectMaterialTransaction(projectId, {
        type: txType,
        transactionDate,
        supplierId: isPurchase && supplierId !== "NONE" ? Number(supplierId) : null,
        milestoneId: milestoneId !== "NONE" ? Number(milestoneId) : null,
        allocationId: allocationId !== "NONE" ? Number(allocationId) : null,
        vatPct: isPurchase ? Number(vatPct) || 0 : 0,
        freightCost: isPurchase ? Number(freightCost) || 0 : 0,
        note: note.trim() || null,
        postImmediately: effectivePostImmediately,
        items: validItems,
      });
      toast.success(
        created.status === "POSTED"
          ? isEn
            ? `Posted transaction ${created.code} and synced inventory/expenses.`
            : `Đã ghi sổ phiếu ${created.code} và đồng bộ tồn kho / chi phí.`
          : isEn
            ? `Saved draft transaction ${created.code}.`
            : `Đã lưu phiếu nháp ${created.code}.`,
      );
      onCompleted();
      onOpenChange(false);
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setSubmitting(false);
    }
  };

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.isActive),
    [suppliers],
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-w-[780px] sm:max-w-[780px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#fcfbf8] px-5 py-4 pr-12">
          <DialogTitle className="text-[15.5px] font-semibold text-[#1e1c22]">
            {isEn
              ? `Create Material Voucher · ${projectName}`
              : `Lập phiếu Vật tư · ${projectName}`}
          </DialogTitle>
          <DialogDescription className="mt-0.5 text-[12px] text-[#5b5863]">
            {materialCostPolicy === "ON_PURCHASE_DIRECT"
              ? isEn
                ? "Policy: Direct cost on purchase (posting Purchase Import records Project Expense automatically)."
                : "Chính sách: Giao thẳng công trường (ghi sổ Nhập mua sẽ tự động hạch toán chi phí dự án)."
              : isEn
                ? "Policy: Site inventory (Moving Weighted Average — posting Site Issue records Project Expense automatically)."
                : "Chính sách: Quản lý tồn kho (giá BQGQ — ghi sổ Xuất thi công sẽ tự động hạch toán chi phí dự án)."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogBody className="space-y-4 px-5 py-4 max-h-[72vh] overflow-y-auto">
            {/* Transaction Type Selector */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {MATERIAL_TX_TYPES.map((type) => {
                const Icon = TX_TYPE_ICONS[type];
                const meta = getMaterialTxTypeMeta(type, isEn);
                const active = txType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleChangeTxType(type)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12px] font-semibold transition-colors ${
                      active
                        ? "border-[#b88d3e] bg-[#fdf8ec] text-[#855f1b]"
                        : "border-[#e6e4de] bg-white text-[#475569] hover:bg-[#faf8f4]"
                    }`}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Metadata row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="mtx-date" className="text-[12px] font-semibold">
                  {isEn ? "Date" : "Ngày lập phiếu"}
                </Label>
                <Input
                  id="mtx-date"
                  type="date"
                  required
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="h-9 bg-white text-[12.5px] tabular-nums"
                />
              </div>

              {isPurchase && (
                <div className="space-y-1">
                  <Label htmlFor="mtx-supplier" className="text-[12px] font-semibold">
                    {isEn ? "Supplier" : "Nhà cung cấp"}
                  </Label>
                  <Select
                    value={supplierId}
                    onValueChange={(val) => val && setSupplierId(val)}
                  >
                    <SelectTrigger id="mtx-supplier" className="h-9 w-full bg-white text-[12.5px]">
                      <SelectValue>
                        {supplierId !== "NONE"
                          ? activeSuppliers.find((s) => String(s.id) === supplierId)
                              ?.name ?? supplierId
                          : isEn
                            ? "Select supplier"
                            : "Chọn nhà cung cấp"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">
                        {isEn ? "None" : "Không chọn"}
                      </SelectItem>
                      {activeSuppliers.map((sup) => (
                        <SelectItem key={sup.id} value={String(sup.id)}>
                          {sup.code} · {sup.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="mtx-alloc" className="text-[12px] font-semibold">
                  {isEn ? "Budget Category" : "Hạng mục ngân sách"}
                </Label>
                <Select
                  value={allocationId}
                  onValueChange={(val) => val && setAllocationId(val)}
                >
                  <SelectTrigger id="mtx-alloc" className="h-9 w-full bg-white text-[12.5px]">
                    <SelectValue>
                      {allocationId !== "NONE"
                        ? allocations.find((a) => String(a.id) === allocationId)
                            ?.name ?? allocationId
                        : isEn
                          ? "Auto / None"
                          : "Mặc định / Không chọn"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      {isEn ? "Auto / None" : "Mặc định / Không chọn"}
                    </SelectItem>
                    {allocations.map((alloc) => (
                      <SelectItem key={alloc.id} value={String(alloc.id)}>
                        {alloc.categoryCode} · {alloc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="mtx-ms" className="text-[12px] font-semibold">
                  {isEn ? "Milestone" : "Mốc thi công"}
                </Label>
                <Select
                  value={milestoneId}
                  onValueChange={(val) => val && setMilestoneId(val)}
                >
                  <SelectTrigger id="mtx-ms" className="h-9 w-full bg-white text-[12.5px]">
                    <SelectValue>
                      {milestoneId !== "NONE"
                        ? (() => {
                            const ms = milestones.find(
                              (m) => String(m.id) === milestoneId,
                            );
                            return ms ? `${ms.code} · ${ms.title}` : milestoneId;
                          })()
                        : isEn
                          ? "Optional"
                          : "Không gắn mốc"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      {isEn ? "None" : "Không gắn mốc"}
                    </SelectItem>
                    {milestones.map((ms) => (
                      <SelectItem key={ms.id} value={String(ms.id)}>
                        {ms.code} · {ms.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[12.5px] font-semibold text-[#1e1c22]">
                  {isEn ? "Material Lines" : "Chi tiết vật tư trong phiếu"}
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddLine}
                  disabled={materialOptions.length === 0}
                  className="h-7.5 gap-1 text-[11.5px]"
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>{isEn ? "Add Line" : "Thêm dòng"}</span>
                </Button>
              </div>

              {materialOptions.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#d4d1c9] bg-[#fcfbf8] p-4 text-center text-[12px] text-[#64748b]">
                  {isEn
                    ? "No materials in catalog yet. Add a material in the Catalog tab first."
                    : "Chưa có vật tư nào trong danh mục chuẩn. Hãy thêm vật tư trước khi lập phiếu."}
                </div>
              ) : (
                <div className="space-y-2">
                  {lines.map((line, idx) => {
                    const matIdNum = Number(line.materialId);
                    const row = rowByMaterialId.get(matIdNum);
                    const opt = materialOptions.find((m) => m.id === matIdNum);
                    const linePreview = preview.lines[idx];
                    const isOverStock = overStockLines.has(idx);

                    return (
                      <div
                        key={line.key}
                        className={`rounded-lg border p-3 space-y-2 ${
                          isOverStock
                            ? "border-[#fda4af] bg-[#fff1f2]"
                            : "border-[#e6e4de] bg-[#fcfbf8]"
                        }`}
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                          <div className="sm:col-span-5">
                            <span className="mb-1 block text-[11px] font-medium text-[#5f6368]">
                              {isEn ? "Material" : "Vật tư"}
                            </span>
                            <Select
                              value={line.materialId}
                              onValueChange={(val) =>
                                val && handleSelectMaterial(idx, val)
                              }
                            >
                              <SelectTrigger className="h-8.5 w-full bg-white text-[12px]">
                                <SelectValue>
                                  {opt
                                    ? `${opt.code} · ${opt.name} (${opt.unit})`
                                    : isEn
                                      ? "Choose material"
                                      : "Chọn vật tư"}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {materialOptions.map((item) => (
                                  <SelectItem key={item.id} value={String(item.id)}>
                                    {item.code} · {item.name} ({item.unit})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="sm:col-span-2">
                            <span className="mb-1 block text-[11px] font-medium text-[#5f6368]">
                              {isAdjustment
                                ? isEn
                                  ? "Delta (+/-)"
                                  : "Chênh lệch (+/-)"
                                : isEn
                                  ? "Quantity"
                                  : "Số lượng"}
                            </span>
                            <Input
                              type="number"
                              step="any"
                              min={isAdjustment ? undefined : 0}
                              value={line.quantity}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx
                                      ? { ...l, quantity: e.target.value }
                                      : l,
                                  ),
                                )
                              }
                              className="h-8.5 bg-white text-right text-[12px] tabular-nums"
                              required
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <span className="mb-1 block text-[11px] font-medium text-[#5f6368]">
                              {isPurchase
                                ? isEn
                                  ? "Unit Price (VNĐ)"
                                  : "Đơn giá nhập (VNĐ)"
                                : isEn
                                  ? "Unit Cost (Auto MAC)"
                                  : "Đơn giá (tự động BQGQ)"}
                            </span>
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={line.unitCost}
                              placeholder={
                                row?.avgUnitCost
                                  ? String(Math.round(row.avgUnitCost))
                                  : "0"
                              }
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === idx
                                      ? { ...l, unitCost: e.target.value }
                                      : l,
                                  ),
                                )
                              }
                              className="h-8.5 bg-white text-right text-[12px] tabular-nums"
                            />
                          </div>

                          <div className="sm:col-span-2 flex items-center justify-between gap-1.5">
                            <div className="text-right flex-1">
                              <span className="mb-1 block text-[10.5px] font-medium text-[#5f6368]">
                                {isEn ? "Line Total" : "Thành tiền"}
                              </span>
                              <span className="block text-[12px] font-semibold text-[#111111] tabular-nums">
                                {formatVnd(linePreview?.lineTotal ?? 0)}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={lines.length <= 1}
                              onClick={() => handleRemoveLine(idx)}
                              aria-label={isEn ? "Remove line" : "Xóa dòng"}
                              className="grid size-7.5 shrink-0 place-items-center rounded text-[#64748b] hover:bg-[#ffedea] hover:text-[#be123c] disabled:opacity-30"
                            >
                              <Trash2 size={13.5} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Live stock & MAC indicator for SITE_ISSUE / SITE_RETURN */}
                        {(isIssue || txType === "SITE_RETURN" || isAdjustment) &&
                          opt && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                              <span className="text-[#5f6368] tabular-nums">
                                {isEn ? "Current stock" : "Tồn kho hiện tại"}:{" "}
                                <strong className="text-[#111111]">
                                  {formatMaterialQty(row?.qtyOnHand ?? 0)} {opt.unit}
                                </strong>{" "}
                                · {isEn ? "Avg cost (MAC)" : "Giá BQGQ"}:{" "}
                                <strong className="text-[#111111]">
                                  {formatVnd(row?.avgUnitCost ?? 0)}
                                </strong>
                              </span>
                              {isOverStock && (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#be123c]">
                                  <AlertTriangle size={12.5} aria-hidden="true" />
                                  {isEn
                                    ? "Exceeds current site stock!"
                                    : "Vượt quá tồn kho hiện có!"}
                                </span>
                              )}
                            </div>
                          )}

                        {isPurchase &&
                          Number(freightCost) > 0 &&
                          linePreview && (
                            <div className="text-[11px] text-[#64748b] tabular-nums">
                              {isEn
                                ? "Est. net unit cost (pre-VAT, incl. freight)"
                                : "Đơn giá nhập kho dự kiến (Trước VAT, gồm vận chuyển)"}
                              : <strong>{formatVnd(linePreview.netLandedUnitCost)}</strong>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Purchase VAT & Freight + Note */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              {isPurchase && (
                <>
                  <div className="space-y-1 sm:col-span-3">
                    <Label htmlFor="mtx-vat" className="text-[12px] font-semibold">
                      {isEn ? "VAT (%)" : "Thuế VAT (%)"}
                    </Label>
                    <Input
                      id="mtx-vat"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={vatPct}
                      onChange={(e) => setVatPct(e.target.value)}
                      className="h-9 bg-white text-right text-[12.5px] tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-4">
                    <Label htmlFor="mtx-freight" className="text-[12px] font-semibold">
                      {isEn ? "Freight / Delivery (VNĐ)" : "Chi phí vận chuyển (VNĐ)"}
                    </Label>
                    <Input
                      id="mtx-freight"
                      type="number"
                      min={0}
                      step={50_000}
                      value={freightCost}
                      onChange={(e) => setFreightCost(e.target.value)}
                      className="h-9 bg-white text-right text-[12.5px] tabular-nums"
                    />
                  </div>
                </>
              )}

              <div className={isPurchase ? "space-y-1 sm:col-span-5" : "space-y-1 sm:col-span-12"}>
                <Label htmlFor="mtx-note" className="text-[12px] font-semibold">
                  {isEn ? "Voucher Note / Invoice Ref" : "Ghi chú / Số hóa đơn"}
                </Label>
                <Textarea
                  id="mtx-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    isEn
                      ? "Delivery note, crew name, invoice number..."
                      : "VD: Số hóa đơn VAT, tổ đội nhận vật tư, vị trí sử dụng..."
                  }
                  className="bg-white text-[12px]"
                />
              </div>
            </div>

            {/* Summary & Post Immediately */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#e6ce9e] bg-[#fdf8ec] p-3.5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                {canManage ? (
                  <>
                    <label
                      className={`flex items-center gap-2 text-[12.5px] font-semibold ${
                        postBlockedByDirector
                          ? "cursor-not-allowed text-[#92400e] opacity-75"
                          : "cursor-pointer text-[#1e1c22]"
                      }`}
                      title={
                        postBlockedByDirector
                          ? isEn
                            ? "Director (ADMIN) approval required"
                            : "Cần Giám đốc (ADMIN) duyệt"
                          : undefined
                      }
                    >
                      <input
                        type="checkbox"
                        checked={effectivePostImmediately}
                        disabled={postBlockedByDirector}
                        onChange={(e) => setPostImmediately(e.target.checked)}
                        className="size-4 rounded border-[#b88d3e] accent-[#059669] disabled:opacity-50"
                      />
                      <span>
                        {isEn
                          ? "Post immediately (update stock & cost ledger)"
                          : "Ghi sổ ngay (Post & hạch toán chi phí)"}
                      </span>
                    </label>
                    {postBlockedByDirector && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#b45309]">
                        <AlertTriangle size={12} aria-hidden="true" />
                        <span>
                          {isEn
                            ? "Exceeds threshold — Director (ADMIN) approval required; voucher will be saved as Draft."
                            : "Cần Giám đốc (ADMIN) duyệt (vượt ngưỡng) — phiếu sẽ lưu Nháp để chờ duyệt."}
                        </span>
                      </p>
                    )}
                  </>
                ) : (
                  <span className="text-[12px] text-[#6d4d13]">
                    {isEn
                      ? "Voucher will be saved as Draft for manager approval."
                      : "Phiếu sẽ được lưu ở trạng thái Nháp chờ Quản lý duyệt & ghi sổ."}
                  </span>
                )}
                {isPurchase && (
                  <p className="text-[11px] text-[#6d4d13] tabular-nums">
                    {isEn ? "Subtotal" : "Tiền hàng"}: {formatVnd(preview.subtotalAmount)} ·{" "}
                    {isEn ? "Freight" : "Vận chuyển"}: {formatVnd(preview.freightCost)} ·
                    VAT: {formatVnd(preview.vatAmount)} ({isEn ? "Gross" : "Gồm VAT"}:{" "}
                    {formatVnd(preview.totalAmount)})
                  </p>
                )}
              </div>

              <div className="text-right">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#855f1b]">
                  {isEn ? "Cost Basis (Net Pre-VAT)" : "Giá trị hạch toán (Trước VAT)"}
                </span>
                <strong className="text-[18px] font-bold text-[#1e1c22] tabular-nums">
                  {formatVnd(preview.netAmount)}
                </strong>
                {isPurchase && preview.vatAmount > 0 && (
                  <span className="block text-[11px] text-[#6d4d13] tabular-nums">
                    VAT: {formatVnd(preview.vatAmount)}
                  </span>
                )}
              </div>
            </div>
          </DialogBody>

          <DialogFooter className="border-t border-[#ece9f0] bg-[#fbfbfd] px-5 py-3">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="submit"
              disabled={submitting || materialOptions.length === 0}
              className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
            >
              <span>
                {submitting
                  ? isEn
                    ? "Saving..."
                    : "Đang xử lý..."
                  : effectivePostImmediately
                    ? isEn
                      ? "Create & Post Voucher"
                      : "Tạo & Ghi sổ phiếu"
                    : isEn
                      ? "Save Draft Voucher"
                      : "Lưu phiếu nháp"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
