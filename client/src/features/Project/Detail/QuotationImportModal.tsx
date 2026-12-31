import { Fragment, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseCsvText } from "@/features/FilesPage/onlyofficeHelpers";
import { formatVnd } from "../projectOverviewHelpers";
import {
  getPricingModeLabel,
  getQuotationError,
  importProjectQuotationItems,
  type ProjectQuotationDetail,
} from "../projectQuotationService";
import {
  buildSampleBoqCsv,
  parseBoqRowsForImport,
  type ParsedBoqImportResult,
} from "../quotationImportParser";

interface QuotationImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  quotation: ProjectQuotationDetail;
  isEn: boolean;
  onImported: (updated: ProjectQuotationDetail) => void;
}

interface LoadedSheet {
  name: string;
  rows: ReadonlyArray<ReadonlyArray<unknown>>;
}

export default function QuotationImportModal({
  open,
  onOpenChange,
  projectId,
  quotation,
  isEn,
  onImported,
}: QuotationImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<LoadedSheet[]>([]);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [readError, setReadError] = useState("");
  const [readingFile, setReadingFile] = useState(false);

  const [mode, setMode] = useState<"REPLACE" | "APPEND">("REPLACE");
  const [submitting, setSubmitting] = useState(false);

  const parsed: ParsedBoqImportResult | null = useMemo(() => {
    const activeSheet = sheets[selectedSheetIdx];
    if (!activeSheet) return null;
    return parseBoqRowsForImport(activeSheet.rows, quotation.pricingMode);
  }, [sheets, selectedSheetIdx, quotation.pricingMode]);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setReadingFile(true);
    setReadError("");
    setFileName(file.name);
    setSheets([]);
    setSelectedSheetIdx(0);

    try {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith(".csv")) {
        const text = await file.text();
        const csvParsed = parseCsvText(text, 5000);
        setSheets([
          {
            name: file.name.replace(/\.[^.]+$/, "") || "CSV",
            rows: csvParsed.rows,
          },
        ]);
      } else if (lowerName.endsWith(".xlsx")) {
        const readExcelMod = await import("read-excel-file/browser");
        const readXlsxFile = readExcelMod.default;
        const workbookSheets = await readXlsxFile(file);
        const loaded: LoadedSheet[] = workbookSheets.map((ws, idx) => ({
          name: ws.sheet?.trim() || `Sheet ${idx + 1}`,
          rows: ws.data ?? [],
        }));
        if (loaded.length === 0) {
          setReadError(
            isEn
              ? "The selected Excel file contains no sheets."
              : "Tệp Excel không chứa trang tính (sheet) nào.",
          );
        } else {
          setSheets(loaded);
        }
      } else {
        setReadError(
          isEn
            ? "Unsupported file type. Please upload an .xlsx (or .csv) spreadsheet."
            : "Định dạng không hỗ trợ. Vui lòng chọn tệp Excel (.xlsx) hoặc .csv.",
        );
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      setReadError(
        detail ||
          (isEn
            ? "Failed to read the Excel file. Please verify it is a valid .xlsx workbook."
            : "Không thể đọc tệp Excel. Vui lòng kiểm tra tệp .xlsx hợp lệ."),
      );
    } finally {
      setReadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDownloadSample = () => {
    const csv = buildSampleBoqCsv(quotation.pricingMode);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mau-boq-${quotation.pricingMode.toLowerCase()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const canImport = Boolean(
    parsed &&
      parsed.sections.length > 0 &&
      parsed.totalItems > 0 &&
      parsed.errors.length === 0 &&
      !submitting,
  );

  const handleConfirmImport = async () => {
    if (!canImport || !parsed) return;
    setSubmitting(true);
    try {
      const updated = await importProjectQuotationItems(
        projectId,
        quotation.id,
        {
          mode,
          sections: parsed.sections,
        },
      );
      toast.success(
        isEn
          ? `Imported ${parsed.totalItems} BOQ items (${mode}).`
          : `Đã nhập ${parsed.totalItems} công tác BOQ thành công (${mode === "REPLACE" ? "Thay thế" : "Thêm nối tiếp"}).`,
      );
      onImported(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setSubmitting(false);
    }
  };

  const formatHint =
    quotation.pricingMode === "DETAILED_BREAKDOWN"
      ? isEn
        ? "Columns: Section, Code, Name, Spec, Unit, Qty, Material Price, Labor Price, Machine Price, Budget Category, Note"
        : "Cột hỗ trợ: Chương, Mã hiệu, Tên công tác, Quy cách, ĐVT, Khối lượng, ĐG Vật tư, ĐG Nhân công, ĐG Máy, Nhóm ngân sách, Ghi chú"
      : quotation.pricingMode === "AREA_PACKAGE"
        ? isEn
          ? "Columns: Section, Code, Name, Unit, Qty (m²), Area Factor, Unit Price, Budget Category, Note"
          : "Cột hỗ trợ: Chương, Mã hiệu, Tên công tác, ĐVT, Khối lượng (m²), Hệ số diện tích, Đơn giá, Nhóm ngân sách, Ghi chú"
        : isEn
          ? "Columns: Section, Code, Name, Spec, Unit, Qty, Unit Price, Budget Category, Note"
          : "Cột hỗ trợ: Chương, Mã hiệu, Tên công tác, Quy cách, ĐVT, Khối lượng, Đơn giá, Nhóm ngân sách, Ghi chú";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-[820px] sm:max-w-[820px] gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-[#ece9f0] bg-[#fcfbf8] px-5 py-4 pr-12">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]">
              <FileSpreadsheet size={18} aria-hidden="true" />
            </span>
            <div>
              <DialogTitle className="text-[15.5px] font-semibold text-[#1e1c22]">
                {isEn
                  ? "Import BOQ from Excel (.xlsx)"
                  : "Nhập BOQ từ tệp Excel (.xlsx)"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] text-[#5b5863]">
                {quotation.code} (v{quotation.version}) ·{" "}
                {getPricingModeLabel(quotation.pricingMode, isEn)}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="max-h-[72vh] space-y-4 overflow-y-auto px-5 py-4">
          {/* Format guide + Upload trigger */}
          <div className="rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] text-[#475569]">
                <strong className="text-[#111111]">
                  {isEn ? "Supported column format:" : "Cấu trúc cột tự động nhận diện:"}
                </strong>{" "}
                {formatHint}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadSample}
                className="h-7.5 shrink-0 gap-1.5 bg-white text-[11.5px]"
              >
                <Download size={12.5} aria-hidden="true" />
                <span>{isEn ? "Sample template" : "Tải file mẫu"}</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                id="boq-excel-upload-input"
                onChange={(e) =>
                  void handleFileSelected(e.target.files?.[0] ?? null)
                }
              />
              <Button
                type="button"
                variant="outline"
                disabled={readingFile || submitting}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 gap-1.5 border-[#b88d3e] bg-white text-xs font-semibold text-[#855f1b] hover:bg-[#fdf8ec]"
              >
                <Upload size={14} aria-hidden="true" />
                <span>
                  {readingFile
                    ? isEn
                      ? "Reading spreadsheet..."
                      : "Đang đọc tệp Excel..."
                    : fileName
                      ? isEn
                        ? "Choose another .xlsx file"
                        : "Chọn tệp .xlsx khác"
                      : isEn
                        ? "Upload .xlsx File"
                        : "Chọn tệp Excel (.xlsx)"}
                </span>
              </Button>

              {fileName && (
                <span className="text-xs font-medium text-[#111111] truncate max-w-[300px]">
                  {fileName}
                </span>
              )}

              {sheets.length > 1 && (
                <div className="ml-auto flex items-center gap-2">
                  <span className="text-xs text-[#64748b]">Sheet:</span>
                  <Select
                    value={String(selectedSheetIdx)}
                    onValueChange={(v) =>
                      v !== null && setSelectedSheetIdx(Number(v))
                    }
                  >
                    <SelectTrigger className="h-8 w-[180px] bg-white text-xs">
                      <SelectValue>
                        {sheets[selectedSheetIdx]?.name ?? "Sheet 1"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {sheets.map((s, idx) => (
                        <SelectItem key={s.name + idx} value={String(idx)}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </div>

          {/* Import Mode Selector */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode("REPLACE")}
              className={`rounded-lg border p-3 text-left transition-colors ${
                mode === "REPLACE"
                  ? "border-[#b88d3e] bg-[#fdf8ec]"
                  : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
              }`}
            >
              <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                {isEn
                  ? "Replace Existing BOQ (REPLACE)"
                  : "Thay thế toàn bộ BOQ hiện tại (REPLACE)"}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#64748b]">
                {isEn
                  ? "Clears current sections and replaces them with rows from this Excel file."
                  : "Xóa các chương/công tác cũ trong báo giá và thay bằng dữ liệu từ tệp Excel."}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode("APPEND")}
              className={`rounded-lg border p-3 text-left transition-colors ${
                mode === "APPEND"
                  ? "border-[#2563eb] bg-[#eff6ff]"
                  : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
              }`}
            >
              <span className="block text-[12.5px] font-semibold text-[#1e1c22]">
                {isEn
                  ? "Append to Existing BOQ (APPEND)"
                  : "Thêm nối tiếp vào BOQ hiện tại (APPEND)"}
              </span>
              <span className="mt-0.5 block text-[11px] text-[#64748b]">
                {isEn
                  ? "Keeps current BOQ sections and appends parsed sections at the end."
                  : "Giữ nguyên các chương đã có và bổ sung thêm các chương/công tác mới."}
              </span>
            </button>
          </div>

          {/* Read Error */}
          {readError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-3 text-xs text-[#be123c]"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{readError}</span>
            </div>
          )}

          {/* Validation Errors */}
          {parsed && parsed.errors.length > 0 && (
            <div
              role="alert"
              className="space-y-1.5 rounded-lg border border-[#fecdd3] bg-[#fff1f2] p-3 text-xs text-[#be123c]"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle size={14} aria-hidden="true" />
                <span>
                  {isEn
                    ? `Found ${parsed.errors.length} validation error(s) — please fix before importing:`
                    : `Phát hiện ${parsed.errors.length} lỗi dữ liệu — vui lòng sửa trước khi nhập:`}
                </span>
              </div>
              <ul className="list-disc space-y-0.5 pl-5">
                {parsed.errors.slice(0, 8).map((err, i) => (
                  <li key={`${err.rowNumber}-${i}`}>
                    {isEn ? err.messageEn : err.messageVi}
                  </li>
                ))}
                {parsed.errors.length > 8 && (
                  <li>
                    {isEn
                      ? `...and ${parsed.errors.length - 8} more errors.`
                      : `...và ${parsed.errors.length - 8} lỗi khác.`}
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Warnings */}
          {parsed && parsed.warnings.length > 0 && (
            <div className="space-y-1 rounded-lg border border-[#fde68a] bg-[#fffbeb] p-3 text-xs text-[#92400e]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>
                  {isEn
                    ? `${parsed.warnings.length} mapping note(s):`
                    : `${parsed.warnings.length} lưu ý tự động ánh xạ:`}
                </span>
              </div>
              <ul className="list-disc space-y-0.5 pl-5">
                {parsed.warnings.slice(0, 4).map((w, i) => (
                  <li key={`${w.rowNumber}-${i}`}>
                    {isEn ? w.messageEn : w.messageVi}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Summary & Table */}
          {parsed && parsed.sections.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] px-3.5 py-2.5 text-xs text-[#065f46]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  {isEn
                    ? `Parsed ${parsed.sections.length} section(s), ${parsed.totalItems} work item(s)`
                    : `Đã đọc ${parsed.sections.length} chương, ${parsed.totalItems} công tác hợp lệ`}
                </span>
                <span className="font-bold tabular-nums">
                  {isEn ? "Direct Cost (Net):" : "Chi phí trực tiếp (Trước VAT):"}{" "}
                  {formatVnd(parsed.estimatedDirectCost)}
                </span>
              </div>

              <div className="max-h-[260px] overflow-auto rounded-lg border border-[#e6e4de]">
                <table className="w-full min-w-[640px] border-collapse text-left text-[11.5px]">
                  <thead className="sticky top-0 bg-[#faf9f5] text-[10.5px] font-semibold text-[#5f6368]">
                    <tr className="border-b border-[#e6e4de]">
                      <th className="px-2.5 py-2">{isEn ? "Code" : "Mã"}</th>
                      <th className="px-2.5 py-2">
                        {isEn ? "Work Item" : "Tên công tác"}
                      </th>
                      <th className="px-2 py-2">{isEn ? "Unit" : "ĐVT"}</th>
                      <th className="px-2 py-2 text-right">
                        {isEn ? "Qty" : "KL"}
                      </th>
                      {quotation.pricingMode === "AREA_PACKAGE" && (
                        <th className="px-2 py-2 text-right">
                          {isEn ? "Factor" : "Hệ số"}
                        </th>
                      )}
                      {quotation.pricingMode === "DETAILED_BREAKDOWN" ? (
                        <>
                          <th className="px-2 py-2 text-right">
                            {isEn ? "Mat" : "VT"}
                          </th>
                          <th className="px-2 py-2 text-right">
                            {isEn ? "Lab" : "NC"}
                          </th>
                          <th className="px-2 py-2 text-right">
                            {isEn ? "Mac" : "Máy"}
                          </th>
                        </>
                      ) : (
                        <th className="px-2 py-2 text-right">
                          {isEn ? "Unit Price" : "Đơn giá"}
                        </th>
                      )}
                      <th className="px-2.5 py-2 text-right">
                        {isEn ? "Line Total" : "Thành tiền"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f0ec] tabular-nums">
                    {parsed.sections.map((sec, sIdx) => (
                      <Fragment key={`sec-${sIdx}-${sec.title}`}>
                        <tr
                          className="bg-[#fdf8ec] font-semibold text-[#6d4d13]"
                        >
                          <td className="px-2.5 py-1.5">{sec.code}</td>
                          <td
                            colSpan={
                              quotation.pricingMode === "DETAILED_BREAKDOWN"
                                ? 7
                                : quotation.pricingMode === "AREA_PACKAGE"
                                  ? 6
                                  : 5
                            }
                            className="px-2.5 py-1.5"
                          >
                            {sec.title} ({sec.items.length}{" "}
                            {isEn ? "items" : "công tác"})
                          </td>
                        </tr>
                        {sec.items.map((item, iIdx) => (
                          <tr
                            key={`item-${sIdx}-${iIdx}`}
                            className="bg-white hover:bg-[#fcfbf8]"
                          >
                            <td className="px-2.5 py-1.5 text-[#64748b]">
                              {item.code || `${sIdx + 1}.${iIdx + 1}`}
                            </td>
                            <td className="px-2.5 py-1.5 font-medium text-[#111111]">
                              {item.name}
                            </td>
                            <td className="px-2 py-1.5 text-[#5f6368]">
                              {item.unit}
                            </td>
                            <td className="px-2 py-1.5 text-right">
                              {item.quantity}
                            </td>
                            {quotation.pricingMode === "AREA_PACKAGE" && (
                              <td className="px-2 py-1.5 text-right">
                                {item.areaFactor}
                              </td>
                            )}
                            {quotation.pricingMode === "DETAILED_BREAKDOWN" ? (
                              <>
                                <td className="px-2 py-1.5 text-right">
                                  {formatVnd(item.materialUnitPrice)}
                                </td>
                                <td className="px-2 py-1.5 text-right">
                                  {formatVnd(item.laborUnitPrice)}
                                </td>
                                <td className="px-2 py-1.5 text-right">
                                  {formatVnd(item.machineUnitPrice)}
                                </td>
                              </>
                            ) : (
                              <td className="px-2 py-1.5 text-right">
                                {formatVnd(item.unitPrice)}
                              </td>
                            )}
                            <td className="px-2.5 py-1.5 text-right font-semibold text-[#111111]">
                              {formatVnd(item.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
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
            type="button"
            disabled={!canImport}
            onClick={() => void handleConfirmImport()}
            className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
          >
            <Upload size={14} aria-hidden="true" />
            <span>
              {submitting
                ? isEn
                  ? "Importing..."
                  : "Đang nhập BOQ..."
                : isEn
                  ? `Import ${parsed?.totalItems ?? 0} Items`
                  : `Nhập ${parsed?.totalItems ?? 0} công tác`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
