import { loadAppSettings } from "@/features/Settings/settingsService";

export type MaterialCategory =
  | "Bê tông & Vữa"
  | "Cốt thép & Kết cấu"
  | "Hệ thống M&E"
  | "Hoàn thiện"
  | "An toàn & Thiết bị";

export type MaterialStatus = "Đủ định mức" | "Sắp hết" | "Chờ giao";

export interface MaterialItem {
  id: number;
  projectId: number;
  projectCode: string;
  code: string;
  name: string;
  category: MaterialCategory;
  unit: string;
  plannedQty: number;
  stockQty: number;
  unitPrice: number;
  supplier: string;
  zone: string;
  cocqVerified: boolean;
  etaDate?: string;
  updatedAt: string;
}

export type StockMovementType = "Nhập kho" | "Xuất thi công";

export interface StockMovement {
  id: number;
  materialId: number;
  materialCode: string;
  materialName: string;
  unit: string;
  type: StockMovementType;
  qty: number;
  actor: string;
  note: string;
  timestamp: string;
}

const STORAGE_MATERIALS_KEY = "cm_materials_inventory_v1";
const STORAGE_MOVEMENTS_KEY = "cm_materials_movements_v1";

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  "Bê tông & Vữa",
  "Cốt thép & Kết cấu",
  "Hệ thống M&E",
  "Hoàn thiện",
  "An toàn & Thiết bị",
];

const SEED_MATERIALS: MaterialItem[] = [
  {
    id: 1,
    projectId: 1,
    projectCode: "HZ-2026",
    code: "VT-THEP-D28",
    name: "Thép thanh vằn CB400-V D28 (Hòa Phát)",
    category: "Cốt thép & Kết cấu",
    unit: "Tấn",
    plannedQty: 48,
    stockQty: 48,
    unitPrice: 14800000,
    supplier: "Thép Hòa Phát miền Nam",
    zone: "Bãi gia công Block A",
    cocqVerified: true,
    updatedAt: "2026-10-26",
  },
  {
    id: 2,
    projectId: 1,
    projectCode: "HZ-2026",
    code: "VT-BT-M350",
    name: "Bê tông thương phẩm M350 độ sụt 12±2cm",
    category: "Bê tông & Vữa",
    unit: "m³",
    plannedQty: 320,
    stockQty: 245,
    unitPrice: 1380000,
    supplier: "Bê tông Fico Pan-United",
    zone: "Đài móng Block A & B",
    cocqVerified: true,
    etaDate: "2026-10-29",
    updatedAt: "2026-10-27",
  },
  {
    id: 3,
    projectId: 1,
    projectCode: "HZ-2026",
    code: "VT-ME-PPR16",
    name: "Ống cấp nước chịu nhiệt PPR Tiền Phong Ø32 PN16",
    category: "Hệ thống M&E",
    unit: "Cây (4m)",
    plannedQty: 180,
    stockQty: 54,
    unitPrice: 245000,
    supplier: "Nhựa Tiền Phong phía Nam",
    zone: "Kho M&E Tầng 1",
    cocqVerified: true,
    etaDate: "2026-10-28",
    updatedAt: "2026-10-27",
  },
  {
    id: 4,
    projectId: 1,
    projectCode: "HZ-2026",
    code: "VT-XM-PCB40",
    name: "Xi măng Hà Tiên PCB40 bao 50kg",
    category: "Bê tông & Vữa",
    unit: "Bao",
    plannedQty: 600,
    stockQty: 520,
    unitPrice: 92000,
    supplier: "VICEM Hà Tiên",
    zone: "Kho vật liệu khô số 2",
    cocqVerified: true,
    updatedAt: "2026-10-25",
  },
  {
    id: 5,
    projectId: 2,
    projectCode: "GP-2026",
    code: "VT-ME-CV25",
    name: "Cáp điện động lực Cadivi CXV 4x25mm²",
    category: "Hệ thống M&E",
    unit: "Mét",
    plannedQty: 850,
    stockQty: 0,
    unitPrice: 196000,
    supplier: "Đại lý Cadivi Quận 1",
    zone: "Trục kỹ thuật tầng hầm B1",
    cocqVerified: false,
    etaDate: "2026-10-30",
    updatedAt: "2026-10-27",
  },
  {
    id: 6,
    projectId: 2,
    projectCode: "GP-2026",
    code: "VT-HT-PORC80",
    name: "Gạch Granite lát sảnh 800×800mm Viglacera",
    category: "Hoàn thiện",
    unit: "m²",
    plannedQty: 420,
    stockQty: 390,
    unitPrice: 365000,
    supplier: "Showroom Viglacera",
    zone: "Kho hoàn thiện Sảnh B",
    cocqVerified: true,
    updatedAt: "2026-10-24",
  },
  {
    id: 7,
    projectId: 2,
    projectCode: "GP-2026",
    code: "VT-HSE-GANG",
    name: "Bộ neo giằng giáo khung & Lưới bao che HDPE 100g/m²",
    category: "An toàn & Thiết bị",
    unit: "Bộ",
    plannedQty: 95,
    stockQty: 32,
    unitPrice: 410000,
    supplier: "Thiết bị Bảo hộ An Việt",
    zone: "Kho HSE Cổng chính",
    cocqVerified: true,
    etaDate: "2026-10-29",
    updatedAt: "2026-10-26",
  },
  {
    id: 8,
    projectId: 1,
    projectCode: "HZ-2026",
    code: "VT-HT-SONLOT",
    name: "Sơn lót kháng kiềm ngoại thất Dulux Weathershield (18L)",
    category: "Hoàn thiện",
    unit: "Thùng",
    plannedQty: 60,
    stockQty: 60,
    unitPrice: 2450000,
    supplier: "AkzoNobel Việt Nam",
    zone: "Kho sơn chống cháy",
    cocqVerified: true,
    updatedAt: "2026-10-23",
  },
];

