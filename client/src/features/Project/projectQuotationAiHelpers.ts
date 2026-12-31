import {
  computeQuotationItem,
  normalizeNullablePricingMode,
  normalizeQuotationPricingMode,
  resolveSectionPricingMode,
  type ProjectQuotationItemData,
  type ProjectQuotationSectionData,
  type QuotationPricingMode,
  type UpdateQuotationPayload,
} from "./projectQuotationHelpers.ts";

export type QuotationAiMode = "NEW_QUOTATION" | "ADDENDUM";

export type QuotationAiDrawingUnit = "mm" | "cm" | "m";

export type QuotationAiConfidence = "high" | "medium" | "low";

export type QuotationAiCommitTarget = "NEW_DRAFT" | "EXISTING_DRAFT";

export type QuotationAiImportMode = "REPLACE" | "APPEND";

export const MAX_AI_QUOTATION_FILES = 8;

export const SUPPORTED_AI_QUOTATION_EXTENSIONS = [
  ".dwg",
  ".dxf",
  ".pdf",
  ".xlsx",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const;

export const AI_QUOTATION_FILE_ACCEPT =
  ".dwg,.dxf,.pdf,.xlsx,.csv,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,image/png,image/jpeg,image/webp";

export interface StartQuotationAiGenerationPayload {
  fileIds: number[];
  mode: QuotationAiMode;
  parentQuotationId?: number | null;
  targetQuotationId?: number | null;
  pricingMode: QuotationPricingMode;
  drawingUnit?: QuotationAiDrawingUnit;
  instructions?: string;
  provider: string;
  model: string;
  ephemeralApiKey?: string;
  language?: "vi" | "en";
}

export interface StartQuotationAiGenerationResponse {
  jobId: string;
  status: string;
}

export interface QuotationAiExtractionFileSummary {
  fileId?: number;
  fileName: string;
  fileType?: string;
  layersCount?: number;
  blocksCount?: number;
  textsCount?: number;
  pagesCount?: number;
  sheetsCount?: number;
  rowsCount?: number;
  warnings?: string[];
}

export interface QuotationAiExtractionSummary {
  filesProcessed: number;
  totalFiles?: number;
  layersCount: number;
  blocksCount: number;
  textsCount: number;
  warnings: string[];
  files: QuotationAiExtractionFileSummary[];
  summaryText?: string;
}

export interface QuotationAiDraftDefaults {
  title?: string;
  pricingMode?: QuotationPricingMode;
  isVariationOrder?: boolean;
  parentQuotationId?: number | null;
  overheadPct?: number;
  contingencyPct?: number;
  profitPct?: number;
  vatPct?: number;
}

export interface QuotationAiDraftItem extends ProjectQuotationItemData {
  sourceRef?: string | null;
  confidence?: QuotationAiConfidence | null;
}

export interface QuotationAiDraftSection
  extends Omit<ProjectQuotationSectionData, "items"> {
  items: QuotationAiDraftItem[];
}

export interface QuotationAiDraftResult {
  title: string;
  pricingMode: QuotationPricingMode;
  isVariationOrder: boolean;
  parentQuotationId: number | null;
  overheadPct: number;
  contingencyPct: number;
  profitPct: number;
  vatPct: number;
  note: string | null;
  sections: QuotationAiDraftSection[];
  extractionSummary?: QuotationAiExtractionSummary | null;
  warnings: string[];
}

export interface QuotationAiProgressPayload {
  jobId?: string;
  status?: string;
  stage?: string;
  progressPct?: number;
  message?: string;
  extractionSummary?: QuotationAiExtractionSummary | null;
}

export interface QuotationAiJobState {
  jobId: string;
  status: string;
  stage?: string;
  progressPct?: number;
  message?: string;
  extractionSummary?: QuotationAiExtractionSummary | null;
  result?: QuotationAiDraftResult | null;
  error?: string | null;
  errorCode?: string | null;
}

export type QuotationAiSseEvent =
  | { event: "progress"; data: QuotationAiProgressPayload }
  | { event: "result"; data: QuotationAiDraftResult }
  | { event: "error"; data: { message: string; code?: string } };

export interface QuotationAiValidationIssue {
  field: string;
  messageVi: string;
  messageEn: string;
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function toNullablePositiveInt(value: unknown): number | null {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>).message === "string"
      ) {
        return ((entry as Record<string, unknown>).message as string).trim();
      }
      return "";
    })
    .filter(Boolean);
}

