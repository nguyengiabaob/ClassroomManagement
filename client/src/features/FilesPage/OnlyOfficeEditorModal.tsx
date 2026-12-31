import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Eye,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  Globe,
  Info,
  Loader2,
  Presentation,
  RefreshCw,
  Table2,
  X,
} from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  fetchOnlyOfficeConfig,
  fetchPublicOnlyOfficeConfig,
  getDocumentServerHostLabel,
  getOfficeDocumentType,
  isMixedContentDocumentServer,
  normalizeOnlyOfficeLang,
  type OnlyOfficeConfigResponse,
} from "./onlyofficeService";

interface DocsApiEditorInstance {
  destroyEditor?: () => void;
}

interface DocsApiGlobal {
  DocEditor: new (
    placeholderId: string,
    config: Record<string, unknown>,
  ) => DocsApiEditorInstance;
}

declare global {
  interface Window {
    DocsAPI?: DocsApiGlobal;
  }
}

const SCRIPT_LOAD_TIMEOUT_MS = 12000;
const loadedScriptsByOrigin = new Map<string, Promise<void>>();

const loadOnlyOfficeApiScript = (documentServerUrl: string): Promise<void> => {
  const cleanOrigin = documentServerUrl.replace(/\/+$/, "");
  const scriptSrc = `${cleanOrigin}/web-apps/apps/api/documents/api.js`;

  if (typeof window !== "undefined" && window.DocsAPI?.DocEditor) {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-onlyoffice-origin="${cleanOrigin}"]`,
    );
    if (existing) {
      return Promise.resolve();
    }
  }

  const inflight = loadedScriptsByOrigin.get(cleanOrigin);
  if (inflight) return inflight;

  const promise = new Promise<void>((resolve, reject) => {
    const existingTag = document.querySelector<HTMLScriptElement>(
      `script[data-onlyoffice-origin="${cleanOrigin}"]`,
    );
    if (existingTag && window.DocsAPI?.DocEditor) {
      resolve();
      return;
    }
    if (existingTag) {
      existingTag.remove();
    }

    const script = document.createElement("script");
    script.src = scriptSrc;
    script.async = true;
    script.dataset.onlyofficeOrigin = cleanOrigin;

    const timer = window.setTimeout(() => {
      script.remove();
      loadedScriptsByOrigin.delete(cleanOrigin);
      reject(new Error("TIMEOUT"));
    }, SCRIPT_LOAD_TIMEOUT_MS);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.DocsAPI?.DocEditor) {
        resolve();
      } else {
        loadedScriptsByOrigin.delete(cleanOrigin);
        reject(new Error("DOCS_API_UNAVAILABLE"));
      }
    };

    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      loadedScriptsByOrigin.delete(cleanOrigin);
      reject(new Error("SCRIPT_LOAD_FAILED"));
    };

    document.head.appendChild(script);
  });

  loadedScriptsByOrigin.set(cleanOrigin, promise);
  return promise;
};

export interface OnlyOfficeEditorModalProps {
  open: boolean;
  fileName: string;
  mimeType?: string | null;
  fileId?: number;
  publicToken?: string;
  initialConfig?: OnlyOfficeConfigResponse | null;
  isReadOnly?: boolean;
  readOnlyNotice?: string;
  onClose: () => void;
  onSavedOrClosed?: () => void;
  onSwitchToFallback?: () => void;
  onDownload?: () => void;
}

type EditorPhase = "loading" | "ready" | "error";

interface EditorErrorState {
  code: "mixed_content" | "unconfigured" | "unreachable" | "editor_error";
  detail?: string;
}

export function OnlyOfficeEditorModal({
  open,
  fileName,
  mimeType,
  fileId,
  publicToken,
  initialConfig,
  isReadOnly = false,
  readOnlyNotice,
  onClose,
  onSavedOrClosed,
  onSwitchToFallback,
  onDownload,
}: OnlyOfficeEditorModalProps) {
  const { language } = useLanguage();
  const lang = normalizeOnlyOfficeLang(language);
  const isEn = lang === "en";

  const rawReactId = useId();
  const containerId = useMemo(
    () => `onlyoffice-editor-${rawReactId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    [rawReactId],
  );

  const editorRef = useRef<DocsApiEditorInstance | null>(null);
  const closedNotifiedRef = useRef(false);

  const [retryCount, setRetryCount] = useState(0);
  const [resolvedConfigState, setResolvedConfigState] = useState<{
    key: string;
    config: OnlyOfficeConfigResponse;
  } | null>(null);
  const [editorState, setEditorState] = useState<{
    key: string;
    phase: EditorPhase;
    error: EditorErrorState | null;
  } | null>(null);

  const docType = getOfficeDocumentType(fileName, mimeType);
  const sessionKey = open
    ? `${publicToken ? `pub:${publicToken}` : `file:${fileId ?? 0}`}:${lang}:${retryCount}`
    : "";

  const destroyCurrentEditor = useCallback(() => {
    const instance = editorRef.current;
    editorRef.current = null;
    if (instance && typeof instance.destroyEditor === "function") {
      try {
        instance.destroyEditor();
      } catch {
        // Ignore teardown errors when iframe is already detached
      }
    }
    const host = document.getElementById(containerId);
    if (host) {
      host.replaceChildren();
    }
  }, [containerId]);

  const handleClose = useCallback(() => {
    destroyCurrentEditor();
    if (!closedNotifiedRef.current) {
      closedNotifiedRef.current = true;
      onSavedOrClosed?.();
    }
    onClose();
  }, [destroyCurrentEditor, onClose, onSavedOrClosed]);

  useEffect(() => {
    if (!open || !sessionKey) return;
    closedNotifiedRef.current = false;

    const controller = new AbortController();
    let cancelled = false;

    const fail = (error: EditorErrorState) => {
      if (cancelled) return;
      setEditorState({ key: sessionKey, phase: "error", error });
    };

    const boot = async () => {
      try {
        let cfg: OnlyOfficeConfigResponse;
        if (retryCount === 0 && initialConfig?.configured && initialConfig.documentServerUrl && initialConfig.config) {
          cfg = initialConfig;
        } else if (publicToken) {
          cfg = await fetchPublicOnlyOfficeConfig(
            publicToken,
            lang,
            controller.signal,
          );
        } else if (fileId && fileId > 0) {
          cfg = await fetchOnlyOfficeConfig(fileId, lang, controller.signal);
        } else {
          cfg = { configured: false };
        }

        if (cancelled) return;
        setResolvedConfigState({ key: sessionKey, config: cfg });

        if (!cfg.configured || !cfg.documentServerUrl || !cfg.config) {
          fail({ code: "unconfigured" });
          return;
        }

        if (isMixedContentDocumentServer(cfg.documentServerUrl)) {
          fail({
            code: "mixed_content",
            detail: cfg.documentServerUrl,
          });
          return;
        }

        await loadOnlyOfficeApiScript(cfg.documentServerUrl);
        if (cancelled) return;

        // Ensure container node is mounted in Dialog Portal
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => resolve());
        });
        if (cancelled) return;

        const mountEl = document.getElementById(containerId);
        if (!mountEl || !window.DocsAPI?.DocEditor) {
          fail({ code: "unreachable" });
          return;
        }

        destroyCurrentEditor();

        const baseEvents =
          cfg.config.events && typeof cfg.config.events === "object"
            ? (cfg.config.events as Record<string, unknown>)
            : {};

        const baseDoc =
          cfg.config.document && typeof cfg.config.document === "object"
            ? (cfg.config.document as Record<string, unknown>)
            : undefined;
        const baseDocPerms =
          baseDoc?.permissions && typeof baseDoc.permissions === "object"
            ? (baseDoc.permissions as Record<string, unknown>)
            : undefined;
        const baseEditorConfig =
          cfg.config.editorConfig && typeof cfg.config.editorConfig === "object"
            ? (cfg.config.editorConfig as Record<string, unknown>)
            : undefined;

        const mergedConfig: Record<string, unknown> = {
          width: "100%",
          height: "100%",
          ...cfg.config,
          ...(isReadOnly && baseDoc
            ? {
                document: {
                  ...baseDoc,
                  permissions: {
                    ...(baseDocPerms ?? {}),
                    edit: false,
                  },
                },
              }
            : {}),
          ...(isReadOnly && baseEditorConfig
            ? {
                editorConfig: {
                  ...baseEditorConfig,
                  mode: "view",
                },
              }
            : {}),
          ...(cfg.token ? { token: cfg.token } : {}),
          events: {
            ...baseEvents,
            onDocumentReady: () => {
              if (!cancelled) {
                setEditorState({ key: sessionKey, phase: "ready", error: null });
              }
            },
            onError: (evt: unknown) => {
              if (cancelled) return;
              const data =
                evt && typeof evt === "object" && "data" in evt
                  ? (evt as { data?: { errorDescription?: string } }).data
                  : undefined;
              fail({
                code: "editor_error",
                detail: data?.errorDescription,
              });
            },
            onRequestClose: () => {
              handleClose();
            },
          },
        };

        editorRef.current = new window.DocsAPI.DocEditor(
          containerId,
          mergedConfig,
        );
        setEditorState({ key: sessionKey, phase: "ready", error: null });
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "";
        fail({
          code: "unreachable",
          detail: msg || undefined,
        });
      }
    };

    void boot();

    return () => {
      cancelled = true;
      controller.abort();
      destroyCurrentEditor();
    };
  }, [
    open,
    sessionKey,
    retryCount,
    initialConfig,
    publicToken,
    fileId,
    isReadOnly,
    lang,
    containerId,
    destroyCurrentEditor,
    handleClose,
  ]);

  const activeState =
    editorState?.key === sessionKey
      ? editorState
      : { key: sessionKey, phase: "loading" as EditorPhase, error: null };

  const activeConfig =
    resolvedConfigState?.key === sessionKey
      ? resolvedConfigState.config
      : initialConfig?.configured
        ? initialConfig
        : null;
  const canEdit = Boolean(activeConfig?.canEdit && !publicToken && !isReadOnly);
  const hostLabel = getDocumentServerHostLabel(activeConfig?.documentServerUrl);

  const renderDocIcon = () => {
    if (docType === "cell") {
      return <FileSpreadsheet size={18} aria-hidden="true" />;
    }
    if (docType === "slide") {
      return <Presentation size={18} aria-hidden="true" />;
    }
    return <FileText size={18} aria-hidden="true" />;
  };

  const docAccent =
    docType === "cell"
      ? { bg: "#e6f7ef", bd: "#b7ebd1", fg: "#0d683d" }
      : docType === "slide"
        ? { bg: "#fbeae3", bd: "#f0c2b0", fg: "#b95f3d" }
        : { bg: "#e9f1f5", bd: "#bdd7e3", fg: "#1b5e7a" };

  const getErrorCopy = (err: EditorErrorState | null) => {
    if (!err || err.code === "unconfigured") {
      return {
        title: isEn
          ? "ONLYOFFICE server is not configured"
          : "Máy chủ ONLYOFFICE chưa được cấu hình",
        desc: isEn
          ? "You can switch to the built-in quick preview or download the file directly."
          : "Bạn có thể chuyển sang xem nhanh tích hợp ngay trong trình duyệt hoặc tải tệp xuống.",
      };
    }
    if (err.code === "mixed_content") {
      return {
        title: isEn
          ? "Blocked by browser mixed-content security (HTTPS → HTTP)"
          : "Trình duyệt chặn kết nối không đồng bộ giao thức (HTTPS → HTTP)",
        desc: isEn
          ? "This page is served over HTTPS, while ONLYOFFICE uses HTTP. Enable HTTPS for ONLYOFFICE or use built-in quick preview."
          : "Trang hiện tại chạy qua HTTPS nhưng máy chủ ONLYOFFICE đang dùng HTTP. Hãy bật HTTPS cho ONLYOFFICE hoặc dùng chế độ xem nhanh.",
      };
    }
    if (err.code === "editor_error") {
      return {
        title: isEn
          ? "ONLYOFFICE could not open this document"
          : "ONLYOFFICE không thể mở tài liệu này",
        desc:
          err.detail ||
          (isEn
            ? "The document server returned an error while loading the file. Try again or switch to quick preview."
            : "Máy chủ tài liệu báo lỗi khi tải tệp. Hãy thử lại, chuyển sang xem nhanh hoặc tải xuống."),
      };
    }
    return {
      title: isEn
        ? "Cannot reach the ONLYOFFICE server"
        : "Không thể kết nối tới máy chủ ONLYOFFICE",
      desc: isEn
        ? "The ONLYOFFICE container may be offline, unreachable from your network, or blocked by CORS/TLS. Switch to quick preview or download the file."
        : "Site ONLYOFFICE có thể đang tắt, tạm ngắt kết nối hoặc bị chặn TLS/CORS. Bạn có thể chuyển sang xem nhanh tích hợp hoặc tải tệp xuống.",
    };
  };

  const errorCopy = getErrorCopy(activeState.error);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="fp-oo-dialog flex h-[92dvh] max-h-[92dvh] w-[95vw] max-w-[95vw] flex-col overflow-hidden rounded-[12px] border border-[#e6ce9e] bg-[#faf8f4] p-0 shadow-[0_24px_60px_-14px_rgba(26,20,9,0.28)] sm:w-[95vw]"
        style={{ borderTop: "3px solid #b88d3e" }}
      >
        {/* Warm Champagne Header Bar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e6ce9e] bg-[#fcf9f2] px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-[8px] border"
              style={{
                backgroundColor: docAccent.bg,
                borderColor: docAccent.bd,
                color: docAccent.fg,
              }}
            >
              {renderDocIcon()}
            </span>

            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-[15px] font-semibold leading-snug text-[#1a1409]">
                {fileName}
              </DialogTitle>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    canEdit
                      ? "border-[#93c5fd] bg-[#eff6ff] text-[#1d4ed8]"
                      : "border-[#e6ce9e] bg-[#f6ebd5] text-[#855f1b]"
                  }`}
                >
                  {canEdit ? (
                    <FilePenLine size={11} aria-hidden="true" />
                  ) : (
                    <Eye size={11} aria-hidden="true" />
                  )}
                  {canEdit
                    ? isEn
                      ? "Editing"
                      : "Đang chỉnh sửa"
                    : isEn
                      ? "View only"
                      : "Chỉ xem"}
                </span>

                {hostLabel && (
                  <span
                    className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-full border border-[#e3dcd0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5c5140]"
                    title={activeConfig?.documentServerUrl}
                  >
                    <Globe size={11} className="shrink-0 text-[#855f1b]" aria-hidden="true" />
                    <span className="truncate">{hostLabel}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onSwitchToFallback && (
              <button
                type="button"
                className="fp-btn fp-btn-secondary fp-btn-sm"
                onClick={() => {
                  handleClose();
                  onSwitchToFallback();
                }}
              >
                <Table2 size={14} aria-hidden="true" />
                {isEn ? "Quick preview" : "Xem nhanh"}
              </button>
            )}

            <button
              type="button"
              className="fp-btn fp-btn-secondary fp-btn-sm"
              onClick={handleClose}
            >
              <X size={14} aria-hidden="true" />
              {isEn ? "Close" : "Đóng"}
            </button>
          </div>
        </header>

        {/* Read-Only Notice Banner (e.g. ONLYOFFICE Mode A exported quotation) */}
        {(readOnlyNotice || isReadOnly) && (
          <div
            role="status"
            className="flex shrink-0 items-center gap-2 border-b border-[#e6ce9e] bg-[#fffbeb] px-4 py-2 text-[12px] font-medium text-[#855f1b] sm:px-5"
          >
            <Info size={14} className="shrink-0 text-[#b45309]" aria-hidden="true" />
            <span>
              {readOnlyNotice ||
                (isEn
                  ? "This document is read-only. You can view, print, or download it."
                  : "Tài liệu ở chế độ chỉ xem (Read-Only). Bạn có thể xem, in hoặc tải xuống.")}
            </span>
          </div>
        )}

        {/* Editor Canvas / Loading / Graceful Error State */}
        <div className="relative min-h-0 flex-1 bg-white">
          <div
            id={containerId}
            className="h-full w-full"
            style={{
              visibility: activeState.phase === "error" ? "hidden" : "visible",
            }}
          />

          {activeState.phase === "loading" && (
            <div
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#fcf9f2]/95 px-6 text-center"
              role="status"
              aria-live="polite"
            >
              <Loader2
                size={28}
                className="animate-spin text-[#b88d3e]"
                aria-hidden="true"
              />
              <p className="text-[14px] font-semibold text-[#1a1409]">
                {isEn
                  ? "Connecting to ONLYOFFICE editor..."
                  : "Đang kết nối trình soạn thảo ONLYOFFICE..."}
              </p>
              <p className="max-w-[420px] text-[12.5px] text-[#5c5140]">
                {hostLabel
                  ? isEn
                    ? `Loading document workspace from ${hostLabel}`
                    : `Đang tải không gian tài liệu từ ${hostLabel}`
                  : isEn
                    ? "Fetching secure editor configuration..."
                    : "Đang lấy cấu hình phiên làm việc..."}
              </p>
            </div>
          )}

          {activeState.phase === "error" && (
            <div
              role="alert"
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#faf8f4] px-6 py-10 text-center"
            >
              <div className="grid size-14 place-items-center rounded-[14px] border border-[#f5c2be] bg-[#ffedea] text-[#c4242a]">
                <AlertTriangle size={26} aria-hidden="true" />
              </div>
              <h2 className="max-w-[500px] text-[17px] font-semibold text-[#1a1409]">
                {errorCopy.title}
              </h2>
              <p className="max-w-[500px] text-[13px] leading-[1.55] text-[#5c5140]">
                {errorCopy.desc}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
                {activeState.error?.code !== "unconfigured" && (
                  <button
                    type="button"
                    className="fp-btn fp-btn-secondary fp-btn-sm"
                    onClick={() => setRetryCount((n) => n + 1)}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    {isEn ? "Retry" : "Thử lại"}
                  </button>
                )}

                {onSwitchToFallback && (
                  <button
                    type="button"
                    className="fp-btn fp-btn-action fp-btn-sm"
                    onClick={() => {
                      handleClose();
                      onSwitchToFallback();
                    }}
                  >
                    <Table2 size={14} aria-hidden="true" />
                    {isEn
                      ? "Switch to built-in quick preview"
                      : "Chuyển sang xem nhanh tích hợp"}
                  </button>
                )}

                {onDownload && (
                  <button
                    type="button"
                    className="fp-btn fp-btn-secondary fp-btn-sm"
                    onClick={onDownload}
                  >
                    <Download size={14} aria-hidden="true" />
                    {isEn ? "Download file" : "Tải tệp xuống"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
