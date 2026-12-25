export type OfficeDocumentType = "word" | "cell" | "slide";
export type FallbackOfficePreviewKind = "docx" | "xlsx" | "csv" | "unsupported";
export type OnlyOfficeLang = "vi" | "en";

export const DEFAULT_FALLBACK_MAX_ROWS = 500;

const WORD_EXTENSIONS = new Set(["doc", "docx", "odt", "rtf"]);
const CELL_EXTENSIONS = new Set(["xls", "xlsx", "ods", "csv"]);
const SLIDE_EXTENSIONS = new Set(["ppt", "pptx", "odp"]);

const OFFICE_EXTENSIONS = new Set([
  ...WORD_EXTENSIONS,
  ...CELL_EXTENSIONS,
  ...SLIDE_EXTENSIONS,
]);

const BLOCKED_ACTIVE_EXTENSIONS = new Set([
  "html",
  "htm",
  "xhtml",
  "mhtml",
  "svg",
  "svgz",
  "xml",
  "js",
  "mjs",
  "cjs",
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/rtf": "rtf",
  "text/rtf": "rtf",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "text/csv": "csv",
  "application/csv": "csv",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.oasis.opendocument.presentation": "odp",
};

const extractRawExtension = (fileName?: string | null): string => {
  if (!fileName) return "";
  const clean = fileName.trim().split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return "";
  return clean.slice(dotIdx + 1).toLowerCase();
};

const normalizeMime = (mimeType?: string | null): string =>
  (mimeType ?? "").split(";")[0].trim().toLowerCase();

export const normalizeOnlyOfficeLang = (language?: string | null): OnlyOfficeLang =>
  language?.trim().toLowerCase().startsWith("en") ? "en" : "vi";

export const getOfficeExtension = (
  fileName?: string | null,
  mimeType?: string | null,
): string => {
  const ext = extractRawExtension(fileName);
  if (ext && BLOCKED_ACTIVE_EXTENSIONS.has(ext)) {
    return "";
  }
  if (ext && OFFICE_EXTENSIONS.has(ext)) {
    return ext;
  }

  const mime = normalizeMime(mimeType);
  if (mime && MIME_TO_EXTENSION[mime]) {
    return MIME_TO_EXTENSION[mime];
  }

  return "";
};

export const isOfficeDocument = (
  fileName?: string | null,
  mimeType?: string | null,
): boolean => Boolean(getOfficeExtension(fileName, mimeType));

export const getOfficeDocumentType = (
  fileName?: string | null,
  mimeType?: string | null,
): OfficeDocumentType | null => {
  const ext = getOfficeExtension(fileName, mimeType);
  if (!ext) return null;
  if (WORD_EXTENSIONS.has(ext)) return "word";
  if (CELL_EXTENSIONS.has(ext)) return "cell";
  if (SLIDE_EXTENSIONS.has(ext)) return "slide";
  return null;
};

export const getFallbackPreviewKind = (
  fileName?: string | null,
  mimeType?: string | null,
): FallbackOfficePreviewKind => {
  const ext = getOfficeExtension(fileName, mimeType);
  if (ext === "docx") return "docx";
  if (ext === "xlsx") return "xlsx";
  if (ext === "csv") return "csv";
  return "unsupported";
};

export const normalizeDocumentServerUrl = (url?: string | null): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.href.replace(/\/+$/, "");
  } catch {
    return "";
  }
};

export const getDocumentServerHostLabel = (url?: string | null): string => {
  const normalized = normalizeDocumentServerUrl(url);
  if (!normalized) return "";
  try {
    return new URL(normalized).host;
  } catch {
    return "";
  }
};

export const isMixedContentDocumentServer = (
  documentServerUrl?: string | null,
  pageProtocol?: string,
): boolean => {
  const normalized = normalizeDocumentServerUrl(documentServerUrl);
  if (!normalized) return false;
  const currentProtocol =
    pageProtocol ??
    (typeof window !== "undefined" ? window.location.protocol : "");
  if (currentProtocol !== "https:") return false;
  try {
    return new URL(normalized).protocol === "http:";
  } catch {
    return false;
  }
};

