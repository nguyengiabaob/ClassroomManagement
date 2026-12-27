import { useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  FolderPlus,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { MaterialCatalogItem } from "@/features/Materials/materialsHelpers";
import {
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "../projectOverviewHelpers";
import {
  computeQuotationTotals,
  createEmptyQuotationItem,
  createEmptyQuotationSection,
  DEFAULT_BUDGET_CATEGORIES,
  getPricingModeLabel,
  QUOTATION_PRICING_MODES,
  resolveSectionPricingMode,
  type ProjectQuotationDetail,
  type ProjectQuotationItemData,
  type ProjectQuotationSectionData,
  type QuotationPricingMode,
} from "../projectQuotationHelpers";

interface QuotationBoqEditorProps {
  draft: ProjectQuotationDetail;
  onChange: (next: ProjectQuotationDetail) => void;
  milestones: ProjectMilestoneItem[];
  allocations: ProjectBudgetAllocationItem[];
  materialCatalog?: MaterialCatalogItem[];
  canEdit: boolean;
  readOnlyReason?: string;
  isDirty: boolean;
  saving: boolean;
  isEn: boolean;
  onSave: () => void;
  onReset: () => void;
}

export default function QuotationBoqEditor({
  draft,
  onChange,
  milestones,
  allocations,
  materialCatalog = [],
  canEdit,
  readOnlyReason,
  isDirty,
  saving,
  isEn,
  onSave,
  onReset,
}: QuotationBoqEditorProps) {
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const alloc of allocations) {
      const code = alloc.categoryCode.trim().toUpperCase();
      if (code && !map.has(code)) {
        map.set(code, alloc.name);
      }
    }
    for (const def of DEFAULT_BUDGET_CATEGORIES) {
      if (!map.has(def.code)) {
        map.set(def.code, isEn ? def.nameEn : def.nameVi);
      }
    }
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [allocations, isEn]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const opt of categoryOptions) {
      map[opt.code] = opt.name;
    }
    return map;
  }, [categoryOptions]);

  const computed = useMemo(
    () => computeQuotationTotals(draft, categoryNameMap),
    [draft, categoryNameMap],
  );

  // Use authoritative server figures when synced (!isDirty) and live computed totals while editing
  const displayTotals = useMemo(() => {
    const hasServerTotals =
      !isDirty &&
      (draft.grandTotal > 0 ||
        draft.directCostTotal > 0 ||
        computed.directCostTotal === 0);
    if (hasServerTotals) {
      return {
        directCostTotal: draft.directCostTotal,
        overheadAmount: draft.overheadAmount,
        contingencyAmount: draft.contingencyAmount,
        profitAmount: draft.profitAmount,
        subtotalBeforeVat: draft.subtotalBeforeVat,
        vatAmount: draft.vatAmount,
        grandTotal: draft.grandTotal,
        categoryBreakdown:
          draft.categoryBreakdown.length > 0
            ? draft.categoryBreakdown
            : computed.categoryBreakdown,
      };
    }
    return computed;
  }, [isDirty, draft, computed]);

  const updateMeta = <K extends keyof ProjectQuotationDetail>(
    key: K,
    value: ProjectQuotationDetail[K],
  ) => {
    if (!canEdit) return;
    onChange({ ...draft, [key]: value });
  };

  const updateSection = (
    sectionIdx: number,
    updater: (sec: ProjectQuotationSectionData) => ProjectQuotationSectionData,
  ) => {
    if (!canEdit) return;
    const nextSections = draft.sections.map((sec, idx) =>
      idx === sectionIdx ? updater(sec) : sec,
    );
    onChange({ ...draft, sections: nextSections });
  };

  const addSection = () => {
    if (!canEdit) return;
    const nextIdx = draft.sections.length + 1;
    const newSec = createEmptyQuotationSection(
      nextIdx,
      null,
      categoryOptions[0]?.code ?? "STRUCT",
    );
    onChange({ ...draft, sections: [...draft.sections, newSec] });
  };

  const removeSection = (sectionIdx: number) => {
    if (!canEdit) return;
    onChange({
      ...draft,
      sections: draft.sections.filter((_, idx) => idx !== sectionIdx),
    });
  };

  const moveSection = (sectionIdx: number, direction: -1 | 1) => {
    if (!canEdit) return;
    const targetIdx = sectionIdx + direction;
    if (targetIdx < 0 || targetIdx >= draft.sections.length) return;
    const next = [...draft.sections];
    const [moved] = next.splice(sectionIdx, 1);
    next.splice(targetIdx, 0, moved);
    onChange({ ...draft, sections: next });
  };

  const addItem = (sectionIdx: number) => {
    if (!canEdit) return;
    updateSection(sectionIdx, (sec) => {
      const effectiveMode = resolveSectionPricingMode(
        sec.pricingMode,
        draft.pricingMode,
      );
      const newItem = createEmptyQuotationItem(
        sec.items.length + 1,
        effectiveMode,
        sec.budgetCategoryCode ?? null,
      );
      return { ...sec, items: [...sec.items, newItem] };
    });
  };

  const updateItem = (
    sectionIdx: number,
    itemIdx: number,
    patch: Partial<ProjectQuotationItemData>,
  ) => {
    if (!canEdit) return;
    updateSection(sectionIdx, (sec) => ({
      ...sec,
      items: sec.items.map((item, idx) =>
        idx === itemIdx ? { ...item, ...patch } : item,
      ),
    }));
  };

  const removeItem = (sectionIdx: number, itemIdx: number) => {
    if (!canEdit) return;
    updateSection(sectionIdx, (sec) => ({
      ...sec,
      items: sec.items.filter((_, idx) => idx !== itemIdx),
    }));
  };

  const parseNum = (raw: string, fallback = 0): number => {
    const val = Number(raw);
    return Number.isFinite(val) && val >= 0 ? val : fallback;
  };

  return (
    <div className="space-y-4">
      {readOnlyReason && (
        <div className="flex items-center gap-2 rounded-lg border border-[#e6e4de] bg-[#fcfbf8] px-3.5 py-2.5 text-[12px] text-[#5f6368]">
          <Lock size={14} className="shrink-0 text-[#855f1b]" aria-hidden="true" />
          <span>{readOnlyReason}</span>
        </div>
      )}

      {/* Header Metadata Bar */}
      <div className="rounded-xl border border-[#e6e4de] bg-white p-4 space-y-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label
              htmlFor="boq-meta-title"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Quotation Title" : "Tiêu đề báo giá"}
            </label>
            <Input
              id="boq-meta-title"
              value={draft.title}
              disabled={!canEdit}
              onChange={(e) => updateMeta("title", e.target.value)}
              className="h-9 bg-white text-[13px] font-medium"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="boq-meta-mode"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Default Pricing Mode" : "Chế độ tính giá mặc định"}
            </label>
            <Select
              value={draft.pricingMode}
              disabled={!canEdit}
              onValueChange={(val) =>
                val && updateMeta("pricingMode", val as QuotationPricingMode)
              }
            >
              <SelectTrigger id="boq-meta-mode" className="h-9 w-full bg-white text-[12.5px]">
                <SelectValue>{getPricingModeLabel(draft.pricingMode, isEn)}</SelectValue>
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

          <div className="sm:col-span-3">
            <label
              htmlFor="boq-meta-valid"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Valid Until" : "Hiệu lực đến"}
            </label>
            <Input
              id="boq-meta-valid"
              type="date"
              disabled={!canEdit}
              value={draft.validUntil ?? ""}
              onChange={(e) => updateMeta("validUntil", e.target.value || null)}
              className="h-9 bg-white text-[12.5px] tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="boq-meta-client"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Client / Investor" : "Chủ đầu tư / Khách hàng"}
            </label>
            <Input
              id="boq-meta-client"
              value={draft.clientName ?? ""}
              disabled={!canEdit}
              placeholder={isEn ? "Client name" : "Tên khách hàng"}
              onChange={(e) => updateMeta("clientName", e.target.value || null)}
              className="h-8.5 bg-white text-[12.5px]"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="boq-meta-phone"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Phone" : "Điện thoại"}
            </label>
            <Input
              id="boq-meta-phone"
              value={draft.clientPhone ?? ""}
              disabled={!canEdit}
              placeholder="09xx xxx xxx"
              onChange={(e) => updateMeta("clientPhone", e.target.value || null)}
              className="h-8.5 bg-white text-[12.5px] tabular-nums"
            />
          </div>
          <div className="sm:col-span-5">
            <label
              htmlFor="boq-meta-addr"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Address" : "Địa chỉ"}
            </label>
            <Input
              id="boq-meta-addr"
              value={draft.clientAddress ?? ""}
              disabled={!canEdit}
              placeholder={isEn ? "Client / site address" : "Địa chỉ công trình / liên hệ"}
              onChange={(e) => updateMeta("clientAddress", e.target.value || null)}
              className="h-8.5 bg-white text-[12.5px]"
            />
          </div>
        </div>

        {/* Markup percentages bar */}
        <div className="grid grid-cols-2 gap-3 border-t border-[#f0efeb] pt-3 sm:grid-cols-4">
          <div>
            <label
              htmlFor="boq-pct-overhead"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Overhead (%)" : "% Phí chung"}
            </label>
            <Input
              id="boq-pct-overhead"
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={!canEdit}
              value={draft.overheadPct}
              onChange={(e) => updateMeta("overheadPct", parseNum(e.target.value))}
              className="h-8.5 bg-white text-[12.5px] tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="boq-pct-contingency"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Contingency (%)" : "% Dự phòng"}
            </label>
            <Input
              id="boq-pct-contingency"
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={!canEdit}
              value={draft.contingencyPct}
              onChange={(e) =>
                updateMeta("contingencyPct", parseNum(e.target.value))
              }
              className="h-8.5 bg-white text-[12.5px] tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="boq-pct-profit"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "Profit (%)" : "% Lợi nhuận"}
            </label>
            <Input
              id="boq-pct-profit"
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={!canEdit}
              value={draft.profitPct}
              onChange={(e) => updateMeta("profitPct", parseNum(e.target.value))}
              className="h-8.5 bg-white text-[12.5px] tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="boq-pct-vat"
              className="mb-1 block text-[11.5px] font-semibold text-[#5f6368]"
            >
              {isEn ? "VAT (%)" : "% VAT"}
            </label>
            <Input
              id="boq-pct-vat"
              type="number"
              min={0}
              max={100}
              step="0.5"
              disabled={!canEdit}
              value={draft.vatPct}
              onChange={(e) => updateMeta("vatPct", parseNum(e.target.value))}
              className="h-8.5 bg-white text-[12.5px] tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Sections list */}
      <div className="space-y-3.5">
        {draft.sections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d4d1c9] bg-white p-8 text-center">
            <p className="text-[13px] font-medium text-[#36333c]">
              {isEn
                ? "No BOQ sections yet. Add a section to begin itemizing work."
                : "Bảng dự toán chưa có chương / hạng mục nào."}
            </p>
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                onClick={addSection}
                className="mt-3 gap-1.5 border-[#d4d1c9] bg-white text-[12.5px]"
              >
                <FolderPlus size={14} aria-hidden="true" />
                <span>{isEn ? "Add First Section" : "Thêm chương đầu tiên"}</span>
              </Button>
            )}
          </div>
        ) : (
          draft.sections.map((section, sectionIdx) => {
            const computedSection = computed.sections[sectionIdx];
            const effectiveMode = resolveSectionPricingMode(
              section.pricingMode,
              draft.pricingMode,
            );
            const sectionKey = section.clientKey || String(section.id ?? sectionIdx);

            return (
              <section
                key={sectionKey}
                className="overflow-hidden rounded-xl border border-[#e6e4de] bg-white"
              >
                {/* Section Header */}
                <div className="flex flex-wrap items-center gap-2 border-b border-[#f0efeb] bg-[#fcfbf8] px-3.5 py-2.5">
                  {canEdit && (
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={sectionIdx === 0}
                        onClick={() => moveSection(sectionIdx, -1)}
                        title={isEn ? "Move up" : "Lên trên"}
                        className="grid size-6 place-items-center rounded border border-transparent text-[#64748b] hover:border-[#e2e8f0] hover:bg-white hover:text-[#1e1c22] disabled:opacity-30"
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={sectionIdx === draft.sections.length - 1}
                        onClick={() => moveSection(sectionIdx, 1)}
                        title={isEn ? "Move down" : "Xuống dưới"}
                        className="grid size-6 place-items-center rounded border border-transparent text-[#64748b] hover:border-[#e2e8f0] hover:bg-white hover:text-[#1e1c22] disabled:opacity-30"
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <Input
                    aria-label={isEn ? "Section code" : "Mã chương"}
                    value={section.code ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateSection(sectionIdx, (sec) => ({
                        ...sec,
                        code: e.target.value || null,
                      }))
                    }
                    placeholder="I"
                    className="h-8 w-14 bg-white px-2 text-center text-[12px] font-bold text-[#855f1b]"
                  />

                  <Input
                    aria-label={isEn ? "Section title" : "Tên chương / hạng mục"}
                    value={section.name}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateSection(sectionIdx, (sec) => ({
                        ...sec,
                        name: e.target.value,
                      }))
                    }
                    placeholder={isEn ? "Section name..." : "Tên chương / hạng mục..."}
                    className="h-8 min-w-[180px] flex-1 bg-white text-[13px] font-semibold text-[#111111]"
                  />

                  {/* Per-section pricing mode override */}
                  <div className="w-[180px]">
                    <Select
                      value={section.pricingMode ?? "INHERIT"}
                      disabled={!canEdit}
                      onValueChange={(val) => {
                        if (!val) return;
                        updateSection(sectionIdx, (sec) => ({
                          ...sec,
                          pricingMode:
                            val === "INHERIT"
                              ? null
                              : (val as QuotationPricingMode),
                        }));
                      }}
                    >
                      <SelectTrigger
                        aria-label={isEn ? "Section pricing mode" : "Chế độ tính giá chương"}
                        className="h-8 w-full bg-white text-[11.5px]"
                      >
                        <SelectValue>
                          {section.pricingMode
                            ? getPricingModeLabel(section.pricingMode, isEn)
                            : isEn
                              ? `Default (${getPricingModeLabel(draft.pricingMode, true)})`
                              : `Theo báo giá`}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INHERIT">
                          {isEn ? "Inherit quotation mode" : "Mặc định theo báo giá"}
                        </SelectItem>
                        {QUOTATION_PRICING_MODES.map((m) => (
                          <SelectItem key={m} value={m}>
                            {getPricingModeLabel(m, isEn)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Section default budget category */}
                  <div className="w-[155px]">
                    <Select
                      value={section.budgetCategoryCode ?? "NONE"}
                      disabled={!canEdit}
                      onValueChange={(val) => {
                        if (!val) return;
                        updateSection(sectionIdx, (sec) => ({
                          ...sec,
                          budgetCategoryCode: val === "NONE" ? null : val,
                        }));
                      }}
                    >
                      <SelectTrigger
                        aria-label={isEn ? "Default budget category" : "Nhóm ngân sách chương"}
                        className="h-8 w-full bg-white text-[11.5px]"
                      >
                        <SelectValue>
                          {section.budgetCategoryCode
                            ? `${section.budgetCategoryCode} · ${categoryNameMap[section.budgetCategoryCode] ?? section.budgetCategoryCode}`
                            : isEn
                              ? "Budget group"
                              : "Nhóm ngân sách"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">
                          {isEn ? "Not assigned" : "Chưa gán nhóm"}
                        </SelectItem>
                        {categoryOptions.map((cat) => (
                          <SelectItem key={cat.code} value={cat.code}>
                            {cat.code} · {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Optional milestone link */}
                  {milestones.length > 0 && (
                    <div className="w-[150px]">
                      <Select
                        value={section.milestoneId ? String(section.milestoneId) : "NONE"}
                        disabled={!canEdit}
                        onValueChange={(val) => {
                          if (!val) return;
                          updateSection(sectionIdx, (sec) => ({
                            ...sec,
                            milestoneId: val === "NONE" ? null : Number(val),
                          }));
                        }}
                      >
                        <SelectTrigger
                          aria-label={isEn ? "Linked milestone" : "Liên kết mốc thi công"}
                          className="h-8 w-full bg-white text-[11.5px]"
                        >
                          <SelectValue>
                            {section.milestoneId
                              ? (() => {
                                  const ms = milestones.find(
                                    (m) => m.id === section.milestoneId,
                                  );
                                  return ms ? `${ms.code} · ${ms.title}` : `#${section.milestoneId}`;
                                })()
                              : isEn
                                ? "Link milestone"
                                : "Gắn mốc thi công"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE">
                            {isEn ? "No milestone" : "Không gắn mốc"}
                          </SelectItem>
                          {milestones.map((ms) => (
                            <SelectItem key={ms.id} value={String(ms.id)}>
                              {ms.code} · {ms.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-[12.5px] font-bold text-[#1e1c22] tabular-nums">
                      {formatVnd(computedSection?.subtotal ?? 0)}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeSection(sectionIdx)}
                        title={isEn ? "Delete section" : "Xóa chương"}
                        className="grid size-7 place-items-center rounded-md text-[#64748b] hover:bg-[#ffedea] hover:text-[#c4242a]"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Dynamic Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[#eceae4] bg-[#faf9f5] text-[11px] font-semibold text-[#5f6368]">
                        <th className="w-10 px-2.5 py-2 text-center">#</th>
                        <th className="min-w-[220px] px-2.5 py-2">
                          {effectiveMode === "AREA_PACKAGE"
                            ? isEn
                              ? "Area Item"
                              : "Hạng mục diện tích"
                            : isEn
                              ? "Work Item"
                              : "Tên công tác"}
                        </th>
                        <th className="w-[74px] px-2 py-2">
                          {isEn ? "Unit" : "ĐVT"}
                        </th>
                        <th className="w-[92px] px-2 py-2 text-right">
                          {effectiveMode === "AREA_PACKAGE"
                            ? isEn
                              ? "Area"
                              : "Diện tích"
                            : isEn
                              ? "Qty"
                              : "Khối lượng"}
                        </th>

                        {effectiveMode === "AREA_PACKAGE" && (
                          <th className="w-[82px] px-2 py-2 text-right">
                            {isEn ? "Factor" : "Hệ số"}
                          </th>
                        )}

                        {effectiveMode === "DETAILED_BREAKDOWN" ? (
                          <>
                            <th className="w-[112px] px-2 py-2 text-right">
                              {isEn ? "Material Rate" : "ĐG Vật tư"}
                            </th>
                            <th className="w-[112px] px-2 py-2 text-right">
                              {isEn ? "Labor Rate" : "ĐG Nhân công"}
                            </th>
                            <th className="w-[106px] px-2 py-2 text-right">
                              {isEn ? "Equip. Rate" : "ĐG Máy"}
                            </th>
                            <th className="w-[116px] px-2 py-2 text-right">
                              {isEn ? "Unit Total" : "Tổng ĐG"}
                            </th>
                          </>
                        ) : (
                          <th className="w-[130px] px-2 py-2 text-right">
                            {effectiveMode === "AREA_PACKAGE"
                              ? isEn
                                ? "Rate / m²"
                                : "Đơn giá / m²"
                              : isEn
                                ? "Unit Price"
                                : "Đơn giá"}
                          </th>
                        )}

                        <th className="w-[136px] px-2.5 py-2 text-right">
                          {isEn ? "Amount" : "Thành tiền"}
                        </th>
                        <th className="w-[126px] px-2 py-2">
                          {isEn ? "Budget Group" : "Nhóm NS"}
                        </th>
                        {canEdit && <th className="w-9 px-2 py-2" />}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#f1f0ec]">
                      {section.items.length === 0 ? (
                        <tr>
                          <td
                            colSpan={
                              effectiveMode === "DETAILED_BREAKDOWN"
                                ? canEdit
                                  ? 11
                                  : 10
                                : effectiveMode === "AREA_PACKAGE"
                                  ? canEdit
                                    ? 9
                                    : 8
                                  : canEdit
                                    ? 8
                                    : 7
                            }
                            className="px-4 py-4 text-center text-[12px] text-[#6b6b6b]"
                          >
                            {isEn
                              ? "No items in this section yet."
                              : "Chưa có công tác nào trong chương này."}
                          </td>
                        </tr>
                      ) : (
                        section.items.map((item, itemIdx) => {
                          const computedItem = computedSection?.items[itemIdx];
                          const rowKey =
                            item.clientKey || String(item.id ?? `${sectionIdx}-${itemIdx}`);

                          return (
                            <tr
                              key={rowKey}
                              className="transition-colors hover:bg-[#fcfaf3]"
                            >
                              <td className="px-2.5 py-1.5 text-center text-[11px] font-medium text-[#6b6b6b] tabular-nums">
                                {itemIdx + 1}
                              </td>

                              <td className="px-2 py-1.5">
                                <Input
                                  aria-label={isEn ? "Item name" : "Tên công tác"}
                                  value={item.name}
                                  disabled={!canEdit}
                                  onChange={(e) =>
                                    updateItem(sectionIdx, itemIdx, {
                                      name: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    isEn
                                      ? "Work item description..."
                                      : "Nhập tên công tác / hạng mục..."
                                  }
                                  className="h-8 border-transparent bg-transparent px-2 text-[12.5px] hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                />
                                {materialCatalog.length > 0 &&
                                  effectiveMode !== "AREA_PACKAGE" && (
                                    <div className="mt-1 px-2">
                                      <Select
                                        value={
                                          item.materialCatalogId
                                            ? String(item.materialCatalogId)
                                            : "NONE"
                                        }
                                        disabled={!canEdit}
                                        onValueChange={(val) => {
                                          if (!val) return;
                                          updateItem(sectionIdx, itemIdx, {
                                            materialCatalogId:
                                              val === "NONE" ? null : Number(val),
                                          });
                                        }}
                                      >
                                        <SelectTrigger
                                          aria-label={
                                            isEn
                                              ? "Link catalog material"
                                              : "Gắn vật tư chuẩn BOQ"
                                          }
                                          className="h-6.5 w-full max-w-[210px] border-dashed border-[#e2dfd7] bg-[#fcfbf8] px-2 text-[10.5px] text-[#5f6368]"
                                        >
                                          <SelectValue>
                                            {item.materialCatalogId
                                              ? (() => {
                                                  const m = materialCatalog.find(
                                                    (c) =>
                                                      c.id ===
                                                      item.materialCatalogId,
                                                  );
                                                  return m
                                                    ? `VT: ${m.code} · ${m.name}`
                                                    : `VT #${item.materialCatalogId}`;
                                                })()
                                              : isEn
                                                ? "Link material catalog (optional)"
                                                : "Gắn vật tư chuẩn (tùy chọn)"}
                                          </SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="NONE">
                                            {isEn
                                              ? "Not linked"
                                              : "Không liên kết vật tư"}
                                          </SelectItem>
                                          {materialCatalog.map((m) => (
                                            <SelectItem
                                              key={m.id}
                                              value={String(m.id)}
                                            >
                                              {m.code} · {m.name} ({m.unit})
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  )}
                              </td>

                              <td className="px-1.5 py-1.5">
                                <Input
                                  aria-label={isEn ? "Unit" : "Đơn vị tính"}
                                  value={item.unit}
                                  disabled={!canEdit}
                                  onChange={(e) =>
                                    updateItem(sectionIdx, itemIdx, {
                                      unit: e.target.value,
                                    })
                                  }
                                  placeholder="m²"
                                  className="h-8 border-transparent bg-transparent px-2 text-[12px] hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                />
                              </td>

                              <td className="px-1.5 py-1.5">
                                <Input
                                  aria-label={isEn ? "Quantity" : "Khối lượng"}
                                  type="number"
                                  min={0}
                                  step="any"
                                  disabled={!canEdit}
                                  value={item.quantity}
                                  onChange={(e) =>
                                    updateItem(sectionIdx, itemIdx, {
                                      quantity: parseNum(e.target.value, 0),
                                    })
                                  }
                                  className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                />
                              </td>

                              {effectiveMode === "AREA_PACKAGE" && (
                                <td className="px-1.5 py-1.5">
                                  <Input
                                    aria-label={isEn ? "Area factor" : "Hệ số diện tích"}
                                    type="number"
                                    min={0}
                                    step="0.05"
                                    disabled={!canEdit}
                                    value={item.areaFactor}
                                    onChange={(e) =>
                                      updateItem(sectionIdx, itemIdx, {
                                        areaFactor: parseNum(e.target.value, 1),
                                      })
                                    }
                                    className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                  />
                                </td>
                              )}

                              {effectiveMode === "DETAILED_BREAKDOWN" ? (
                                <>
                                  <td className="px-1.5 py-1.5">
                                    <Input
                                      aria-label={isEn ? "Material price" : "Đơn giá vật tư"}
                                      type="number"
                                      min={0}
                                      step="any"
                                      disabled={!canEdit}
                                      value={item.materialUnitPrice}
                                      onChange={(e) =>
                                        updateItem(sectionIdx, itemIdx, {
                                          materialUnitPrice: parseNum(e.target.value, 0),
                                        })
                                      }
                                      className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                    />
                                  </td>
                                  <td className="px-1.5 py-1.5">
                                    <Input
                                      aria-label={isEn ? "Labor price" : "Đơn giá nhân công"}
                                      type="number"
                                      min={0}
                                      step="any"
                                      disabled={!canEdit}
                                      value={item.laborUnitPrice}
                                      onChange={(e) =>
                                        updateItem(sectionIdx, itemIdx, {
                                          laborUnitPrice: parseNum(e.target.value, 0),
                                        })
                                      }
                                      className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                    />
                                  </td>
                                  <td className="px-1.5 py-1.5">
                                    <Input
                                      aria-label={isEn ? "Equipment price" : "Đơn giá máy"}
                                      type="number"
                                      min={0}
                                      step="any"
                                      disabled={!canEdit}
                                      value={item.equipmentUnitPrice}
                                      onChange={(e) =>
                                        updateItem(sectionIdx, itemIdx, {
                                          equipmentUnitPrice: parseNum(e.target.value, 0),
                                        })
                                      }
                                      className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                    />
                                  </td>
                                  <td className="px-2 py-1.5 text-right text-[12px] font-medium text-[#36333c] tabular-nums">
                                    {formatVnd(computedItem?.unitPrice ?? 0)}
                                  </td>
                                </>
                              ) : (
                                <td className="px-1.5 py-1.5">
                                  <Input
                                    aria-label={isEn ? "Unit price" : "Đơn giá"}
                                    type="number"
                                    min={0}
                                    step="any"
                                    disabled={!canEdit}
                                    value={item.unitPrice}
                                    onChange={(e) =>
                                      updateItem(sectionIdx, itemIdx, {
                                        unitPrice: parseNum(e.target.value, 0),
                                      })
                                    }
                                    className="h-8 border-transparent bg-transparent px-2 text-right text-[12px] tabular-nums hover:border-[#e2e8f0] focus:border-[#b88d3e] focus:bg-white"
                                  />
                                </td>
                              )}

                              <td className="px-2.5 py-1.5 text-right text-[12.5px] font-semibold text-[#111111] tabular-nums">
                                {formatVnd(computedItem?.amount ?? 0)}
                              </td>

                              <td className="px-1.5 py-1.5">
                                <Select
                                  value={item.budgetCategoryCode ?? "INHERIT"}
                                  disabled={!canEdit}
                                  onValueChange={(val) => {
                                    if (!val) return;
                                    updateItem(sectionIdx, itemIdx, {
                                      budgetCategoryCode:
                                        val === "INHERIT" ? null : val,
                                    });
                                  }}
                                >
                                  <SelectTrigger
                                    aria-label={isEn ? "Item budget group" : "Nhóm ngân sách công tác"}
                                    className="h-7.5 w-full border-[#ebe9e3] bg-white px-2 text-[11px]"
                                  >
                                    <SelectValue>
                                      {item.budgetCategoryCode ??
                                        (section.budgetCategoryCode
                                          ? `(${section.budgetCategoryCode})`
                                          : "OTHER")}
                                    </SelectValue>
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="INHERIT">
                                      {section.budgetCategoryCode
                                        ? `${isEn ? "Section" : "Theo chương"} (${section.budgetCategoryCode})`
                                        : isEn
                                          ? "Other (OTHER)"
                                          : "Mặc định (OTHER)"}
                                    </SelectItem>
                                    {categoryOptions.map((cat) => (
                                      <SelectItem key={cat.code} value={cat.code}>
                                        {cat.code} · {cat.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>

                              {canEdit && (
                                <td className="px-1.5 py-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => removeItem(sectionIdx, itemIdx)}
                                    title={isEn ? "Remove item" : "Xóa công tác"}
                                    className="grid size-7 place-items-center rounded text-[#64748b] hover:bg-[#ffedea] hover:text-[#c4242a]"
                                  >
                                    <Trash2 size={13} aria-hidden="true" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {canEdit && (
                  <div className="border-t border-[#f1f0ec] bg-[#fcfbf8] px-3.5 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => addItem(sectionIdx)}
                      className="h-7.5 gap-1.5 px-2.5 text-[12px] font-medium text-[#1d4ed8] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>{isEn ? "Add Work Item" : "Thêm công tác"}</span>
                    </Button>
                  </div>
                )}
              </section>
            );
          })
        )}

        {canEdit && draft.sections.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={addSection}
            className="h-9 gap-1.5 border-dashed border-[#c9c5bb] bg-white text-[12.5px] font-semibold text-[#36333c] hover:border-[#b88d3e] hover:bg-[#fdf8ec] hover:text-[#855f1b]"
          >
            <FolderPlus size={14} aria-hidden="true" />
            <span>{isEn ? "Add Section" : "Thêm chương / hạng mục"}</span>
          </Button>
        )}
      </div>

      {/* Live Financial Summary + Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Category Breakdown */}
        <div className="rounded-xl border border-[#e6e4de] bg-white p-4 lg:col-span-6 flex flex-col justify-between">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#111111]">
                <Layers size={15} className="text-[#855f1b]" aria-hidden="true" />
                <span>
                  {isEn
                    ? "Projected Budget Allocation by Category"
                    : "Phân bổ dự kiến theo nhóm ngân sách"}
                </span>
              </h3>
              <span className="text-[11.5px] text-[#6b6b6b] tabular-nums">
                {displayTotals.categoryBreakdown.length}{" "}
                {isEn ? "categories" : "nhóm"}
              </span>
            </div>

            {displayTotals.categoryBreakdown.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#e6e4de] bg-[#fcfbf8] px-3 py-4 text-center text-[12px] text-[#6b6b6b]">
                {isEn
                  ? "Add BOQ items to preview budget allocation by category."
                  : "Thêm công tác vào bảng để xem tự động phân bổ theo nhóm ngân sách."}
              </p>
            ) : (
              <div className="space-y-2.5">
                {displayTotals.categoryBreakdown.map((cat) => (
                  <div key={cat.categoryCode} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded border border-[#e6ce9e] bg-[#fdf8ec] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#855f1b]">
                          {cat.categoryCode}
                        </span>
                        <span className="truncate font-medium text-[#1e1c22]">
                          {cat.name}
                        </span>
                      </div>
                      <span className="shrink-0 font-semibold text-[#1e1c22] tabular-nums">
                        {formatVnd(cat.amount)}{" "}
                        <span className="font-normal text-[#64748b]">
                          ({cat.sharePct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f0efeb]">
                      <div
                        className="h-full rounded-full bg-[#b88d3e]"
                        style={{
                          width: `${Math.max(0, Math.min(100, cat.sharePct))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes & terms */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[#f0efeb] pt-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="boq-notes"
                className="mb-1 block text-[11.5px] font-medium text-[#5f6368]"
              >
                {isEn ? "Internal notes" : "Ghi chú báo giá"}
              </label>
              <Textarea
                id="boq-notes"
                rows={2}
                disabled={!canEdit}
                value={draft.notes ?? ""}
                onChange={(e) => updateMeta("notes", e.target.value || null)}
                placeholder={isEn ? "Notes..." : "Ghi chú vật tư, phạm vi công việc..."}
                className="bg-white text-[12px]"
              />
            </div>
            <div>
              <label
                htmlFor="boq-terms"
                className="mb-1 block text-[11.5px] font-medium text-[#5f6368]"
              >
                {isEn ? "Payment & validity terms" : "Điều khoản thanh toán"}
              </label>
              <Textarea
                id="boq-terms"
                rows={2}
                disabled={!canEdit}
                value={draft.terms ?? ""}
                onChange={(e) => updateMeta("terms", e.target.value || null)}
                placeholder={
                  isEn
                    ? "Payment schedule, warranty..."
                    : "VD: Tạm ứng 30%, thanh toán theo giai đoạn..."
                }
                className="bg-white text-[12px]"
              />
            </div>
          </div>
        </div>

        {/* Right: Financial Waterfall Summary */}
        <div className="rounded-xl border border-[#e6e4de] bg-white p-4 lg:col-span-6 flex flex-col justify-between">
          <div>
            <h3 className="mb-3 text-[13.5px] font-semibold text-[#111111]">
              {isEn ? "Quotation Cost & Price Summary" : "Tổng hợp Giá vốn & Giá bán"}
            </h3>

            <dl className="divide-y divide-[#f1f0ec] text-[12.5px]">
              <div className="flex items-center justify-between py-2">
                <dt className="font-medium text-[#36333c]">
                  {isEn
                    ? "Total Direct Cost (Cost Base)"
                    : "Tổng chi phí trực tiếp (Giá vốn)"}
                </dt>
                <dd className="font-semibold text-[#111111] tabular-nums">
                  {formatVnd(displayTotals.directCostTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#5f6368]">
                  {isEn ? "Overhead" : "Chi phí chung"} ({draft.overheadPct}%)
                </dt>
                <dd className="font-medium text-[#36333c] tabular-nums">
                  {formatVnd(displayTotals.overheadAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#5f6368]">
                  {isEn ? "Contingency" : "Chi phí dự phòng"} ({draft.contingencyPct}%)
                </dt>
                <dd className="font-medium text-[#36333c] tabular-nums">
                  {formatVnd(displayTotals.contingencyAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#5f6368]">
                  {isEn ? "Expected Profit" : "Lợi nhuận dự kiến"} ({draft.profitPct}%)
                </dt>
                <dd className="font-medium text-[#047857] tabular-nums">
                  {formatVnd(displayTotals.profitAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="font-medium text-[#1e1c22]">
                  {isEn ? "Subtotal Before VAT" : "Tổng cộng trước VAT"}
                </dt>
                <dd className="font-semibold text-[#1e1c22] tabular-nums">
                  {formatVnd(displayTotals.subtotalBeforeVat)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#5f6368]">
                  {isEn ? "VAT" : "Thuế GTGT (VAT)"} ({draft.vatPct}%)
                </dt>
                <dd className="font-medium text-[#36333c] tabular-nums">
                  {formatVnd(displayTotals.vatAmount)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-[11.5px] font-semibold uppercase tracking-wide text-[#855f1b]">
                {isEn
                  ? "Grand Total (Contract Price)"
                  : "TỔNG CỘNG BÁO GIÁ (GIÁ BÁN)"}
              </span>
              <span className="text-[11px] text-[#6d4d13]">
                {isEn
                  ? "Includes markups & VAT"
                  : "Đã bao gồm chi phí chung, lợi nhuận và VAT"}
              </span>
            </div>
            <strong className="text-[20px] font-bold text-[#1e1c22] tabular-nums">
              {formatVnd(displayTotals.grandTotal)}
            </strong>
          </div>
        </div>
      </div>

      {/* Explicit Save Bar */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6e4de] bg-white px-4 py-3">
          <div className="flex items-center gap-2 text-[12.5px]">
            <span
              className={`size-2 rounded-full ${
                isDirty ? "bg-[#d97706]" : "bg-[#059669]"
              }`}
              aria-hidden="true"
            />
            <span className={isDirty ? "font-medium text-[#b45309]" : "text-[#5f6368]"}>
              {isDirty
                ? isEn
                  ? "Unsaved BOQ changes — click Save to update server totals."
                  : "Có thay đổi chưa lưu — nhấn Lưu bảng dự toán để đồng bộ."
                : isEn
                  ? "All BOQ changes are saved."
                  : "Bảng dự toán đã được lưu đồng bộ."}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isDirty && (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={onReset}
                className="h-9 gap-1.5 border-[#d4d1c9] bg-white text-[12.5px]"
              >
                <RotateCcw size={13.5} aria-hidden="true" />
                <span>{isEn ? "Discard" : "Hoàn tác"}</span>
              </Button>
            )}
            <Button
              type="button"
              disabled={!isDirty || saving}
              onClick={onSave}
              className="h-9 gap-1.5 bg-[var(--action)] px-4 text-[12.5px] font-semibold text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
            >
              <Save size={14} aria-hidden="true" />
              <span>
                {saving
                  ? isEn
                    ? "Saving BOQ..."
                    : "Đang lưu dự toán..."
                  : isEn
                    ? "Save BOQ"
                    : "Lưu bảng dự toán"}
              </span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