export function normalizeConfidence(
  value: unknown,
): QuotationAiConfidence | null {
  const lower = String(value ?? "").trim().toLowerCase();
  if (lower === "high" || lower === "cao") return "high";
  if (lower === "medium" || lower === "med" || lower === "trung binh" || lower === "trung bình") {
    return "medium";
  }
  if (lower === "low" || lower === "thap" || lower === "thấp") return "low";
  return null;
}

export function isSupportedAiQuotationFile(
  fileName: string | null | undefined,
  mimeType?: string | null,
): boolean {
  const cleanName = (fileName ?? "").split("?")[0].split("#")[0].trim().toLowerCase();
  if (
    SUPPORTED_AI_QUOTATION_EXTENSIONS.some((ext) => cleanName.endsWith(ext))
  ) {
    return true;
  }
  const mime = (mimeType ?? "").trim().toLowerCase();
  return (
    mime === "application/pdf" ||
    mime === "text/csv" ||
    mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mime === "image/png" ||
    mime === "image/jpeg" ||
    mime === "image/webp" ||
    mime.includes("dwg") ||
    mime.includes("dxf") ||
    mime.includes("acad")
  );
}

export function normalizeExtractionSummary(
  raw: unknown,
): QuotationAiExtractionSummary | null {
  if (typeof raw === "string") {
    const summaryText = raw.trim();
    if (!summaryText) return null;
    return {
      filesProcessed: 0,
      layersCount: 0,
      blocksCount: 0,
      textsCount: 0,
      warnings: [],
      files: [],
      summaryText,
    };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const files: QuotationAiExtractionFileSummary[] = rawFiles
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((entry, idx) => {
      const rawLayers =
        entry.layersCount ??
        entry.layers_count ??
        entry.layerCount ??
        entry.layer_count;
      const rawBlocks =
        entry.blocksCount ??
        entry.blocks_count ??
        entry.blockCount ??
        entry.block_count;
      const rawTexts =
        entry.textsCount ??
        entry.texts_count ??
        entry.textCount ??
        entry.text_count;
      const rawPages =
        entry.pagesCount ??
        entry.pages_count ??
        entry.pageCount ??
        entry.page_count;
      const rawSheets =
        entry.sheetsCount ??
        entry.sheets_count ??
        entry.sheetCount ??
        entry.sheet_count;
      const rawRows =
        entry.rowsCount ??
        entry.rows_count ??
        entry.rowCount ??
        entry.row_count;

      return {
        fileId: toNullablePositiveInt(entry.fileId ?? entry.file_id) ?? undefined,
        fileName:
          toOptionalString(entry.fileName ?? entry.file_name ?? entry.name) ??
          `File #${idx + 1}`,
        fileType:
          toOptionalString(entry.fileType ?? entry.file_type ?? entry.type) ??
          undefined,
        layersCount:
          rawLayers !== undefined
            ? Math.trunc(toNonNegativeNumber(rawLayers, 0))
            : undefined,
        blocksCount:
          rawBlocks !== undefined
            ? Math.trunc(toNonNegativeNumber(rawBlocks, 0))
            : undefined,
        textsCount:
          rawTexts !== undefined
            ? Math.trunc(toNonNegativeNumber(rawTexts, 0))
            : undefined,
        pagesCount:
          rawPages !== undefined
            ? Math.trunc(toNonNegativeNumber(rawPages, 0))
            : undefined,
        sheetsCount:
          rawSheets !== undefined
            ? Math.trunc(toNonNegativeNumber(rawSheets, 0))
            : undefined,
        rowsCount:
          rawRows !== undefined
            ? Math.trunc(toNonNegativeNumber(rawRows, 0))
            : undefined,
        warnings: toStringArray(entry.warnings),
      };
    });

  const sumFromFiles = (
    key: "layersCount" | "blocksCount" | "textsCount",
  ): number => files.reduce((acc, f) => acc + (f[key] ?? 0), 0);

  const filesProcessed = Math.trunc(
    toNonNegativeNumber(
      obj.filesProcessed ?? obj.files_processed ?? obj.processedFiles,
      files.length,
    ),
  );
  const totalFilesRaw = obj.totalFiles ?? obj.total_files;
  const totalFiles =
    totalFilesRaw !== undefined && totalFilesRaw !== null
      ? Math.trunc(toNonNegativeNumber(totalFilesRaw, filesProcessed))
      : undefined;

  const layersCount = Math.trunc(
    toNonNegativeNumber(
      obj.layersCount ??
        obj.layers_count ??
        obj.layerCount ??
        obj.layer_count ??
        obj.totalLayers ??
        obj.total_layers,
      sumFromFiles("layersCount"),
    ),
  );
  const blocksCount = Math.trunc(
    toNonNegativeNumber(
      obj.blocksCount ??
        obj.blocks_count ??
        obj.blockCount ??
        obj.block_count ??
        obj.totalBlocks ??
        obj.total_blocks,
      sumFromFiles("blocksCount"),
    ),
  );
  const textsCount = Math.trunc(
    toNonNegativeNumber(
      obj.textsCount ??
        obj.texts_count ??
        obj.textCount ??
        obj.text_count ??
        obj.totalTexts ??
        obj.total_texts,
      sumFromFiles("textsCount"),
    ),
  );

  const topWarnings = toStringArray(obj.warnings);
  const fileWarnings = files.flatMap((f) => f.warnings ?? []);
  const warnings = Array.from(new Set([...topWarnings, ...fileWarnings]));
  const summaryText =
    toOptionalString(obj.summaryText ?? obj.summary_text ?? obj.summary) ??
    undefined;

  return {
    filesProcessed,
    ...(totalFiles !== undefined ? { totalFiles } : {}),
    layersCount,
    blocksCount,
    textsCount,
    warnings,
    files,
    ...(summaryText ? { summaryText } : {}),
  };
}

export function normalizeAiDraftResult(
  raw: unknown,
  defaults?: QuotationAiDraftDefaults,
): QuotationAiDraftResult {
  const outer =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const draftObj =
    outer.draft && typeof outer.draft === "object" && !Array.isArray(outer.draft)
      ? (outer.draft as Record<string, unknown>)
      : outer.quotation &&
          typeof outer.quotation === "object" &&
          !Array.isArray(outer.quotation)
        ? (outer.quotation as Record<string, unknown>)
        : outer;

  const pricingMode = normalizeQuotationPricingMode(
    draftObj.pricingMode ??
      draftObj.pricing_mode ??
      defaults?.pricingMode ??
      "UNIT_RATE",
  );

  const rawSections = Array.isArray(draftObj.sections)
    ? draftObj.sections
    : Array.isArray(outer.sections)
      ? outer.sections
      : [];

  const sections: QuotationAiDraftSection[] = rawSections
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((sec, sIdx) => {
      const sectionPricingMode = normalizeNullablePricingMode(
        sec.pricingMode ?? sec.pricing_mode,
      );
      const effectiveMode = resolveSectionPricingMode(
        sectionPricingMode,
        pricingMode,
      );
      const rawItems = Array.isArray(sec.items) ? sec.items : [];
      const items: QuotationAiDraftItem[] = rawItems
        .filter((entry): entry is Record<string, unknown> =>
          Boolean(entry && typeof entry === "object"),
        )
        .map((item, iIdx) => {
          const baseItem: ProjectQuotationItemData = {
            clientKey: `ai-item-${sIdx + 1}-${iIdx + 1}`,
            sortOrder: Math.max(
              1,
              Math.trunc(
                toNonNegativeNumber(item.sortOrder ?? item.sort_order, iIdx + 1),
              ),
            ),
            code: toOptionalString(item.code),
            name: toOptionalString(item.name) ?? `Công tác ${iIdx + 1}`,
            specification: toOptionalString(item.specification),
            unit: toOptionalString(item.unit) ?? "m²",
            quantity: toNonNegativeNumber(item.quantity, 0),
            areaFactor: toNonNegativeNumber(
              item.areaFactor ?? item.area_factor,
              1,
            ),
            materialUnitPrice: toNonNegativeNumber(
              item.materialUnitPrice ?? item.material_unit_price,
              0,
            ),
            laborUnitPrice: toNonNegativeNumber(
              item.laborUnitPrice ?? item.labor_unit_price,
              0,
            ),
            machineUnitPrice: toNonNegativeNumber(
              item.machineUnitPrice ??
                item.machine_unit_price ??
                item.equipmentUnitPrice ??
                item.equipment_unit_price,
              0,
            ),
            unitPrice: toNonNegativeNumber(
              item.unitPrice ?? item.unit_price,
              0,
            ),
            lineTotal: toNonNegativeNumber(
              item.lineTotal ?? item.line_total ?? item.amount,
              0,
            ),
            budgetCategoryCode: toOptionalString(
              item.budgetCategoryCode ?? item.budget_category_code,
            ),
            materialCatalogId: toNullablePositiveInt(
              item.materialCatalogId ?? item.material_catalog_id,
            ),
            note: toOptionalString(item.note),
          };

          const computed = computeQuotationItem(baseItem, effectiveMode);
          return {
            ...computed,
            sourceRef: toOptionalString(
              item.sourceRef ?? item.source_ref ?? item.source,
            ),
            confidence: normalizeConfidence(item.confidence),
          };
        });

      const subtotal = Math.round(
        items.reduce((acc, item) => acc + item.lineTotal, 0),
      );

      return {
        clientKey: `ai-sec-${sIdx + 1}`,
        sortOrder: Math.max(
          1,
          Math.trunc(
            toNonNegativeNumber(sec.sortOrder ?? sec.sort_order, sIdx + 1),
          ),
        ),
        code: toOptionalString(sec.code) ?? String(sIdx + 1).padStart(2, "0"),
        name:
          toOptionalString(sec.title ?? sec.name) ?? `Chương ${sIdx + 1}`,
        description: toOptionalString(sec.description),
        pricingMode: sectionPricingMode,
        milestoneId: toNullablePositiveInt(sec.milestoneId ?? sec.milestone_id),
        budgetCategoryCode: toOptionalString(
          sec.budgetCategoryCode ?? sec.budget_category_code,
        ),
        subtotal,
        items,
      };
    });

  const extractionSummary = normalizeExtractionSummary(
    outer.extractionSummary ??
      outer.extraction_summary ??
      draftObj.extractionSummary ??
      draftObj.extraction_summary,
  );

  const warnings = Array.from(
    new Set([
      ...toStringArray(outer.warnings),
      ...toStringArray(draftObj.warnings),
      ...(extractionSummary?.warnings ?? []),
    ]),
  );

  const isVariationOrder = Boolean(
    draftObj.isVariationOrder ??
      draftObj.is_variation_order ??
      outer.isVariationOrder ??
      defaults?.isVariationOrder ??
      false,
  );

  return {
    title:
      toOptionalString(
        draftObj.suggestedTitle ??
          draftObj.suggested_title ??
          outer.suggestedTitle ??
          outer.suggested_title ??
          draftObj.title ??
          outer.title,
      ) ??
      defaults?.title ??
      (isVariationOrder ? "Phụ lục phát sinh (AI)" : "Báo giá dự toán (AI)"),
    pricingMode,
    isVariationOrder,
    parentQuotationId:
      toNullablePositiveInt(
        draftObj.parentQuotationId ??
          draftObj.parent_quotation_id ??
          outer.parentQuotationId,
      ) ??
      defaults?.parentQuotationId ??
      null,
    overheadPct: toNonNegativeNumber(
      draftObj.overheadPct ?? draftObj.overhead_pct,
      defaults?.overheadPct ?? 5,
    ),
    contingencyPct: toNonNegativeNumber(
      draftObj.contingencyPct ?? draftObj.contingency_pct,
      defaults?.contingencyPct ?? 3,
    ),
    profitPct: toNonNegativeNumber(
      draftObj.profitPct ?? draftObj.profit_pct,
      defaults?.profitPct ?? 10,
    ),
    vatPct: toNonNegativeNumber(
      draftObj.vatPct ?? draftObj.vat_pct,
      defaults?.vatPct ?? 8,
    ),
    note: toOptionalString(
      draftObj.suggestedNote ??
        draftObj.suggested_note ??
        outer.suggestedNote ??
        outer.suggested_note ??
        draftObj.note ??
        draftObj.notes ??
        outer.note,
    ),
    sections,
    extractionSummary,
    warnings,
  };
}

/**
 * Strips UI-only AI draft metadata (`sourceRef`, `confidence`, temporary keys) and
 * recomputes `unitPrice` / `lineTotal` via `computeQuotationItem` so the resulting
 * sections array matches the exact backend wire contract for `createProjectQuotation`
 * and `importProjectQuotationItems`.
 */
export function stripAiDraftMetadataToSections(
  sections: QuotationAiDraftSection[],
  quotationPricingMode: QuotationPricingMode = "UNIT_RATE",
): UpdateQuotationPayload["sections"] {
  return sections.map((section, sIdx) => {
    const effectiveMode = resolveSectionPricingMode(
      section.pricingMode,
      quotationPricingMode,
    );

    const cleanedItems = section.items.map((rawItem, iIdx) => {
      const computed = computeQuotationItem(
        {
          sortOrder: iIdx + 1,
          code: rawItem.code ?? null,
          name: rawItem.name,
          specification: rawItem.specification ?? null,
          unit: rawItem.unit,
          quantity: rawItem.quantity,
          areaFactor: rawItem.areaFactor,
          materialUnitPrice: rawItem.materialUnitPrice,
          laborUnitPrice: rawItem.laborUnitPrice,
          machineUnitPrice: rawItem.machineUnitPrice,
          unitPrice: rawItem.unitPrice,
          lineTotal: rawItem.lineTotal,
          budgetCategoryCode: rawItem.budgetCategoryCode ?? null,
          materialCatalogId: rawItem.materialCatalogId ?? null,
          note: rawItem.note ?? null,
        },
        effectiveMode,
      );

      return {
        sortOrder: iIdx + 1,
        code: computed.code?.trim() || null,
        name: computed.name.trim() || `Công tác ${iIdx + 1}`,
        specification: computed.specification?.trim() || null,
        unit: computed.unit.trim() || "cái",
        quantity: computed.quantity,
        areaFactor: computed.areaFactor,
        materialUnitPrice: computed.materialUnitPrice,
        laborUnitPrice: computed.laborUnitPrice,
        machineUnitPrice: computed.machineUnitPrice,
        unitPrice: computed.unitPrice,
        lineTotal: computed.lineTotal,
        budgetCategoryCode:
          computed.budgetCategoryCode?.trim() ||
          section.budgetCategoryCode?.trim() ||
          null,
        materialCatalogId: computed.materialCatalogId ?? null,
        note: computed.note?.trim() || null,
      };
    });

    return {
      sortOrder: sIdx + 1,
      code: section.code?.trim() || String(sIdx + 1).padStart(2, "0"),
      title: section.name.trim() || `Chương ${sIdx + 1}`,
      description: section.description?.trim() || null,
      pricingMode: section.pricingMode ?? null,
      milestoneId: section.milestoneId ?? null,
      budgetCategoryCode: section.budgetCategoryCode?.trim() || null,
      items: cleanedItems,
    };
  });
}

/**
 * Parses a single SSE block (`event:` + `data:` lines) for the Quotation AI job stream.
 */
export function parseQuotationAiSseEvent(
  rawBlock: string,
  defaults?: QuotationAiDraftDefaults,
): QuotationAiSseEvent | null {
  const normalized = rawBlock.replace(/\r\n/g, "\n").trim();
  if (!normalized) return null;

  let eventName = "";
  const dataLines: string[] = [];

  for (const line of normalized.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim().toLowerCase();
    } else if (line.startsWith("data:")) {
      const value = line.slice(5);
      dataLines.push(value.startsWith(" ") ? value.slice(1) : value);
    }
  }

  if (dataLines.length === 0) return null;
  const rawJson = dataLines.join("\n").trim();
  if (!rawJson) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!eventName && parsed && typeof parsed === "object") {
    const inferred = String(
      (parsed as Record<string, unknown>).event ??
        (parsed as Record<string, unknown>).type ??
        "",
    )
      .trim()
      .toLowerCase();
    eventName = inferred;
  }

  if (eventName === "progress") {
    const obj =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    return {
      event: "progress",
      data: {
        jobId: toOptionalString(obj.jobId ?? obj.job_id) ?? undefined,
        status: toOptionalString(obj.status) ?? undefined,
        stage: toOptionalString(obj.stage ?? obj.step ?? obj.status) ?? undefined,
        progressPct:
          obj.progressPct !== undefined ||
          obj.progress_pct !== undefined ||
          obj.progress !== undefined
            ? Math.min(
                100,
                Math.max(
                  0,
                  toNonNegativeNumber(
                    obj.progressPct ?? obj.progress_pct ?? obj.progress,
                    0,
                  ),
                ),
              )
            : undefined,
        message: toOptionalString(obj.message) ?? undefined,
        extractionSummary: normalizeExtractionSummary(
          obj.extractionSummary ?? obj.extraction_summary,
        ),
      },
    };
  }

  if (eventName === "result") {
    return {
      event: "result",
      data: normalizeAiDraftResult(parsed, defaults),
    };
  }

  if (eventName === "error") {
    const obj =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    const nestedErr =
      obj.error && typeof obj.error === "object" && !Array.isArray(obj.error)
        ? (obj.error as Record<string, unknown>)
        : null;
    return {
      event: "error",
      data: {
        message:
          toOptionalString(obj.message ?? nestedErr?.message ?? obj.error) ??
          "Quá trình tạo báo giá AI gặp sự cố.",
        code: toOptionalString(obj.code ?? nestedErr?.code) ?? undefined,
      },
    };
  }

  return null;
}