export interface ParsedSheetResult {
  rows: string[][];
  totalRows: number;
  truncated: boolean;
  columnCount: number;
}

export interface ParsedWorkbookSheet extends ParsedSheetResult {
  name: string;
}

/**
 * RFC-4180 CSV parser returning plain text cells (zero HTML) with a hard row cap.
 */
export const parseCsvText = (
  rawText: string,
  maxRows: number = DEFAULT_FALLBACK_MAX_ROWS,
): ParsedSheetResult => {
  const limit = Number.isFinite(maxRows) && maxRows > 0 ? Math.floor(maxRows) : DEFAULT_FALLBACK_MAX_ROWS;
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;
  if (!text.length) {
    return { rows: [], totalRows: 0, truncated: false, columnCount: 0 };
  }

  const rows: string[][] = [];
  let totalRows = 0;
  let columnCount = 0;

  let currentRow: string[] = [];
  let field = "";
  let inQuotes = false;
  let rowHasContent = false;

  const commitRow = () => {
    currentRow.push(field);
    field = "";
    const isSingleEmptyTrailing =
      currentRow.length === 1 && currentRow[0] === "" && !rowHasContent;
    if (!isSingleEmptyTrailing) {
      totalRows += 1;
      if (rows.length < limit) {
        rows.push(currentRow);
        if (currentRow.length > columnCount) {
          columnCount = currentRow.length;
        }
      }
    }
    currentRow = [];
    rowHasContent = false;
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      rowHasContent = true;
    } else if (ch === ",") {
      currentRow.push(field);
      field = "";
      rowHasContent = true;
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      commitRow();
    } else if (ch === "\n") {
      commitRow();
    } else {
      field += ch;
      rowHasContent = true;
    }
  }

  if (rowHasContent || currentRow.length > 0 || field.length > 0) {
    commitRow();
  }

  return {
    rows,
    totalRows,
    truncated: totalRows > limit,
    columnCount,
  };
};

export const formatCellValue = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const hasTime =
      value.getUTCHours() !== 0 ||
      value.getUTCMinutes() !== 0 ||
      value.getUTCSeconds() !== 0;
    const yyyy = value.getUTCFullYear();
    const mm = String(value.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(value.getUTCDate()).padStart(2, "0");
    if (!hasTime) return `${yyyy}-${mm}-${dd}`;
    const hh = String(value.getUTCHours()).padStart(2, "0");
    const min = String(value.getUTCMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
};

export const normalizeSheetRows = (
  rawRows: ReadonlyArray<ReadonlyArray<unknown>>,
  maxRows: number = DEFAULT_FALLBACK_MAX_ROWS,
): ParsedSheetResult => {
  const limit = Number.isFinite(maxRows) && maxRows > 0 ? Math.floor(maxRows) : DEFAULT_FALLBACK_MAX_ROWS;

  let lastNonEmptyIdx = rawRows.length - 1;
  while (lastNonEmptyIdx >= 0) {
    const row = rawRows[lastNonEmptyIdx];
    const hasCell =
      Array.isArray(row) &&
      row.some((cell) => formatCellValue(cell).trim().length > 0);
    if (hasCell) break;
    lastNonEmptyIdx -= 1;
  }

  const effectiveLength = lastNonEmptyIdx + 1;
  const cappedLength = Math.min(effectiveLength, limit);
  const rows: string[][] = [];
  let columnCount = 0;

  for (let i = 0; i < cappedLength; i += 1) {
    const rawRow = Array.isArray(rawRows[i]) ? rawRows[i] : [];
    const formatted = rawRow.map((cell) => formatCellValue(cell));
    while (formatted.length > 0 && formatted[formatted.length - 1] === "") {
      formatted.pop();
    }
    if (formatted.length > columnCount) {
      columnCount = formatted.length;
    }
    rows.push(formatted);
  }

  return {
    rows,
    totalRows: effectiveLength,
    truncated: effectiveLength > limit,
    columnCount,
  };
};

export const getExcelColumnLabel = (index: number): string => {
  let n = Math.max(0, Math.floor(index));
  let label = "";
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
};
