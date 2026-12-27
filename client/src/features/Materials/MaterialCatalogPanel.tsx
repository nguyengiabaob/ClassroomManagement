import { type FormEvent, useMemo, useState } from "react";
import {
  Building2,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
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
import { formatVnd } from "../Project/projectOverviewHelpers";
import {
  buildMaterialCatalogPayload,
  buildSupplierPayload,
  createMaterialCatalogItem,
  createSupplier,
  DEFAULT_MATERIAL_CATEGORIES,
  deleteMaterialCatalogItem,
  deleteSupplier,
  getMaterialsError,
  updateMaterialCatalogItem,
  updateSupplier,
  type MaterialCatalogItem,
  type SupplierItem,
} from "./materialsApiService";

interface MaterialCatalogPanelProps {
  catalog: MaterialCatalogItem[];
  suppliers: SupplierItem[];
  canManage: boolean;
  isEn: boolean;
  onChanged: () => void;
}

export default function MaterialCatalogPanel({
  catalog,
  suppliers,
  canManage,
  isEn,
  onChanged,
}: MaterialCatalogPanelProps) {
  const [catQuery, setCatQuery] = useState("");
  const [supQuery, setSupQuery] = useState("");

  // Catalog form state
  const [editingCat, setEditingCat] = useState<MaterialCatalogItem | null>(null);
  const [showCatForm, setShowCatForm] = useState(false);
  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catCategory, setCatCategory] = useState(DEFAULT_MATERIAL_CATEGORIES[0]);
  const [catUnit, setCatUnit] = useState("m³");
  const [catPrice, setCatPrice] = useState("0");
  const [catMinStock, setCatMinStock] = useState("0");
  const [catSpecs, setCatSpecs] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  // Supplier form state
  const [editingSup, setEditingSup] = useState<SupplierItem | null>(null);
  const [showSupForm, setShowSupForm] = useState(false);
  const [supCode, setSupCode] = useState("");
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supEmail, setSupEmail] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supAddress, setSupAddress] = useState("");
  const [savingSup, setSavingSup] = useState(false);

  const filteredCatalog = useMemo(() => {
    const q = catQuery.trim().toLocaleLowerCase("vi");
    if (!q) return catalog;
    return catalog.filter((item) =>
      `${item.code} ${item.name} ${item.category} ${item.unit}`
        .toLocaleLowerCase("vi")
        .includes(q),
    );
  }, [catalog, catQuery]);

  const filteredSuppliers = useMemo(() => {
    const q = supQuery.trim().toLocaleLowerCase("vi");
    if (!q) return suppliers;
    return suppliers.filter((s) =>
      `${s.code} ${s.name} ${s.phone ?? ""} ${s.contactName ?? ""}`
        .toLocaleLowerCase("vi")
        .includes(q),
    );
  }, [suppliers, supQuery]);

  const openNewCat = () => {
    setEditingCat(null);
    setCatCode("");
    setCatName("");
    setCatCategory(DEFAULT_MATERIAL_CATEGORIES[0]);
    setCatUnit("m³");
    setCatPrice("0");
    setCatMinStock("0");
    setCatSpecs("");
    setShowCatForm(true);
  };

  const openEditCat = (item: MaterialCatalogItem) => {
    setEditingCat(item);
    setCatCode(item.code);
    setCatName(item.name);
    setCatCategory(item.category);
    setCatUnit(item.unit);
    setCatPrice(String(Math.round(item.referencePrice)));
    setCatMinStock(String(item.defaultMinStock));
    setCatSpecs(item.specs ?? "");
    setShowCatForm(true);
  };

  const handleSaveCat = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (savingCat || !catName.trim() || !catUnit.trim()) return;
    setSavingCat(true);
    try {
      const payload = buildMaterialCatalogPayload({
        code: catCode,
        name: catName,
        category: catCategory,
        unit: catUnit,
        referencePrice: Number(catPrice) || 0,
        defaultMinStock: Number(catMinStock) || 0,
        specs: catSpecs,
      });
      if (editingCat) {
        await updateMaterialCatalogItem(editingCat.id, payload);
        toast.success(isEn ? "Updated catalog material." : "Đã cập nhật vật tư chuẩn.");
      } else {
        await createMaterialCatalogItem(payload);
        toast.success(isEn ? "Created catalog material." : "Đã thêm vật tư vào danh mục chuẩn.");
      }
      setShowCatForm(false);
      setEditingCat(null);
      onChanged();
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCat = async (item: MaterialCatalogItem) => {
    if (!window.confirm(isEn ? `Delete or deactivate ${item.name}?` : `Xóa / ngừng sử dụng vật tư "${item.name}"?`)) {
      return;
    }
    try {
      const res = await deleteMaterialCatalogItem(item.id);
      toast.success(
        res.deactivated
          ? isEn
            ? "Material deactivated (linked to existing transactions)."
            : "Đã chuyển vật tư sang ngừng sử dụng (vì đã có chứng từ liên quan)."
          : isEn
            ? "Material removed from catalog."
            : "Đã xóa vật tư khỏi danh mục.",
      );
      onChanged();
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    }
  };

  const openNewSup = () => {
    setEditingSup(null);
    setSupCode("");
    setSupName("");
    setSupPhone("");
    setSupEmail("");
    setSupContact("");
    setSupAddress("");
    setShowSupForm(true);
  };

  const openEditSup = (sup: SupplierItem) => {
    setEditingSup(sup);
    setSupCode(sup.code);
    setSupName(sup.name);
    setSupPhone(sup.phone ?? "");
    setSupEmail(sup.email ?? "");
    setSupContact(sup.contactName ?? "");
    setSupAddress(sup.address ?? "");
    setShowSupForm(true);
  };

  const handleSaveSup = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (savingSup || !supName.trim()) return;
    setSavingSup(true);
    try {
      const payload = buildSupplierPayload({
        code: supCode,
        name: supName,
        phone: supPhone,
        email: supEmail,
        contactName: supContact,
        address: supAddress,
      });
      if (editingSup) {
        await updateSupplier(editingSup.id, payload);
        toast.success(isEn ? "Updated supplier." : "Đã cập nhật nhà cung cấp.");
      } else {
        await createSupplier(payload);
        toast.success(isEn ? "Created supplier." : "Đã thêm nhà cung cấp mới.");
      }
      setShowSupForm(false);
      setEditingSup(null);
      onChanged();
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setSavingSup(false);
    }
  };

  const handleDeleteSup = async (sup: SupplierItem) => {
    if (!window.confirm(isEn ? `Delete or deactivate ${sup.name}?` : `Xóa / ngừng hoạt động nhà cung cấp "${sup.name}"?`)) {
      return;
    }
    try {
      const res = await deleteSupplier(sup.id);
      toast.success(
        res.deactivated
          ? isEn
            ? "Supplier deactivated (referenced by vouchers)."
            : "Đã ngừng kích hoạt nhà cung cấp (vì đã có phiếu nhập mua)."
          : isEn
            ? "Supplier deleted."
            : "Đã xóa nhà cung cấp.",
      );
      onChanged();
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Company Material Catalog */}
      <section className="rounded-xl border border-[#e6e4de] bg-white lg:col-span-7 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0efeb] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]">
              <Package size={16} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[14px] font-semibold text-[#111111]">
                {isEn ? "Company Material Catalog" : "Danh mục Vật tư chuẩn"} (
                {catalog.length})
              </h3>
              <p className="text-[11.5px] text-[#64748b]">
                {isEn
                  ? "Shared master list used across projects, BOQs, and inventory vouchers."
                  : "Danh mục vật tư dùng chung cho toàn bộ dự án, bảng BOQ và phiếu kho."}
              </p>
            </div>
          </div>

          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={openNewCat}
              className="h-8 gap-1 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
            >
              <Plus size={13.5} aria-hidden="true" />
              <span>{isEn ? "Add Material" : "Thêm vật tư"}</span>
            </Button>
          )}
        </div>

        <div className="p-4 space-y-3">
          {showCatForm && canManage && (
            <form
              onSubmit={(e) => void handleSaveCat(e)}
              className="rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] p-3.5 space-y-3"
            >
              <div className="text-[12.5px] font-semibold text-[#855f1b]">
                {editingCat
                  ? isEn
                    ? `Edit ${editingCat.code}`
                    : `Sửa vật tư ${editingCat.code}`
                  : isEn
                    ? "New Catalog Material"
                    : "Tạo vật tư chuẩn mới"}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Input
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value.toUpperCase())}
                  placeholder={isEn ? "Code (auto MAT-...)" : "Mã VT (tự sinh MAT-...)"}
                  className="h-8.5 bg-white text-[12px]"
                />
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder={isEn ? "Material name *" : "Tên vật tư *"}
                  required
                  className="h-8.5 bg-white text-[12px] sm:col-span-2"
                />
                <Select
                  value={catCategory}
                  onValueChange={(val) => val && setCatCategory(val)}
                >
                  <SelectTrigger className="h-8.5 w-full bg-white text-[12px]">
                    <SelectValue>{catCategory}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {DEFAULT_MATERIAL_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={catUnit}
                  onChange={(e) => setCatUnit(e.target.value)}
                  placeholder={isEn ? "Unit *" : "ĐVT (m³, Tấn...) *"}
                  required
                  className="h-8.5 bg-white text-[12px]"
                />
                <Input
                  type="number"
                  min={0}
                  value={catPrice}
                  onChange={(e) => setCatPrice(e.target.value)}
                  placeholder={isEn ? "Reference price" : "Đơn giá tham khảo"}
                  className="h-8.5 bg-white text-right text-[12px] tabular-nums"
                />
                <Input
                  value={catSpecs}
                  onChange={(e) => setCatSpecs(e.target.value)}
                  placeholder={
                    isEn
                      ? "Specs / grade (e.g. CB400-V, M300)"
                      : "Quy cách / thông số (VD: CB400-V, M300...)"
                  }
                  className="h-8.5 bg-white text-[12px] sm:col-span-3"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowCatForm(false)}
                  className="h-8 text-xs"
                >
                  {isEn ? "Cancel" : "Hủy"}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingCat}
                  className="h-8 bg-[var(--action)] text-xs text-white"
                >
                  {savingCat
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? "Save"
                      : "Lưu"}
                </Button>
              </div>
            </form>
          )}

          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#64748b]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search material code, name, category..."
                  : "Tìm mã, tên vật tư hoặc nhóm..."
              }
              className="h-8.5 bg-white pl-8.5 text-[12px]"
            />
          </div>

          <div className="max-h-[420px] overflow-auto rounded-lg border border-[#eceae4]">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 bg-[#faf9f5] border-b border-[#eceae4] text-[11px] font-semibold text-[#5f6368]">
                <tr>
                  <th className="px-3 py-2">{isEn ? "Material" : "Mã & Tên vật tư"}</th>
                  <th className="px-2 py-2">{isEn ? "Unit" : "ĐVT"}</th>
                  <th className="px-2 py-2 text-right">{isEn ? "Ref Price" : "Đơn giá TK"}</th>
                  {canManage && <th className="w-16 px-2 py-2 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f0ec]">
                {filteredCatalog.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 4 : 3}
                      className="px-3 py-6 text-center text-[12px] text-[#64748b]"
                    >
                      {isEn ? "No catalog items found." : "Không có vật tư nào."}
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((item) => (
                    <tr key={item.id} className="hover:bg-[#fcfaf3]">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#855f1b] tabular-nums">
                            {item.code}
                          </span>
                          {!item.isActive && (
                            <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748b]">
                              {isEn ? "Inactive" : "Ngừng dùng"}
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-[#111111]">{item.name}</div>
                        <div className="text-[11px] text-[#64748b]">
                          {item.category}
                          {item.specs ? ` · ${item.specs}` : ""}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-[#475569]">{item.unit}</td>
                      <td className="px-2 py-2 text-right font-medium text-[#111111] tabular-nums">
                        {formatVnd(item.referencePrice)}
                      </td>
                      {canManage && (
                        <td className="px-2 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCat(item)}
                              aria-label={isEn ? "Edit material" : "Sửa vật tư"}
                              className="grid size-7 place-items-center rounded text-[#64748b] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                            >
                              <Pencil size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCat(item)}
                              aria-label={isEn ? "Delete material" : "Xóa vật tư"}
                              className="grid size-7 place-items-center rounded text-[#64748b] hover:bg-[#ffedea] hover:text-[#be123c]"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Right: Suppliers */}
      <section className="rounded-xl border border-[#e6e4de] bg-white lg:col-span-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0efeb] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]">
              <Truck size={16} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[14px] font-semibold text-[#111111]">
                {isEn ? "Suppliers" : "Nhà cung cấp"} ({suppliers.length})
              </h3>
              <p className="text-[11.5px] text-[#64748b]">
                {isEn
                  ? "Vendors linked to Purchase Import vouchers."
                  : "Đối tác cung ứng vật tư gắn trên phiếu nhập mua."}
              </p>
            </div>
          </div>

          {canManage && (
            <Button
              type="button"
              size="sm"
              onClick={openNewSup}
              className="h-8 gap-1 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
            >
              <Plus size={13.5} aria-hidden="true" />
              <span>{isEn ? "Add Supplier" : "Thêm NCC"}</span>
            </Button>
          )}
        </div>

        <div className="p-4 space-y-3">
          {showSupForm && canManage && (
            <form
              onSubmit={(e) => void handleSaveSup(e)}
              className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3.5 space-y-2.5"
            >
              <div className="text-[12.5px] font-semibold text-[#1d4ed8]">
                {editingSup
                  ? isEn
                    ? `Edit ${editingSup.code}`
                    : `Sửa NCC ${editingSup.code}`
                  : isEn
                    ? "New Supplier"
                    : "Thêm nhà cung cấp mới"}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  value={supCode}
                  onChange={(e) => setSupCode(e.target.value.toUpperCase())}
                  placeholder={isEn ? "Code (auto SUP-...)" : "Mã NCC (tự sinh SUP-...)"}
                  className="h-8.5 bg-white text-[12px]"
                />
                <Input
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder={isEn ? "Supplier name *" : "Tên nhà cung cấp *"}
                  required
                  className="h-8.5 bg-white text-[12px]"
                />
                <Input
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  placeholder={isEn ? "Contact person" : "Người liên hệ"}
                  className="h-8.5 bg-white text-[12px]"
                />
                <Input
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder={isEn ? "Phone" : "Số điện thoại"}
                  className="h-8.5 bg-white text-[12px] tabular-nums"
                />
                <Input
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="Email"
                  className="h-8.5 bg-white text-[12px] sm:col-span-2"
                />
                <Input
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder={isEn ? "Address" : "Địa chỉ"}
                  className="h-8.5 bg-white text-[12px] sm:col-span-2"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowSupForm(false)}
                  className="h-8 text-xs"
                >
                  {isEn ? "Cancel" : "Hủy"}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingSup}
                  className="h-8 bg-[var(--action)] text-xs text-white"
                >
                  {savingSup
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? "Save"
                      : "Lưu"}
                </Button>
              </div>
            </form>
          )}

          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#64748b]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={supQuery}
              onChange={(e) => setSupQuery(e.target.value)}
              placeholder={
                isEn
                  ? "Search supplier name, phone..."
                  : "Tìm tên nhà cung cấp, SĐT..."
              }
              className="h-8.5 bg-white pl-8.5 text-[12px]"
            />
          </div>

          <div className="max-h-[420px] divide-y divide-[#f1f0ec] overflow-auto rounded-lg border border-[#eceae4]">
            {filteredSuppliers.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-[#64748b]">
                {isEn ? "No suppliers found." : "Chưa có nhà cung cấp nào."}
              </div>
            ) : (
              filteredSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="flex items-start justify-between gap-2 px-3.5 py-2.5 hover:bg-[#fcfaf3]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Building2 size={13} className="shrink-0 text-[#1d4ed8]" aria-hidden="true" />
                      <span className="text-[11.5px] font-semibold text-[#1d4ed8] tabular-nums">
                        {sup.code}
                      </span>
                      {!sup.isActive && (
                        <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748b]">
                          {isEn ? "Inactive" : "Ngừng HĐ"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[12.5px] font-semibold text-[#111111]">
                      {sup.name}
                    </p>
                    <p className="text-[11px] text-[#64748b] tabular-nums">
                      {[sup.contactName, sup.phone, sup.email]
                        .filter(Boolean)
                        .join(" · ") || (isEn ? "No contact info" : "Chưa có liên hệ")}
                    </p>
                  </div>

                  {canManage && (
                    <div className="inline-flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditSup(sup)}
                        aria-label={isEn ? "Edit supplier" : "Sửa NCC"}
                        className="grid size-7 place-items-center rounded text-[#64748b] hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSup(sup)}
                        aria-label={isEn ? "Delete supplier" : "Xóa NCC"}
                        className="grid size-7 place-items-center rounded text-[#64748b] hover:bg-[#ffedea] hover:text-[#be123c]"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