/**
 * Incrementally parses an SSE buffer separated by blank lines (`\n\n` or `\r\n\r\n`),
 * returning all complete parsed Quotation AI events and any incomplete trailing chunk.
 */
export function parseQuotationAiSseChunk(
  buffer: string,
  defaults?: QuotationAiDraftDefaults,
): {
  events: QuotationAiSseEvent[];
  remainder: string;
} {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const events: QuotationAiSseEvent[] = [];

  let cursor = 0;
  while (true) {
    const boundary = normalized.indexOf("\n\n", cursor);
    if (boundary === -1) break;

    const block = normalized.slice(cursor, boundary);
    cursor = boundary + 2;

    const evt = parseQuotationAiSseEvent(block, defaults);
    if (evt) {
      events.push(evt);
    }
  }

  return {
    events,
    remainder: normalized.slice(cursor),
  };
}

export function isTerminalQuotationAiStatus(
  status: string | null | undefined,
): boolean {
  const upper = String(status ?? "").trim().toUpperCase();
  return (
    upper === "COMPLETED" ||
    upper === "DONE" ||
    upper === "SUCCEEDED" ||
    upper === "FAILED" ||
    upper === "ERROR" ||
    upper === "CANCELLED"
  );
}

export function isFailedQuotationAiStatus(
  status: string | null | undefined,
): boolean {
  const upper = String(status ?? "").trim().toUpperCase();
  return upper === "FAILED" || upper === "ERROR" || upper === "CANCELLED";
}

