import { type FormEvent, useMemo, useState } from "react";
import {
  BookmarkPlus,
  CheckCircle2,
  FilePlus2,
  Layers,
  Sparkles,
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
import { formatVnd } from "../projectOverviewHelpers";
import {
  applyQuotationBaseline,
  computeQuotationTotals,
  computeTargetMargin,
  createProjectQuotation,
  createQuotationTemplate,
  getPricingModeLabel,
  getQuotationError,
  PROJECT_PROFILE_PRESETS,
  QUOTATION_PRICING_MODES,
  SYSTEM_FALLBACK_TEMPLATES,
  type ApplyQuotationBaselineResult,
  type ProjectCostConfigData,
  type ProjectProfileCode,
  type ProjectQuotationDetail,
  type ProjectQuotationSummary,
  type QuotationAllocationMode,
  type QuotationBudgetBasis,
  type QuotationPricingMode,
  type QuotationTemplateData,
} from "../projectQuotationService";

// ==================== CREATE QUOTATION MODAL ====================

interface CreateQuotationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectName: string;
  costConfig?: ProjectCostConfigData;
  templates: QuotationTemplateData[];
  existingQuotations: ProjectQuotationSummary[];
  isEn: boolean;
  onCreated: (created: ProjectQuotationDetail) => void;
}

