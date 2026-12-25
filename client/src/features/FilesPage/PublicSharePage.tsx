import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import {
  AlertTriangle,
  Clock,
  Download,
  Eye,
  File,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Loader2,
  Lock,
  Maximize2,
  Presentation,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import { useLanguage } from "@/features/Language/LanguageContext";
import { formatFileSize } from "./fileService";
import {
  getPublicFileContentUrl,
  getPublicFileMeta,
  isPreviewablePublicImage,
  isPreviewablePublicPdf,
  PublicFileError,
  type PublicFileMeta,
} from "./fileShareService";
import { OnlyOfficeEditorModal } from "./OnlyOfficeEditorModal";
import {
  fetchPublicOnlyOfficeConfig,
  getOfficeDocumentType,
  isOfficeDocument,
  normalizeOnlyOfficeLang,
  type OnlyOfficeConfigResponse,
} from "./onlyofficeService";

const getDisplayExtension = (fileName: string, mimeType?: string | null): string => {
  const clean = fileName.split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx !== -1 && dotIdx < clean.length - 1) {
    return clean.slice(dotIdx + 1).toUpperCase();
  }
  if (mimeType) {
    const sub = mimeType.split("/")[1]?.split(";")[0];
    if (sub) return sub.toUpperCase();
  }
  return "FILE";
};

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "Không giới hạn thời gian";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Không xác định";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