export function normalizeQuotationAiJobState(
  raw: unknown,
  fallbackJobId = "",
  defaults?: QuotationAiDraftDefaults,
): QuotationAiJobState {
  const outer =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const obj =
    outer.data && typeof outer.data === "object" && !Array.isArray(outer.data)
      ? (outer.data as Record<string, unknown>)
      : outer;

  const status =
    toOptionalString(obj.status)?.toUpperCase() ?? "QUEUED";
  const stage =
    toOptionalString(obj.stage ?? obj.step ?? obj.status)?.toUpperCase() ??
    status;
  const rawResult = obj.result ?? obj.draft ?? obj.output;
  const result =
    rawResult && typeof rawResult === "object"
      ? normalizeAiDraftResult(rawResult, defaults)
      : null;

  const rawErrorObj =
    obj.error && typeof obj.error === "object" && !Array.isArray(obj.error)
      ? (obj.error as Record<string, unknown>)
      : null;
  const error =
    toOptionalString(rawErrorObj?.message) ??
    toOptionalString(obj.error ?? obj.errorMessage ?? obj.error_message);
  const errorCode =
    toOptionalString(rawErrorObj?.code ?? obj.errorCode ?? obj.error_code) ??
    null;

  return {
    jobId: toOptionalString(obj.jobId ?? obj.job_id ?? obj.id) ?? fallbackJobId,
    status,
    stage,
    progressPct:
      obj.progressPct !== undefined ||
      obj.progress_pct !== undefined ||
      obj.progress !== undefined
        ? Math.min(
            100,
            Math.max(
              0,
              toNonNegativeNumber(
                obj.progressPct ?? obj.progress_pct ?? obj.progress,
                0,
              ),
            ),
          )
        : undefined,
    message: toOptionalString(obj.message) ?? undefined,
    extractionSummary:
      normalizeExtractionSummary(
        obj.extractionSummary ?? obj.extraction_summary,
      ) ??
      result?.extractionSummary ??
      null,
    result,
    error,
    errorCode,
  };
}

