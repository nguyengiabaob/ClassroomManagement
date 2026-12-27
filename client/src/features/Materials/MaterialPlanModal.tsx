import { type FormEvent, useMemo, useState } from "react";
import { PackagePlus } from "lucide-react";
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
import type {
  ProjectBudgetAllocationItem,
  ProjectMilestoneItem,
} from "../Project/projectOverviewHelpers";
import {
  buildMaterialCatalogPayload,
  createMaterialCatalogItem,
  DEFAULT_MATERIAL_CATEGORIES,
  getMaterialsError,
  upsertProjectMaterialPlan,
  type MaterialCatalogItem,
  type ProjectMaterialRow,
} from "./materialsApiService";

interface MaterialPlanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  editingRow: ProjectMaterialRow | null;
  catalog: MaterialCatalogItem[];
  milestones: ProjectMilestoneItem[];
  allocations: ProjectBudgetAllocationItem[];
  isEn: boolean;
  onSaved: () => void;
  onCatalogCreated: (item: MaterialCatalogItem) => void;
}

export default function MaterialPlanModal({
  open,
  onOpenChange,
  projectId,
  editingRow,
  catalog,
  milestones,
  allocations,
  isEn,
  onSaved,
  onCatalogCreated,
}: MaterialPlanModalProps) {
  const activeCatalog = useMemo(
    () => catalog.filter((c) => c.isActive || c.id === editingRow?.materialId),
    [catalog, editingRow?.materialId],
  );

  const [createInline, setCreateInline] = useState(
    !editingRow && activeCatalog.length === 0,
  );
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(() =>
    editingRow
      ? String(editingRow.materialId)
      : activeCatalog[0]
        ? String(activeCatalog[0].id)
        : "",
  );

  // Inline new catalog item fields
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState(DEFAULT_MATERIAL_CATEGORIES[0]);
  const [newUnit, setNewUnit] = useState("m³");

  // Plan fields
  const [plannedQty, setPlannedQty] = useState<string>(() =>
    editingRow ? String(editingRow.plannedQty) : "100",
  );
  const [plannedUnitPrice, setPlannedUnitPrice] = useState<string>(() => {
    if (editingRow) return String(Math.round(editingRow.plannedUnitPrice));
    const first = activeCatalog[0];
    return first?.referencePrice ? String(Math.round(first.referencePrice)) : "0";
  });
  const [minStockThreshold, setMinStockThreshold] = useState<string>(() => {
    if (editingRow) return String(editingRow.minStockThreshold);
    const first = activeCatalog[0];
    return first?.defaultMinStock ? String(first.defaultMinStock) : "0";
  });
  const [milestoneId, setMilestoneId] = useState<string>(
    editingRow?.milestoneId ? String(editingRow.milestoneId) : "NONE",
  );
  const [allocationId, setAllocationId] = useState<string>(
    editingRow?.allocationId
      ? String(editingRow.allocationId)
      : allocations[0]
        ? String(allocations[0].id)
        : "NONE",
  );
  const [zone, setZone] = useState(editingRow?.zone ?? "");
  const [etaDate, setEtaDate] = useState(editingRow?.etaDate ?? "");
  const [cocqVerified, setCocqVerified] = useState(
    editingRow?.cocqVerified ?? false,
  );
  const [saving, setSaving] = useState(false);

  const handleSelectCatalog = (idStr: string) => {
    setSelectedMaterialId(idStr);
    const found = activeCatalog.find((c) => String(c.id) === idStr);
    if (found) {
      setPlannedUnitPrice(String(Math.round(found.referencePrice)));
      setMinStockThreshold(String(found.defaultMinStock));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;

    const qtyNum = Number(plannedQty);
    const priceNum = Number(plannedUnitPrice) || 0;
    const minNum = Number(minStockThreshold) || 0;
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      toast.error(
        isEn ? "Planned quantity must be 0 or greater." : "Định mức phải lớn hơn hoặc bằng 0.",
      );
      return;
    }

    setSaving(true);
    try {
      let targetMaterialId = Number(selectedMaterialId);
      if (!editingRow && createInline) {
        if (!newName.trim() || !newUnit.trim()) {
          toast.error(
            isEn
              ? "Please enter material name and unit."
              : "Vui lòng nhập tên vật tư và đơn vị tính.",
          );
          setSaving(false);
          return;
        }
        const createdCat = await createMaterialCatalogItem(
          buildMaterialCatalogPayload({
            code: newCode,
            name: newName,
            category: newCategory,
            unit: newUnit,
            referencePrice: priceNum,
            defaultMinStock: minNum,
          }),
        );
        onCatalogCreated(createdCat);
        targetMaterialId = createdCat.id;
      }

      if (!Number.isInteger(targetMaterialId) || targetMaterialId <= 0) {
        toast.error(
          isEn ? "Please select a material." : "Vui lòng chọn vật tư từ danh mục.",
        );
        setSaving(false);
        return;
      }

      await upsertProjectMaterialPlan(projectId, {
        materialId: targetMaterialId,
        plannedQty: qtyNum,
        plannedUnitPrice: priceNum,
        minStockThreshold: minNum,
        milestoneId: milestoneId !== "NONE" ? Number(milestoneId) : null,
        allocationId: allocationId !== "NONE" ? Number(allocationId) : null,
        zone: zone.trim() || null,
        cocqVerified,
        etaDate: etaDate.trim() || null,
      });

      toast.success(
        editingRow
          ? isEn
            ? "Updated material plan."
            : "Đã cập nhật định mức vật tư dự án."
          : isEn
            ? "Added material to project plan."
            : "Đã thêm vật tư vào kế hoạch công trình.",
      );
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-[580px] sm:max-w-[580px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#fdf8ec] px-5 py-4 pr-12">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#e6ce9e] bg-white text-[#855f1b]">
              <PackagePlus size={18} aria-hidden="true" />
            </span>
            <div>
              <DialogTitle className="text-[15.5px] font-semibold text-[#1e1c22]">
                {editingRow
                  ? isEn
                    ? `Edit BOQ Plan · ${editingRow.code}`
                    : `Cập nhật định mức · ${editingRow.code}`
                  : isEn
                    ? "Add Material to Project Plan"
                    : "Thêm vật tư vào định mức dự án"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] text-[#5b5863]">
                {editingRow
                  ? editingRow.name
                  : isEn
                    ? "Pick an item from the company catalog or create a new catalog item inline."
                    : "Chọn từ Danh mục vật tư chuẩn hoặc tạo mới nhanh vật tư ngay tại đây."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogBody className="space-y-4 px-5 py-4 max-h-[70vh] overflow-y-auto">
            {!editingRow && (
              <div className="space-y-2.5">
                <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCreateInline(false)}
                    className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${
                      !createInline
                        ? "bg-white text-[#855f1b] border border-[#e6ce9e]"
                        : "text-[#5f6368] hover:text-[#111111]"
                    }`}
                  >
                    {isEn ? "Pick from Catalog" : "Chọn từ Danh mục chuẩn"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateInline(true)}
                    className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${
                      createInline
                        ? "bg-white text-[#855f1b] border border-[#e6ce9e]"
                        : "text-[#5f6368] hover:text-[#111111]"
                    }`}
                  >
                    {isEn ? "+ New Catalog Item" : "+ Tạo vật tư mới"}
                  </button>
                </div>

                {!createInline ? (
                  <div className="space-y-1">
                    <Label htmlFor="mplan-cat-select" className="text-[12px] font-semibold">
                      {isEn ? "Material" : "Vật tư chuẩn"}
                    </Label>
                    <Select
                      value={selectedMaterialId}
                      onValueChange={(val) => val && handleSelectCatalog(val)}
                    >
                      <SelectTrigger id="mplan-cat-select" className="w-full bg-white text-[12.5px]">
                        <SelectValue>
                          {(() => {
                            const found = activeCatalog.find(
                              (c) => String(c.id) === selectedMaterialId,
                            );
                            return found
                              ? `${found.code} · ${found.name} (${found.unit})`
                              : isEn
                                ? "Select material"
                                : "Chọn vật tư";
                          })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {activeCatalog.map((item) => (
                          <SelectItem key={item.id} value={String(item.id)}>
                            {item.code} · {item.name} ({item.unit})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#e6e4de] bg-[#fcfbf8] p-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="mplan-new-name" className="text-[12px] font-semibold">
                        {isEn ? "Material Name" : "Tên vật tư mới"}
                      </Label>
                      <Input
                        id="mplan-new-name"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="VD: Thép vằn Hòa Phát D16 CB400-V"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="mplan-new-code" className="text-[12px] font-medium">
                        {isEn ? "Code (optional)" : "Mã vật tư (tùy chọn)"}
                      </Label>
                      <Input
                        id="mplan-new-code"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                        placeholder="VD: VT-THEP-D16"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="mplan-new-unit" className="text-[12px] font-semibold">
                        {isEn ? "Unit" : "Đơn vị tính"}
                      </Label>
                      <Input
                        id="mplan-new-unit"
                        value={newUnit}
                        onChange={(e) => setNewUnit(e.target.value)}
                        placeholder="Tấn / m³ / Bao / Cây..."
                        required
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="mplan-new-cat" className="text-[12px] font-medium">
                        {isEn ? "Category" : "Nhóm vật tư"}
                      </Label>
                      <Select
                        value={newCategory}
                        onValueChange={(val) => val && setNewCategory(val)}
                      >
                        <SelectTrigger id="mplan-new-cat" className="w-full bg-white text-[12.5px]">
                          <SelectValue>{newCategory}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {DEFAULT_MATERIAL_CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quantities & Pricing */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="mplan-qty" className="text-[12px] font-semibold">
                  {isEn ? "Planned Qty (BOQ)" : "Định mức BOQ"}
                </Label>
                <Input
                  id="mplan-qty"
                  type="number"
                  min={0}
                  step="any"
                  value={plannedQty}
                  onChange={(e) => setPlannedQty(e.target.value)}
                  className="h-9 bg-white text-right text-[12.5px] tabular-nums"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mplan-price" className="text-[12px] font-semibold">
                  {isEn ? "Planned Unit Price" : "Đơn giá định mức (VNĐ)"}
                </Label>
                <Input
                  id="mplan-price"
                  type="number"
                  min={0}
                  step="any"
                  value={plannedUnitPrice}
                  onChange={(e) => setPlannedUnitPrice(e.target.value)}
                  className="h-9 bg-white text-right text-[12.5px] tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mplan-min" className="text-[12px] font-semibold">
                  {isEn ? "Low-Stock Threshold" : "Ngưỡng báo tồn thấp"}
                </Label>
                <Input
                  id="mplan-min"
                  type="number"
                  min={0}
                  step="any"
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(e.target.value)}
                  className="h-9 bg-white text-right text-[12.5px] tabular-nums"
                />
              </div>
            </div>

            {/* Links */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="mplan-alloc" className="text-[12px] font-semibold">
                  {isEn ? "Budget Category" : "Hạng mục ngân sách"}
                </Label>
                <Select
                  value={allocationId}
                  onValueChange={(val) => val && setAllocationId(val)}
                >
                  <SelectTrigger id="mplan-alloc" className="h-9 w-full bg-white text-[12.5px]">
                    <SelectValue>
                      {allocationId !== "NONE"
                        ? allocations.find((a) => String(a.id) === allocationId)
                            ?.name ?? allocationId
                        : isEn
                          ? "Not assigned"
                          : "Chưa gán"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">
                      {isEn ? "Not assigned" : "Chưa gán"}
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
                <Label htmlFor="mplan-ms" className="text-[12px] font-semibold">
                  {isEn ? "Construction Milestone" : "Mốc thi công"}
                </Label>
                <Select
                  value={milestoneId}
                  onValueChange={(val) => val && setMilestoneId(val)}
                >
                  <SelectTrigger id="mplan-ms" className="h-9 w-full bg-white text-[12.5px]">
                    <SelectValue>
                      {milestoneId !== "NONE"
                        ? (() => {
                            const ms = milestones.find(
                              (m) => String(m.id) === milestoneId,
                            );
                            return ms ? `${ms.code} · ${ms.title}` : milestoneId;
                          })()
                        : isEn
                          ? "None"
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

            {/* Zone, ETA, CO/CQ */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="mplan-zone" className="text-[12px] font-medium">
                  {isEn ? "Storage Zone / Block" : "Khu vực / Kho bãi"}
                </Label>
                <Input
                  id="mplan-zone"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="VD: Bãi gia công Block A"
                  className="h-9 bg-white text-[12.5px]"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mplan-eta" className="text-[12px] font-medium">
                  {isEn ? "Expected Delivery (ETA)" : "Ngày giao dự kiến"}
                </Label>
                <Input
                  id="mplan-eta"
                  type="date"
                  value={etaDate}
                  onChange={(e) => setEtaDate(e.target.value)}
                  className="h-9 bg-white text-[12.5px] tabular-nums"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e6e4de] bg-[#fcfbf8] px-3 py-2 text-[12.5px] font-medium text-[#1e1c22]">
              <input
                type="checkbox"
                checked={cocqVerified}
                onChange={(e) => setCocqVerified(e.target.checked)}
                className="size-4 rounded border-[#cbd5e1] accent-[#059669]"
              />
              <span>
                {isEn
                  ? "CO/CQ quality certificate verified"
                  : "Đã kiểm định chứng chỉ chất lượng (CO/CQ)"}
              </span>
            </label>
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
              <span>
                {saving
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : editingRow
                    ? isEn
                      ? "Save Changes"
                      : "Lưu cập nhật"
                    : isEn
                      ? "Add to Plan"
                      : "Thêm vào dự án"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