function PublicShareViewer({ token }: { token: string }) {
  const { language } = useLanguage();
  const ooLang = normalizeOnlyOfficeLang(language);
  const isEn = ooLang === "en";

  const [meta, setMeta] = useState<PublicFileMeta | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(token.trim()));
  const [errorStatus, setErrorStatus] = useState<number | null>(
    token.trim() ? null : 404,
  );
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [retryCountdown, setRetryCountdown] = useState<number>(0);
  const [previewFailed, setPreviewFailed] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [officeConfigState, setOfficeConfigState] = useState<{
    key: string;
    config: OnlyOfficeConfigResponse;
  } | null>(null);
  const [officeModalOpen, setOfficeModalOpen] = useState<boolean>(false);

  const retry = useCallback(() => {
    if (retryCountdown > 0) return;
    setLoading(true);
    setErrorStatus(null);
    setErrorMessage("");
    setPreviewFailed(false);
    setReloadTick((n) => n + 1);
  }, [retryCountdown]);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setTimeout(() => {
      setRetryCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [retryCountdown]);

  useEffect(() => {
    if (!meta?.fileName) return;
    const prevTitle = document.title;
    document.title = `${meta.fileName} — LDN Design & Construction`;
    return () => {
      document.title = prevTitle;
    };
  }, [meta?.fileName]);

  useEffect(() => {
    if (!token.trim()) return;

    const controller = new AbortController();
    let active = true;

    getPublicFileMeta(token, controller.signal)
      .then((data) => {
        if (!active) return;
        setMeta(data);
        setErrorStatus(null);
        setErrorMessage("");
        setRetryCountdown(0);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        setMeta(null);
        if (error instanceof PublicFileError) {
          setErrorStatus(error.status);
          setErrorMessage(error.message);
          if (error.status === 429 && error.retryAfterSeconds) {
            setRetryCountdown(error.retryAfterSeconds);
          }
        } else {
          setErrorStatus(0);
          setErrorMessage("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, reloadTick]);

  const contentUrl = token.trim() ? getPublicFileContentUrl(token) : "";
  const downloadUrl = token.trim()
    ? getPublicFileContentUrl(token, { download: true })
    : "";

  const canPreviewImage =
    meta !== null &&
    !previewFailed &&
    isPreviewablePublicImage(meta.mimeType, meta.fileName);

  const canPreviewPdf =
    meta !== null &&
    !previewFailed &&
    isPreviewablePublicPdf(meta.mimeType, meta.fileName);

  const isOffice =
    meta !== null && isOfficeDocument(meta.fileName, meta.mimeType);
  const officeDocType = meta
    ? getOfficeDocumentType(meta.fileName, meta.mimeType)
    : null;
  const officeConfigKey =
    isOffice && token.trim() ? `${token.trim()}:${meta.fileName}:${ooLang}` : "";

  useEffect(() => {
    if (!officeConfigKey) return;

    const controller = new AbortController();
    let active = true;

    fetchPublicOnlyOfficeConfig(token, ooLang, controller.signal)
      .then((cfg) => {
        if (active) {
          setOfficeConfigState({ key: officeConfigKey, config: cfg });
        }
      })
      .catch(() => {
        if (active && !controller.signal.aborted) {
          setOfficeConfigState({
            key: officeConfigKey,
            config: { configured: false },
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [officeConfigKey, token, ooLang]);

  const officeConfig =
    officeConfigState?.key === officeConfigKey
      ? officeConfigState.config
      : null;
  const canOpenOfficeOnline = Boolean(officeConfig?.configured);

  const extBadge = meta ? getDisplayExtension(meta.fileName, meta.mimeType) : "";
  const isGoneOrNotFound = errorStatus === 404 || errorStatus === 410;

  return (
    <section
      className="overflow-hidden rounded-[16px] border border-[#e6decb] bg-white"
      style={{ borderTop: "3px solid #b88d3e" }}
    >
      {loading ? (
        <div
          className="flex min-h-[340px] flex-col items-center justify-center gap-3 px-6 py-12 text-center"
          role="status"
          aria-live="polite"
        >
          <Loader2
            size={28}
            className="animate-spin text-[#b88d3e]"
            aria-hidden="true"
          />
          <p className="text-[14px] font-semibold text-[#2c261b]">
            Đang tải tài liệu chia sẻ...
          </p>
          <p className="text-[12.5px] text-[#6b6152]">
            Vui lòng chờ trong giây lát.
          </p>
        </div>
      ) : isGoneOrNotFound ? (
        <div
          role="alert"
          className="flex min-h-[340px] flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        >
          <div className="grid size-14 place-items-center rounded-[14px] border border-[#fecdd3] bg-[#fff1f2] text-[#be123c]">
            <ShieldAlert size={26} aria-hidden="true" />
          </div>
          <h1 className="mt-1 text-[19px] font-semibold text-[#1e1c22]">
            {errorStatus === 410
              ? "Liên kết đã hết hạn hoặc bị thu hồi"
              : "Liên kết không hợp lệ hoặc đã hết hạn"}
          </h1>
          <p className="max-w-[460px] text-[13px] leading-[1.55] text-[#5c5140]">
            Liên kết chia sẻ này có thể đã bị thu hồi, quá thời hạn hiệu lực
            hoặc đường dẫn không chính xác. Vui lòng liên hệ người gửi để
            được cấp liên kết mới.
          </p>
        </div>
      ) : errorStatus === 429 ? (
        <div
          role="alert"
          className="flex min-h-[340px] flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        >
          <div className="grid size-14 place-items-center rounded-[14px] border border-[#fde68a] bg-[#fffbeb] text-[#b45309]">
            <AlertTriangle size={26} aria-hidden="true" />
          </div>
          <h1 className="mt-1 text-[19px] font-semibold text-[#1e1c22]">
            Quá nhiều yêu cầu truy cập
          </h1>
          <p className="max-w-[440px] text-[13px] leading-[1.55] text-[#5c5140]">
            Hệ thống tạm giới hạn lượt truy cập để bảo vệ tài liệu (429 Too Many
            Requests).{" "}
            {retryCountdown > 0
              ? `Vui lòng đợi ${retryCountdown} giây rồi thử lại.`
              : "Bạn có thể thử tải lại ngay bây giờ."}
          </p>
          <button
            type="button"
            disabled={retryCountdown > 0}
            onClick={retry}
            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#b88d3e] bg-[#fdf8ec] px-4 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {retryCountdown > 0 ? `Thử lại (${retryCountdown}s)` : "Thử lại"}
          </button>
        </div>
      ) : errorStatus !== null || !meta ? (
        <div
          role="alert"
          className="flex min-h-[340px] flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        >
          <div className="grid size-14 place-items-center rounded-[14px] border border-[#fde68a] bg-[#fffbeb] text-[#b45309]">
            <AlertTriangle size={26} aria-hidden="true" />
          </div>
          <h1 className="mt-1 text-[19px] font-semibold text-[#1e1c22]">
            Không thể hiển thị tài liệu
          </h1>
          <p className="max-w-[440px] text-[13px] leading-[1.55] text-[#5c5140]">
            {errorMessage || "Đã xảy ra lỗi khi tải thông tin tệp."}
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#b88d3e] bg-[#fdf8ec] px-4 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5]"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Thử lại
          </button>
        </div>
      ) : (
        <>
          {/* File Info Header */}
          <div className="flex flex-col gap-4 border-b border-[#ece3d0] bg-[#fdf8ec] px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[5px] border border-[#e5d1a6] bg-[#f6ebd5] px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#855f1b]">
                  {extBadge}
                </span>
                {!meta.allowDownload && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                    <Eye size={11} aria-hidden="true" />
                    Chỉ xem
                  </span>
                )}
              </div>
              <h1 className="mt-2 break-all text-[20px] font-semibold leading-[1.3] text-[#1e1c22]">
                {meta.fileName}
              </h1>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-[#5c5140] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive size={13} className="text-[#855f1b]" aria-hidden="true" />
                  {formatFileSize(meta.size)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Eye size={13} className="text-[#855f1b]" aria-hidden="true" />
                  {meta.viewCount} lượt xem
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={13} className="text-[#855f1b]" aria-hidden="true" />
                  Hết hạn: {formatDateTime(meta.expiresAt)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canOpenOfficeOnline && (
                <button
                  type="button"
                  onClick={() => setOfficeModalOpen(true)}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-[#1d4ed8] bg-[#2563eb] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                >
                  <Maximize2 size={14} aria-hidden="true" />
                  {isEn ? "Open Office Online" : "Mở xem Office Online"}
                </button>
              )}

              {meta.allowDownload ? (
                <a
                  href={downloadUrl}
                  download={meta.fileName}
                  rel="noopener noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-[#9e762c] bg-[#b88d3e] px-4 text-xs font-semibold text-white no-underline transition-colors hover:bg-[#9e762c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b88d3e]"
                >
                  <Download size={15} aria-hidden="true" />
                  Tải xuống
                </a>
              ) : (
                <span className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-[#e0d8c7] bg-white px-3.5 text-xs font-semibold text-[#5c5140]">
                  <Lock size={13} aria-hidden="true" />
                  Chỉ xem
                </span>
              )}
            </div>
          </div>

          {/* Safe Preview Area */}
          <div className="bg-[#f5f2ea] p-4 sm:p-6">
            {canPreviewImage ? (
              <div className="flex items-center justify-center overflow-hidden rounded-[12px] border border-[#e4dccb] bg-white p-3">
                <img
                  src={contentUrl}
                  alt={meta.fileName}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="max-h-[70dvh] w-auto max-w-full rounded-[6px] object-contain"
                />
              </div>
            ) : canPreviewPdf ? (
              <div className="overflow-hidden rounded-[12px] border border-[#e4dccb] bg-white">
                <iframe
                  title={meta.fileName}
                  src={meta.allowDownload ? contentUrl : `${contentUrl}#toolbar=0`}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="h-[72dvh] min-h-[420px] w-full border-0 bg-white"
                />
                {meta.allowDownload && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ece6d9] bg-[#fdfcfa] px-4 py-2.5 text-[12px] text-[#5c5140]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText size={13} className="text-[#855f1b]" aria-hidden="true" />
                      Không hiển thị được PDF trực tiếp trên trình duyệt?
                    </span>
                    <a
                      href={downloadUrl}
                      download={meta.fileName}
                      rel="noopener noreferrer"
                      className="font-semibold text-[#855f1b] hover:underline"
                    >
                      Tải tệp PDF về máy
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[12px] border border-[#e4dccb] bg-white px-6 py-10 text-center">
                <div className="grid size-14 place-items-center rounded-[14px] border border-[#ead4a8] bg-[#fdf8ec] text-[#855f1b]">
                  {officeDocType === "cell" ? (
                    <FileSpreadsheet size={26} aria-hidden="true" />
                  ) : officeDocType === "slide" ? (
                    <Presentation size={26} aria-hidden="true" />
                  ) : isOffice ? (
                    <FileText size={26} aria-hidden="true" />
                  ) : (
                    <File size={26} aria-hidden="true" />
                  )}
                </div>
                <p className="max-w-full break-all text-[14.5px] font-semibold text-[#1e1c22]">
                  {meta.fileName}
                </p>
                <p className="max-w-[440px] text-[12.5px] leading-[1.55] text-[#5c5140]">
                  {canOpenOfficeOnline
                    ? isEn
                      ? "This Office document can be opened in view-only mode with ONLYOFFICE Online."
                      : "Tài liệu Office này có thể mở trực tiếp ở chế độ chỉ xem bằng ONLYOFFICE Online."
                    : `Định dạng tệp này không được hiển thị trực tiếp để đảm bảo an toàn bảo mật. ${
                        meta.allowDownload
                          ? "Bạn có thể tải tệp về máy để mở."
                          : "Liên kết này hiện ở chế độ chỉ xem."
                      }`}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  {canOpenOfficeOnline && (
                    <button
                      type="button"
                      onClick={() => setOfficeModalOpen(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#1d4ed8] bg-[#2563eb] px-4 text-xs font-semibold text-white hover:bg-[#1d4ed8]"
                    >
                      <Maximize2 size={14} aria-hidden="true" />
                      {isEn ? "Open Office Online" : "Mở xem Office Online"}
                    </button>
                  )}
                  {meta.allowDownload && (
                    <a
                      href={downloadUrl}
                      download={meta.fileName}
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#9e762c] bg-[#b88d3e] px-4 text-xs font-semibold text-white no-underline hover:bg-[#9e762c]"
                    >
                      <Download size={14} aria-hidden="true" />
                      Tải xuống ({formatFileSize(meta.size)})
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {canOpenOfficeOnline && (
            <OnlyOfficeEditorModal
              open={officeModalOpen}
              fileName={meta.fileName}
              mimeType={meta.mimeType}
              publicToken={token}
              initialConfig={officeConfig}
              onClose={() => setOfficeModalOpen(false)}
              onDownload={
                meta.allowDownload
                  ? () => {
                      window.open(downloadUrl, "_blank", "noopener,noreferrer");
                    }
                  : undefined
              }
            />
          )}
        </>
      )}
    </section>
  );
}

export default function PublicSharePage() {
  const { token = "", "*": splat = "" } = useParams<{
    token?: string;
    "*"?: string;
  }>();
  const effectiveToken = splat ? "" : token;

  return (
    <main className="min-h-dvh bg-[#faf8f4] px-4 py-8 text-[#1e1c22] sm:px-6 sm:py-12">
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5">
        {/* Minimal Brand Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/images/ldn-logo.png"
              alt="LDN Design & Construction"
              className="h-9 w-auto object-contain"
              style={{ filter: "brightness(0.5) contrast(1.25) saturate(1.65)" }}
            />
            <span className="h-5 w-px bg-[#dfd6c3]" aria-hidden="true" />
            <span className="text-[12.5px] font-semibold text-[#6d4d13]">
              Tài liệu chia sẻ công khai
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ead4a8] bg-[#fdf8ec] px-3 py-1 text-[11.5px] font-semibold text-[#855f1b]">
            <Lock size={12} aria-hidden="true" />
            Không cần đăng nhập
          </span>
        </header>

        <PublicShareViewer key={effectiveToken || "__invalid__"} token={effectiveToken} />

        <footer className="text-center text-[11.5px] text-[#7c7262]">
          © 2026 ConstructFriendly · Liên kết chia sẻ an toàn
        </footer>
      </div>
    </main>
  );
}