export function resolveQuotationAiStageIndex(
  statusOrStage: string | null | undefined,
): number {
  const upper = String(statusOrStage ?? "").trim().toUpperCase();
  if (upper === "COMPLETED" || upper === "DONE" || upper === "SUCCEEDED") {
    return 3;
  }
  if (
    upper.includes("GENERAT") ||
    upper.includes("BOQ") ||
    upper.includes("DRAFT") ||
    upper.includes("VERIFY") ||
    upper.includes("TOTAL")
  ) {
    return 2;
  }
  if (
    upper.includes("CONTEXT") ||
    upper.includes("CATALOG") ||
    upper.includes("MATCH") ||
    upper.includes("PRICE")
  ) {
    return 1;
  }
  if (
    upper.includes("EXTRACT") ||
    upper.includes("CAD") ||
    upper.includes("FILE") ||
    upper.includes("PARSE")
  ) {
    return 0;
  }
  return 0;
}

export function filterEligibleParentQuotations<
  T extends { isVariationOrder: boolean; status: string },
>(quotations: readonly T[]): T[] {
  return quotations.filter(
    (q) =>
      !q.isVariationOrder &&
      q.status !== "REJECTED" &&
      q.status !== "SUPERSEDED",
  );
}

export function validateQuotationAiStep1(input: {
  fileIds: number[];
  mode: QuotationAiMode;
  parentQuotationId: number | null;
  provider: string;
  model: string;
  hasSavedKey: boolean;
  ephemeralApiKey?: string;
  commitTarget: QuotationAiCommitTarget;
  targetQuotationId?: number | null;
}): { valid: boolean; errors: QuotationAiValidationIssue[] } {
  const errors: QuotationAiValidationIssue[] = [];

  const uniqueValidFileIds = Array.from(
    new Set(input.fileIds.filter((id) => Number.isInteger(id) && id > 0)),
  );
  if (uniqueValidFileIds.length === 0) {
    errors.push({
      field: "fileIds",
      messageVi: "Vui lòng chọn hoặc tải lên ít nhất 1 tệp bản vẽ / tài liệu.",
      messageEn: "Please select or upload at least 1 drawing or document file.",
    });
  } else if (uniqueValidFileIds.length > MAX_AI_QUOTATION_FILES) {
    errors.push({
      field: "fileIds",
      messageVi: `Chỉ được chọn tối đa ${MAX_AI_QUOTATION_FILES} tệp đầu vào cho mỗi lần phân tích AI.`,
      messageEn: `You can select up to ${MAX_AI_QUOTATION_FILES} source files per AI generation.`,
    });
  }

  if (
    input.mode === "ADDENDUM" &&
    (!input.parentQuotationId || input.parentQuotationId <= 0)
  ) {
    errors.push({
      field: "parentQuotationId",
      messageVi: "Vui lòng chọn báo giá gốc cho Phụ lục phát sinh.",
      messageEn: "Please select a parent quotation for the Variation Order / Addendum.",
    });
  }

  if (
    input.commitTarget === "EXISTING_DRAFT" &&
    (!input.targetQuotationId || input.targetQuotationId <= 0)
  ) {
    errors.push({
      field: "targetQuotationId",
      messageVi: "Không có bản nháp hợp lệ để cập nhật.",
      messageEn: "No editable draft quotation is selected for update.",
    });
  }

  if (!input.provider.trim() || !input.model.trim()) {
    errors.push({
      field: "model",
      messageVi: "Vui lòng chọn nhà cung cấp AI và model xử lý.",
      messageEn: "Please select an AI provider and model.",
    });
  }

  if (!input.hasSavedKey && !(input.ephemeralApiKey ?? "").trim()) {
    errors.push({
      field: "apiKey",
      messageVi: "Chưa có API key đã lưu. Vui lòng nhập API key tạm cho phiên này.",
      messageEn: "No saved API key for this provider. Please provide an ephemeral API key.",
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function countTotalDraftItems(
  sections: QuotationAiDraftSection[],
): number {
  return sections.reduce((sum, sec) => sum + sec.items.length, 0);
}

export function countLowConfidenceItems(
  sections: QuotationAiDraftSection[],
): number {
  return sections.reduce(
    (sum, sec) =>
      sum + sec.items.filter((item) => item.confidence === "low").length,
    0,
  );
}