const SEED_MOVEMENTS: StockMovement[] = [
  {
    id: 1,
    materialId: 1,
    materialCode: "VT-THEP-D28",
    materialName: "Thép thanh vằn CB400-V D28 (Hòa Phát)",
    unit: "Tấn",
    type: "Nhập kho",
    qty: 18,
    actor: "KS. Nguyễn Văn Nam",
    note: "Nhập bổ sung đợt 3 đủ định mức đài móng Block A · Kèm CO/CQ",
    timestamp: "27/10 · 08:40",
  },
  {
    id: 2,
    materialId: 3,
    materialCode: "VT-ME-PPR16",
    materialName: "Ống cấp nước chịu nhiệt PPR Tiền Phong Ø32 PN16",
    unit: "Cây (4m)",
    type: "Xuất thi công",
    qty: 46,
    actor: "KS. Lê Minh Hiếu",
    note: "Xuất tổ đội M&E lắp đặt trục đứng tầng 6–9",
    timestamp: "26/10 · 16:15",
  },
  {
    id: 3,
    materialId: 2,
    materialCode: "VT-BT-M350",
    materialName: "Bê tông thương phẩm M350 độ sụt 12±2cm",
    unit: "m³",
    type: "Nhập kho",
    qty: 95,
    actor: "KS. Vũ Hoàng Long",
    note: "Xe bồn đợt 2 nghiệm thu độ sụt 12cm đạt yêu cầu",
    timestamp: "26/10 · 10:20",
  },
  {
    id: 4,
    materialId: 7,
    materialCode: "VT-HSE-GANG",
    materialName: "Bộ neo giằng giáo khung & Lưới bao che HDPE 100g/m²",
    unit: "Bộ",
    type: "Xuất thi công",
    qty: 28,
    actor: "KS. Trần Đình Tú",
    note: "Gia cố giàn giáo mặt ngoài từ tầng 5 đến tầng 10",
    timestamp: "25/10 · 14:05",
  },
];

export function computeMaterialStatus(item: Pick<MaterialItem, "stockQty" | "plannedQty">): MaterialStatus {
  if (item.stockQty <= 0) return "Chờ giao";
  const thresholdRatio = loadAppSettings().materials.lowStockThresholdPct / 100;
  const ratio = item.plannedQty > 0 ? item.stockQty / item.plannedQty : 1;
  if (ratio < thresholdRatio) return "Sắp hết";
  return "Đủ định mức";
}

export function loadMaterials(): MaterialItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_MATERIALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MaterialItem[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to seeded realistic data
  }
  saveMaterials(SEED_MATERIALS);
  return SEED_MATERIALS;
}

export function saveMaterials(items: MaterialItem[]): void {
  try {
    localStorage.setItem(STORAGE_MATERIALS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMovements(): StockMovement[] {
  try {
    const raw = localStorage.getItem(STORAGE_MOVEMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StockMovement[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to seeded movements
  }
  saveMovements(SEED_MOVEMENTS);
  return SEED_MOVEMENTS;
}

export function saveMovements(items: StockMovement[]): void {
  try {
    localStorage.setItem(STORAGE_MOVEMENTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetMaterialsDemoData(): {
  materials: MaterialItem[];
  movements: StockMovement[];
} {
  saveMaterials(SEED_MATERIALS);
  saveMovements(SEED_MOVEMENTS);
  return { materials: SEED_MATERIALS, movements: SEED_MOVEMENTS };
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} ₫`;
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function exportMaterialsCsv(items: MaterialItem[]): void {
  const header = [
    "Mã vật tư",
    "Tên vật tư",
    "Dự án",
    "Nhóm",
    "Đơn vị",
    "Thực nhận",
    "Định mức",
    "Đơn giá (VNĐ)",
    "Thành tiền (VNĐ)",
    "Nhà cung cấp",
    "Trạng thái",
  ];
  const escape = (v: string | number) =>
    `"${String(v ?? "").replace(/"/g, '""')}"`;

  const rows = items.map((m) => [
    m.code,
    m.name,
    m.projectCode,
    m.category,
    m.unit,
    m.stockQty,
    m.plannedQty,
    m.unitPrice,
    Math.round(m.stockQty * m.unitPrice),
    m.supplier,
    computeMaterialStatus(m),
  ]);

  const csvContent =
    "\uFEFF" +
    [header.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join(
      "\n",
    );

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `vat-tu-cong-truong-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
