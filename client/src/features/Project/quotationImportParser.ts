import {
  computeQuotationItem,
  type QuotationPricingMode,
  type UpdateQuotationPayload,
} from "./projectQuotationHelpers.ts";

export interface ParsedBoqImportIssue {
  rowNumber: number;
  messageVi: string;
  messageEn: string;
}

export interface ParsedBoqImportResult {
  sections: UpdateQuotationPayload["sections"];
  totalItems: number;
  estimatedDirectCost: number;
  detectedColumns: string[];
  errors: ParsedBoqImportIssue[];
  warnings: ParsedBoqImportIssue[];
}

type ColumnKey =
  | "section"
  | "code"
  | "name"
  | "specification"
  | "unit"
  | "quantity"
  | "areaFactor"
  | "materialUnitPrice"
  | "laborUnitPrice"
  | "machineUnitPrice"
  | "unitPrice"
  | "budgetCategoryCode"
  | "note";

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value).trim();
}

/**
 * Parses numeric Excel cells or formatted strings (e.g. "1,250,000" or "1.250.000").
 */
export function parseExcelNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const raw = String(value).trim();
  if (!raw) return null;

  // Strip spaces and trailing currency suffixes (preserve interior letters so invalid tokens stay invalid)
  let cleaned = raw.replace(/\s+/g, "").replace(/(vnđ|vnd|đ|d)$/i, "");
  if (!cleaned) return null;

  // Distinguish thousands separators vs decimal separators
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = cleaned.split(",");
    const unsignedInt = parts[0].replace(/^[+-]/, "");
    // Leading 0 (e.g. "0,125", "-0,005", "0,5") is ALWAYS decimal, never thousands.
    const isThousandsSingle =
      parts.length === 2 &&
      /^[1-9]\d{0,2}$/.test(unsignedInt) &&
      /^\d{3}$/.test(parts[1]);
    const isThousandsMulti =
      parts.length > 2 &&
      /^[1-9]\d{0,2}$/.test(unsignedInt) &&
      parts.slice(1).every((p) => /^\d{3}$/.test(p));
    if (isThousandsMulti || isThousandsSingle) {
      cleaned = cleaned.replace(/,/g, "");
    } else if (parts.length === 2) {
      cleaned = cleaned.replace(",", ".");
    } else {
      return null;
    }
  } else if (hasDot) {
    const parts = cleaned.split(".");
    const unsignedInt = parts[0].replace(/^[+-]/, "");
    // Leading 0 (e.g. "0.125", "-0.005", "0.5") is ALWAYS decimal, never thousands.
    const isThousandsSingle =
      parts.length === 2 &&
      /^[1-9]\d{0,2}$/.test(unsignedInt) &&
      /^\d{3}$/.test(parts[1]);
    const isThousandsMulti =
      parts.length > 2 &&
      /^[1-9]\d{0,2}$/.test(unsignedInt) &&
      parts.slice(1).every((p) => /^\d{3}$/.test(p));
    if (isThousandsMulti || isThousandsSingle) {
      cleaned = cleaned.replace(/\./g, "");
    } else if (parts.length > 2) {
      return null;
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

const HEADER_MATCHERS: Array<{ key: ColumnKey; patterns: RegExp[] }> = [
  {
    key: "section",
    patterns: [/^chuong$/, /^hang muc chinh$/, /^section$/, /^phan$/, /^nhom cong tac$/],
  },
  {
    key: "code",
    patterns: [/^ma$/, /^ma hieu$/, /^ma cong tac$/, /^stt$/, /^code$/, /^item code$/],
  },
  {
    key: "name",
    patterns: [
      /ten cong tac/,
      /hang muc cong viec/,
      /noi dung/,
      /dien giai/,
      /mo ta cong tac/,
      /^ten$/,
      /^description$/,
      /^item name$/,
      /^work item$/,
      /^name$/,
    ],
  },
  {
    key: "specification",
    patterns: [/quy cach/, /thong so/, /ky thuat/, /^spec/, /specification/],
  },
  {
    key: "unit",
    patterns: [/^dvt$/, /don vi tinh/, /^don vi$/, /^unit$/, /^uom$/],
  },
  {
    key: "quantity",
    patterns: [/khoi luong/, /^kl$/, /so luong/, /^sl$/, /dien tich/, /^qty$/, /^quantity$/],
  },
  {
    key: "areaFactor",
    patterns: [/he so/, /factor/, /area factor/, /ty le dien tich/],
  },
  {
    key: "materialUnitPrice",
    patterns: [
      /don gia vat tu/,
      /dg vat tu/,
      /gia vat tu/,
      /^vat tu$/,
      /material price/,
      /material unit/,
      /^vl$/,
    ],
  },
  {
    key: "laborUnitPrice",
    patterns: [
      /don gia nhan cong/,
      /dg nhan cong/,
      /gia nhan cong/,
      /^nhan cong$/,
      /labor price/,
      /labor unit/,
      /^nc$/,
    ],
  },
  {
    key: "machineUnitPrice",
    patterns: [
      /don gia may/,
      /dg may/,
      /gia may/,
      /may thi cong/,
      /^may$/,
      /machine/,
      /equipment/,
      /^mtc$/,
    ],
  },
  {
    key: "unitPrice",
    patterns: [
      /^don gia$/,
      /don gia tong hop/,
      /don gia m2/,
      /^unit price$/,
      /^unit rate$/,
      /^rate$/,
      /^price$/,
    ],
  },
  {
    key: "budgetCategoryCode",
    patterns: [/ma ngan sach/, /nhom ngan sach/, /nhom chi phi/, /budget category/, /^category$/],
  },
  {
    key: "note",
    patterns: [/ghi chu/, /^note$/, /^notes$/, /remark/],
  },
];

function detectHeaderRow(rows: ReadonlyArray<ReadonlyArray<unknown>>): {
  headerRowIdx: number;
  columnMap: Partial<Record<ColumnKey, number>>;
} {
  let bestIdx = -1;
  let bestMap: Partial<Record<ColumnKey, number>> = {};
  let bestScore = 0;

  const maxScan = Math.min(rows.length, 25);
  for (let r = 0; r < maxScan; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const map: Partial<Record<ColumnKey, number>> = {};

    for (let c = 0; c < row.length; c += 1) {
      const normalized = normalizeHeader(row[c]);
      if (!normalized) continue;
      for (const matcher of HEADER_MATCHERS) {
        if (map[matcher.key] !== undefined) continue;
        if (matcher.patterns.some((rx) => rx.test(normalized))) {
          map[matcher.key] = c;
          break;
        }
      }
    }

    const score = Object.keys(map).length;
    if (score > bestScore && map.name !== undefined) {
      bestScore = score;
      bestIdx = r;
      bestMap = map;
    }
  }

  return { headerRowIdx: bestIdx, columnMap: bestMap };
}

function isRomanNumeral(value: string): boolean {
  return /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.?$/i.test(value.trim());
}

function isSummaryOrTotalRow(name: string, code: string): boolean {
  const norm = normalizeHeader(`${code} ${name}`);
  return (
    norm.startsWith("tong cong") ||
    norm.startsWith("cong chuong") ||
    norm.startsWith("tong chi phi") ||
    norm.startsWith("thue gtgt") ||
    norm.startsWith("thue vat") ||
    norm.startsWith("grand total") ||
    norm.startsWith("subtotal")
  );
}

/**
 * Parses a raw 2D array of Excel rows into `UpdateQuotationPayload["sections"]`
 * ready for `POST /api/projects/:projectId/quotations/:quotationId/import-items`.
 */
export function parseBoqRowsForImport(
  rawRows: ReadonlyArray<ReadonlyArray<unknown>>,
  pricingMode: QuotationPricingMode,
): ParsedBoqImportResult {
  const errors: ParsedBoqImportIssue[] = [];
  const warnings: ParsedBoqImportIssue[] = [];

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return {
      sections: [],
      totalItems: 0,
      estimatedDirectCost: 0,
      detectedColumns: [],
      errors: [
        {
          rowNumber: 1,
          messageVi: "Tệp Excel trống, không có dòng dữ liệu nào.",
          messageEn: "Excel sheet is empty.",
        },
      ],
      warnings: [],
    };
  }

  const { headerRowIdx, columnMap } = detectHeaderRow(rawRows);
  const detectedColumns = Object.keys(columnMap);

  if (headerRowIdx === -1 || columnMap.name === undefined) {
    return {
      sections: [],
      totalItems: 0,
      estimatedDirectCost: 0,
      detectedColumns,
      errors: [
        {
          rowNumber: 1,
          messageVi:
            "Không tìm thấy dòng tiêu đề hợp lệ (cần ít nhất cột 'Tên công tác' / 'Nội dung' và 'Khối lượng' / 'Đơn giá').",
          messageEn:
            "Could not detect a valid header row (requires at least 'Name' and 'Quantity' / 'Unit Price' columns).",
        },
      ],
      warnings: [],
    };
  }

  type DraftSection = UpdateQuotationPayload["sections"][number];
  const sectionsByName = new Map<string, DraftSection>();
  const sectionsOrder: DraftSection[] = [];
  let currentSection: DraftSection | null = null;

  const ensureSection = (
    title: string,
    code?: string | null,
    budgetCategoryCode?: string | null,
  ): DraftSection => {
    const cleanTitle = title.trim() || `Chương ${sectionsOrder.length + 1}`;
    const lookupKey = normalizeHeader(cleanTitle);
    const existing = sectionsByName.get(lookupKey);
    if (existing) return existing;

    const created: DraftSection = {
      sortOrder: sectionsOrder.length + 1,
      code: code?.trim() || String(sectionsOrder.length + 1).padStart(2, "0"),
      title: cleanTitle,
      description: null,
      pricingMode: null,
      milestoneId: null,
      budgetCategoryCode: budgetCategoryCode?.trim().toUpperCase() || null,
      items: [],
    };
    sectionsByName.set(lookupKey, created);
    sectionsOrder.push(created);
    return created;
  };

  for (let r = headerRowIdx + 1; r < rawRows.length; r += 1) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;
    const rowNumber = r + 1;

    const getCell = (key: ColumnKey): unknown => {
      const idx = columnMap[key];
      return idx !== undefined ? row[idx] : undefined;
    };

    const rawCode = cellToString(getCell("code"));
    const rawName = cellToString(getCell("name"));
    const rawSectionCol = cellToString(getCell("section"));
    const rawSpec = cellToString(getCell("specification"));
    const rawUnit = cellToString(getCell("unit"));
    const rawQtyCell = getCell("quantity");
    const rawAreaFactorCell = getCell("areaFactor");
    const rawMatPriceCell = getCell("materialUnitPrice");
    const rawLabPriceCell = getCell("laborUnitPrice");
    const rawMacPriceCell = getCell("machineUnitPrice");
    const rawUnitPriceCell = getCell("unitPrice");

    const rawQtyStr = cellToString(rawQtyCell);
    const rawAreaFactorStr = cellToString(rawAreaFactorCell);
    const rawMatPriceStr = cellToString(rawMatPriceCell);
    const rawLabPriceStr = cellToString(rawLabPriceCell);
    const rawMacPriceStr = cellToString(rawMacPriceCell);
    const rawUnitPriceStr = cellToString(rawUnitPriceCell);

    const rawQty = parseExcelNumber(rawQtyCell);
    const rawAreaFactor = parseExcelNumber(rawAreaFactorCell);
    const rawMatPrice = parseExcelNumber(rawMatPriceCell);
    const rawLabPrice = parseExcelNumber(rawLabPriceCell);
    const rawMacPrice = parseExcelNumber(rawMacPriceCell);
    const rawUnitPrice = parseExcelNumber(rawUnitPriceCell);
    const rawBudgetCat = cellToString(getCell("budgetCategoryCode")).toUpperCase();
    const rawNote = cellToString(getCell("note"));

    const hasAnyValue = [
      rawCode,
      rawName,
      rawSectionCol,
      rawUnit,
      rawQtyStr,
      rawAreaFactorStr,
      rawUnitPriceStr,
      rawMatPriceStr,
      rawLabPriceStr,
      rawMacPriceStr,
    ].some((v) => v !== "");
    if (!hasAnyValue) continue;

    if (isSummaryOrTotalRow(rawName, rawCode)) {
      continue;
    }

    // Detect standalone section header rows (e.g. "I | Phần móng" with no qty/unit/price)
    const hasNumericInputs =
      rawQtyStr !== "" ||
      rawAreaFactorStr !== "" ||
      rawUnitPriceStr !== "" ||
      rawMatPriceStr !== "" ||
      rawLabPriceStr !== "" ||
      rawMacPriceStr !== "";
    const looksLikeSectionHeader =
      !rawSectionCol &&
      rawName &&
      !rawUnit &&
      !hasNumericInputs &&
      (isRomanNumeral(rawCode) ||
        /^chuong\s+/i.test(normalizeHeader(rawName)) ||
        /^phan\s+/i.test(normalizeHeader(rawName)) ||
        rawName === rawName.toUpperCase());

    if (looksLikeSectionHeader) {
      currentSection = ensureSection(rawName, rawCode || null, rawBudgetCat || null);
      continue;
    }

    if (!rawName) {
      errors.push({
        rowNumber,
        messageVi: `Dòng ${rowNumber}: Thiếu tên công tác.`,
        messageEn: `Row ${rowNumber}: Missing work item name.`,
      });
      continue;
    }

    const numericChecks: Array<{
      rawText: string;
      parsed: number | null;
      labelVi: string;
      labelEn: string;
    }> = [
      {
        rawText: rawQtyStr,
        parsed: rawQty,
        labelVi: "Khối lượng",
        labelEn: "Quantity",
      },
      {
        rawText: rawAreaFactorStr,
        parsed: rawAreaFactor,
        labelVi: "Hệ số diện tích",
        labelEn: "Area factor",
      },
      {
        rawText: rawMatPriceStr,
        parsed: rawMatPrice,
        labelVi: "ĐG Vật tư",
        labelEn: "Material unit price",
      },
      {
        rawText: rawLabPriceStr,
        parsed: rawLabPrice,
        labelVi: "ĐG Nhân công",
        labelEn: "Labor unit price",
      },
      {
        rawText: rawMacPriceStr,
        parsed: rawMacPrice,
        labelVi: "ĐG Máy",
        labelEn: "Machine unit price",
      },
      {
        rawText: rawUnitPriceStr,
        parsed: rawUnitPrice,
        labelVi: "Đơn giá",
        labelEn: "Unit price",
      },
    ];
    let hasInvalidNumeric = false;
    for (const check of numericChecks) {
      if (check.rawText !== "" && check.parsed === null) {
        hasInvalidNumeric = true;
        errors.push({
          rowNumber,
          messageVi: `Dòng ${rowNumber} ("${rawName}"): Giá trị ${check.labelVi} không hợp lệ ("${check.rawText}").`,
          messageEn: `Row ${rowNumber} ("${rawName}"): Invalid ${check.labelEn} value ("${check.rawText}").`,
        });
      }
    }
    if (hasInvalidNumeric) {
      continue;
    }

    if (rawQty !== null && rawQty < 0) {
      errors.push({
        rowNumber,
        messageVi: `Dòng ${rowNumber} ("${rawName}"): Khối lượng không được âm.`,
        messageEn: `Row ${rowNumber} ("${rawName}"): Quantity cannot be negative.`,
      });
      continue;
    }

    if (rawAreaFactor !== null && rawAreaFactor < 0) {
      errors.push({
        rowNumber,
        messageVi: `Dòng ${rowNumber} ("${rawName}"): Hệ số diện tích không được âm.`,
        messageEn: `Row ${rowNumber} ("${rawName}"): Area factor cannot be negative.`,
      });
      continue;
    }

    const negPrice =
      (rawUnitPrice !== null && rawUnitPrice < 0) ||
      (rawMatPrice !== null && rawMatPrice < 0) ||
      (rawLabPrice !== null && rawLabPrice < 0) ||
      (rawMacPrice !== null && rawMacPrice < 0);
    if (negPrice) {
      errors.push({
        rowNumber,
        messageVi: `Dòng ${rowNumber} ("${rawName}"): Đơn giá không được âm.`,
        messageEn: `Row ${rowNumber} ("${rawName}"): Unit prices cannot be negative.`,
      });
      continue;
    }

    const targetSection = rawSectionCol
      ? ensureSection(rawSectionCol, null, rawBudgetCat || null)
      : currentSection ?? ensureSection("Hạng mục nhập từ Excel", "I", rawBudgetCat || null);
    currentSection = targetSection;

    const quantity = rawQty ?? 1;
    const areaFactor = rawAreaFactor ?? 1;
    const materialUnitPrice = rawMatPrice ?? 0;
    const laborUnitPrice = rawLabPrice ?? 0;
    const machineUnitPrice = rawMacPrice ?? 0;

    // In DETAILED_BREAKDOWN, if component prices are missing but a flat unitPrice was provided, warn and put into materialUnitPrice
    let effectiveMatPrice = materialUnitPrice;
    let effectiveUnitPrice = rawUnitPrice ?? 0;
    if (
      pricingMode === "DETAILED_BREAKDOWN" &&
      materialUnitPrice === 0 &&
      laborUnitPrice === 0 &&
      machineUnitPrice === 0 &&
      effectiveUnitPrice > 0
    ) {
      effectiveMatPrice = effectiveUnitPrice;
      warnings.push({
        rowNumber,
        messageVi: `Dòng ${rowNumber}: Không có cột ĐG VT/NC/Máy, tạm gán Đơn giá vào ĐG Vật tư.`,
        messageEn: `Row ${rowNumber}: No Material/Labor/Machine breakdown columns found; mapped Unit Price to Material price.`,
      });
    } else if (
      pricingMode !== "DETAILED_BREAKDOWN" &&
      effectiveUnitPrice === 0 &&
      materialUnitPrice + laborUnitPrice + machineUnitPrice > 0
    ) {
      effectiveUnitPrice =
        materialUnitPrice + laborUnitPrice + machineUnitPrice;
    }

    const computed = computeQuotationItem(
      {
        sortOrder: targetSection.items.length + 1,
        code: rawCode || null,
        name: rawName,
        specification: rawSpec || null,
        unit: rawUnit || (pricingMode === "AREA_PACKAGE" ? "m²" : "cái"),
        quantity,
        areaFactor,
        materialUnitPrice: effectiveMatPrice,
        laborUnitPrice,
        machineUnitPrice,
        unitPrice: effectiveUnitPrice,
        lineTotal: 0,
        budgetCategoryCode: rawBudgetCat || targetSection.budgetCategoryCode || null,
        materialCatalogId: null,
        note: rawNote || null,
      },
      pricingMode,
    );

    targetSection.items.push({
      sortOrder: targetSection.items.length + 1,
      code: computed.code ?? null,
      name: computed.name,
      specification: computed.specification ?? null,
      unit: computed.unit,
      quantity: computed.quantity,
      areaFactor: computed.areaFactor,
      materialUnitPrice: computed.materialUnitPrice,
      laborUnitPrice: computed.laborUnitPrice,
      machineUnitPrice: computed.machineUnitPrice,
      unitPrice: computed.unitPrice,
      lineTotal: computed.lineTotal,
      budgetCategoryCode: computed.budgetCategoryCode ?? null,
      materialCatalogId: null,
      note: computed.note ?? null,
    });
  }

  const nonEmptySections = sectionsOrder
    .filter((sec) => sec.items.length > 0)
    .map((sec, idx) => ({
      ...sec,
      sortOrder: idx + 1,
    }));

  const totalItems = nonEmptySections.reduce(
    (sum, sec) => sum + sec.items.length,
    0,
  );
  const estimatedDirectCost = nonEmptySections.reduce(
    (sum, sec) =>
      sum + sec.items.reduce((s, item) => s + item.lineTotal, 0),
    0,
  );

  if (totalItems === 0 && errors.length === 0) {
    errors.push({
      rowNumber: headerRowIdx + 2,
      messageVi: "Không tìm thấy công tác hợp lệ nào bên dưới dòng tiêu đề.",
      messageEn: "No valid BOQ line items found below the header row.",
    });
  }

  return {
    sections: nonEmptySections,
    totalItems,
    estimatedDirectCost,
    detectedColumns,
    errors,
    warnings,
  };
}