export function CreateQuotationModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  costConfig,
  templates,
  existingQuotations,
  isEn,
  onCreated,
}: CreateQuotationModalProps) {
  const effectiveTemplates = useMemo(
    () => (templates.length > 0 ? templates : SYSTEM_FALLBACK_TEMPLATES),
    [templates],
  );

  const [selectedTemplateCode, setSelectedTemplateCode] = useState<string>(
    effectiveTemplates.some((t) => t.code === "SYS_BLANK")
      ? "SYS_BLANK"
      : (effectiveTemplates[0]?.code ?? "SYS_BLANK"),
  );
  const [title, setTitle] = useState(
    isEn ? `Quotation - ${projectName}` : `Báo giá dự toán - ${projectName}`,
  );
  const [pricingMode, setPricingMode] = useState<QuotationPricingMode>(
    costConfig?.defaultPricingMode ?? "UNIT_RATE",
  );
  const [isVariationOrder, setIsVariationOrder] = useState(false);
  const [parentQuotationId, setParentQuotationId] = useState<string>("");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedTemplate = useMemo(
    () =>
      effectiveTemplates.find((t) => t.code === selectedTemplateCode) ?? null,
    [effectiveTemplates, selectedTemplateCode],
  );

  const handleSelectTemplate = (code: string) => {
    setSelectedTemplateCode(code);
    const tpl = effectiveTemplates.find((t) => t.code === code);
    if (tpl) {
      setPricingMode(tpl.pricingMode);
      if (!title.trim() || title.startsWith("Báo giá") || title.startsWith("Quotation")) {
        setTitle(`${tpl.name} - ${projectName}`);
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error(isEn ? "Please enter a quotation title." : "Vui lòng nhập tiêu đề báo giá.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: cleanTitle,
        pricingMode,
        isVariationOrder,
        parentQuotationId:
          isVariationOrder && parentQuotationId
            ? Number(parentQuotationId)
            : null,
        clientName: clientName.trim() || null,
        clientPhone: clientPhone.trim() || null,
        clientAddress: clientAddress.trim() || null,
        validUntil: validUntil.trim() || null,
        overheadPct:
          selectedTemplate?.defaultOverheadPct ??
          costConfig?.defaultOverheadPct ??
          5,
        contingencyPct:
          selectedTemplate?.defaultContingencyPct ??
          costConfig?.defaultContingencyPct ??
          3,
        profitPct:
          selectedTemplate?.defaultProfitPct ??
          costConfig?.defaultProfitPct ??
          10,
        vatPct:
          selectedTemplate?.defaultVatPct ?? costConfig?.defaultVatPct ?? 8,
        ...(selectedTemplate?.code
          ? { templateCode: selectedTemplate.code }
          : { templateCode: "SYS_BLANK" }),
      };

      const created = await createProjectQuotation(projectId, payload);
      toast.success(
        isEn ? "Quotation created." : `Đã tạo báo giá ${created.code}.`,
      );
      onCreated(created);
      onOpenChange(false);
    } catch (error) {
      toast.error(getQuotationError(error, isEn));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-w-[680px] sm:max-w-[680px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#fdf8ec] px-5 py-4 pr-12">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#e6ce9e] bg-white text-[#855f1b]">
              <FilePlus2 size={18} aria-hidden="true" />
            </span>
            <div>
              <DialogTitle className="text-[15.5px] font-semibold text-[#1e1c22]">
                {isEn ? "Create New Quotation / BOQ" : "Tạo báo giá / Dự toán mới"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12.5px] text-[#5b5863]">
                {isEn
                  ? "Start from a standard template or create a blank BOQ / variation order."
                  : "Chọn từ mẫu dự toán chuẩn hoặc tạo bảng báo giá trống / phụ lục phát sinh."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogBody className="space-y-4 px-5 py-4 max-h-[70vh] overflow-y-auto">
            {/* Template selector */}
            <div className="space-y-2">
              <Label className="text-[12.5px] font-semibold text-[#1e1c22]">
                {isEn ? "Choose a starter template" : "Chọn mẫu báo giá khởi tạo"}
              </Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {effectiveTemplates.map((tpl) => {
                  const active = selectedTemplateCode === tpl.code;
                  return (
                    <button
                      key={tpl.code}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl.code)}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        active
                          ? "border-[#b88d3e] bg-[#fdf8ec]"
                          : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12.5px] font-semibold text-[#1e1c22]">
                          {tpl.name}
                        </span>
                        <span className="shrink-0 rounded bg-[#eff6ff] px-1.5 py-0.5 text-[10px] font-medium text-[#1d4ed8]">
                          {tpl.isSystem
                            ? isEn
                              ? "System"
                              : "Chuẩn"
                            : isEn
                              ? "Company"
                              : "Công ty"}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#64748b]">
                        {getPricingModeLabel(tpl.pricingMode, isEn)}
                        {tpl.description ? ` · ${tpl.description}` : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title & Mode */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="qt-create-title" className="text-[12.5px] font-semibold">
                  {isEn ? "Quotation Title" : "Tiêu đề báo giá"}
                </Label>
                <Input
                  id="qt-create-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isEn ? "e.g. Main Construction BOQ" : "VD: Báo giá thi công phần thô & hoàn thiện"}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qt-create-mode" className="text-[12.5px] font-semibold">
                  {isEn ? "Default Mode" : "Chế độ tính giá"}
                </Label>
                <Select
                  value={pricingMode}
                  onValueChange={(val) =>
                    val && setPricingMode(val as QuotationPricingMode)
                  }
                >
                  <SelectTrigger id="qt-create-mode" className="w-full bg-white text-[12.5px]">
                    <SelectValue>{getPricingModeLabel(pricingMode, isEn)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {QUOTATION_PRICING_MODES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {getPricingModeLabel(m, isEn)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Variation order toggle */}
            <div className="rounded-lg border border-[#e6e4de] bg-[#fcfbf8] p-3 space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isVariationOrder}
                  onChange={(e) => setIsVariationOrder(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-[#cbd5e1] accent-[#2563eb]"
                />
                <span>
                  <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                    {isEn
                      ? "Mark as Variation Order (Change Order)"
                      : "Đây là Phụ lục phát sinh (Variation Order)"}
                  </span>
                  <span className="block text-[11.5px] text-[#64748b]">
                    {isEn
                      ? "Tracks additional scope / price adjustments separately from the main contract quotation."
                      : "Theo dõi riêng các hạng mục phát sinh tăng/giảm ngoài hợp đồng chính."}
                  </span>
                </span>
              </label>

              {isVariationOrder && existingQuotations.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor="qt-parent-select" className="text-[12px] font-medium">
                    {isEn ? "Linked parent quotation (optional)" : "Thuộc báo giá gốc (tùy chọn)"}
                  </Label>
                  <Select
                    value={parentQuotationId || "NONE"}
                    onValueChange={(val) =>
                      setParentQuotationId(val && val !== "NONE" ? val : "")
                    }
                  >
                    <SelectTrigger id="qt-parent-select" className="w-full bg-white text-[12.5px]">
                      <SelectValue>
                        {parentQuotationId
                          ? (() => {
                              const found = existingQuotations.find(
                                (q) => String(q.id) === parentQuotationId,
                              );
                              return found
                                ? `${found.code} (v${found.version}) — ${found.title}`
                                : parentQuotationId;
                            })()
                          : isEn
                            ? "None"
                            : "Không liên kết"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">
                        {isEn ? "None" : "Không liên kết"}
                      </SelectItem>
                      {existingQuotations.map((q) => (
                        <SelectItem key={q.id} value={String(q.id)}>
                          {q.code} (v{q.version}) — {q.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {/* Client metadata */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="qt-client-name" className="text-[12px] font-medium">
                  {isEn ? "Client / Investor" : "Chủ đầu tư / Khách hàng"}
                </Label>
                <Input
                  id="qt-client-name"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={isEn ? "Client name" : "VD: Anh Nguyễn Văn A"}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qt-client-phone" className="text-[12px] font-medium">
                  {isEn ? "Phone" : "Số điện thoại"}
                </Label>
                <Input
                  id="qt-client-phone"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="09xx xxx xxx"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qt-valid-until" className="text-[12px] font-medium">
                  {isEn ? "Valid Until" : "Hiệu lực đến ngày"}
                </Label>
                <Input
                  id="qt-valid-until"
                  type="date"
                  className="tabular-nums"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="qt-client-addr" className="text-[12px] font-medium">
                {isEn ? "Client / Site Address" : "Địa chỉ khách hàng / công trình"}
              </Label>
              <Input
                id="qt-client-addr"
                value={clientAddress}
                onChange={(e) => setClientAddress(e.target.value)}
                placeholder={isEn ? "Address..." : "Số nhà, đường, quận/huyện..."}
              />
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
              disabled={submitting}
              className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>
                {submitting
                  ? isEn
                    ? "Creating..."
                    : "Đang tạo..."
                  : isEn
                    ? "Create Quotation"
                    : "Tạo báo giá"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==================== APPLY BASELINE MODAL ====================

interface ApplyBaselineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quotation: ProjectQuotationDetail;
  isEn: boolean;
  onApplied: (result: ApplyQuotationBaselineResult) => void;
}

export function ApplyBaselineModal({
  open,
  onOpenChange,
  quotation,
  isEn,
  onApplied,
}: ApplyBaselineModalProps) {
  const [budgetBasis, setBudgetBasis] =
    useState<QuotationBudgetBasis>("DIRECT_COST");
  const [allocationMode, setAllocationMode] =
    useState<QuotationAllocationMode>("MERGE");
  const [applying, setApplying] = useState(false);

  const computed = useMemo(() => computeQuotationTotals(quotation), [quotation]);
  const contractValue = quotation.grandTotal || computed.grandTotal;
  const directCost = quotation.directCostTotal || computed.directCostTotal;
  const subtotalBeforeVat =
    quotation.subtotalBeforeVat || computed.subtotalBeforeVat;
  const selectedBudget =
    budgetBasis === "DIRECT_COST" ? directCost : subtotalBeforeVat;
  const margin = computeTargetMargin(contractValue, selectedBudget);
  const breakdown =
    quotation.categoryBreakdown.length > 0
      ? quotation.categoryBreakdown
      : computed.categoryBreakdown;

  const handleConfirm = async () => {
    if (applying) return;
    setApplying(true);
    try {
      const result = await applyQuotationBaseline(quotation.id, {
        budgetBasis,
        allocationMode,
      });
      toast.success(
        isEn
          ? `Applied quotation as project budget (${result.allocationsCreated} created, ${result.allocationsUpdated} updated).`
          : `Đã áp dụng làm ngân sách dự án (tạo mới ${result.allocationsCreated}, cập nhật ${result.allocationsUpdated} nhóm).`,
      );
      onApplied(result);
      onOpenChange(false);
    } catch (error) {
      toast.error(getQuotationError(error, isEn));
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !applying && onOpenChange(next)}>
      <DialogContent className="max-w-[600px] sm:max-w-[600px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#ecfdf5] px-5 py-4 pr-12">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#a7f3d0] bg-white text-[#047857]">
              <CheckCircle2 size={18} aria-hidden="true" />
            </span>
            <div>
              <DialogTitle className="text-[15.5px] font-semibold text-[#1e1c22]">
                {isEn
                  ? "Apply Approved Quotation to Project Budget"
                  : "Áp dụng Báo giá làm Ngân sách dự án"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12.5px] text-[#475569]">
                {quotation.code} (v{quotation.version}) · {quotation.title}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4 px-5 py-4 max-h-[70vh] overflow-y-auto">
          {/* Preview KPIs */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] p-3">
              <span className="block text-[11px] font-medium text-[#855f1b]">
                {isEn ? "Contract Value (Sales)" : "Giá trị hợp đồng (Giá bán)"}
              </span>
              <strong className="mt-1 block text-[15px] font-bold text-[#1e1c22] tabular-nums">
                {formatVnd(contractValue)}
              </strong>
            </div>
            <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3">
              <span className="block text-[11px] font-medium text-[#1d4ed8]">
                {isEn ? "Internal Budget Baseline" : "Ngân sách nội bộ"}
              </span>
              <strong className="mt-1 block text-[15px] font-bold text-[#1e1c22] tabular-nums">
                {formatVnd(selectedBudget)}
              </strong>
            </div>
            <div className="rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] p-3">
              <span className="block text-[11px] font-medium text-[#047857]">
                {isEn ? "Target Gross Margin" : "Lãi gộp mục tiêu"}
              </span>
              <strong className="mt-1 block text-[15px] font-bold text-[#047857] tabular-nums">
                {margin.targetMargin !== null ? formatVnd(margin.targetMargin) : "—"}
              </strong>
              {margin.targetMarginPct !== null && (
                <span className="text-[11px] font-semibold text-[#047857] tabular-nums">
                  {margin.targetMarginPct}% {isEn ? "of contract" : "giá trị HĐ"}
                </span>
              )}
            </div>
          </div>

          {/* Budget basis */}
          <div className="space-y-2">
            <Label className="text-[12.5px] font-semibold text-[#1e1c22]">
              {isEn ? "Internal Budget Basis" : "Cơ sở thiết lập ngân sách nội bộ"}
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setBudgetBasis("DIRECT_COST")}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  budgetBasis === "DIRECT_COST"
                    ? "border-[#2563eb] bg-[#eff6ff]"
                    : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                }`}
              >
                <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                  {isEn ? "Direct Cost (Recommended)" : "Chi phí trực tiếp (Khuyến nghị)"}
                </span>
                <span className="mt-0.5 block text-[12px] font-semibold text-[#1d4ed8] tabular-nums">
                  {formatVnd(directCost)}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#64748b]">
                  {isEn
                    ? "Matches sum of BOQ items (excludes overhead, profit & VAT)."
                    : "Bằng tổng giá vốn công tác BOQ (chưa gồm phí chung, lợi nhuận, VAT)."}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setBudgetBasis("SUBTOTAL_BEFORE_VAT")}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  budgetBasis === "SUBTOTAL_BEFORE_VAT"
                    ? "border-[#2563eb] bg-[#eff6ff]"
                    : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                }`}
              >
                <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                  {isEn ? "Subtotal Before VAT" : "Tổng trước thuế VAT"}
                </span>
                <span className="mt-0.5 block text-[12px] font-semibold text-[#1d4ed8] tabular-nums">
                  {formatVnd(subtotalBeforeVat)}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#64748b]">
                  {isEn
                    ? "Includes direct cost, overhead, contingency & profit."
                    : "Bao gồm giá vốn, chi phí chung, dự phòng và lợi nhuận."}
                </span>
              </button>
            </div>
          </div>

          {/* Allocation mode */}
          <div className="space-y-2">
            <Label className="text-[12.5px] font-semibold text-[#1e1c22]">
              {isEn ? "Budget Allocation Sync Mode" : "Cách đồng bộ nhóm phân bổ ngân sách"}
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAllocationMode("MERGE")}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  allocationMode === "MERGE"
                    ? "border-[#059669] bg-[#ecfdf5]"
                    : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                }`}
              >
                <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                  {isEn ? "Merge (Keep existing categories)" : "Gộp & Cập nhật (MERGE)"}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#64748b]">
                  {isEn
                    ? "Updates matching category codes and adds new ones safely."
                    : "Cập nhật nhóm trùng mã, thêm mới nhóm chưa có, giữ lịch sử chi phí."}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAllocationMode("REPLACE")}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  allocationMode === "REPLACE"
                    ? "border-[#d97706] bg-[#fffbeb]"
                    : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                }`}
              >
                <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                  {isEn ? "Replace Unused Allocations" : "Thay thế cơ cấu (REPLACE)"}
                </span>
                <span className="mt-0.5 block text-[11px] text-[#64748b]">
                  {isEn
                    ? "Replaces project budget allocations with this quotation breakdown."
                    : "Thiết lập lại toàn bộ nhóm ngân sách theo đúng phân bổ bảng báo giá."}
                </span>
              </button>
            </div>
          </div>

          {/* Category breakdown preview */}
          {breakdown.length > 0 && (
            <div className="rounded-lg border border-[#e6e4de] bg-[#fcfbf8] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[#1e1c22]">
                <Layers size={14} className="text-[#855f1b]" aria-hidden="true" />
                <span>
                  {isEn
                    ? `Category breakdown (${breakdown.length} groups)`
                    : `Phân bổ dự kiến theo nhóm ngân sách (${breakdown.length} nhóm)`}
                </span>
              </div>
              <div className="divide-y divide-[#f0efeb]">
                {breakdown.map((cat) => (
                  <div
                    key={cat.categoryCode}
                    className="flex items-center justify-between gap-2 py-1.5 text-[12px]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded border border-[#e6ce9e] bg-[#fdf8ec] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#855f1b]">
                        {cat.categoryCode}
                      </span>
                      <span className="truncate text-[#36333c]">{cat.name}</span>
                    </div>
                    <span className="shrink-0 font-semibold text-[#1e1c22] tabular-nums">
                      {formatVnd(cat.amount)}{" "}
                      <span className="font-normal text-[#64748b]">
                        ({cat.sharePct}%)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogBody>

        <DialogFooter className="border-t border-[#ece9f0] bg-[#fbfbfd] px-5 py-3">
          <Button
            type="button"
            variant="outline"
            disabled={applying}
            onClick={() => onOpenChange(false)}
          >
            {isEn ? "Cancel" : "Hủy"}
          </Button>
          <Button
            type="button"
            disabled={applying}
            onClick={() => void handleConfirm()}
            className="gap-1.5 bg-[#059669] text-white hover:bg-[#047857]"
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>
              {applying
                ? isEn
                  ? "Applying..."
                  : "Đang áp dụng..."
                : isEn
                  ? "Confirm & Apply Budget"
                  : "Xác nhận áp dụng ngân sách"}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ==================== SAVE AS TEMPLATE MODAL ====================

interface SaveTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quotation: ProjectQuotationDetail;
  isEn: boolean;
  onSaved: (tpl: QuotationTemplateData) => void;
}

export function SaveTemplateModal({
  open,
  onOpenChange,
  quotation,
  isEn,
  onSaved,
}: SaveTemplateModalProps) {
  const [name, setName] = useState(`${quotation.title} (Mẫu)`);
  const [description, setDescription] = useState("");
  const [profileCode, setProfileCode] = useState<string>("CUSTOM");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      toast.error(isEn ? "Template name is required." : "Vui lòng nhập tên mẫu.");
      return;
    }

    setSaving(true);
    try {
      const created = await createQuotationTemplate({
        name: name.trim(),
        description: description.trim() || null,
        profileCode: profileCode as ProjectProfileCode,
        pricingMode: quotation.pricingMode,
        templateData: {
          overheadPct: quotation.overheadPct,
          contingencyPct: quotation.contingencyPct,
          profitPct: quotation.profitPct,
          vatPct: quotation.vatPct,
          sections: quotation.sections.map((sec, sIdx) => ({
            sortOrder: sIdx + 1,
            code: sec.code,
            name: sec.name,
            description: sec.description,
            pricingMode: sec.pricingMode ?? null,
            budgetCategoryCode: sec.budgetCategoryCode,
            items: sec.items.map((item, iIdx) => ({
              sortOrder: iIdx + 1,
              code: item.code,
              name: item.name,
              specification: item.specification,
              unit: item.unit,
              quantity: item.quantity,
              areaFactor: item.areaFactor,
              materialUnitPrice: item.materialUnitPrice,
              laborUnitPrice: item.laborUnitPrice,
              equipmentUnitPrice: item.equipmentUnitPrice,
              unitPrice: item.unitPrice,
              budgetCategoryCode: item.budgetCategoryCode,
              note: item.note,
            })),
          })),
        },
      });
      toast.success(
        isEn
          ? `Saved company template "${created.name}".`
          : `Đã lưu mẫu công ty "${created.name}".`,
      );
      onSaved(created);
      onOpenChange(false);
    } catch (error) {
      toast.error(getQuotationError(error, isEn));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-[480px] sm:max-w-[480px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#fcfbf8] px-5 py-4 pr-12">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]">
              <BookmarkPlus size={17} aria-hidden="true" />
            </span>
            <div>
              <DialogTitle className="text-[15px] font-semibold text-[#1e1c22]">
                {isEn ? "Save as Company Template" : "Lưu thành mẫu công ty"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] text-[#5b5863]">
                {isEn
                  ? "Reuse this BOQ structure and default rates on future projects."
                  : "Tái sử dụng cấu trúc chương, công tác và tỷ lệ chi phí cho các dự án sau."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogBody className="space-y-3.5 px-5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-save-name" className="text-[12.5px] font-semibold">
                {isEn ? "Template Name" : "Tên mẫu báo giá"}
              </Label>
              <Input
                id="tpl-save-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-save-profile" className="text-[12.5px] font-semibold">
                {isEn ? "Project Profile" : "Nhóm hồ sơ công trình"}
              </Label>
              <Select
                value={profileCode}
                onValueChange={(val) => val && setProfileCode(val)}
              >
                <SelectTrigger id="tpl-save-profile" className="w-full bg-white text-[12.5px]">
                  <SelectValue>
                    {(() => {
                      const p = PROJECT_PROFILE_PRESETS.find(
                        (item) => item.code === profileCode,
                      );
                      return p ? (isEn ? p.labelEn : p.labelVi) : profileCode;
                    })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_PROFILE_PRESETS.map((p) => (
                    <SelectItem key={p.code} value={p.code}>
                      {isEn ? p.labelEn : p.labelVi}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-save-desc" className="text-[12.5px] font-semibold">
                {isEn ? "Description (optional)" : "Mô tả ngắn (tùy chọn)"}
              </Label>
              <Textarea
                id="tpl-save-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isEn
                    ? "Suitable for 3-4 storey townhouse turnkey..."
                    : "VD: Áp dụng cho nhà phố 3-4 tầng gói vật tư khá..."
                }
              />
            </div>
          </DialogBody>

          <DialogFooter className="border-t border-[#ece9f0] bg-[#fbfbfd] px-5 py-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
            >
              <BookmarkPlus size={14} aria-hidden="true" />
              <span>{saving ? (isEn ? "Saving..." : "Đang lưu...") : (isEn ? "Save Template" : "Lưu mẫu")}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
