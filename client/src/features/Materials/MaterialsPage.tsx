import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Calendar,
  Download,
  Hammer,
  Hash,
  Layers,
  LayoutGrid,
  MapPin,
  Package,
  PaintRoller,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  Truck,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { loadAppSettings } from "@/features/Settings/settingsService";
import type { ProjectItem } from "@/features/Project/projectService";
import {
  MATERIAL_CATEGORIES,
  computeMaterialStatus,
  exportMaterialsCsv,
  formatQty,
  formatVnd,
  loadMaterials,
  loadMovements,
  resetMaterialsDemoData,
  saveMaterials,
  saveMovements,
  type MaterialCategory,
  type MaterialItem,
  type MaterialStatus,
  type StockMovement,
  type StockMovementType,
} from "./materialsService";
import "./MaterialsPage.css";

interface MaterialsPageProps {
  project?: Pick<ProjectItem, "id" | "name" | "projectCode">;
  embedded?: boolean;
}

type MaterialTab = "all" | "needs-action" | MaterialStatus | "ledger";
type InventoryView = "table" | "cards";
type SortOption = "shortage" | "name" | "value" | "updated";
type MovementFilter = "all" | StockMovementType;

const SORT_LABELS: Record<SortOption, string> = {
  shortage: "Ưu tiên thiếu hàng",
  name: "Tên vật tư A–Z",
  value: "Giá trị tồn cao nhất",
  updated: "Cập nhật gần nhất",
};

const CATEGORY_COLORS: Record<MaterialCategory, string> = {
  "Cốt thép & Kết cấu": "#deb975",
  "Bê tông & Vữa": "#1b5e7a",
  "Hệ thống M&E": "#d97706",
  "An toàn & Thiết bị": "#b95f3d",
  "Hoàn thiện": "#5b6b79",
};

function getCategoryTileClass(category: MaterialCategory): string {
  switch (category) {
    case "Cốt thép & Kết cấu":
      return "is-steel";
    case "Bê tông & Vữa":
      return "is-concrete";
    case "Hệ thống M&E":
      return "is-mep";
    case "An toàn & Thiết bị":
      return "is-hse";
    default:
      return "is-finish";
  }
}

function renderCategoryIcon(category: MaterialCategory, size = 17) {
  switch (category) {
    case "Bê tông & Vữa":
      return <Layers size={size} aria-hidden="true" />;
    case "Cốt thép & Kết cấu":
      return <Hammer size={size} aria-hidden="true" />;
    case "Hệ thống M&E":
      return <Zap size={size} aria-hidden="true" />;
    case "Hoàn thiện":
      return <PaintRoller size={size} aria-hidden="true" />;
    default:
      return <ShieldCheck size={size} aria-hidden="true" />;
  }
}

function formatCompactMoney(amount: number): { value: string; unit: string } {
  if (amount >= 1_000_000_000) {
    return {
      value: (amount / 1_000_000_000).toLocaleString("vi-VN", {
        maximumFractionDigits: 2,
      }),
      unit: "tỷ ₫",
    };
  }
  if (amount >= 1_000_000) {
    return {
      value: (amount / 1_000_000).toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      }),
      unit: "tr ₫",
    };
  }
  return {
    value: Math.round(amount).toLocaleString("vi-VN"),
    unit: "₫",
  };
}

function getStatusPillClass(status: MaterialStatus): string {
  switch (status) {
    case "Đủ định mức":
      return "is-ok";
    case "Sắp hết":
      return "is-low";
    default:
      return "is-pending";
  }
}