export function buildSampleBoqCsv(pricingMode: QuotationPricingMode): string {
  if (pricingMode === "DETAILED_BREAKDOWN") {
    return (
      "\uFEFF" +
      [
        "Chương,Mã hiệu,Tên công tác,Quy cách,ĐVT,Khối lượng,ĐG Vật tư,ĐG Nhân công,ĐG Máy,Nhóm ngân sách,Ghi chú",
        "I. Phần kết cấu,KC.01,Bê tông móng M300 đá 1x2,Bê tông thương phẩm,m³,120,1350000,320000,180000,STRUCTURE,Móng băng",
        "I. Phần kết cấu,KC.02,Gia công lắp dựng cốt thép D>10,Thép CB400-V,tấn,15,15500000,4200000,650000,STRUCTURE,",
        "II. Cơ điện M&E,EL.01,Kéo dây nguồn trục chính,Cadivi CVV 4x16,m,240,185000,45000,10000,ME_FIRE,",
      ].join("\r\n")
    );
  }
  if (pricingMode === "AREA_PACKAGE") {
    return (
      "\uFEFF" +
      [
        "Chương,Mã hiệu,Tên công tác,ĐVT,Khối lượng,Hệ số diện tích,Đơn giá,Nhóm ngân sách,Ghi chú",
        "I. Phần móng,M.01,Móng băng BTCT (50%),m²,80,0.5,5800000,STRUCTURE,Hệ số móng 50%",
        "II. Phần thân & mái,T.01,Sàn các tầng (Trệt + Lầu 1-2),m²,240,1,6200000,STRUCTURE,",
        "II. Phần thân & mái,T.02,Mái BTCT chống thấm (50%),m²,80,0.5,5800000,STRUCTURE,",
      ].join("\r\n")
    );
  }
  return (
    "\uFEFF" +
    [
      "Chương,Mã hiệu,Tên công tác,Quy cách,ĐVT,Khối lượng,Đơn giá,Nhóm ngân sách,Ghi chú",
      "I. Hệ thống điện,EL.01,Cung cấp & lắp đặt tủ điện MSB,Tủ 3 pha 400A,tủ,2,28500000,ME_FIRE,",
      "I. Hệ thống điện,EL.02,Đèn LED panel âm trần 600x600,40W 6500K,bộ,80,620000,ME_FIRE,",
    ].join("\r\n")
  );
}
