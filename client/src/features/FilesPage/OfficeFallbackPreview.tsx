import { useEffect, useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Presentation,
  RefreshCw,
} from "lucide-react";

import { useLanguage } from "@/features/Language/LanguageContext";
import { fetchAuthenticatedFileBlob } from "./fileService";
import {
  DEFAULT_FALLBACK_MAX_ROWS,
  getExcelColumnLabel,
  getFallbackPreviewKind,
  getOfficeDocumentType,
  getOfficeExtension,
  normalizeOnlyOfficeLang,
  normalizeSheetRows,
  parseCsvText,
  type ParsedWorkbookSheet,
} from "./onlyofficeHelpers";

export interface OfficeFallbackPreviewProps {
  fileId?: number;
  publicContentUrl?: string;
  fileName: string;
  mimeType?: string | null;
  onDownload?: () => void;
}

const sanitizeExtractedCss = (cssText: string): string =>
  cssText
    .replace(/@import[^;]+;/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/url\s*\(\s*(['"]?)\s*https?:[^)]*\)/gi, "none");

interface DocxRenderPayload {
  kind: "docx";
  bodyHtml: string;
  cssText: string;
}

interface TableRenderPayload {
  kind: "table";
  sheets: ParsedWorkbookSheet[];
}

type LoadedPreviewPayload = DocxRenderPayload | TableRenderPayload;

interface PreviewLoadState {
  key: string;
  status: "ready" | "error";
  payload?: LoadedPreviewPayload;
  errorStatus?: number | null;
  errorMessage?: string;
}

export function OfficeFallbackPreview({
  fileId,
  publicContentUrl,
  fileName,
  mimeType,
  onDownload,
}: OfficeFallbackPreviewProps) {
  const { language } = useLanguage();
  const isEn = normalizeOnlyOfficeLang(language) === "en";

  const previewKind = getFallbackPreviewKind(fileName, mimeType);
  const docType = getOfficeDocumentType(fileName, mimeType);
  const extUpper = (getOfficeExtension(fileName, mimeType) || "OFFICE").toUpperCase();

  const [retryTick, setRetryTick] = useState(0);
  const [sheetSelection, setSheetSelection] = useState<{
    key: string;
    index: number;
  }>({ key: "", index: 0 });
  const [loadState, setLoadState] = useState<PreviewLoadState | null>(null);
  const docxHostRef = useRef<HTMLDivElement>(null);

  const requestKey =
    previewKind === "unsupported"
      ? ""
      : `${previewKind}:${fileId ?? 0}:${publicContentUrl ?? ""}:${fileName}:${retryTick}`;

  const selectedSheetIndex =
    sheetSelection.key === requestKey ? sheetSelection.index : 0;

  useEffect(() => {
    if (!requestKey || previewKind === "unsupported") return;

    const controller = new AbortController();
    let cancelled = false;

    const loadPreview = async () => {
      try {
        let blob: Blob;
        if (publicContentUrl) {
          const res = await fetch(publicContentUrl, {
            method: "GET",
            signal: controller.signal,
          });
          if (!res.ok) {
            throw new Error(`HTTP_${res.status}`);
          }
          blob = await res.blob();
        } else if (fileId && fileId > 0) {
          const fetched = await fetchAuthenticatedFileBlob(
            fileId,
            "original",
            controller.signal,
          );
          blob = fetched.blob;
        } else {
          throw new Error("INVALID_SOURCE");
        }

        if (cancelled) return;

        if (previewKind === "docx") {
          const [{ renderAsync }, domPurifyMod] = await Promise.all([
            import("docx-preview"),
            import("dompurify"),
          ]);
          if (cancelled) return;

          const DOMPurify = domPurifyMod.default;
          const detachedBody = document.createElement("div");
          const detachedStyles = document.createElement("div");

          await renderAsync(blob, detachedBody, detachedStyles, {
            className: "fp-docx",
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: true,
            breakPages: true,
            useBase64URL: true,
            renderHeaders: true,
            renderFooters: true,
            renderFootnotes: true,
            renderEndnotes: true,
          });

          if (cancelled) return;

          const sanitizedBody = DOMPurify.sanitize(detachedBody.innerHTML, {
            USE_PROFILES: { html: true },
            FORBID_TAGS: [
              "script",
              "iframe",
              "object",
              "embed",
              "form",
              "input",
              "button",
              "link",
              "meta",
              "base",
            ],
            ADD_ATTR: ["style", "class", "colspan", "rowspan"],
          });

          const rawStyles = Array.from(
            detachedStyles.querySelectorAll("style"),
          )
            .map((el) => el.textContent ?? "")
            .join("\n");
          const sanitizedCss = sanitizeExtractedCss(rawStyles);

          setLoadState({
            key: requestKey,
            status: "ready",
            payload: {
              kind: "docx",
              bodyHtml: sanitizedBody,
              cssText: sanitizedCss,
            },
          });
          return;
        }

        if (previewKind === "csv") {
          const text = await blob.text();
          if (cancelled) return;
          const parsed = parseCsvText(text, DEFAULT_FALLBACK_MAX_ROWS);
          setLoadState({
            key: requestKey,
            status: "ready",
            payload: {
              kind: "table",
              sheets: [
                {
                  name: fileName.replace(/\.[^.]+$/, "") || "CSV",
                  ...parsed,
                },
              ],
            },
          });
          return;
        }

        // previewKind === "xlsx"
        const readExcelMod = await import("read-excel-file/browser");
        const readXlsxFile = readExcelMod.default;
        const workbookSheets = await readXlsxFile(blob);
        if (cancelled) return;

        const sheets: ParsedWorkbookSheet[] = workbookSheets.map((ws, idx) => ({
          name: ws.sheet?.trim() || `Sheet ${idx + 1}`,
          ...normalizeSheetRows(ws.data ?? [], DEFAULT_FALLBACK_MAX_ROWS),
        }));

        setLoadState({
          key: requestKey,
          status: "ready",
          payload: {
            kind: "table",
            sheets,
          },
        });
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted) return;
        const status = isAxiosError(err) ? (err.response?.status ?? null) : null;
        const message = err instanceof Error ? err.message : "";
        setLoadState({
          key: requestKey,
          status: "error",
          errorStatus: status,
          errorMessage: message,
        });
      }
    };

    void loadPreview();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [requestKey, previewKind, fileId, publicContentUrl, fileName]);

  const activeState = loadState?.key === requestKey ? loadState : null;

  // Mount sanitized DOCX HTML & CSS cleanly into the ref container
  useEffect(() => {
    const host = docxHostRef.current;
    if (!host) return;
    if (
      !activeState ||
      activeState.status !== "ready" ||
      activeState.payload?.kind !== "docx"
    ) {
      host.replaceChildren();
      return;
    }

    const { bodyHtml, cssText } = activeState.payload;
    host.replaceChildren();

    if (cssText.trim()) {
      const styleEl = document.createElement("style");
      styleEl.textContent = cssText;
      host.appendChild(styleEl);
    }

    const contentEl = document.createElement("div");
    contentEl.className = "fp-docx-rendered";
    // bodyHtml has already been sanitized by DOMPurify above
    contentEl.innerHTML = bodyHtml;
    host.appendChild(contentEl);

    return () => {
      host.replaceChildren();
    };
  }, [activeState]);

  const activeTablePayload =
    activeState?.status === "ready" && activeState.payload?.kind === "table"
      ? activeState.payload
      : null;

  const activeSheet = useMemo(() => {
    if (!activeTablePayload || activeTablePayload.sheets.length === 0) {
      return null;
    }
    const safeIdx = Math.min(
      selectedSheetIndex,
      activeTablePayload.sheets.length - 1,
    );
    return activeTablePayload.sheets[Math.max(0, safeIdx)];
  }, [activeTablePayload, selectedSheetIndex]);

  const renderFormatIcon = (size: number) => {
    if (docType === "cell") return <FileSpreadsheet size={size} aria-hidden="true" />;
    if (docType === "slide") return <Presentation size={size} aria-hidden="true" />;
    return <FileText size={size} aria-hidden="true" />;
  };

  // Unsupported binary / slide Office formats without ONLYOFFICE (.doc, .xls, .ppt, .pptx, .odt, .ods, .odp, .rtf)
  if (previewKind === "unsupported") {
    return (
      <div className="fp-office-unsupported">
        <div className="fp-office-unsupported-icon">
          {renderFormatIcon(26)}
        </div>
        <span className="fp-office-ext-pill fp-mono">{extUpper}</span>
        <p className="fp-office-unsupported-title">
          {isEn
            ? "ONLYOFFICE server is required to open or edit this format in the browser"
            : "Cần bật site ONLYOFFICE để mở/sửa định dạng này trực tiếp trên web"}
        </p>
        <p className="fp-office-unsupported-desc">
          {isEn
            ? "Built-in quick preview supports .docx, .xlsx, and .csv. Download the file or connect an ONLYOFFICE Document Server for full viewing and editing."
            : "Chế độ xem nhanh tích hợp hỗ trợ .docx, .xlsx và .csv. Bạn có thể tải tệp về máy hoặc kết nối máy chủ ONLYOFFICE để xem và chỉnh sửa đầy đủ."}
        </p>
        {onDownload && (
          <button
            type="button"
            className="fp-btn fp-btn-action fp-btn-sm mt-1"
            onClick={onDownload}
          >
            <Download size={14} aria-hidden="true" />
            {isEn ? "Download" : "Tải xuống"}
          </button>
        )}
      </div>
    );
  }

  if (!activeState) {
    return (
      <div className="fp-office-loading" role="status" aria-live="polite">
        <Loader2
          size={24}
          className="animate-spin text-[#b88d3e]"
          aria-hidden="true"
        />
        <span className="text-[13px] font-medium text-[#5c5140]">
          {previewKind === "docx"
            ? isEn
              ? "Rendering Word quick preview..."
              : "Đang dựng bản xem nhanh tài liệu Word..."
            : isEn
              ? "Parsing spreadsheet quick preview..."
              : "Đang đọc bảng tính xem nhanh..."}
        </span>
      </div>
    );
  }

  if (activeState.status === "error") {
    const isForbidden = activeState.errorStatus === 403;
    return (
      <div className="fp-office-error" role="alert">
        <div className="fp-cad-error-icon">
          <AlertTriangle size={20} aria-hidden="true" />
        </div>
        <p className="fp-office-unsupported-title">
          {isForbidden
            ? isEn
              ? "You do not have permission to preview this file"
              : "Bạn không có quyền xem trước tệp này"
            : isEn
              ? "Could not render quick preview for this Office file"
              : "Không thể dựng bản xem nhanh cho tệp Office này"}
        </p>
        <p className="fp-office-unsupported-desc">
          {isForbidden
            ? isEn
              ? "Contact the project administrator if you need access."
              : "Vui lòng liên hệ quản trị dự án nếu bạn cần cấp quyền."
            : isEn
              ? "The file may be password-protected, corrupted, or use an older format. Try reloading or downloading."
              : "Tệp có thể được đặt mật khẩu, bị lỗi cấu trúc hoặc dùng định dạng cũ. Bạn có thể thử lại hoặc tải tệp xuống."}
        </p>
        {!isForbidden && (
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              className="fp-btn fp-btn-secondary fp-btn-sm"
              onClick={() => setRetryTick((n) => n + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {isEn ? "Retry" : "Thử lại"}
            </button>
            {onDownload && (
              <button
                type="button"
                className="fp-btn fp-btn-action fp-btn-sm"
                onClick={onDownload}
              >
                <Download size={14} aria-hidden="true" />
                {isEn ? "Download" : "Tải xuống"}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (activeState.payload?.kind === "docx") {
    return (
      <div className="fp-docx-scroll">
        <div ref={docxHostRef} className="fp-docx-host" />
      </div>
    );
  }

  if (!activeTablePayload || activeTablePayload.sheets.length === 0 || !activeSheet) {
    return (
      <div className="fp-office-unsupported">
        <div className="fp-office-unsupported-icon">
          <FileSpreadsheet size={24} aria-hidden="true" />
        </div>
        <p className="fp-office-unsupported-title">
          {isEn ? "Spreadsheet has no readable rows" : "Bảng tính chưa có dữ liệu hiển thị"}
        </p>
      </div>
    );
  }

  const colCount = Math.max(activeSheet.columnCount, 1);
  const colIndices = Array.from({ length: colCount }, (_, idx) => idx);

  return (
    <div className="fp-sheet-preview">
      {/* Sheet Tabs + Row Count Summary */}
      <div className="fp-sheet-tabs-bar">
        <div
          className="fp-sheet-tabs"
          role="tablist"
          aria-label={isEn ? "Workbook sheets" : "Danh sách trang tính"}
        >
          {activeTablePayload.sheets.map((sheet, idx) => {
            const isSelected = idx === selectedSheetIndex;
            return (
              <button
                key={`${sheet.name}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`fp-sheet-tab ${isSelected ? "is-active" : ""}`}
                onClick={() =>
                  setSheetSelection({ key: requestKey, index: idx })
                }
              >
                {sheet.name}
              </button>
            );
          })}
        </div>

        <span className="fp-sheet-meta fp-num">
          {activeSheet.totalRows} {isEn ? "rows" : "dòng"} · {activeSheet.columnCount}{" "}
          {isEn ? "cols" : "cột"}
        </span>
      </div>

      {activeSheet.truncated && (
        <div className="fp-sheet-cap-banner" role="status">
          <Info size={14} className="shrink-0" aria-hidden="true" />
          <span>
            {isEn
              ? `Showing the first ${activeSheet.rows.length} of ${activeSheet.totalRows} rows. Open in ONLYOFFICE or download to view all rows.`
              : `Đang hiển thị ${activeSheet.rows.length} / ${activeSheet.totalRows} dòng đầu tiên. Mở ONLYOFFICE hoặc tải tệp xuống để xem toàn bộ.`}
          </span>
        </div>
      )}

      {activeSheet.rows.length === 0 ? (
        <div className="fp-sheet-empty">
          {isEn ? "This sheet is empty." : "Trang tính này đang trống."}
        </div>
      ) : (
        <div className="fp-sheet-table-wrap">
          <table className="fp-sheet-table">
            <thead>
              <tr>
                <th scope="col" className="fp-sheet-rn-col">
                  #
                </th>
                {colIndices.map((colIdx) => (
                  <th key={colIdx} scope="col" className="fp-sheet-col-head">
                    {getExcelColumnLabel(colIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeSheet.rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  <th scope="row" className="fp-sheet-rn fp-num">
                    {rowIdx + 1}
                  </th>
                  {colIndices.map((colIdx) => (
                    <td key={colIdx} className="fp-sheet-cell">
                      {row[colIdx] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