function getRatioFillClass(status: MaterialStatus): string {
  switch (status) {
    case "Sắp hết":
      return "is-warn";
    case "Chờ giao":
      return "is-pending";
    default:
      return "";
  }
}

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function formatNowMovementStamp(): string {
  const now = new Date();
  const datePart = now.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
  const timePart = now.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${datePart} · ${timePart}`;
}

export default function MaterialsPage({
  project,
  embedded = false,
}: MaterialsPageProps) {
  const [materials, setMaterials] = useState<MaterialItem[]>(() =>
    loadMaterials(),
  );
  const [movements, setMovements] = useState<StockMovement[]>(() =>
    loadMovements(),
  );

  const [activeTab, setActiveTab] = useState<MaterialTab>("all");
  const [inventoryView, setInventoryView] = useState<InventoryView>(
    () => loadAppSettings().materials.defaultView,
  );
  const [categoryFilter, setCategoryFilter] = useState<"all" | MaterialCategory>(
    "all",
  );
  const [hoveredCategory, setHoveredCategory] =
    useState<MaterialCategory | null>(null);
  const [movementFilter, setMovementFilter] = useState<MovementFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("shortage");

  // Slide-over Detail Drawer state
  const [inspectMaterialId, setInspectMaterialId] = useState<number | null>(
    null,
  );
  const [drawerType, setDrawerType] = useState<StockMovementType>("Nhập kho");
  const [drawerQtyInput, setDrawerQtyInput] = useState("10");
  const [drawerNoteInput, setDrawerNoteInput] = useState("");
  const [drawerError, setDrawerError] = useState("");

  // Quick Stock In / Out Modal
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [stockMaterialId, setStockMaterialId] = useState<string>("");
  const [stockType, setStockType] = useState<StockMovementType>("Nhập kho");
  const [stockQtyInput, setStockQtyInput] = useState<string>("10");
  const [stockActor, setStockActor] = useState<string>("KS. Trần Minh Khoa");
  const [stockNote, setStockNote] = useState<string>("");
  const [stockError, setStockError] = useState<string>("");

  // Add / Edit Material Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialItem | null>(null);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<MaterialCategory>(
    () => loadAppSettings().materials.defaultCategory,
  );
  const [formUnit, setFormUnit] = useState(
    () => loadAppSettings().materials.defaultUnit,
  );
  const [formProjectCode, setFormProjectCode] = useState(
    project?.projectCode ?? "HZ-2026",
  );
  const [formPlannedQty, setFormPlannedQty] = useState("100");
  const [formStockQty, setFormStockQty] = useState("60");
  const [formUnitPrice, setFormUnitPrice] = useState("250000");
  const [formSupplier, setFormSupplier] = useState("");
  const [formZone, setFormZone] = useState("");
  const [formEtaDate, setFormEtaDate] = useState("");
  const [formCocqVerified, setFormCocqVerified] = useState(
    () => loadAppSettings().materials.requireCocqByDefault,
  );
  const [formError, setFormError] = useState("");

  // Delete Confirmation Dialog
  const [deletingItem, setDeletingItem] = useState<MaterialItem | null>(null);

  useEffect(() => {
    saveMaterials(materials);
  }, [materials]);

  useEffect(() => {
    saveMovements(movements);
  }, [movements]);

  const scopedMaterials = useMemo(() => {
    if (!project) return materials;
    return materials.filter((item) => item.projectId === project.id);
  }, [materials, project]);

  const scopedMaterialIds = useMemo(
    () => new Set(scopedMaterials.map((item) => item.id)),
    [scopedMaterials],
  );

  const scopedMovements = useMemo(() => {
    if (!project) return movements;
    return movements.filter((mv) => scopedMaterialIds.has(mv.materialId));
  }, [movements, project, scopedMaterialIds]);

  const metrics = useMemo(() => {
    let okCount = 0;
    let lowCount = 0;
    let pendingCount = 0;
    let cocqCount = 0;
    let totalStockValue = 0;
    let totalPlannedValue = 0;

    for (const item of scopedMaterials) {
      const status = computeMaterialStatus(item);
      if (status === "Đủ định mức") okCount += 1;
      else if (status === "Sắp hết") lowCount += 1;
      else pendingCount += 1;

      if (item.cocqVerified) cocqCount += 1;
      totalStockValue += item.stockQty * item.unitPrice;
      totalPlannedValue += item.plannedQty * item.unitPrice;
    }

    const total = scopedMaterials.length;
    console.assert(
      okCount + lowCount + pendingCount === total,
      "Material status totals must reconcile with scoped inventory count",
    );

    const okPct = total > 0 ? Math.round((okCount / total) * 100) : 0;
    const lowPct = total > 0 ? Math.round((lowCount / total) * 100) : 0;
    const pendingPct = total > 0 ? Math.max(0, 100 - okPct - lowPct) : 0;
    const cocqPct = total > 0 ? Math.round((cocqCount / total) * 100) : 0;
    const budgetCoveragePct =
      totalPlannedValue > 0
        ? Math.min(100, Math.round((totalStockValue / totalPlannedValue) * 100))
        : 0;

    return {
      total,
      okCount,
      lowCount,
      pendingCount,
      needActionCount: lowCount + pendingCount,
      okPct,
      lowPct,
      pendingPct,
      cocqCount,
      cocqPct,
      totalStockValue,
      totalPlannedValue,
      budgetCoveragePct,
    };
  }, [scopedMaterials]);

  // Category Donut Breakdown Data
  const categoryChartData = useMemo(() => {
    const totals = new Map<MaterialCategory, { value: number; count: number }>();
    for (const cat of MATERIAL_CATEGORIES) {
      totals.set(cat, { value: 0, count: 0 });
    }

    for (const item of scopedMaterials) {
      const entry = totals.get(item.category) ?? { value: 0, count: 0 };
      const val =
        item.stockQty > 0
          ? item.stockQty * item.unitPrice
          : item.plannedQty * item.unitPrice;
      entry.value += val;
      entry.count += 1;
      totals.set(item.category, entry);
    }

    const sum = Array.from(totals.values()).reduce((s, e) => s + e.value, 0);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;

    const sorted = MATERIAL_CATEGORIES.map((category) => {
      const data = totals.get(category) ?? { value: 0, count: 0 };
      const share = sum > 0 ? (data.value / sum) * 100 : 0;
      return {
        category,
        value: data.value,
        count: data.count,
        share,
        color: CATEGORY_COLORS[category],
      };
    })
      .filter((row) => row.count > 0)
      .sort((a, b) => b.value - a.value);

    let runningOffset = 0;
    const segments = sorted.map((item) => {
      const segLen = (item.share / 100) * circumference;
      const gap = sorted.length > 1 ? 2.5 : 0;
      const dash = Math.max(segLen - gap, 1);
      const offset = runningOffset;
      runningOffset += segLen;
      return {
        ...item,
        dash,
        circumference,
        offset,
      };
    });

    return { segments, totalValue: sum };
  }, [scopedMaterials]);

  // Daily Inbound vs Outbound Bar Plot Data
  const movementSeries = useMemo(() => {
    const dayMap = new Map<
      string,
      { label: string; inbound: number; outbound: number }
    >();

    for (const mv of scopedMovements) {
      const label = mv.timestamp.split(" · ")[0] || mv.timestamp;
      const bucket = dayMap.get(label) ?? { label, inbound: 0, outbound: 0 };
      if (mv.type === "Nhập kho") bucket.inbound += mv.qty;
      else bucket.outbound += mv.qty;
      dayMap.set(label, bucket);
    }

    const rows = Array.from(dayMap.values()).slice(0, 5).reverse();
    const peak = rows.reduce(
      (max, r) => Math.max(max, r.inbound, r.outbound),
      0,
    );
    const niceMax = peak > 0 ? Math.ceil(peak / 20) * 20 : 100;
    const midTick = Math.round(niceMax / 2);

    return { rows, niceMax, midTick };
  }, [scopedMovements]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = scopedMaterials.filter((item) => {
      const status = computeMaterialStatus(item);
      if (activeTab === "needs-action") {
        if (status === "Đủ định mức") return false;
      } else if (
        activeTab !== "all" &&
        activeTab !== "ledger" &&
        status !== activeTab
      ) {
        return false;
      }

      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }

      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q) ||
        item.zone.toLowerCase().includes(q) ||
        item.projectCode.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "shortage") {
        const ratioA = a.plannedQty > 0 ? a.stockQty / a.plannedQty : 1;
        const ratioB = b.plannedQty > 0 ? b.stockQty / b.plannedQty : 1;
        return ratioA - ratioB;
      }
      if (sortBy === "value") {
        return b.stockQty * b.unitPrice - a.stockQty * a.unitPrice;
      }
      if (sortBy === "updated") {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      return a.name.localeCompare(b.name, "vi");
    });
  }, [scopedMaterials, activeTab, categoryFilter, searchQuery, sortBy]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedMovements.filter((mv) => {
      if (movementFilter !== "all" && mv.type !== movementFilter) return false;
      if (!q) return true;
      return (
        mv.materialCode.toLowerCase().includes(q) ||
        mv.materialName.toLowerCase().includes(q) ||
        mv.actor.toLowerCase().includes(q) ||
        mv.note.toLowerCase().includes(q)
      );
    });
  }, [scopedMovements, movementFilter, searchQuery]);

  const inspectItem = useMemo(
    () =>
      scopedMaterials.find((item) => item.id === inspectMaterialId) ?? null,
    [scopedMaterials, inspectMaterialId],
  );

  const inspectMovements = useMemo(() => {
    if (!inspectItem) return [];
    return scopedMovements.filter((mv) => mv.materialId === inspectItem.id);
  }, [inspectItem, scopedMovements]);

  const stockValueFormatted = formatCompactMoney(metrics.totalStockValue);
  const plannedValueFormatted = formatCompactMoney(metrics.totalPlannedValue);

  const activeDonutFocus =
    hoveredCategory ?? (categoryFilter !== "all" ? categoryFilter : null);
  const focusedSegment = categoryChartData.segments.find(
    (s) => s.category === activeDonutFocus,
  );
  const donutCenterCompact = formatCompactMoney(
    focusedSegment ? focusedSegment.value : categoryChartData.totalValue,
  );

  const selectedStockMaterial = useMemo(
    () =>
      scopedMaterials.find((item) => String(item.id) === stockMaterialId) ??
      null,
    [scopedMaterials, stockMaterialId],
  );

  const openInspector = (item: MaterialItem) => {
    const status = computeMaterialStatus(item);
    const defaultType: StockMovementType =
      status === "Đủ định mức" ? "Xuất thi công" : "Nhập kho";
    setInspectMaterialId(item.id);
    setDrawerType(defaultType);
    const shortfall = Math.max(item.plannedQty - item.stockQty, 1);
    setDrawerQtyInput(
      String(defaultType === "Nhập kho" ? Math.min(shortfall, 25) : 5),
    );
    setDrawerNoteInput("");
    setDrawerError("");
  };

  const applyStockAdjustment = (
    target: MaterialItem,
    type: StockMovementType,
    qty: number,
    actor: string,
    note: string,
  ): boolean => {
    if (!Number.isFinite(qty) || qty <= 0) return false;
    if (type === "Xuất thi công" && qty > target.stockQty) return false;

    const nextQty =
      type === "Nhập kho"
        ? target.stockQty + qty
        : Math.max(0, target.stockQty - qty);

    const today = new Date().toISOString().slice(0, 10);

    setMaterials((prev) =>
      prev.map((item) =>
        item.id === target.id
          ? { ...item, stockQty: nextQty, updatedAt: today }
          : item,
      ),
    );

    const newMovement: StockMovement = {
      id: Date.now(),
      materialId: target.id,
      materialCode: target.code,
      materialName: target.name,
      unit: target.unit,
      type,
      qty,
      actor: actor.trim() || "KS. Trần Minh Khoa",
      note:
        note.trim() ||
        (type === "Nhập kho"
          ? "Nhập kho công trường đạt kiểm định đầu vào"
          : "Xuất vật tư cho tổ đội thi công"),
      timestamp: formatNowMovementStamp(),
    };

    setMovements((prev) => [newMovement, ...prev]);
    toast.success(`${type} ${formatQty(qty)} ${target.unit} (${target.code})`);
    return true;
  };

  const handleDrawerStockSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!inspectItem) return;
    const qty = Number(drawerQtyInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setDrawerError("Số lượng phải lớn hơn 0.");
      return;
    }
    if (drawerType === "Xuất thi công" && qty > inspectItem.stockQty) {
      setDrawerError(
        `Vượt quá tồn kho (${formatQty(inspectItem.stockQty)} ${inspectItem.unit}).`,
      );
      return;
    }

    const ok = applyStockAdjustment(
      inspectItem,
      drawerType,
      qty,
      "KS. Trần Minh Khoa",
      drawerNoteInput,
    );
    if (ok) {
      setDrawerNoteInput("");
      setDrawerError("");
    }
  };

  const openStockModal = (
    targetItem?: MaterialItem,
    defaultType: StockMovementType = "Nhập kho",
  ) => {
    const chosen = targetItem ?? scopedMaterials[0] ?? null;
    if (!chosen) {
      toast.info("Hãy thêm ít nhất một mã vật tư trước khi lập phiếu.");
      openCreateModal();
      return;
    }
    setStockMaterialId(String(chosen.id));
    setStockType(defaultType);
    const shortfall = Math.max(chosen.plannedQty - chosen.stockQty, 1);
    setStockQtyInput(
      String(defaultType === "Nhập kho" ? Math.min(shortfall, 25) : 5),
    );
    setStockNote("");
    setStockError("");
    setIsStockModalOpen(true);
  };

  const handleConfirmStockMovement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedStockMaterial) {
      setStockError("Vui lòng chọn vật tư cần cập nhật.");
      return;
    }

    const qty = Number(stockQtyInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setStockError("Số lượng phải lớn hơn 0.");
      return;
    }

    if (stockType === "Xuất thi công" && qty > selectedStockMaterial.stockQty) {
      setStockError(
        `Số lượng xuất vượt quá tồn thực tế (${formatQty(selectedStockMaterial.stockQty)} ${selectedStockMaterial.unit}).`,
      );
      return;
    }

    applyStockAdjustment(
      selectedStockMaterial,
      stockType,
      qty,
      stockActor,
      stockNote,
    );
    setIsStockModalOpen(false);
  };

  const openCreateModal = () => {
    const matSettings = loadAppSettings().materials;
    setEditingItem(null);
    setFormCode("");
    setFormName("");
    setFormCategory(matSettings.defaultCategory);
    setFormUnit(matSettings.defaultUnit);
    setFormProjectCode(project?.projectCode ?? "HZ-2026");
    setFormPlannedQty("100");
    setFormStockQty("50");
    setFormUnitPrice("250000");
    setFormSupplier("");
    setFormZone("");
    setFormEtaDate("");
    setFormCocqVerified(matSettings.requireCocqByDefault);
    setFormError("");
    setIsFormOpen(true);
  };

  const openEditModal = (item: MaterialItem) => {
    setEditingItem(item);
    setFormCode(item.code);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormUnit(item.unit);
    setFormProjectCode(item.projectCode);
    setFormPlannedQty(String(item.plannedQty));
    setFormStockQty(String(item.stockQty));
    setFormUnitPrice(String(item.unitPrice));
    setFormSupplier(item.supplier);
    setFormZone(item.zone);
    setFormEtaDate(item.etaDate ?? "");
    setFormCocqVerified(item.cocqVerified);
    setFormError("");
    setIsFormOpen(true);
  };

  const handleSaveMaterial = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanCode = formCode.trim().toUpperCase();
    const cleanName = formName.trim();
    const plannedQty = Number(formPlannedQty);
    const stockQty = Number(formStockQty);
    const unitPrice = Number(formUnitPrice);

    if (!cleanCode || !cleanName) {
      setFormError("Vui lòng nhập đầy đủ mã vật tư và tên vật tư.");
      return;
    }
    if (!Number.isFinite(plannedQty) || plannedQty <= 0) {
      setFormError("Định mức dự toán phải lớn hơn 0.");
      return;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      setFormError("Số lượng tồn thực tế không hợp lệ.");
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setFormError("Đơn giá không hợp lệ.");
      return;
    }

    const duplicate = materials.some(
      (item) =>
        item.code === cleanCode &&
        item.projectId === (project?.id ?? item.projectId) &&
        item.id !== editingItem?.id,
    );
    if (duplicate) {
      setFormError(`Mã vật tư ${cleanCode} đã tồn tại trong danh mục.`);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    if (editingItem) {
      setMaterials((prev) =>
        prev.map((item) =>
          item.id === editingItem.id
            ? {
                ...item,
                code: cleanCode,
                name: cleanName,
                category: formCategory,
                unit: formUnit.trim() || "Cái",
                projectCode: formProjectCode.trim().toUpperCase() || "HZ-2026",
                plannedQty,
                stockQty,
                unitPrice,
                supplier: formSupplier.trim() || "Đang cập nhật NCC",
                zone: formZone.trim() || "Kho vật tư trung tâm",
                etaDate: formEtaDate.trim() || undefined,
                cocqVerified: formCocqVerified,
                updatedAt: today,
              }
            : item,
        ),
      );
      toast.success(`Đã cập nhật vật tư ${cleanCode}`);
    } else {
      const nextId =
        materials.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const created: MaterialItem = {
        id: nextId,
        projectId: project?.id ?? 1,
        projectCode:
          project?.projectCode ??
          (formProjectCode.trim().toUpperCase() || "HZ-2026"),
        code: cleanCode,
        name: cleanName,
        category: formCategory,
        unit: formUnit.trim() || "Cái",
        plannedQty,
        stockQty,
        unitPrice,
        supplier: formSupplier.trim() || "Đang cập nhật NCC",
        zone: formZone.trim() || "Kho vật tư trung tâm",
        etaDate: formEtaDate.trim() || undefined,
        cocqVerified: formCocqVerified,
        updatedAt: today,
      };
      setMaterials((prev) => [created, ...prev]);
      toast.success(`Đã thêm vật tư ${cleanCode}`);
    }

    setIsFormOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deletingItem) return;
    if (inspectMaterialId === deletingItem.id) {
      setInspectMaterialId(null);
    }
    setMaterials((prev) => prev.filter((item) => item.id !== deletingItem.id));
    toast.success(`Đã xóa vật tư ${deletingItem.code}`);
    setDeletingItem(null);
  };

  const handleToggleCocq = (item: MaterialItem) => {
    const nextVal = !item.cocqVerified;
    setMaterials((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, cocqVerified: nextVal } : m)),
    );
    toast.success(
      nextVal
        ? `Đã xác nhận chứng chỉ CO/CQ cho ${item.code}`
        : `Đã bỏ đánh dấu CO/CQ cho ${item.code}`,
    );
  };

  const handleSeedProjectDefaults = () => {
    if (!project) return;
    const today = new Date().toISOString().slice(0, 10);
    const maxId = materials.reduce((max, item) => Math.max(max, item.id), 0);
    const starterPack: MaterialItem[] = [
      {
        id: maxId + 1,
        projectId: project.id,
        projectCode: project.projectCode,
        code: `VT-BT-${project.id}`,
        name: "Bê tông thương phẩm M350 độ sụt 12±2cm",
        category: "Bê tông & Vữa",
        unit: "m³",
        plannedQty: 260,
        stockQty: 210,
        unitPrice: 1380000,
        supplier: "Bê tông Fico Pan-United",
        zone: "Khu đổ bê tông chính",
        cocqVerified: true,
        updatedAt: today,
      },
      {
        id: maxId + 2,
        projectId: project.id,
        projectCode: project.projectCode,
        code: `VT-THEP-${project.id}`,
        name: "Thép thanh vằn CB400-V D25 (Hòa Phát)",
        category: "Cốt thép & Kết cấu",
        unit: "Tấn",
        plannedQty: 38,
        stockQty: 14,
        unitPrice: 14800000,
        supplier: "Thép Hòa Phát miền Nam",
        zone: "Bãi gia công cốt thép",
        cocqVerified: true,
        etaDate: "2026-11-02",
        updatedAt: today,
      },
      {
        id: maxId + 3,
        projectId: project.id,
        projectCode: project.projectCode,
        code: `VT-ME-${project.id}`,
        name: "Ống luồn dây điện chống cháy Sino SP Ø25",
        category: "Hệ thống M&E",
        unit: "Cây (2.9m)",
        plannedQty: 400,
        stockQty: 0,
        unitPrice: 36000,
        supplier: "Thiết bị điện Sino",
        zone: "Kho kỹ thuật M&E",
        cocqVerified: false,
        etaDate: "2026-11-04",
        updatedAt: today,
      },
    ];
    setMaterials((prev) => [...starterPack, ...prev]);
    toast.success(`Đã nạp bộ định mức mẫu cho ${project.projectCode}`);
  };

  const handleResetDemo = () => {
    const reset = resetMaterialsDemoData();
    setMaterials(reset.materials);
    setMovements(reset.movements);
    setActiveTab("all");
    setCategoryFilter("all");
    setMovementFilter("all");
    setSearchQuery("");
    toast.success("Đã khôi phục dữ liệu vật tư mẫu");
  };

  const handleExportCsv = () => {
    const target =
      filteredMaterials.length > 0 ? filteredMaterials : scopedMaterials;
    if (target.length === 0) {
      toast.info("Không có dữ liệu vật tư để xuất CSV.");
      return;
    }
    exportMaterialsCsv(target);
    toast.success(`Đã xuất ${target.length} dòng ra tệp CSV`);
  };

  const renderStatusPill = (status: MaterialStatus) => (
    <span className={`mp-pill ${getStatusPillClass(status)}`}>
      <span className="mp-dot" aria-hidden="true" />
      {status}
    </span>
  );

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    categoryFilter !== "all" ||
    activeTab !== "all" ||
    movementFilter !== "all";

  return (
    <div className="mp-root" aria-label="Quản lý vật tư công trường">
      {/* 1. Header Row (Standalone H1 vs Clean Embedded Action Bar) */}
      <header className="mp-header">
        <div className="mp-header-copy">
          {embedded && project ? (
            <>
              <h2 className="mp-h2-embedded">
                Kho vật tư &amp; định mức · {project.projectCode}
              </h2>
              <p className="mp-subtitle">
                {metrics.total === 0 ? (
                  "Chưa có hạng mục vật tư nào cho dự án này."
                ) : metrics.needActionCount > 0 ? (
                  <>
                    <strong>{metrics.total} hạng mục</strong> ·{" "}
                    <span className="mp-warn-inline">
                      {metrics.needActionCount} mã cần cấp thêm
                    </span>{" "}
                    · chứng từ CO/CQ đạt <strong>{metrics.cocqPct}%</strong>
                  </>
                ) : (
                  <>
                    Toàn bộ <strong>{metrics.total} hạng mục</strong> đủ định
                    mức thi công · CO/CQ đạt <strong>{metrics.cocqPct}%</strong>
                  </>
                )}
              </p>
            </>
          ) : (
            <>
              <h1 className="mp-h1">Quản lý Vật tư</h1>
              <p className="mp-subtitle">
                {metrics.total === 0 ? (
                  "Chưa có danh mục vật tư — thêm hạng mục đầu tiên để theo dõi định mức."
                ) : metrics.needActionCount > 0 ? (
                  <>
                    Đang theo dõi <strong>{metrics.total} hạng mục</strong> trên
                    công trường ·{" "}
                    <span className="mp-warn-inline">
                      {metrics.needActionCount} mã cần cấp thêm
                    </span>{" "}
                    · CO/CQ đạt <strong>{metrics.cocqPct}%</strong>
                  </>
                ) : (
                  <>
                    Toàn bộ <strong>{metrics.total} hạng mục</strong> đạt đủ
                    định mức thi công · CO/CQ đạt{" "}
                    <strong>{metrics.cocqPct}%</strong>
                  </>
                )}
              </p>
            </>
          )}
        </div>

        <div className="mp-header-actions">
          <button
            type="button"
            className="mp-btn mp-btn-secondary mp-btn-icon"
            onClick={handleExportCsv}
            title="Xuất bảng kiểm kê CSV"
            aria-label="Xuất bảng kiểm kê CSV"
          >
            <Download size={16} />
          </button>
          <button
            type="button"
            className="mp-btn mp-btn-secondary"
            onClick={() => openStockModal()}
          >
            <ArrowDownUp size={15} />
            Phiếu nhập / xuất
          </button>
          <button
            type="button"
            className="mp-btn mp-btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={16} />
            Thêm vật tư
          </button>
        </div>
      </header>

      {/* 2. 3 Spacious KPI Cards with ConstructFriendly Accent Strips */}
      <section className="mp-kpi-grid" aria-label="Tổng quan vật tư">
        <div className="mp-kpi-card">
          <div className="mp-kpi-head">
            <span className="mp-kpi-label">Giá trị tồn thực tế</span>
            <span className="mp-kpi-badge mp-num">
              Đạt {metrics.budgetCoveragePct}% dự toán
            </span>
          </div>
          <div className="mp-kpi-main">
            <span className="mp-kpi-val mp-num">
              {stockValueFormatted.value}
            </span>
            <span className="mp-kpi-unit">{stockValueFormatted.unit}</span>
          </div>
          <div className="mp-kpi-foot">
            <div className="mp-ratio-track is-wide" aria-hidden="true">
              <span
                className="mp-ratio-fill"
                style={{ width: `${metrics.budgetCoveragePct}%` }}
              />
            </div>
            <span className="mp-kpi-sub mp-num">
              Tổng dự toán định mức: {plannedValueFormatted.value}{" "}
              {plannedValueFormatted.unit}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="mp-kpi-card is-neutral-top is-clickable"
          onClick={() => setActiveTab("Đủ định mức")}
        >
          <div className="mp-kpi-head">
            <span className="mp-kpi-label">Mức độ đáp ứng định mức</span>
            <span className="mp-kpi-badge is-pos mp-num">
              {metrics.okPct}% đủ mức
            </span>
          </div>
          <div className="mp-kpi-main">
            <span className="mp-kpi-val mp-num">
              {metrics.okCount} / {metrics.total}
            </span>
            <span className="mp-kpi-unit">hạng mục</span>
          </div>
          <div className="mp-kpi-foot">
            <div className="mp-health-bar" aria-hidden="true">
              {metrics.okPct > 0 && (
                <span
                  className="mp-health-seg is-ok"
                  style={{ width: `${metrics.okPct}%` }}
                />
              )}
              {metrics.lowPct > 0 && (
                <span
                  className="mp-health-seg is-low"
                  style={{ width: `${metrics.lowPct}%` }}
                />
              )}
              {metrics.pendingPct > 0 && (
                <span
                  className="mp-health-seg is-pending"
                  style={{ width: `${metrics.pendingPct}%` }}
                />
              )}
            </div>
            <span className="mp-kpi-sub">
              {metrics.okCount} đủ · {metrics.lowCount} sắp hết ·{" "}
              {metrics.pendingCount} chờ giao
            </span>
          </div>
        </button>

        <button
          type="button"
          className="mp-kpi-card is-warn-top is-clickable"
          onClick={() =>
            setActiveTab(
              metrics.needActionCount > 0 ? "needs-action" : "all",
            )
          }
        >
          <div className="mp-kpi-head">
            <span className="mp-kpi-label">Cần bổ sung &amp; Kiểm định</span>
            <span
              className={`mp-kpi-badge mp-num ${metrics.needActionCount > 0 ? "is-warn" : "is-pos"}`}
            >
              CO/CQ {metrics.cocqPct}%
            </span>
          </div>
          <div className="mp-kpi-main">
            <span className="mp-kpi-val mp-num">{metrics.needActionCount}</span>
            <span className="mp-kpi-unit">mã ưu tiên cấp</span>
          </div>
          <div className="mp-kpi-foot">
            <span className="mp-kpi-sub">
              {metrics.cocqCount}/{metrics.total} hạng mục đã xác nhận CO/CQ
            </span>
          </div>
        </button>
      </section>

      {/* 3. Visual Charts Pair: Category Value Donut + Inbound/Outbound Bar Chart */}
      {scopedMaterials.length > 0 && (
        <section className="mp-charts-grid" aria-label="Phân tích vật tư">
          {/* Left Chart: Category Allocation Donut + Interactive Legend */}
          <article className="mp-chart-card">
            <div className="mp-chart-head">
              <div>
                <h3 className="mp-chart-title">
                  Tỷ trọng giá trị theo nhóm vật tư
                </h3>
                <p className="mp-chart-sub">
                  Bấm vào nhóm bất kỳ để lọc nhanh danh sách bên dưới
                </p>
              </div>
              {categoryFilter !== "all" && (
                <button
                  type="button"
                  className="mp-btn mp-btn-ghost mp-btn-sm"
                  onClick={() => setCategoryFilter("all")}
                >
                  Xem tất cả nhóm
                </button>
              )}
            </div>

            <div className="mp-donut-body">
              <div className="mp-donut-wrap">
                <svg
                  viewBox="0 0 156 156"
                  className="mp-donut-svg"
                  aria-label="Biểu đồ tỷ trọng giá trị theo nhóm vật tư"
                >
                  <circle
                    cx="78"
                    cy="78"
                    r="56"
                    fill="none"
                    stroke="#edf2f4"
                    strokeWidth="18"
                  />
                  {categoryChartData.segments.map((seg) => {
                    const isActive =
                      !activeDonutFocus || activeDonutFocus === seg.category;
                    return (
                      <circle
                        key={seg.category}
                        cx="78"
                        cy="78"
                        r="56"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={
                          activeDonutFocus === seg.category ? "21" : "18"
                        }
                        strokeDasharray={`${seg.dash} ${seg.circumference}`}
                        strokeDashoffset={-seg.offset}
                        opacity={isActive ? 1 : 0.35}
                        className="mp-donut-seg"
                        onMouseEnter={() => setHoveredCategory(seg.category)}
                        onMouseLeave={() => setHoveredCategory(null)}
                        onClick={() =>
                          setCategoryFilter((prev) =>
                            prev === seg.category ? "all" : seg.category,
                          )
                        }
                      />
                    );
                  })}
                </svg>

                <div className="mp-donut-center">
                  <strong className="mp-num">
                    {donutCenterCompact.value} {donutCenterCompact.unit}
                  </strong>
                  <span>
                    {focusedSegment
                      ? `${Math.round(focusedSegment.share)}% · ${focusedSegment.category}`
                      : "Tổng giá trị"}
                  </span>
                </div>
              </div>

              <div className="mp-cat-legend">
                {categoryChartData.segments.map((seg) => {
                  const selected = categoryFilter === seg.category;
                  const compact = formatCompactMoney(seg.value);
                  return (
                    <button
                      key={seg.category}
                      type="button"
                      className={`mp-cat-row ${selected ? "is-active" : ""}`}
                      onMouseEnter={() => setHoveredCategory(seg.category)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      onClick={() =>
                        setCategoryFilter((prev) =>
                          prev === seg.category ? "all" : seg.category,
                        )
                      }
                    >
                      <div className="mp-cat-row-top">
                        <span className="mp-cat-name">
                          <span
                            className="mp-cat-dot"
                            style={{ backgroundColor: seg.color }}
                            aria-hidden="true"
                          />
                          {seg.category}
                        </span>
                        <span className="mp-cat-pct mp-num">
                          {compact.value} {compact.unit} ·{" "}
                          {Math.round(seg.share)}%
                        </span>
                      </div>
                      <div className="mp-cat-track" aria-hidden="true">
                        <span
                          className="mp-cat-fill"
                          style={{
                            width: `${Math.max(4, seg.share)}%`,
                            backgroundColor: seg.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </article>

          {/* Right Chart: Inbound vs Outbound Stock Flow Bar Plot */}
          <article className="mp-chart-card">
            <div className="mp-chart-head">
              <div>
                <h3 className="mp-chart-title">
                  Lưu lượng nhập / xuất gần đây
                </h3>
                <p className="mp-chart-sub">
                  Tổng khối lượng theo ngày lập phiếu công trường
                </p>
              </div>
              <div className="mp-bar-legend">
                <span>
                  <i
                    className="mp-bar-swatch"
                    style={{ backgroundColor: "#deb975" }}
                  />
                  Nhập kho
                </span>
                <span>
                  <i
                    className="mp-bar-swatch"
                    style={{ backgroundColor: "#475569" }}
                  />
                  Xuất dùng
                </span>
              </div>
            </div>

            {movementSeries.rows.length === 0 ? (
              <div className="mp-empty" style={{ padding: "24px 12px" }}>
                <p className="mp-empty-desc">
                  Chưa có phiếu nhập/xuất nào cho dự án này. Hãy lập phiếu đầu
                  tiên để theo dõi biểu đồ biến động.
                </p>
                <button
                  type="button"
                  className="mp-btn mp-btn-soft mp-btn-sm"
                  onClick={() => openStockModal()}
                >
                  Lập phiếu ngay
                </button>
              </div>
            ) : (
              <div className="mp-bar-chart-wrap">
                <svg
                  viewBox="0 0 420 162"
                  className="mp-bar-svg"
                  aria-label="Biểu đồ lưu lượng nhập xuất vật tư"
                >
                  {[
                    { val: movementSeries.niceMax, y: 16 },
                    { val: movementSeries.midTick, y: 75 },
                    { val: 0, y: 134 },
                  ].map((tick) => (
                    <g key={tick.val}>
                      <line
                        x1="36"
                        y1={tick.y}
                        x2="412"
                        y2={tick.y}
                        stroke="#edf2f4"
                        strokeWidth="1"
                      />
                      <text
                        x="30"
                        y={tick.y + 4}
                        textAnchor="end"
                        fill="#5d6974"
                        fontSize="11"
                      >
                        {tick.val}
                      </text>
                    </g>
                  ))}

                  {movementSeries.rows.map((row, idx) => {
                    const count = movementSeries.rows.length;
                    const slotWidth = 376 / count;
                    const cx = 36 + slotWidth * (idx + 0.5);
                    const maxBarHeight = 116;
                    const inH = Math.max(
                      row.inbound > 0 ? 5 : 0,
                      (row.inbound / movementSeries.niceMax) * maxBarHeight,
                    );
                    const outH = Math.max(
                      row.outbound > 0 ? 5 : 0,
                      (row.outbound / movementSeries.niceMax) * maxBarHeight,
                    );

                    return (
                      <g key={row.label}>
                        {inH > 0 && (
                          <>
                            <rect
                              x={cx - 17}
                              y={134 - inH}
                              width="14"
                              height={inH}
                              rx="4"
                              fill="#deb975"
                            />
                            <text
                              x={cx - 10}
                              y={129 - inH}
                              textAnchor="middle"
                              fill="#855f1b"
                              fontSize="11"
                              fontWeight="600"
                            >
                              {formatQty(row.inbound)}
                            </text>
                          </>
                        )}
                        {outH > 0 && (
                          <>
                            <rect
                              x={cx + 3}
                              y={134 - outH}
                              width="14"
                              height={outH}
                              rx="4"
                              fill="#475569"
                            />
                            <text
                              x={cx + 10}
                              y={129 - outH}
                              textAnchor="middle"
                              fill="#334155"
                              fontSize="11"
                              fontWeight="600"
                            >
                              {formatQty(row.outbound)}
                            </text>
                          </>
                        )}
                        <text
                          x={cx}
                          y="153"
                          textAnchor="middle"
                          fill="#5d6974"
                          fontSize="11.5"
                        >
                          {row.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </article>
        </section>
      )}

      {/* 4. Unified Elevated Shopify/Procore Table & Ledger Panel */}
      <section className="mp-panel" aria-label="Bảng kiểm kê và nhật ký vật tư">
        {/* Tabs Strip */}
        <div className="mp-tabs-bar">
          <div className="mp-tabs-list" role="tablist">
            {(
              [
                { key: "all", label: "Tất cả", count: metrics.total },
                {
                  key: "needs-action",
                  label: "Cần bổ sung",
                  count: metrics.needActionCount,
                },
                {
                  key: "Đủ định mức",
                  label: "Đủ định mức",
                  count: metrics.okCount,
                },
                { key: "Sắp hết", label: "Sắp hết", count: metrics.lowCount },
                {
                  key: "Chờ giao",
                  label: "Chờ giao",
                  count: metrics.pendingCount,
                },
                {
                  key: "ledger",
                  label: "Nhật ký xuất nhập",
                  count: scopedMovements.length,
                },
              ] as { key: MaterialTab; label: string; count: number }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`mp-tab ${activeTab === tab.key ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.key)}
              >
                <span>{tab.label}</span>
                <span className="mp-tab-count mp-num">{tab.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Clean Toolbar */}
        <div className="mp-toolbar">
          <div className="mp-toolbar-left">
            <div className="mp-search-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className="mp-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "ledger"
                    ? "Tìm mã vật tư, kỹ sư, ghi chú..."
                    : "Tìm mã, tên vật tư, phân khu, NCC..."
                }
                aria-label="Tìm kiếm vật tư"
              />
            </div>

            {activeTab === "ledger" ? (
              <Select
                value={movementFilter}
                onValueChange={(v) => {
                  if (v) setMovementFilter(v as MovementFilter);
                }}
              >
                <SelectTrigger
                  className="mp-select-trigger"
                  aria-label="Lọc loại phiếu"
                >
                  <SelectValue>
                    {movementFilter === "all" ? "Tất cả phiếu" : movementFilter}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  className="mp-select-menu"
                  align="start"
                  alignItemWithTrigger={false}
                  sideOffset={6}
                >
                  <SelectItem className="mp-select-item" value="all">
                    Tất cả phiếu
                  </SelectItem>
                  <SelectItem className="mp-select-item" value="Nhập kho">
                    Nhập kho
                  </SelectItem>
                  <SelectItem className="mp-select-item" value="Xuất thi công">
                    Xuất thi công
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Select
                value={categoryFilter}
                onValueChange={(v) => {
                  if (v) setCategoryFilter(v as "all" | MaterialCategory);
                }}
              >
                <SelectTrigger
                  className="mp-select-trigger"
                  aria-label="Lọc nhóm vật tư"
                >
                  <SelectValue>
                    <span className="flex items-center gap-2">
                      {categoryFilter !== "all" && (
                        <span
                          className="size-2 shrink-0 rounded-[2px]"
                          style={{
                            backgroundColor: CATEGORY_COLORS[categoryFilter],
                          }}
                        />
                      )}
                      <span>
                        {categoryFilter === "all" ? "Tất cả nhóm" : categoryFilter}
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  className="mp-select-menu"
                  align="start"
                  alignItemWithTrigger={false}
                  sideOffset={6}
                >
                  <SelectItem className="mp-select-item" value="all">
                    <span className="size-2 shrink-0 rounded-[2px] bg-[#8c8f94]" />
                    <span>Tất cả nhóm</span>
                  </SelectItem>
                  {MATERIAL_CATEGORIES.map((cat) => (
                    <SelectItem
                      className="mp-select-item"
                      value={cat}
                      key={cat}
                    >
                      <span
                        className="size-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                      />
                      <span>{cat}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="mp-toolbar-right">
            <span className="mp-count-text mp-num">
              {activeTab === "ledger"
                ? `${filteredMovements.length} phiếu`
                : `${filteredMaterials.length}/${scopedMaterials.length} hạng mục`}
            </span>

            {activeTab !== "ledger" && (
              <>
                <Select
                  value={sortBy}
                  onValueChange={(v) => {
                    if (v) setSortBy(v as SortOption);
                  }}
                >
                  <SelectTrigger
                    className="mp-select-trigger"
                    aria-label="Sắp xếp vật tư"
                  >
                    <SelectValue>{SORT_LABELS[sortBy]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    className="mp-select-menu"
                    align="end"
                    alignItemWithTrigger={false}
                    sideOffset={6}
                  >
                    {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                      <SelectItem
                        className="mp-select-item"
                        value={key}
                        key={key}
                      >
                        {SORT_LABELS[key]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div
                  className="mp-view-switch"
                  role="group"
                  aria-label="Chuyển kiểu hiển thị"
                >
                  <button
                    type="button"
                    className={`mp-view-btn ${inventoryView === "table" ? "is-active" : ""}`}
                    onClick={() => setInventoryView("table")}
                    title="Xem dạng bảng"
                    aria-label="Xem dạng bảng"
                  >
                    <Table2 size={15} />
                  </button>
                  <button
                    type="button"
                    className={`mp-view-btn ${inventoryView === "cards" ? "is-active" : ""}`}
                    onClick={() => setInventoryView("cards")}
                    title="Xem dạng thẻ"
                    aria-label="Xem dạng thẻ"
                  >
                    <LayoutGrid size={15} />
                  </button>
                </div>
              </>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                className="mp-btn mp-btn-ghost"
                onClick={() => {
                  setActiveTab("all");
                  setCategoryFilter("all");
                  setMovementFilter("all");
                  setSearchQuery("");
                }}
              >
                Xóa lọc
              </button>
            )}

            {!embedded && (
              <button
                type="button"
                className="mp-btn mp-btn-ghost"
                onClick={handleResetDemo}
                title="Khôi phục dữ liệu mẫu"
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Content Body */}
        {activeTab === "ledger" ? (
          filteredMovements.length === 0 ? (
            <div className="mp-empty">
              <p className="mp-empty-title">Chưa có phiếu xuất nhập phù hợp</p>
              <p className="mp-empty-desc">
                Thử đổi điều kiện tìm kiếm hoặc tạo phiếu nhập/xuất kho mới.
              </p>
              <div className="mp-empty-actions">
                <button
                  type="button"
                  className="mp-btn mp-btn-primary"
                  onClick={() => openStockModal()}
                >
                  <ArrowDownUp size={15} />
                  Lập phiếu mới
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mp-table-wrap mp-table-desktop">
                <table className="mp-table">
                  <thead>
                    <tr>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Vật tư</th>
                      <th scope="col">Loại phiếu</th>
                      <th scope="col" className="is-num">
                        Số lượng
                      </th>
                      <th scope="col">Kỹ sư &amp; Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.map((mv) => {
                      const isInbound = mv.type === "Nhập kho";
                      const linkedItem = scopedMaterials.find(
                        (m) => m.id === mv.materialId,
                      );
                      return (
                        <tr
                          key={mv.id}
                          onClick={() => {
                            if (linkedItem) openInspector(linkedItem);
                          }}
                        >
                          <td className="mp-num">{mv.timestamp}</td>
                          <td>
                            <span className="mp-id-name">
                              {mv.materialName}
                            </span>
                            <div className="mp-id-sub">
                              <span className="mp-code-text mp-mono">
                                {mv.materialCode}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`mp-pill ${isInbound ? "is-ok" : "is-low"}`}
                            >
                              <span className="mp-dot" aria-hidden="true" />
                              {mv.type}
                            </span>
                          </td>
                          <td className="is-num mp-num">
                            <span
                              className={
                                isInbound ? "mp-delta-in" : "mp-delta-out"
                              }
                            >
                              {isInbound ? "+" : "-"}
                              {formatQty(mv.qty)}
                            </span>{" "}
                            {mv.unit}
                          </td>
                          <td>
                            <span className="mp-supplier-name">{mv.actor}</span>
                            <span className="mp-supplier-sub">{mv.note}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mp-mobile-list">
                {filteredMovements.map((mv) => {
                  const isInbound = mv.type === "Nhập kho";
                  return (
                    <div className="mp-mobile-row" key={mv.id}>
                      <div className="mp-mobile-top">
                        <div>
                          <span className="mp-id-name">{mv.materialName}</span>
                          <div className="mp-id-sub">
                            <span className="mp-code-text mp-mono">
                              {mv.materialCode}
                            </span>
                            <span>· {mv.timestamp}</span>
                          </div>
                        </div>
                        <span
                          className={`mp-pill ${isInbound ? "is-ok" : "is-low"}`}
                        >
                          <span className="mp-dot" aria-hidden="true" />
                          {isInbound ? "+" : "-"}
                          {formatQty(mv.qty)} {mv.unit}
                        </span>
                      </div>
                      <div className="mp-mobile-bottom">
                        <span>
                          {mv.actor} · {mv.note}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )
        ) : filteredMaterials.length === 0 ? (
          <div className="mp-empty">
            {scopedMaterials.length === 0 && project ? (
              <>
                <p className="mp-empty-title">
                  Chưa có vật tư cho dự án {project.projectCode}
                </p>
                <p className="mp-empty-desc">
                  Thêm vật tư thực tế hoặc nạp nhanh bộ định mức mẫu để theo dõi
                  biểu đồ và nhập xuất kho ngay.
                </p>
                <div className="mp-empty-actions">
                  <button
                    type="button"
                    className="mp-btn mp-btn-secondary"
                    onClick={handleSeedProjectDefaults}
                  >
                    <Package size={15} />
                    Nạp định mức mẫu
                  </button>
                  <button
                    type="button"
                    className="mp-btn mp-btn-primary"
                    onClick={openCreateModal}
                  >
                    <Plus size={15} />
                    Thêm vật tư đầu tiên
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mp-empty-title">
                  Không tìm thấy vật tư khớp bộ lọc
                </p>
                <p className="mp-empty-desc">
                  Hãy xóa bộ lọc hoặc chuyển về tab Tất cả để hiển thị toàn bộ
                  danh mục vật tư.
                </p>
                <div className="mp-empty-actions">
                  <button
                    type="button"
                    className="mp-btn mp-btn-secondary"
                    onClick={() => {
                      setActiveTab("all");
                      setCategoryFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Đặt lại bộ lọc
                  </button>
                </div>
              </>
            )}
          </div>
        ) : inventoryView === "table" ? (
          /* Clean Spacious 1-Line Shopify/Procore Inventory Table */
          <>
            <div className="mp-table-wrap mp-table-desktop">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th scope="col">Vật tư</th>
                    <th scope="col">Nhà cung cấp</th>
                    <th scope="col" className="is-num">
                      Tồn / Định mức
                    </th>
                    <th scope="col" className="is-num">
                      Giá trị tồn
                    </th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col" className="is-num">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMaterials.map((item) => {
                    const status = computeMaterialStatus(item);
                    const ratioRaw =
                      item.plannedQty > 0
                        ? Math.round((item.stockQty / item.plannedQty) * 100)
                        : 100;
                    const barWidth = Math.max(0, Math.min(100, ratioRaw));

                    return (
                      <tr key={item.id} onClick={() => openInspector(item)}>
                        <td>
                          <div className="mp-id-cell">
                            <span
                              className={`mp-cat-tile ${getCategoryTileClass(item.category)}`}
                            >
                              {renderCategoryIcon(item.category)}
                            </span>
                            <div className="mp-id-copy">
                              <div className="mp-id-title-row">
                                <span className="mp-id-name" title={item.name}>
                                  {item.name}
                                </span>
                                {item.cocqVerified && (
                                  <ShieldCheck
                                    size={14}
                                    className="mp-cocq-icon"
                                    aria-label="Đã xác nhận CO/CQ"
                                  />
                                )}
                              </div>
                              <div className="mp-id-sub">
                                <span className="mp-code-text mp-mono">
                                  {item.code}
                                </span>
                                <span>· {item.zone}</span>
                                {!embedded && (
                                  <span className="mp-mono">
                                    · {item.projectCode}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span className="mp-supplier-name">
                            {item.supplier}
                          </span>
                          <span className="mp-supplier-sub">
                            {item.etaDate
                              ? `Giao tiếp: ${formatShortDate(item.etaDate)}`
                              : item.category}
                          </span>
                        </td>

                        <td className="is-num">
                          <div className="mp-qty-stack">
                            <span className="mp-qty-text mp-num">
                              <strong>{formatQty(item.stockQty)}</strong> /{" "}
                              {formatQty(item.plannedQty)} {item.unit}
                            </span>
                            <span className="mp-ratio-track" aria-hidden="true">
                              <span
                                className={`mp-ratio-fill ${getRatioFillClass(status)}`}
                                style={{ width: `${barWidth}%` }}
                              />
                            </span>
                          </div>
                        </td>

                        <td className="is-num mp-num">
                          <strong>
                            {formatVnd(item.stockQty * item.unitPrice)}
                          </strong>
                        </td>

                        <td>{renderStatusPill(status)}</td>

                        <td
                          className="is-num"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="mp-row-actions">
                            <button
                              type="button"
                              className="mp-btn mp-btn-soft mp-btn-sm"
                              onClick={() =>
                                openStockModal(
                                  item,
                                  status === "Đủ định mức"
                                    ? "Xuất thi công"
                                    : "Nhập kho",
                                )
                              }
                            >
                              Nhập / Xuất
                            </button>
                            <button
                              type="button"
                              className="mp-icon-btn"
                              onClick={() => openEditModal(item)}
                              title="Chỉnh sửa"
                              aria-label={`Chỉnh sửa ${item.name}`}
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mp-mobile-list">
              {filteredMaterials.map((item) => {
                const status = computeMaterialStatus(item);
                const ratioRaw =
                  item.plannedQty > 0
                    ? Math.round((item.stockQty / item.plannedQty) * 100)
                    : 100;
                return (
                  <div
                    className="mp-mobile-row"
                    key={item.id}
                    onClick={() => openInspector(item)}
                  >
                    <div className="mp-mobile-top">
                      <div>
                        <span className="mp-id-name">{item.name}</span>
                        <div className="mp-id-sub">
                          <span className="mp-code-text mp-mono">
                            {item.code}
                          </span>
                          <span>· {item.zone}</span>
                        </div>
                      </div>
                      {renderStatusPill(status)}
                    </div>
                    <div className="mp-mobile-bottom">
                      <span className="mp-num">
                        <strong>{formatQty(item.stockQty)}</strong>/
                        {formatQty(item.plannedQty)} {item.unit} ({ratioRaw}%)
                      </span>
                      <div
                        className="mp-row-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="mp-btn mp-btn-soft mp-btn-sm"
                          onClick={() => openStockModal(item)}
                        >
                          Nhập / Xuất
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Clean Optional Cards Grid (Zero Nested Gray Boxes) */
          <div className="mp-cards-wrap">
            {filteredMaterials.map((item) => {
              const status = computeMaterialStatus(item);
              const ratioRaw =
                item.plannedQty > 0
                  ? Math.round((item.stockQty / item.plannedQty) * 100)
                  : 100;
              const barWidth = Math.max(0, Math.min(100, ratioRaw));

              return (
                <article
                  key={item.id}
                  className="mp-card"
                  onClick={() => openInspector(item)}
                >
                  <div className="mp-card-head">
                    <div className="mp-id-cell">
                      <span
                        className={`mp-cat-tile ${getCategoryTileClass(item.category)}`}
                      >
                        {renderCategoryIcon(item.category)}
                      </span>
                      <div className="mp-id-copy">
                        <span className="mp-code-text mp-mono">
                          {item.code}
                        </span>
                        <span className="mp-supplier-sub">{item.zone}</span>
                      </div>
                    </div>
                    {renderStatusPill(status)}
                  </div>

                  <h4 className="mp-card-title">{item.name}</h4>

                  <div className="mp-card-meter">
                    <div className="mp-card-meter-row mp-num">
                      <span>
                        <strong>{formatQty(item.stockQty)}</strong> /{" "}
                        {formatQty(item.plannedQty)} {item.unit}
                      </span>
                      <span>{ratioRaw}%</span>
                    </div>
                    <div className="mp-ratio-track is-wide" aria-hidden="true">
                      <span
                        className={`mp-ratio-fill ${getRatioFillClass(status)}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="mp-card-foot">
                    <span className="mp-supplier-name mp-num">
                      {formatVnd(item.stockQty * item.unitPrice)}
                    </span>
                    <div
                      className="mp-row-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="mp-btn mp-btn-soft mp-btn-sm"
                        onClick={() => openStockModal(item)}
                      >
                        Nhập / Xuất
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Slide-Over Detail Sheet */}
      <Sheet
        open={Boolean(inspectItem)}
        onOpenChange={(open) => {
          if (!open) setInspectMaterialId(null);
        }}
      >
        <SheetContent side="right" className="mp-drawer-sheet">
          {inspectItem && (
            <>
              <SheetHeader className="mp-drawer-head">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#5d5f60]">
                    {renderCategoryIcon(inspectItem.category, 15)}
                    <code className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-1.5 py-0.5 text-[12px] font-medium text-[#131416]">
                      {inspectItem.code}
                    </code>
                    <span>·</span>
                    <span>{inspectItem.category}</span>
                  </div>
                  {renderStatusPill(computeMaterialStatus(inspectItem))}
                </div>
                <SheetTitle className="mp-drawer-title">
                  {inspectItem.name}
                </SheetTitle>
                <SheetDescription>
                  Dự án {inspectItem.projectCode} · {inspectItem.zone}
                </SheetDescription>
              </SheetHeader>

              <div className="mp-drawer-body">
                {(() => {
                  const status = computeMaterialStatus(inspectItem);
                  const ratioRaw =
                    inspectItem.plannedQty > 0
                      ? Math.round(
                          (inspectItem.stockQty / inspectItem.plannedQty) * 100,
                        )
                      : 100;
                  const barWidth = Math.max(0, Math.min(100, ratioRaw));
                  const shortfall =
                    inspectItem.plannedQty - inspectItem.stockQty;
                  return (
                    <div className="mp-drawer-gauge">
                      <div className="mp-card-meter-row mp-num">
                        <span>
                          Tồn thực tế:{" "}
                          <strong>{formatQty(inspectItem.stockQty)}</strong> /{" "}
                          {formatQty(inspectItem.plannedQty)} {inspectItem.unit}
                        </span>
                        <strong>{ratioRaw}%</strong>
                      </div>
                      <div
                        className="mp-ratio-track is-wide"
                        aria-hidden="true"
                      >
                        <span
                          className={`mp-ratio-fill ${getRatioFillClass(status)}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <div className="mp-card-meter-row">
                        <span>
                          {shortfall > 0
                            ? `Còn thiếu ${formatQty(shortfall)} ${inspectItem.unit}`
                            : "Đạt đủ định mức dự toán"}
                        </span>
                        <strong className="mp-num">
                          {formatVnd(
                            inspectItem.stockQty * inspectItem.unitPrice,
                          )}
                        </strong>
                      </div>
                    </div>
                  );
                })()}

                <div className="mp-spec-grid">
                  <div className="mp-spec-box">
                    <small>Nhà cung cấp</small>
                    <strong>{inspectItem.supplier}</strong>
                  </div>
                  <div className="mp-spec-box">
                    <small>Khu vực tập kết</small>
                    <strong>{inspectItem.zone}</strong>
                  </div>
                  <div className="mp-spec-box">
                    <small>Đơn giá dự toán</small>
                    <strong className="mp-num">
                      {formatVnd(inspectItem.unitPrice)} / {inspectItem.unit}
                    </strong>
                  </div>
                  <div className="mp-spec-box">
                    <small>Chứng từ CO/CQ</small>
                    <button
                      type="button"
                      className="mp-btn mp-btn-ghost mp-btn-sm"
                      style={{ paddingLeft: 0, justifyContent: "flex-start" }}
                      onClick={() => handleToggleCocq(inspectItem)}
                    >
                      <strong>
                        {inspectItem.cocqVerified
                          ? "Đã xác nhận CO/CQ"
                          : "Chưa duyệt (Bấm xác nhận)"}
                      </strong>
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleDrawerStockSubmit}
                  className="mp-drawer-section"
                >
                  <h3 className="mp-drawer-section-title">
                    Cập nhật nhanh nhập / xuất kho
                  </h3>
                  <div className="mp-seg-track">
                    {(["Nhập kho", "Xuất thi công"] as StockMovementType[]).map(
                      (type) => (
                        <button
                          key={type}
                          type="button"
                          className={`mp-seg-btn ${drawerType === type ? "is-active" : ""}`}
                          onClick={() => {
                            setDrawerType(type);
                            setDrawerError("");
                          }}
                        >
                          {type}
                        </button>
                      ),
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[120px_1fr]">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      className="mp-input mp-num"
                      value={drawerQtyInput}
                      onChange={(e) => {
                        setDrawerQtyInput(e.target.value);
                        setDrawerError("");
                      }}
                      aria-label="Số lượng cập nhật"
                    />
                    <input
                      type="text"
                      className="mp-input"
                      value={drawerNoteInput}
                      onChange={(e) => setDrawerNoteInput(e.target.value)}
                      placeholder="Ghi chú biên bản hoặc khu vực..."
                    />
                  </div>

                  {drawerError && (
                    <span className="mp-warn-inline" role="alert">
                      {drawerError}
                    </span>
                  )}

                  <button type="submit" className="mp-btn mp-btn-primary">
                    Xác nhận {drawerType.toLowerCase()}
                  </button>
                </form>

                <div className="mp-drawer-section">
                  <h3 className="mp-drawer-section-title">
                    Lịch sử xuất nhập ({inspectMovements.length})
                  </h3>
                  {inspectMovements.length === 0 ? (
                    <span className="mp-kpi-sub">
                      Chưa ghi nhận phiếu nhập/xuất nào cho mã vật tư này.
                    </span>
                  ) : (
                    <div className="mp-timeline-list">
                      {inspectMovements.map((mv) => {
                        const isInbound = mv.type === "Nhập kho";
                        return (
                          <div className="mp-timeline-item" key={mv.id}>
                            <div className="mp-timeline-copy">
                              <strong>
                                {mv.type} · {mv.actor}
                              </strong>
                              <span>{mv.note}</span>
                              <span className="mp-num">{mv.timestamp}</span>
                            </div>
                            <span
                              className={`mp-num ${isInbound ? "mp-delta-in" : "mp-delta-out"}`}
                            >
                              {isInbound ? "+" : "-"}
                              {formatQty(mv.qty)} {mv.unit}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="mp-drawer-foot">
                <button
                  type="button"
                  className="mp-btn mp-btn-secondary mp-btn-sm"
                  onClick={() => {
                    const target = inspectItem;
                    setInspectMaterialId(null);
                    openEditModal(target);
                  }}
                >
                  <Pencil size={14} />
                  Chỉnh sửa thông số
                </button>
                <button
                  type="button"
                  className="mp-btn mp-btn-ghost mp-btn-sm"
                  onClick={() => setDeletingItem(inspectItem)}
                >
                  <Trash2 size={14} />
                  Xóa mã vật tư
                </button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Modal 1: Quick Stock In / Out */}
      <Dialog open={isStockModalOpen} onOpenChange={setIsStockModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Lập phiếu nhập / xuất vật tư</DialogTitle>
            <DialogDescription>
              Ghi nhận biến động tồn kho công trường và đồng bộ vào biểu đồ,
              nhật ký.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleConfirmStockMovement}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-4">
              <div className="mp-field-group">
                <span className="mp-field-label">Loại phiếu</span>
                <div className="mp-seg-track">
                  {(["Nhập kho", "Xuất thi công"] as StockMovementType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        className={`mp-seg-btn ${stockType === type ? "is-active" : ""}`}
                        onClick={() => {
                          setStockType(type);
                          setStockError("");
                        }}
                      >
                        {type}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="mp-field-group">
                <label className="mp-field-label" htmlFor="stock-material-select">
                  Vật tư
                </label>
                <Select
                  value={stockMaterialId}
                  onValueChange={(v) => {
                    if (v) {
                      setStockMaterialId(v);
                      setStockError("");
                    }
                  }}
                >
                  <SelectTrigger
                    id="stock-material-select"
                    className="mp-select-trigger is-full"
                  >
                    <SelectValue>
                      {selectedStockMaterial
                        ? `${selectedStockMaterial.code} · ${selectedStockMaterial.name}`
                        : "Chọn vật tư"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    className="mp-select-menu"
                    align="start"
                    alignItemWithTrigger={false}
                    sideOffset={6}
                  >
                    {scopedMaterials.map((item) => (
                      <SelectItem
                        key={item.id}
                        className="mp-select-item"
                        value={String(item.id)}
                      >
                        {item.code} · {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedStockMaterial && (
                  <span className="mp-kpi-sub mp-num">
                    Hiện có: {formatQty(selectedStockMaterial.stockQty)} /{" "}
                    {formatQty(selectedStockMaterial.plannedQty)}{" "}
                    {selectedStockMaterial.unit}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="mp-field-group">
                  <label className="mp-field-label" htmlFor="stock-qty-input">
                    Số lượng{" "}
                    {selectedStockMaterial
                      ? `(${selectedStockMaterial.unit})`
                      : ""}
                  </label>
                  <input
                    id="stock-qty-input"
                    type="number"
                    step="any"
                    min="0.01"
                    className="mp-input mp-num"
                    value={stockQtyInput}
                    onChange={(e) => {
                      setStockQtyInput(e.target.value);
                      setStockError("");
                    }}
                  />
                </div>

                <div className="mp-field-group">
                  <label className="mp-field-label" htmlFor="stock-actor-input">
                    Kỹ sư lập phiếu
                  </label>
                  <input
                    id="stock-actor-input"
                    type="text"
                    className="mp-input"
                    value={stockActor}
                    onChange={(e) => setStockActor(e.target.value)}
                  />
                </div>
              </div>

              <div className="mp-field-group">
                <label className="mp-field-label" htmlFor="stock-note-input">
                  Ghi chú nghiệm thu / khu vực thi công
                </label>
                <input
                  id="stock-note-input"
                  type="text"
                  className="mp-input"
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="VD: Nhập xe bồn đợt 3, kèm biên bản CO/CQ"
                />
              </div>

              {stockError && (
                <p
                  className="rounded-[6px] border border-[#f5c2be] bg-[#ffedea] px-3 py-2 text-[12.5px] font-medium text-[#831c1e]"
                  role="alert"
                >
                  {stockError}
                </p>
              )}
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="mp-btn mp-btn-secondary mp-btn-dialog"
                onClick={() => setIsStockModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="mp-btn mp-btn-primary mp-btn-dialog"
              >
                Xác nhận {stockType.toLowerCase()}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Create / Edit Material */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        {(() => {
          const parsedStock = Math.max(0, Number(formStockQty) || 0);
          const parsedPlanned = Math.max(0, Number(formPlannedQty) || 0);
          const parsedPrice = Math.max(0, Number(formUnitPrice) || 0);
          const liveStatus = computeMaterialStatus({
            stockQty: parsedStock,
            plannedQty: parsedPlanned,
          });
          const liveStatusClass =
            liveStatus === "Đủ định mức"
              ? "is-ok"
              : liveStatus === "Sắp hết"
                ? "is-low"
                : "is-wait";
          const fillPct =
            parsedPlanned > 0
              ? Math.min(100, Math.round((parsedStock / parsedPlanned) * 100))
              : 0;
          const stockValue = parsedStock * parsedPrice;
          const catColor = CATEGORY_COLORS[formCategory];

          return (
            <DialogContent
              className="mp-edit-modal sm:max-w-[680px]"
              data-mode={editingItem ? "edit" : "create"}
            >
              <DialogHeader className="mp-edit-modal__header">
                <div className="flex items-start gap-3">
                  <span
                    className="mp-edit-modal__icon-mark"
                    style={{
                      borderColor: catColor,
                      color: catColor,
                    }}
                    aria-hidden="true"
                  >
                    <Package size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle>
                        {editingItem
                          ? "Chỉnh sửa thông tin vật tư"
                          : "Thêm vật tư mới"}
                      </DialogTitle>
                      {formCode.trim() && (
                        <span className="mp-edit-modal__code-badge mp-num">
                          {formCode.trim().toUpperCase()}
                        </span>
                      )}
                      <span
                        className={`mp-edit-modal__status-pill ${liveStatusClass}`}
                      >
                        {liveStatus}
                      </span>
                    </div>
                    <DialogDescription className="mt-1">
                      Thiết lập định mức dự toán, đơn giá và vị trí tập kết vật
                      tư tại công trường.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <form
                onSubmit={handleSaveMaterial}
                className="flex min-h-0 flex-1 flex-col"
              >
                <DialogBody className="flex flex-col gap-3.5">
                  {/* Section 1: Material Identity */}
                  <div className="mp-modal-section" data-tone="identity">
                    <div className="mp-modal-section__head">
                      <span
                        className="mp-modal-section__icon"
                        aria-hidden="true"
                      >
                        <Package size={14} />
                      </span>
                      <span>Thông tin vật tư &amp; phân loại</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-code-input"
                        >
                          Mã vật tư
                        </label>
                        <div className="mp-input-wrap">
                          <Hash size={14} aria-hidden="true" />
                          <input
                            id="mat-code-input"
                            type="text"
                            className="mp-input mp-num"
                            value={formCode}
                            onChange={(e) => {
                              setFormCode(e.target.value);
                              setFormError("");
                            }}
                            placeholder="VD: VT-THEP-D20"
                          />
                        </div>
                      </div>

                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-category-select"
                        >
                          Nhóm vật tư
                        </label>
                        <Select
                          value={formCategory}
                          onValueChange={(v) => {
                            if (v) setFormCategory(v as MaterialCategory);
                          }}
                        >
                          <SelectTrigger
                            id="mat-category-select"
                            className="mp-select-trigger is-full bg-white"
                          >
                            <SelectValue>
                              <span className="flex items-center gap-2">
                                <span
                                  className="size-2 shrink-0 rounded-[2px]"
                                  style={{ backgroundColor: catColor }}
                                />
                                <span>{formCategory}</span>
                              </span>
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent
                            className="mp-select-menu"
                            align="start"
                            alignItemWithTrigger={false}
                            sideOffset={6}
                          >
                            {MATERIAL_CATEGORIES.map((cat) => (
                              <SelectItem
                                className="mp-select-item"
                                value={cat}
                                key={cat}
                              >
                                <span
                                  className="size-2 shrink-0 rounded-[2px]"
                                  style={{
                                    backgroundColor: CATEGORY_COLORS[cat],
                                  }}
                                />
                                <span>{cat}</span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="mp-field-group">
                      <label
                        className="mp-field-label"
                        htmlFor="mat-name-input"
                      >
                        Tên vật tư / Quy cách kỹ thuật
                      </label>
                      <input
                        id="mat-name-input"
                        type="text"
                        className="mp-input"
                        value={formName}
                        onChange={(e) => {
                          setFormName(e.target.value);
                          setFormError("");
                        }}
                        placeholder="VD: Thép thanh vằn CB400-V D20 (Hòa Phát)"
                      />
                    </div>
                  </div>

                  {/* Section 2: Quota & Pricing */}
                  <div className="mp-modal-section" data-tone="quota">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="mp-modal-section__head">
                        <span
                          className="mp-modal-section__icon"
                          aria-hidden="true"
                        >
                          <Scale size={14} />
                        </span>
                        <span>Định mức &amp; giá trị dự toán</span>
                      </div>
                      <span className="mp-value-preview mp-num">
                        <Wallet size={12} aria-hidden="true" />
                        <span>
                          Giá trị kho:{" "}
                          <strong>{formatVnd(stockValue)}</strong>
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-unit-input"
                        >
                          Đơn vị tính
                        </label>
                        <input
                          id="mat-unit-input"
                          type="text"
                          className="mp-input"
                          value={formUnit}
                          onChange={(e) => setFormUnit(e.target.value)}
                          placeholder="Tấn, m³, Bao..."
                        />
                      </div>

                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-stock-input"
                        >
                          Thực nhận tại kho
                        </label>
                        <input
                          id="mat-stock-input"
                          type="number"
                          min="0"
                          step="any"
                          className="mp-input mp-num"
                          value={formStockQty}
                          onChange={(e) => setFormStockQty(e.target.value)}
                        />
                      </div>

                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-planned-input"
                        >
                          Định mức dự toán
                        </label>
                        <input
                          id="mat-planned-input"
                          type="number"
                          min="0.01"
                          step="any"
                          className="mp-input mp-num"
                          value={formPlannedQty}
                          onChange={(e) => setFormPlannedQty(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="mp-modal-progress-box">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-medium text-[#475569]">
                          Tỷ lệ đáp ứng định mức
                        </span>
                        <span className="mp-num font-bold text-[#1d4ed8]">
                          {fillPct}%
                        </span>
                      </div>
                      <div
                        className="mp-modal-progress-track"
                        aria-hidden="true"
                      >
                        <span
                          className={liveStatusClass}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-price-input"
                        >
                          Đơn giá (VNĐ)
                        </label>
                        <input
                          id="mat-price-input"
                          type="number"
                          min="0"
                          className="mp-input mp-num"
                          value={formUnitPrice}
                          onChange={(e) => setFormUnitPrice(e.target.value)}
                        />
                      </div>

                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-project-input"
                        >
                          Mã dự án
                        </label>
                        <input
                          id="mat-project-input"
                          type="text"
                          className="mp-input mp-num"
                          value={formProjectCode}
                          disabled={Boolean(embedded && project)}
                          onChange={(e) => setFormProjectCode(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Supplier, Location & CO/CQ */}
                  <div className="mp-modal-section" data-tone="logistics">
                    <div className="mp-modal-section__head">
                      <span
                        className="mp-modal-section__icon"
                        aria-hidden="true"
                      >
                        <Truck size={14} />
                      </span>
                      <span>Nhà cung cấp, vị trí &amp; chứng chỉ</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-supplier-input"
                        >
                          Nhà cung cấp
                        </label>
                        <input
                          id="mat-supplier-input"
                          type="text"
                          className="mp-input"
                          value={formSupplier}
                          onChange={(e) => setFormSupplier(e.target.value)}
                          placeholder="VD: Thép Hòa Phát miền Nam"
                        />
                      </div>

                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-zone-input"
                        >
                          Khu vực lưu trữ
                        </label>
                        <div className="mp-input-wrap">
                          <MapPin size={14} aria-hidden="true" />
                          <input
                            id="mat-zone-input"
                            type="text"
                            className="mp-input"
                            value={formZone}
                            onChange={(e) => setFormZone(e.target.value)}
                            placeholder="VD: Bãi gia công Block A"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                      <div className="mp-field-group">
                        <label
                          className="mp-field-label"
                          htmlFor="mat-eta-input"
                        >
                          Ngày giao đợt tiếp theo (tùy chọn)
                        </label>
                        <div className="mp-input-wrap">
                          <Calendar size={14} aria-hidden="true" />
                          <input
                            id="mat-eta-input"
                            type="date"
                            className="mp-input mp-num"
                            value={formEtaDate}
                            onChange={(e) => setFormEtaDate(e.target.value)}
                          />
                        </div>
                      </div>

                      <label
                        className={`mp-cocq-card ${
                          formCocqVerified ? "is-checked" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={formCocqVerified}
                          onChange={(e) =>
                            setFormCocqVerified(e.target.checked)
                          }
                        />
                        <ShieldCheck size={16} aria-hidden="true" />
                        <span>Đã kiểm tra chứng chỉ CO/CQ</span>
                      </label>
                    </div>
                  </div>

                  {formError && (
                    <p
                      className="rounded-[8px] border border-[#fda4af] bg-[#fff1f2] px-3 py-2 text-[12.5px] font-medium text-[#be123c]"
                      role="alert"
                    >
                      {formError}
                    </p>
                  )}
                </DialogBody>

                <DialogFooter>
                  <button
                    type="button"
                    className="mp-btn mp-btn-secondary mp-btn-dialog"
                    onClick={() => setIsFormOpen(false)}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="mp-btn mp-btn-primary mp-btn-dialog"
                  >
                    {editingItem ? "Lưu thay đổi" : "Thêm vật tư"}
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          );
        })()}
      </Dialog>

      {/* Modal 3: Delete Confirmation */}
      <Dialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Xác nhận xóa vật tư</DialogTitle>
            <DialogDescription>
              Thao tác này không thể hoàn tác.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              Bạn có chắc muốn xóa hạng mục{" "}
              <strong className="font-semibold text-[#131416]">
                {deletingItem?.code} · {deletingItem?.name}
              </strong>{" "}
              khỏi danh mục vật tư công trường?
            </p>
          </DialogBody>

          <DialogFooter>
            <button
              type="button"
              className="mp-btn mp-btn-secondary mp-btn-dialog"
              onClick={() => setDeletingItem(null)}
            >
              Giữ lại
            </button>
            <button
              type="button"
              className="mp-btn mp-btn-danger mp-btn-dialog"
              onClick={handleConfirmDelete}
            >
              Xóa vật tư
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
