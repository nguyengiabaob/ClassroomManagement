import {
  ArrowLeft,
  Box,
  ChevronRight,
  Download,
  DraftingCompass,
  ExternalLink,
  Eye,
  File,
  FileArchive,
  FileCode2,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Grid2X2,
  HardDrive,
  Image as ImageIcon,
  Layers,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserBadge } from "@/components/ui/user-badge";
import { useLanguage } from "@/features/Language/LanguageContext";
import { getProjects, type ProjectItem } from "@/features/Project/projectService";
import {
  loadAppSettings,
  parseAllowedExtensions,
} from "@/features/Settings/settingsService";
import { lookupEmployeeMeta } from "@/features/UserManagement/UserManagementService";
import { isAxiosError } from "axios";
import type { RootState } from "@/redux/store";
import {
  createFolder,
  deleteFile,
  deleteFolder,
  downloadFileAuthenticated,
  extractFileList,
  fetchAuthenticatedFileBlob,
  formatFileSize,
  getCadFormat,
  getFile,
  getFileDownloadUrl,
  getFiles,
  hasRasterCadThumbnail,
  isExternalHttpUrl,
  isImageFile,
  normalizeFileItem,
  normalizeFolderPath,
  updateFile,
  updateFolder,
  uploadFiles,
  type CadFormat,
  type FileData,
  type FileDownloadVariant,
  type fileItem,
  type fileKind,
} from "./fileService";
import { CadModelPreview } from "./CadModelPreview";
import FileShareDialog from "./FileShareDialog";
import { OfficeFallbackPreview } from "./OfficeFallbackPreview";
import { OnlyOfficeEditorModal } from "./OnlyOfficeEditorModal";
import {
  fetchOnlyOfficeConfig,
  getDocumentServerHostLabel,
  getOfficeDocumentType,
  isOfficeDocument,
  normalizeOnlyOfficeLang,
  type OnlyOfficeConfigResponse,
} from "./onlyofficeService";
import "./FilesPage.css";

interface ApiError {
  response?: {
    data: {
      message: string;
    };
  };
}

type ViewMode = "list" | "grid";
type KindFilter = "all" | "folder" | "docs" | "drawing" | "image" | "other";

const KIND_FILTER_ITEMS: Array<{
  id: KindFilter;
  label: string;
  tone: string;
  icon: typeof Layers;
}> = [
  { id: "all", label: "Tất cả", tone: "all", icon: Layers },
  { id: "folder", label: "Thư mục", tone: "folder", icon: Folder },
  { id: "docs", label: "Tài liệu & PDF", tone: "docs", icon: FileText },
  { id: "drawing", label: "Bản vẽ CAD", tone: "drawing", icon: DraftingCompass },
  { id: "image", label: "Hình ảnh", tone: "image", icon: ImageIcon },
  { id: "other", label: "Khác", tone: "other", icon: FileArchive },
];

function getKindFilterGroup(kind: fileKind): Exclude<KindFilter, "all"> {
  if (kind === "folder") return "folder";
  if (kind === "pdf" || kind === "doc" || kind === "sheet" || kind === "slide") {
    return "docs";
  }
  if (kind === "drawing") return "drawing";
  if (kind === "image") return "image";
  return "other";
}

const USER_FOLDERS_KEY = "cm_files_user_folders_v1";

const getParentPath = (path?: string | null): string => {
  if (!path) return "";
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length <= 1) return "";
  return parts.slice(0, -1).join("/");
};

const getFolderName = (path?: string | null): string => {
  if (!path) return "";
  const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts[parts.length - 1] || path;
};

const getStoredUserFolders = (): string[] => {
  try {
    const raw = localStorage.getItem(USER_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  } catch {
    return [];
  }
};

const saveStoredUserFolders = (folders: string[]) => {
  try {
    localStorage.setItem(USER_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore storage quota errors
  }
};

function expandAncestorPaths(paths: Iterable<string>): string[] {
  const seen = new Set<string>();
  for (const rawPath of paths) {
    const clean = normalizeFolderPath(rawPath);
    if (!clean) continue;
    const parts = clean.split("/").filter(Boolean);
    for (let i = 1; i <= parts.length; i += 1) {
      seen.add(parts.slice(0, i).join("/"));
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, "vi"));
}

interface FileVisualStyle {
  label: string;
  accent: string;
  tileBg: string;
  tileBorder: string;
  renderGlyph: (size: number) => React.ReactNode;
}

const FILE_VISUALS: Record<fileKind, FileVisualStyle> = {
  folder: {
    label: "Thư mục",
    accent: "#b45309",
    tileBg: "#fef6e4",
    tileBorder: "#fbd99c",
    renderGlyph: (size) => (
      <Folder size={size} strokeWidth={1.85} fill="#fde68a" aria-hidden="true" />
    ),
  },
  pdf: {
    label: "PDF",
    accent: "#c4242a",
    tileBg: "#ffedea",
    tileBorder: "#f5c2be",
    renderGlyph: (size) => (
      <FileText size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  drawing: {
    label: "CAD",
    accent: "#00766b",
    tileBg: "#e6f4f2",
    tileBorder: "#b5ded8",
    renderGlyph: (size) => (
      <DraftingCompass size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  image: {
    label: "IMG",
    accent: "#0284c7",
    tileBg: "#f0f9ff",
    tileBorder: "#bae6fd",
    renderGlyph: (size) => (
      <ImageIcon size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  doc: {
    label: "DOC",
    accent: "#1b5e7a",
    tileBg: "#e9f1f5",
    tileBorder: "#bdd7e3",
    renderGlyph: (size) => (
      <FileText size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  sheet: {
    label: "XLS",
    accent: "#0d683d",
    tileBg: "#e6f7ef",
    tileBorder: "#b7ebd1",
    renderGlyph: (size) => (
      <FileSpreadsheet size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  slide: {
    label: "PPT",
    accent: "#b95f3d",
    tileBg: "#fbeae3",
    tileBorder: "#f0c2b0",
    renderGlyph: (size) => (
      <Presentation size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  archive: {
    label: "ZIP",
    accent: "#925206",
    tileBg: "#fef6e4",
    tileBorder: "#fde68a",
    renderGlyph: (size) => (
      <FileArchive size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  video: {
    label: "VID",
    accent: "#00766b",
    tileBg: "#e6f4f2",
    tileBorder: "#b5ded8",
    renderGlyph: (size) => (
      <FileVideo size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  code: {
    label: "DATA",
    accent: "#475569",
    tileBg: "#f1f4f8",
    tileBorder: "#d9e1ea",
    renderGlyph: (size) => (
      <FileCode2 size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
  other: {
    label: "FILE",
    accent: "#54606b",
    tileBg: "#f4f6f8",
    tileBorder: "#e3e8ec",
    renderGlyph: (size) => (
      <File size={size} strokeWidth={1.85} aria-hidden="true" />
    ),
  },
};

const getExtBadgeLabel = (item: Pick<fileItem, "kind" | "name" | "originalName">): string => {
  const fallback = FILE_VISUALS[item.kind]?.label ?? "FILE";
  if (item.kind === "folder") return fallback;
  const source = item.originalName || item.name;
  const idx = source.lastIndexOf(".");
  if (idx === -1) return fallback;
  const ext = source
    .slice(idx + 1)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return ext && ext.length <= 4 ? ext : fallback;
};

const isBimCadFormat = (format: CadFormat): boolean =>
  format === "ifc" || format === "rvt" || format === "rfa";

const CadFormatBadge = ({ format }: { format: CadFormat }) => {
  const bim = isBimCadFormat(format);
  return (
    <span className={`fp-cad-badge fp-mono ${bim ? "is-bim" : "is-mesh"}`}>
      {bim ? (
        <Layers size={11} aria-hidden="true" />
      ) : (
        <Box size={11} aria-hidden="true" />
      )}
      {format.toUpperCase()}
    </span>
  );
};

const UNSAFE_IFRAME_EXTENSIONS = new Set([
  "svg",
  "html",
  "htm",
  "xhtml",
  "mhtml",
]);

const isUnsafeIframeTarget = (
  item: Pick<fileItem, "name" | "originalName" | "mimeType" | "url">,
  resolvedContentType?: string,
): boolean => {
  const mime = (resolvedContentType || item.mimeType || "").toLowerCase();
  if (mime.includes("svg") || mime.includes("html") || mime.includes("xhtml")) {
    return true;
  }
  for (const candidate of [item.originalName, item.name, item.url]) {
    if (!candidate) continue;
    const clean = candidate.split("?")[0].split("#")[0];
    const dot = clean.lastIndexOf(".");
    if (
      dot !== -1 &&
      UNSAFE_IFRAME_EXTENSIONS.has(clean.slice(dot + 1).toLowerCase())
    ) {
      return true;
    }
  }
  return false;
};

function useResolvedBlobUrl(
  item?: Pick<
    fileItem,
    | "id"
    | "kind"
    | "name"
    | "originalName"
    | "mimeType"
    | "url"
    | "previewUrl"
    | "previewMimeType"
  > | null,
  enabled = true,
  variant: FileDownloadVariant = "original",
) {
  const itemId = item?.id ?? 0;
  const externalUrl =
    enabled && variant === "original" && isExternalHttpUrl(item?.url)
      ? getFileDownloadUrl(item?.url)
      : "";
  const shouldFetchBlob = Boolean(enabled && !externalUrl && itemId > 0);
  const requestKey = shouldFetchBlob
    ? `${itemId}:${variant}:${variant === "preview" ? (item?.previewUrl ?? "") : (item?.url ?? "")}`
    : "";

  const [blobResult, setBlobResult] = useState<{
    key: string;
    url: string;
    contentType: string;
    failed: boolean;
    errorStatus: number | null;
  } | null>(null);
  const [externalFailedKey, setExternalFailedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!shouldFetchBlob || !requestKey) return;

    const controller = new AbortController();
    let cancelled = false;
    let createdUrl = "";

    const loadBlob = async () => {
      try {
        const { blob, contentType } = await fetchAuthenticatedFileBlob(
          itemId,
          variant,
          controller.signal,
        );
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobResult({
          key: requestKey,
          url: createdUrl,
          contentType: contentType.toLowerCase(),
          failed: false,
          errorStatus: null,
        });
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted) return;
        const status = isAxiosError(err) ? (err.response?.status ?? null) : null;
        setBlobResult({
          key: requestKey,
          url: "",
          contentType: "",
          failed: true,
          errorStatus: status,
        });
      }
    };

    void loadBlob();
    return () => {
      cancelled = true;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [shouldFetchBlob, requestKey, itemId, variant]);

  if (!enabled) {
    return {
      src: "",
      loading: false,
      failed: false,
      errorStatus: null as number | null,
      contentType: "",
      onError: () => undefined,
    };
  }

  if (externalUrl) {
    const extKey = `${itemId}:${externalUrl}`;
    const failed = externalFailedKey === extKey;
    return {
      src: failed ? "" : externalUrl,
      loading: false,
      failed,
      errorStatus: null as number | null,
      contentType: "",
      onError: () => setExternalFailedKey(extKey),
    };
  }

  if (!shouldFetchBlob) {
    return {
      src: "",
      loading: false,
      failed: true,
      errorStatus: null as number | null,
      contentType: "",
      onError: () => undefined,
    };
  }

  const active = blobResult?.key === requestKey ? blobResult : null;
  if (!active) {
    return {
      src: "",
      loading: true,
      failed: false,
      errorStatus: null as number | null,
      contentType: "",
      onError: () => undefined,
    };
  }

  return {
    src: active.url,
    loading: false,
    failed: active.failed,
    errorStatus: active.errorStatus,
    contentType: active.contentType,
    onError: () =>
      setBlobResult({
        key: requestKey,
        url: "",
        contentType: "",
        failed: true,
        errorStatus: null,
      }),
  };
}

function useResolvedImageUrl(
  item?: Pick<
    fileItem,
    | "id"
    | "kind"
    | "name"
    | "originalName"
    | "mimeType"
    | "url"
    | "previewUrl"
    | "previewMimeType"
  > | null,
  enabled = true,
) {
  const isImage = Boolean(item && isImageFile(item));
  const isRasterCad = Boolean(item && !isImage && hasRasterCadThumbnail(item));
  const canLoadThumb = Boolean(enabled && (isImage || isRasterCad));
  const variant: FileDownloadVariant = isRasterCad ? "preview" : "original";
  return useResolvedBlobUrl(item, canLoadThumb, variant);
}

const FileMedia = ({
  item,
  variant,
}: {
  item: fileItem;
  variant: "list" | "grid";
}) => {
  const previewEnabled = loadAppSettings().files.imageThumbnailPreview;
  const isThumbEligible = isImageFile(item) || hasRasterCadThumbnail(item);
  const { src: imgUrl, failed, onError } = useResolvedImageUrl(
    item,
    previewEnabled && isThumbEligible,
  );
  const showImage = Boolean(
    previewEnabled && isThumbEligible && imgUrl && !failed,
  );
  const cadFormat =
    item.kind === "folder"
      ? null
      : getCadFormat(item.originalName || item.name, item.mimeType);
  const visual = FILE_VISUALS[item.kind] ?? FILE_VISUALS.other;

  const renderTileGlyph = (size: number) => {
    if (cadFormat) {
      return isBimCadFormat(cadFormat) ? (
        <Layers size={size} strokeWidth={1.85} aria-hidden="true" />
      ) : (
        <Box size={size} strokeWidth={1.85} aria-hidden="true" />
      );
    }
    return visual.renderGlyph(size);
  };

  if (variant === "list") {
    if (showImage) {
      return (
        <span className="fp-thumb-sm">
          <img
            src={imgUrl}
            alt={item.name}
            loading="lazy"
            onError={onError}
          />
        </span>
      );
    }
    return (
      <span
        className="fp-item-icon"
        style={{
          backgroundColor: cadFormat ? "var(--brand-fade)" : visual.tileBg,
          borderColor: cadFormat ? "var(--brand-border)" : visual.tileBorder,
          color: cadFormat ? "var(--brand-bold)" : visual.accent,
        }}
      >
        {renderTileGlyph(15)}
      </span>
    );
  }

  if (showImage) {
    return (
      <div className="fp-card-preview">
        <img
          src={imgUrl}
          alt={item.name}
          loading="lazy"
          onError={onError}
        />
      </div>
    );
  }

  return (
    <div
      className="fp-card-tile"
      style={{
        backgroundColor: cadFormat ? "var(--brand-fade)" : visual.tileBg,
        borderColor: cadFormat ? "var(--brand-border)" : visual.tileBorder,
        color: cadFormat ? "var(--brand-bold)" : visual.accent,
      }}
    >
      {renderTileGlyph(18)}
    </div>
  );
};

const OfficePreviewStage = ({
  item,
  onDownload,
  onOpenOnlyOffice,
}: {
  item: fileItem;
  onDownload?: (item: fileItem) => void;
  onOpenOnlyOffice?: (
    item: fileItem,
    config: OnlyOfficeConfigResponse,
  ) => void;
}) => {
  const { language } = useLanguage();
  const lang = normalizeOnlyOfficeLang(language);
  const isEn = lang === "en";
  const fileName = item.originalName || item.name;
  const docType = getOfficeDocumentType(fileName, item.mimeType);

  const requestKey = `${item.id}:${lang}`;
  const [configState, setConfigState] = useState<{
    key: string;
    config: OnlyOfficeConfigResponse;
  } | null>(null);

  useEffect(() => {
    if (!item.id || item.id <= 0) return;

    const controller = new AbortController();
    let cancelled = false;

    fetchOnlyOfficeConfig(item.id, lang, controller.signal)
      .then((cfg) => {
        if (!cancelled) {
          setConfigState({ key: requestKey, config: cfg });
        }
      })
      .catch(() => {
        if (!cancelled && !controller.signal.aborted) {
          setConfigState({ key: requestKey, config: { configured: false } });
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [item.id, lang, requestKey]);

  const activeConfig =
    configState?.key === requestKey ? configState.config : null;
  const checking = activeConfig === null;
  const isConfigured = Boolean(activeConfig?.configured);
  const hostLabel = getDocumentServerHostLabel(activeConfig?.documentServerUrl);

  const openOnlineLabel = isEn
    ? docType === "slide"
      ? "Open full-screen (PowerPoint Online)"
      : "Open full-screen (Word / Excel Online)"
    : docType === "slide"
      ? "Mở toàn màn hình (PowerPoint Online)"
      : "Mở toàn màn hình (Word / Excel Online)";

  return (
    <div className="fp-office-stage">
      <div className="fp-office-bar">
        <div className="fp-office-bar-meta">
          {checking ? (
            <span className="fp-office-pill">
              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              {isEn
                ? "Checking ONLYOFFICE..."
                : "Đang kiểm tra ONLYOFFICE..."}
            </span>
          ) : isConfigured ? (
            <>
              <span className="fp-office-pill is-online">
                <Globe size={12} aria-hidden="true" />
                {hostLabel || "ONLYOFFICE Online"}
              </span>
              <span
                className={`fp-office-pill ${activeConfig?.canEdit ? "is-edit" : ""}`}
              >
                {activeConfig?.canEdit ? (
                  <FilePenLine size={11} aria-hidden="true" />
                ) : (
                  <Eye size={11} aria-hidden="true" />
                )}
                {activeConfig?.canEdit
                  ? isEn
                    ? "Editable"
                    : "Có thể chỉnh sửa"
                  : isEn
                    ? "View only"
                    : "Chỉ xem"}
              </span>
            </>
          ) : (
            <span className="fp-office-pill">
              {isEn ? "Built-in quick preview" : "Xem nhanh tích hợp"}
            </span>
          )}
        </div>

        {isConfigured && activeConfig && onOpenOnlyOffice && (
          <button
            type="button"
            className="fp-btn fp-btn-action fp-btn-sm"
            onClick={() => onOpenOnlyOffice(item, activeConfig)}
          >
            <Maximize2 size={13} aria-hidden="true" />
            {openOnlineLabel}
          </button>
        )}
      </div>

      <OfficeFallbackPreview
        fileId={item.id}
        fileName={fileName}
        mimeType={item.mimeType}
        onDownload={onDownload ? () => onDownload(item) : undefined}
      />
    </div>
  );
};

const FilePreviewStage = ({
  item,
  onPreviewUpdated,
  onDownload,
  onOpenOnlyOffice,
}: {
  item: fileItem;
  onPreviewUpdated?: (updated: fileItem) => void;
  onDownload?: (item: fileItem) => void;
  onOpenOnlyOffice?: (
    item: fileItem,
    config: OnlyOfficeConfigResponse,
  ) => void;
}) => {
  const cadFormat = getCadFormat(item.originalName || item.name, item.mimeType);
  const isOffice =
    !cadFormat && isOfficeDocument(item.originalName || item.name, item.mimeType);
  const isImage = !cadFormat && !isOffice && isImageFile(item);
  const isUnsafeIframe = isUnsafeIframeTarget(item);
  const isPdf = !cadFormat && !isOffice && item.kind === "pdf" && !isUnsafeIframe;
  const {
    src: resolvedImgUrl,
    loading: imgLoading,
    failed: imgFailed,
    errorStatus: imgErrorStatus,
    onError: onImgError,
  } = useResolvedImageUrl(item, isImage);
  const {
    src: pdfUrl,
    loading: pdfLoading,
    failed: pdfFailed,
    errorStatus: pdfErrorStatus,
    contentType: pdfContentType,
  } = useResolvedBlobUrl(item, isPdf);
  const previewVisual = FILE_VISUALS[item.kind] ?? FILE_VISUALS.other;

  if (cadFormat) {
    return (
      <CadModelPreview
        item={item}
        onPreviewUpdated={onPreviewUpdated}
        onDownload={onDownload}
      />
    );
  }

  if (isOffice) {
    return (
      <OfficePreviewStage
        item={item}
        onDownload={onDownload}
        onOpenOnlyOffice={onOpenOnlyOffice}
      />
    );
  }

  if (isImage) {
    if (imgLoading) {
      return (
        <div className="fp-preview-stage" aria-busy="true">
          <Loader2 size={22} className="animate-spin opacity-70" />
          <span className="mt-3 text-xs opacity-65">
            Đang tải ảnh xem trước...
          </span>
        </div>
      );
    }

    if (resolvedImgUrl && !imgFailed) {
      return (
        <div className="fp-preview-stage is-media">
          <img
            src={resolvedImgUrl}
            alt={item.name}
            className="fp-preview-img"
            onError={onImgError}
          />
        </div>
      );
    }

    return (
      <div className="fp-preview-stage">
        <div
          className="fp-preview-icon"
          style={{
            backgroundColor: previewVisual.tileBg,
            borderColor: previewVisual.tileBorder,
            color: previewVisual.accent,
          }}
        >
          {previewVisual.renderGlyph(28)}
        </div>
        <span className="mt-3 text-center text-xs opacity-75">
          {imgErrorStatus === 403
            ? "Bạn không có quyền xem tệp ảnh này"
            : "Không thể tải bản xem trước ảnh"}
        </span>
        {onDownload && imgErrorStatus !== 403 && (
          <button
            type="button"
            className="fp-btn fp-btn-secondary fp-btn-sm mt-3"
            onClick={() => onDownload(item)}
          >
            <Download size={14} />
            Tải xuống tệp
          </button>
        )}
      </div>
    );
  }

  if (isPdf) {
    if (pdfLoading) {
      return (
        <div className="fp-preview-stage" aria-busy="true">
          <Loader2 size={22} className="animate-spin opacity-70" />
          <span className="mt-3 text-xs opacity-65">
            Đang tải bản xem trước PDF...
          </span>
        </div>
      );
    }

    const safePdfBlob =
      Boolean(pdfUrl) &&
      !pdfFailed &&
      !isUnsafeIframeTarget(item, pdfContentType) &&
      (!pdfContentType || pdfContentType.includes("pdf"));

    if (safePdfBlob) {
      return (
        <div className="fp-preview-stage is-media">
          <iframe
            src={pdfUrl}
            title={item.name}
            className="fp-preview-pdf"
          />
        </div>
      );
    }

    if (pdfFailed) {
      return (
        <div className="fp-preview-stage">
          <div
            className="fp-preview-icon"
            style={{
              backgroundColor: previewVisual.tileBg,
              borderColor: previewVisual.tileBorder,
              color: previewVisual.accent,
            }}
          >
            {previewVisual.renderGlyph(28)}
          </div>
          <span className="mt-3 text-center text-xs opacity-75">
            {pdfErrorStatus === 403
              ? "Bạn không có quyền xem tệp PDF này"
              : "Không thể tải bản xem trước PDF"}
          </span>
          {onDownload && pdfErrorStatus !== 403 && (
            <button
              type="button"
              className="fp-btn fp-btn-secondary fp-btn-sm mt-3"
              onClick={() => onDownload(item)}
            >
              <Download size={14} />
              Tải xuống PDF
            </button>
          )}
        </div>
      );
    }
  }

  return (
    <div className="fp-preview-stage">
      <div
        className="fp-preview-icon"
        style={{
          backgroundColor: previewVisual.tileBg,
          borderColor: previewVisual.tileBorder,
          color: previewVisual.accent,
        }}
      >
        {previewVisual.renderGlyph(28)}
      </div>
      <span className="mt-3 text-xs opacity-65">
        Bấm &ldquo;Mở / Tải xuống&rdquo; bên dưới để xem tệp đầy đủ
      </span>
    </div>
  );
};

const FilesPage = () => {
  const currentUser = useSelector((state: RootState) => state.users);
  const { language } = useLanguage();
  const onlyOfficeLang = normalizeOnlyOfficeLang(language);

  const [viewMode, setViewMode] = useState<ViewMode>(
    () => loadAppSettings().files.defaultView,
  );
  const [files, setFiles] = useState<fileItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [currentFolder, setCurrentFolder] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Quick Preview Modal
  const [previewItem, setPreviewItem] = useState<fileItem | null>(null);
  const [previewFullscreen, setPreviewFullscreen] = useState<boolean>(false);

  // ONLYOFFICE Full-Screen Editor Modal
  const [officeEditorTarget, setOfficeEditorTarget] = useState<{
    item: fileItem;
    initialConfig?: OnlyOfficeConfigResponse | null;
  } | null>(null);
  const [openingOfficeId, setOpeningOfficeId] = useState<number | null>(null);

  // Modal: Public Share Link
  const [shareItem, setShareItem] = useState<fileItem | null>(null);

  // Modal: Create Folder
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [creatingFolder, setCreatingFolder] = useState<boolean>(false);

  // Modal: Rename
  const [renameItem, setRenameItem] = useState<fileItem | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");
  const [renaming, setRenaming] = useState<boolean>(false);

  // Modal: Delete
  const [deleteItem, setDeleteItem] = useState<fileItem | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    getProjects(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && Array.isArray(res.data)) {
          setProjects(res.data);
        }
      })
      .catch(() => {
        // Ignore silently if project catalog unavailable; selector stays "Tất cả dự án"
      });
    return () => controller.abort();
  }, []);

  const projectNameById = useMemo(() => {
    const map = new Map<number, ProjectItem>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const currentUserName = currentUser?.name;

  const loadFiles = useCallback(
    async (search?: string, ensureFiles: fileItem[] = []) => {
      setLoading(true);
      try {
        const queryTerm = search !== undefined ? search : searchQuery;
        const cleanQuery = queryTerm.trim() || undefined;
        const projectFilterParam =
          selectedProjectId !== "all" ? Number(selectedProjectId) : undefined;

        const res = await getFiles({
          projectId: projectFilterParam,
          search: cleanQuery,
          page: 1,
          pageSize: 100,
        });

        let serverFiles = extractFileList(res.data);

        const totalPages =
          res.data && typeof res.data === "object" && "totalPages" in res.data
            ? Number(res.data.totalPages || 1)
            : 1;
        if (totalPages > 1) {
          const extraPages = await Promise.all(
            Array.from({ length: Math.min(totalPages, 10) - 1 }, (_, i) =>
              getFiles({
                projectId: projectFilterParam,
                search: cleanQuery,
                page: i + 2,
                pageSize: 100,
              }),
            ),
          );
          for (const pageRes of extraPages) {
            serverFiles = [...serverFiles, ...extractFileList(pageRes.data)];
          }
        }

        if (ensureFiles.length > 0) {
          const existingIds = new Set(serverFiles.map((f) => f.id));
          const missing = ensureFiles.filter((f) => !existingIds.has(f.id));
          if (missing.length > 0) {
            serverFiles = [...missing, ...serverFiles];
          }
        }

        // Only expand folders actually found in backend URLs/folders + user-created empty folders (no fake defaults)
        const serverFolders = serverFiles
          .map((f) => f.folder)
          .filter((folder): folder is string => Boolean(folder));
        const userFolders = getStoredUserFolders();
        const combinedFolderPaths = expandAncestorPaths([
          ...serverFolders,
          ...userFolders,
        ]);

        const folderItems: fileItem[] = combinedFolderPaths
          .filter((folderPath) => {
            if (!queryTerm.trim()) return true;
            return folderPath
              .toLowerCase()
              .includes(queryTerm.trim().toLowerCase());
          })
          .map((folderPath, idx) => {
            const parent = getParentPath(folderPath);
            return {
              id: -1 * (idx + 1),
              name: getFolderName(folderPath),
              kind: "folder" as fileKind,
              owner: currentUserName || "-",
              initials: currentUserName
                ? currentUserName
                    .split(" ")
                    .filter(Boolean)
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()
                : "TM",
              ownerTone: "amber",
              modified: parent ? `Thư mục con (${parent})` : "Thư mục",
              size: "-",
              rawSize: 0,
              folder: parent,
              path: folderPath,
            };
          });

        setFiles([...folderItems, ...serverFiles]);
      } catch (err: unknown) {
        console.error("Error loading files:", err);
        toast.error("Không thể tải danh sách tệp từ máy chủ");
        setFiles(ensureFiles);
      } finally {
        setLoading(false);
      }
    },
    [searchQuery, selectedProjectId, currentUserName],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadFiles();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadFiles]);

  const resolveOwnerDisplay = (item: fileItem): { name: string; initials: string } => {
    if (
      item.uploadedBy &&
      currentUser?.id &&
      item.uploadedBy === currentUser.id &&
      currentUser.name
    ) {
      const initials =
        currentUser.name
          .split(" ")
          .filter(Boolean)
          .map((w) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "TV";
      return { name: currentUser.name, initials };
    }
    return { name: item.owner, initials: item.initials };
  };

  const openFilePicker = () => fileInputRef.current?.click();

  const processUpload = async (selectedFiles: File[]) => {
    if (!selectedFiles.length) return;

    const filesSettings = loadAppSettings().files;
    const maxBytes = filesSettings.maxUploadSizeMb * 1024 * 1024;
    const allowedExts = parseAllowedExtensions(filesSettings.allowedExtensions);

    for (const file of selectedFiles) {
      if (file.size > maxBytes) {
        toast.error(
          `Tệp "${file.name}" vượt quá giới hạn ${filesSettings.maxUploadSizeMb} MB trong Cài đặt.`,
        );
        return;
      }
      if (allowedExts.length > 0) {
        const lowerName = file.name.toLowerCase();
        const dotIdx = lowerName.lastIndexOf(".");
        const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
        if (!ext || !allowedExts.includes(ext)) {
          toast.error(
            `Định dạng "${ext || "không xác định"}" của tệp "${file.name}" không nằm trong danh sách cho phép.`,
          );
          return;
        }
      }
    }

    const targetFolder = normalizeFolderPath(currentFolder);
    const uploadProjectId =
      selectedProjectId !== "all"
        ? Number(selectedProjectId)
        : (projects[0]?.id ?? 1);

    setUploading(true);
    const toastId = toast.loading(
      `Đang tải lên ${selectedFiles.length} tệp vào ${
        targetFolder ? `"${getFolderName(targetFolder)}"` : "Kho tài liệu"
      }...`,
    );

    try {
      const responses = await uploadFiles(selectedFiles, {
        projectId: uploadProjectId,
        folder: targetFolder || undefined,
      });

      const createdItems: fileItem[] = responses
        .map((res): fileItem | null => {
          const payload = (
            res.data &&
            typeof res.data === "object" &&
            "data" in res.data &&
            res.data.data
              ? res.data.data
              : res.data
          ) as FileData | undefined;
          if (!payload || typeof payload !== "object") return null;
          const normalized = normalizeFileItem(payload);
          return {
            ...normalized,
            folder: normalized.folder || targetFolder,
          };
        })
        .filter((x): x is fileItem => x !== null);

      toast.dismiss(toastId);
      toast.success(`Đã tải lên ${selectedFiles.length} tệp thành công`);

      if (searchQuery.trim()) {
        setSearchQuery("");
        await loadFiles("", createdItems);
      } else {
        await loadFiles(undefined, createdItems);
      }
    } catch (err: unknown) {
      console.error("Upload error:", err);
      const errorMessage = (err as ApiError)?.response?.data?.message;
      toast.dismiss(toastId);
      toast.error(errorMessage || "Tải lên tệp thất bại. Vui lòng thử lại.");
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    void processUpload(selectedFiles);
  };

  const handleDropFiles = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(event.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      void processUpload(dropped);
    }
  };

  const submitCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const subName = newFolderName.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!subName) {
      toast.error("Vui lòng nhập tên thư mục hợp lệ");
      return;
    }

    const fullPath = currentFolder ? `${currentFolder}/${subName}` : subName;

    setCreatingFolder(true);
    const toastId = toast.loading(`Đang tạo thư mục "${subName}"...`);
    try {
      await createFolder(fullPath);
      const current = getStoredUserFolders();
      if (!current.includes(fullPath)) {
        saveStoredUserFolders([fullPath, ...current]);
      }
      toast.success(`Đã tạo thư mục "${subName}"`, { id: toastId });
      setIsCreateFolderOpen(false);
      setNewFolderName("");
      await loadFiles();
    } catch {
      const current = getStoredUserFolders();
      if (!current.includes(fullPath)) {
        saveStoredUserFolders([fullPath, ...current]);
      }
      toast.success(`Đã tạo thư mục "${subName}"`, { id: toastId });
      setIsCreateFolderOpen(false);
      setNewFolderName("");
      await loadFiles();
    } finally {
      setCreatingFolder(false);
    }
  };

  const READ_ONLY_FILE_TOOLTIP =
    "File chỉ đọc (báo giá xuất) — không thể đổi tên hoặc xóa";

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameItem) return;
    if (renameItem.isReadOnly) {
      toast.error(READ_ONLY_FILE_TOOLTIP);
      setRenameItem(null);
      return;
    }

    const newName = renameValue.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!newName || newName === renameItem.name) {
      setRenameItem(null);
      return;
    }

    const isFolder = renameItem.kind === "folder";
    const oldPath = renameItem.path || renameItem.name;
    const parent = getParentPath(oldPath);
    const newPath = parent ? `${parent}/${newName}` : newName;

    setRenaming(true);
    const toastId = toast.loading("Đang cập nhật tên...");
    try {
      if (isFolder) {
        try {
          await updateFolder(oldPath, newPath);
        } catch {
          // Local folder rename fallback continues
        }

        const current = getStoredUserFolders();
        const updated = current.map((f) => {
          if (f === oldPath) return newPath;
          if (f.startsWith(oldPath + "/")) {
            return f.replace(oldPath + "/", newPath + "/");
          }
          return f;
        });
        saveStoredUserFolders(updated);

        const affectedFiles = files.filter((f) => {
          if (f.kind === "folder" || !f.url) return false;
          const folder = normalizeFolderPath(f.folder);
          return folder === oldPath || folder.startsWith(`${oldPath}/`);
        });
        await Promise.all(
          affectedFiles.map((f) => {
            const nextUrl = f.url!.replace(
              `/uploads/${oldPath}/`,
              `/uploads/${newPath}/`,
            );
            return nextUrl !== f.url
              ? updateFile(f.id, { url: nextUrl }).catch(() => undefined)
              : Promise.resolve();
          }),
        );

        if (currentFolder === oldPath) {
          setCurrentFolder(newPath);
        } else if (currentFolder.startsWith(oldPath + "/")) {
          setCurrentFolder(currentFolder.replace(oldPath + "/", newPath + "/"));
        }

        toast.success(`Đã đổi tên thư mục thành "${newName}"`, { id: toastId });
      } else {
        await updateFile(renameItem.id, {
          fileName: newName,
          originalName: newName,
        });
        toast.success(`Đã đổi tên tệp thành "${newName}"`, { id: toastId });
      }

      if (previewItem?.id === renameItem.id) {
        setPreviewItem((prev) => (prev ? { ...prev, name: newName } : null));
      }
      setRenameItem(null);
      setRenameValue("");
      await loadFiles();
    } catch (err: unknown) {
      const errorMessages = err as ApiError;
      toast.error(
        errorMessages?.response?.data?.message ||
          "Đổi tên thất bại. Vui lòng thử lại.",
        { id: toastId },
      );
    } finally {
      setRenaming(false);
    }
  };

  const submitDelete = async () => {
    if (!deleteItem) return;
    if (deleteItem.isReadOnly) {
      toast.error(READ_ONLY_FILE_TOOLTIP);
      setDeleteItem(null);
      return;
    }

    const isFolder = deleteItem.kind === "folder";
    const targetPath = deleteItem.path || deleteItem.name;

    setDeleting(true);
    const toastId = toast.loading("Đang xóa...");
    try {
      if (isFolder) {
        try {
          await deleteFolder(targetPath);
        } catch {
          // Proceed with cleanup even if folder only tracked locally
        }

        const current = getStoredUserFolders();
        saveStoredUserFolders(
          current.filter(
            (f) => f !== targetPath && !f.startsWith(targetPath + "/"),
          ),
        );

        if (
          currentFolder === targetPath ||
          currentFolder.startsWith(targetPath + "/")
        ) {
          setCurrentFolder(getParentPath(targetPath));
        }

        toast.success(`Đã xóa thư mục "${deleteItem.name}"`, { id: toastId });
      } else {
        await deleteFile(deleteItem.id);
        toast.success(`Đã xóa tệp "${deleteItem.name}"`, { id: toastId });
      }

      if (previewItem?.id === deleteItem.id) {
        setPreviewItem(null);
      }
      setDeleteItem(null);
      await loadFiles();
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error(
        error?.response?.data?.message || "Xóa thất bại. Vui lòng thử lại.",
        { id: toastId },
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenExternal = async (item: fileItem) => {
    await downloadFileAuthenticated(item);
  };

  const handleOpenOnlyOffice = useCallback(
    async (item: fileItem, preloadedConfig?: OnlyOfficeConfigResponse) => {
      if (preloadedConfig?.configured) {
        setOfficeEditorTarget({ item, initialConfig: preloadedConfig });
        return;
      }

      setOpeningOfficeId(item.id);
      try {
        const cfg = await fetchOnlyOfficeConfig(item.id, onlyOfficeLang);
        if (cfg.configured) {
          setOfficeEditorTarget({ item, initialConfig: cfg });
        } else {
          toast.info(
            onlyOfficeLang === "en"
              ? "ONLYOFFICE server is not enabled — opening built-in quick preview."
              : "Máy chủ ONLYOFFICE chưa bật — đang mở bản xem nhanh tích hợp.",
          );
          setPreviewItem(item);
        }
      } catch (err: unknown) {
        const status = isAxiosError(err) ? err.response?.status : undefined;
        if (status === 403) {
          toast.error("Bạn không có quyền truy cập tệp này");
        } else {
          toast.info(
            onlyOfficeLang === "en"
              ? "Could not reach ONLYOFFICE — opening built-in quick preview."
              : "Không thể kết nối ONLYOFFICE — đang mở bản xem nhanh tích hợp.",
          );
          setPreviewItem(item);
        }
      } finally {
        setOpeningOfficeId((curr) => (curr === item.id ? null : curr));
      }
    },
    [onlyOfficeLang],
  );

  const handleOfficeSavedOrClosed = useCallback(
    (closedFileId?: number) => {
      void loadFiles();
      if (closedFileId && previewItem?.id === closedFileId) {
        getFile(closedFileId)
          .then((res) => {
            const payload =
              res.data &&
              typeof res.data === "object" &&
              "data" in res.data &&
              (res.data as { data?: FileData }).data
                ? (res.data as { data: FileData }).data
                : res.data;
            if (payload && typeof payload === "object") {
              const refreshed = normalizeFileItem(payload);
              setPreviewItem((prev) =>
                prev && prev.id === refreshed.id ? refreshed : prev,
              );
            }
          })
          .catch(() => {
            // Keep existing metadata if refresh fails
          });
      }
    },
    [loadFiles, previewItem?.id],
  );

  const renderOfficeQuickIcon = (item: fileItem, size = 14) => {
    if (openingOfficeId === item.id) {
      return <Loader2 size={size} className="animate-spin" aria-hidden="true" />;
    }
    const docType = getOfficeDocumentType(
      item.originalName || item.name,
      item.mimeType,
    );
    if (docType === "cell") {
      return <FileSpreadsheet size={size} aria-hidden="true" />;
    }
    if (docType === "slide") {
      return <Presentation size={size} aria-hidden="true" />;
    }
    return <FilePenLine size={size} aria-hidden="true" />;
  };

  const handleRowClick = (item: fileItem) => {
    if (item.kind === "folder") {
      setCurrentFolder(item.path || item.name);
      return;
    }
    setPreviewItem(item);
  };

  const handlePreviewUpdated = useCallback((updated: fileItem) => {
    setPreviewItem((prev) => (prev && prev.id === updated.id ? updated : prev));
    setFiles((prev) =>
      prev.map((f) =>
        f.kind !== "folder" && f.id === updated.id ? updated : f,
      ),
    );
  }, []);

  // Real items inside current folder scope (before kind tab filter)
  const scopedFiles = useMemo(() => {
    const activeFolder = normalizeFolderPath(currentFolder);

    const list = searchQuery.trim()
      ? files
      : files.filter((item) => {
          if (item.kind === "folder") {
            return getParentPath(item.path || item.name) === activeFolder;
          }
          const itemFolder = normalizeFolderPath(item.folder);
          if (!activeFolder) return !itemFolder;
          return itemFolder === activeFolder;
        });

    return list.map((item) => {
      if (item.kind === "folder") {
        const folderPath = normalizeFolderPath(item.path || item.name);
        const subCount = files.filter((f) => {
          if (f.kind === "folder") {
            return getParentPath(f.path || f.name) === folderPath;
          }
          return normalizeFolderPath(f.folder) === folderPath;
        }).length;
        return {
          ...item,
          size: subCount > 0 ? `${subCount} mục` : "Trống",
        };
      }
      return item;
    });
  }, [files, currentFolder, searchQuery]);

  const kindCounts = useMemo(() => {
    const counts: Record<KindFilter, number> = {
      all: scopedFiles.length,
      folder: 0,
      docs: 0,
      drawing: 0,
      image: 0,
      other: 0,
    };
    for (const item of scopedFiles) {
      counts[getKindFilterGroup(item.kind)] += 1;
    }
    return counts;
  }, [scopedFiles]);

  const displayedFiles = useMemo(() => {
    if (kindFilter === "all") return scopedFiles;
    return scopedFiles.filter((item) => getKindFilterGroup(item.kind) === kindFilter);
  }, [scopedFiles, kindFilter]);

  // Real storage stats calculated solely from loaded files
  const stats = useMemo(() => {
    const realFilesOnly = files.filter((f) => f.kind !== "folder");
    const totalBytes = realFilesOnly.reduce(
      (sum, f) => sum + (f.rawSize ?? 0),
      0,
    );

    return {
      totalServerFiles: realFilesOnly.length,
      totalBytes,
    };
  }, [files]);

  const breadcrumbSegments = useMemo(() => {
    if (!currentFolder) return [];
    const parts = currentFolder.split("/").filter(Boolean);
    return parts.map((part, index) => ({
      name: part,
      path: parts.slice(0, index + 1).join("/"),
      isLast: index === parts.length - 1,
    }));
  }, [currentFolder]);

  const selectedProjectLabel =
    selectedProjectId === "all"
      ? "Tất cả dự án"
      : (projectNameById.get(Number(selectedProjectId))?.name ?? "Tất cả dự án");

  const rootCrumbLabel =
    selectedProjectId === "all" ? "Kho tài liệu" : selectedProjectLabel;

  return (
    <div className="fp-root" aria-label="Quản lý hồ sơ và bản vẽ">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleUpload}
      />

      {/* Page Header */}
      <header className="fp-header">
        <div className="fp-header-left">
          <span className="fp-header-mark" aria-hidden="true">
            <FolderOpen size={20} />
          </span>
          <div className="fp-header-copy">
            <h1 className="fp-h1">Hồ sơ &amp; Bản vẽ</h1>
            <p className="fp-subtitle">
              Lưu trữ tập trung bản vẽ kỹ thuật, tài liệu pháp lý và hình ảnh
              hiện trường theo dữ liệu dự án thực tế.
            </p>
          </div>
        </div>

        <div className="fp-header-actions">
          <button
            type="button"
            className="fp-btn fp-btn-secondary"
            onClick={() => {
              setNewFolderName("");
              setIsCreateFolderOpen(true);
            }}
          >
            <FolderPlus size={16} />
            {currentFolder ? "Tạo thư mục con" : "Thư mục mới"}
          </button>

          <button
            type="button"
            disabled={uploading}
            className="fp-btn fp-btn-action"
            onClick={openFilePicker}
          >
            <span className="inline-flex shrink-0" aria-hidden="true">
              {uploading ? (
                <Loader2 key="loading" size={16} className="animate-spin" />
              ) : (
                <UploadCloud key="idle" size={16} />
              )}
            </span>
            <span>{uploading ? "Đang tải lên..." : "Tải tệp lên"}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Framed Sheet (with Drag & Drop) */}
      <section
        className={`fp-sheet ${isDragging ? "is-drag-active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDropFiles}
      >
        {isDragging && (
          <div className="fp-drop-banner">
            <UploadCloud size={16} />
            <span>
              Thả tệp vào đây để tải lên{" "}
              {currentFolder
                ? `"${getFolderName(currentFolder)}"`
                : rootCrumbLabel}
            </span>
          </div>
        )}

        {/* Row 1: Breadcrumb + Real Project Filter + Real Storage Summary */}
        <div className="fp-nav-bar">
          <nav aria-label="Đường dẫn thư mục" className="fp-breadcrumbs">
            {currentFolder && (
              <button
                type="button"
                title="Quay lại thư mục cha"
                aria-label="Quay lại thư mục cha"
                onClick={() => setCurrentFolder(getParentPath(currentFolder))}
                className="fp-crumb-back"
              >
                <ArrowLeft size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setCurrentFolder("")}
              className={`fp-crumb-btn ${!currentFolder ? "is-current" : ""}`}
            >
              <FolderOpen size={15} />
              <span>{rootCrumbLabel}</span>
            </button>

            {breadcrumbSegments.map((seg) => (
              <React.Fragment key={seg.path}>
                <ChevronRight size={14} className="shrink-0 opacity-45" />
                <button
                  type="button"
                  onClick={() => setCurrentFolder(seg.path)}
                  className={`fp-crumb-btn ${seg.isLast ? "is-current" : ""}`}
                >
                  {seg.name}
                </button>
              </React.Fragment>
            ))}
          </nav>

          <div className="fp-nav-meta">
            {projects.length > 0 && (
              <Select
                value={selectedProjectId}
                onValueChange={(v) => {
                  if (v) {
                    setSelectedProjectId(v);
                    setCurrentFolder("");
                  }
                }}
              >
                <SelectTrigger
                  className="fp-select-trigger"
                  aria-label="Lọc theo dự án"
                >
                  <SelectValue>{selectedProjectLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  className="fp-select-menu"
                  align="end"
                  alignItemWithTrigger={false}
                  sideOffset={6}
                >
                  <SelectItem className="fp-select-item" value="all">
                    Tất cả dự án
                  </SelectItem>
                  {projects.map((p) => (
                    <SelectItem
                      key={p.id}
                      className="fp-select-item"
                      value={String(p.id)}
                    >
                      {p.projectCode} · {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div
              className="fp-stat-chip fp-num"
              title="Thống kê thực tế từ các tệp đã tải"
            >
              <HardDrive size={14} aria-hidden="true" />
              <span>
                <strong>{stats.totalServerFiles}</strong> tệp ·{" "}
                <strong>
                  {stats.totalBytes > 0
                    ? formatFileSize(stats.totalBytes)
                    : "0 B"}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Color-Coded File Kind Filter Strip */}
        <div
          className="fp-kind-tabs"
          role="tablist"
          aria-label="Lọc theo loại tài liệu"
        >
          {KIND_FILTER_ITEMS.map(({ id, label, tone, icon: TabIcon }) => {
            const isActive = kindFilter === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                data-tone={tone}
                aria-selected={isActive}
                className={`fp-kind-tab ${isActive ? "is-active" : ""}`}
                onClick={() => setKindFilter(id)}
              >
                <span className="fp-kind-tab-icon" aria-hidden="true">
                  <TabIcon size={13} />
                </span>
                <span className="fp-kind-tab-label">{label}</span>
                <span className="fp-kind-tab-count fp-num">
                  {kindCounts[id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Search, Refresh, View Toggle */}
        <div className="fp-toolbar">
          <form
            className="fp-search-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              void loadFiles(searchQuery);
            }}
          >
            <Search size={15} className="fp-search-icon" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên tệp hoặc thư mục..."
              className="fp-search-input"
              aria-label="Tìm kiếm tài liệu"
            />
            {searchQuery && (
              <button
                type="button"
                className="fp-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa"
              >
                <X size={14} />
              </button>
            )}
          </form>

          <div className="fp-toolbar-right">
            <span className="fp-count-label fp-num">
              {displayedFiles.length} mục
            </span>

            <button
              type="button"
              className="fp-icon-btn"
              onClick={() => void loadFiles()}
              title="Làm mới danh sách"
              aria-label="Làm mới danh sách"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
            </button>

            <div
              className="fp-view-switch"
              role="group"
              aria-label="Kiểu hiển thị"
            >
              <button
                type="button"
                aria-label="Xem dạng danh sách"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`fp-view-btn ${viewMode === "list" ? "is-active" : ""}`}
              >
                <List size={15} />
              </button>
              <button
                type="button"
                aria-label="Xem dạng lưới"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`fp-view-btn ${viewMode === "grid" ? "is-active" : ""}`}
              >
                <Grid2X2 size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        {loading && displayedFiles.length === 0 ? (
          <div className="fp-state-box">
            <Loader2 size={28} className="animate-spin opacity-60" />
            <p className="fp-state-title">Đang tải danh sách tài liệu...</p>
          </div>
        ) : displayedFiles.length === 0 ? (
          <div className="fp-state-box">
            <div className="fp-state-icon" aria-hidden="true">
              <FolderPlus size={24} />
            </div>
            <p className="fp-state-title">
              {searchQuery
                ? `Không tìm thấy mục khớp "${searchQuery}"`
                : currentFolder
                  ? `Thư mục "${getFolderName(currentFolder)}" chưa có tài liệu`
                  : "Chưa có tài liệu hoặc thư mục nào"}
            </p>
            <p className="fp-state-desc">
              Kéo thả tệp vào đây, tải tài liệu lên từ máy tính hoặc tạo thư mục
              mới để bắt đầu lưu trữ.
            </p>
            <div className="fp-state-actions">
              {currentFolder && (
                <button
                  type="button"
                  className="fp-btn fp-btn-secondary fp-btn-sm"
                  onClick={() => setCurrentFolder(getParentPath(currentFolder))}
                >
                  <ArrowLeft size={14} />
                  Quay lại cấp trước
                </button>
              )}
              <button
                type="button"
                className="fp-btn fp-btn-action fp-btn-sm"
                onClick={openFilePicker}
              >
                <UploadCloud size={15} />
                Tải tệp lên đây
              </button>
              <button
                type="button"
                className="fp-btn fp-btn-secondary fp-btn-sm"
                onClick={() => {
                  setNewFolderName("");
                  setIsCreateFolderOpen(true);
                }}
              >
                <FolderPlus size={15} />
                {currentFolder ? "Tạo thư mục con" : "Thư mục mới"}
              </button>
            </div>
          </div>
        ) : viewMode === "list" ? (
          <>
            <div className="fp-table-wrap fp-desktop-table">
              <table className="fp-table">
                <thead>
                  <tr>
                    <th scope="col">Tên tài liệu / Thư mục</th>
                    <th scope="col">Người tải</th>
                    <th scope="col" className="is-num">
                      Kích thước
                    </th>
                    <th scope="col" className="is-num">
                      Ngày cập nhật
                    </th>
                    <th scope="col" className="is-num">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {displayedFiles.map((item) => {
                    const ownerInfo = resolveOwnerDisplay(item);
                    const ownerMeta = lookupEmployeeMeta(ownerInfo.name);
                    const projectInfo = item.projectId
                      ? projectNameById.get(item.projectId)
                      : undefined;
                    const cadFormat =
                      item.kind === "folder"
                        ? null
                        : getCadFormat(
                            item.originalName || item.name,
                            item.mimeType,
                          );
                    const isOffice =
                      item.kind !== "folder" &&
                      !cadFormat &&
                      isOfficeDocument(
                        item.originalName || item.name,
                        item.mimeType,
                      );

                    return (
                      <tr
                        key={`${item.kind}-${item.id}-${item.path || item.name}`}
                        onClick={() => handleRowClick(item)}
                      >
                        <td>
                          <div className="fp-item-cell">
                            <FileMedia item={item} variant="list" />
                            <div className="fp-item-copy">
                              <span className="fp-item-name" title={item.name}>
                                {item.name}
                              </span>
                              {(cadFormat ||
                                projectInfo ||
                                (searchQuery && item.folder)) && (
                                <div className="fp-item-sub">
                                  {cadFormat && (
                                    <CadFormatBadge format={cadFormat} />
                                  )}
                                  {projectInfo && selectedProjectId === "all" && (
                                    <span className="fp-tag is-teal fp-mono">
                                      {projectInfo.projectCode}
                                    </span>
                                  )}
                                  {searchQuery && item.folder && (
                                    <span className="fp-tag">
                                      <Folder size={10} />
                                      {item.folder}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td>
                          <UserBadge
                            name={ownerInfo.name}
                            role={
                              ownerMeta?.role ??
                              (currentUser?.name === ownerInfo.name
                                ? currentUser.role
                                : undefined)
                            }
                            department={ownerMeta?.department}
                            size="sm"
                          />
                        </td>

                        <td className="is-num fp-num">{item.size}</td>
                        <td className="is-num fp-num">{item.modified}</td>

                        <td
                          className="is-num"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="fp-row-actions">
                            {isOffice && (
                              <button
                                type="button"
                                className="fp-icon-btn is-office"
                                title={
                                  onlyOfficeLang === "en"
                                    ? "Open Online"
                                    : "Mở Online"
                                }
                                aria-label={
                                  onlyOfficeLang === "en"
                                    ? "Open Online"
                                    : "Mở Online"
                                }
                                disabled={openingOfficeId === item.id}
                                onClick={() => void handleOpenOnlyOffice(item)}
                              >
                                {renderOfficeQuickIcon(item, 15)}
                              </button>
                            )}
                            <button
                              type="button"
                              className="fp-icon-btn"
                              title={
                                item.kind === "folder"
                                  ? "Mở thư mục"
                                  : "Tải xuống / Mở"
                              }
                              onClick={() =>
                                item.kind === "folder"
                                  ? handleRowClick(item)
                                  : void handleOpenExternal(item)
                              }
                            >
                              {item.kind === "folder" ? (
                                <ExternalLink size={15} />
                              ) : (
                                <Download size={15} />
                              )}
                            </button>
                            {item.kind !== "folder" && (
                              <button
                                type="button"
                                className="fp-icon-btn"
                                title="Chia sẻ"
                                aria-label="Chia sẻ"
                                onClick={() => setShareItem(item)}
                              >
                                <Share2 size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="fp-icon-btn"
                              disabled={Boolean(item.isReadOnly)}
                              title={
                                item.isReadOnly
                                  ? READ_ONLY_FILE_TOOLTIP
                                  : "Đổi tên"
                              }
                              aria-label={
                                item.isReadOnly
                                  ? READ_ONLY_FILE_TOOLTIP
                                  : "Đổi tên"
                              }
                              onClick={() => {
                                if (item.isReadOnly) return;
                                setRenameItem(item);
                                setRenameValue(item.name);
                              }}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="fp-icon-btn is-danger"
                              disabled={Boolean(item.isReadOnly)}
                              title={
                                item.isReadOnly
                                  ? READ_ONLY_FILE_TOOLTIP
                                  : "Xóa"
                              }
                              aria-label={
                                item.isReadOnly
                                  ? READ_ONLY_FILE_TOOLTIP
                                  : "Xóa"
                              }
                              onClick={() => {
                                if (item.isReadOnly) return;
                                setDeleteItem(item);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Clean List (< 860px) */}
            <div className="fp-mobile-list">
              {displayedFiles.map((item) => {
                const cadFormat =
                  item.kind === "folder"
                    ? null
                    : getCadFormat(
                        item.originalName || item.name,
                        item.mimeType,
                      );
                const isOffice =
                  item.kind !== "folder" &&
                  !cadFormat &&
                  isOfficeDocument(
                    item.originalName || item.name,
                    item.mimeType,
                  );
                return (
                  <div
                    className="fp-mobile-row"
                    key={`mob-${item.kind}-${item.id}-${item.path || item.name}`}
                    onClick={() => handleRowClick(item)}
                  >
                    <div className="fp-item-cell" style={{ minWidth: 0, flex: 1 }}>
                      <FileMedia item={item} variant="list" />
                      <div className="fp-item-copy">
                        <span className="fp-item-name">{item.name}</span>
                        <div className="fp-item-sub fp-num">
                          {cadFormat && <CadFormatBadge format={cadFormat} />}
                          <span>{item.size}</span>
                          <span>·</span>
                          <span>{item.modified}</span>
                        </div>
                      </div>
                    </div>
                    <div
                      className="fp-row-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isOffice && (
                        <button
                          type="button"
                          className="fp-icon-btn is-office"
                          aria-label={
                            onlyOfficeLang === "en"
                              ? "Open Online"
                              : "Mở Online"
                          }
                          disabled={openingOfficeId === item.id}
                          onClick={() => void handleOpenOnlyOffice(item)}
                        >
                          {renderOfficeQuickIcon(item, 14)}
                        </button>
                      )}
                      {item.kind !== "folder" && (
                        <button
                          type="button"
                          className="fp-icon-btn"
                          aria-label="Chia sẻ"
                          onClick={() => setShareItem(item)}
                        >
                          <Share2 size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="fp-icon-btn"
                        disabled={Boolean(item.isReadOnly)}
                        title={
                          item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Đổi tên"
                        }
                        aria-label={
                          item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Đổi tên"
                        }
                        onClick={() => {
                          if (item.isReadOnly) return;
                          setRenameItem(item);
                          setRenameValue(item.name);
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="fp-icon-btn is-danger"
                        disabled={Boolean(item.isReadOnly)}
                        title={
                          item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Xóa"
                        }
                        aria-label={
                          item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Xóa"
                        }
                        onClick={() => {
                          if (item.isReadOnly) return;
                          setDeleteItem(item);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Grid View */
          <div className="fp-grid">
            {displayedFiles.map((item) => {
              const cadFormat =
                item.kind === "folder"
                  ? null
                  : getCadFormat(item.originalName || item.name, item.mimeType);
              const isOffice =
                item.kind !== "folder" &&
                !cadFormat &&
                isOfficeDocument(item.originalName || item.name, item.mimeType);
              const hasCardThumbnail =
                isImageFile(item) || hasRasterCadThumbnail(item);
              const ownerInfo = resolveOwnerDisplay(item);
              const actions = (
                <div
                  className="fp-row-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isOffice && (
                    <button
                      type="button"
                      className="fp-icon-btn is-office"
                      title={
                        onlyOfficeLang === "en" ? "Open Online" : "Mở Online"
                      }
                      aria-label={
                        onlyOfficeLang === "en" ? "Open Online" : "Mở Online"
                      }
                      disabled={openingOfficeId === item.id}
                      onClick={() => void handleOpenOnlyOffice(item)}
                    >
                      {renderOfficeQuickIcon(item, 14)}
                    </button>
                  )}
                  <button
                    type="button"
                    className="fp-icon-btn"
                    title={item.kind === "folder" ? "Mở" : "Tải về"}
                    onClick={() =>
                      item.kind === "folder"
                        ? handleRowClick(item)
                        : void handleOpenExternal(item)
                    }
                  >
                    {item.kind === "folder" ? (
                      <ExternalLink size={14} />
                    ) : (
                      <Download size={14} />
                    )}
                  </button>
                  {item.kind !== "folder" && (
                    <button
                      type="button"
                      className="fp-icon-btn"
                      title="Chia sẻ"
                      aria-label="Chia sẻ"
                      onClick={() => setShareItem(item)}
                    >
                      <Share2 size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="fp-icon-btn"
                    disabled={Boolean(item.isReadOnly)}
                    title={
                      item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Đổi tên"
                    }
                    aria-label={
                      item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Đổi tên"
                    }
                    onClick={() => {
                      if (item.isReadOnly) return;
                      setRenameItem(item);
                      setRenameValue(item.name);
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="fp-icon-btn is-danger"
                    disabled={Boolean(item.isReadOnly)}
                    title={item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Xóa"}
                    aria-label={
                      item.isReadOnly ? READ_ONLY_FILE_TOOLTIP : "Xóa"
                    }
                    onClick={() => {
                      if (item.isReadOnly) return;
                      setDeleteItem(item);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );

              return (
                <article
                  key={`grid-${item.kind}-${item.id}-${item.path || item.name}`}
                  className="fp-card"
                  style={{
                    borderTopColor: cadFormat
                      ? "var(--brand-strong)"
                      : (FILE_VISUALS[item.kind] ?? FILE_VISUALS.other).accent,
                  }}
                  onClick={() => handleRowClick(item)}
                >
                  {hasCardThumbnail ? (
                    <>
                      <div className="fp-card-preview-wrap">
                        <FileMedia item={item} variant="grid" />
                        {cadFormat && (
                          <span className="fp-card-cad-pin">
                            <CadFormatBadge format={cadFormat} />
                          </span>
                        )}
                      </div>
                      <div className="fp-card-top">
                        <h3 className="fp-card-title" title={item.name}>
                          {item.name}
                        </h3>
                        {actions}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="fp-card-top">
                        <div className="flex items-center gap-2">
                          <FileMedia item={item} variant="grid" />
                          {cadFormat ? (
                            <CadFormatBadge format={cadFormat} />
                          ) : (
                            <span
                              className="fp-tag fp-mono"
                              style={{
                                backgroundColor: (FILE_VISUALS[item.kind] ?? FILE_VISUALS.other).tileBg,
                                borderColor: (FILE_VISUALS[item.kind] ?? FILE_VISUALS.other).tileBorder,
                                color: (FILE_VISUALS[item.kind] ?? FILE_VISUALS.other).accent,
                              }}
                            >
                              {getExtBadgeLabel(item)}
                            </span>
                          )}
                        </div>
                        {actions}
                      </div>
                      <h3 className="fp-card-title" title={item.name}>
                        {item.name}
                      </h3>
                    </>
                  )}

                  {searchQuery && item.folder && (
                    <div className="fp-item-sub">
                      <span className="fp-tag">
                        <Folder size={10} />
                        {item.folder}
                      </span>
                    </div>
                  )}

                  <div className="fp-card-foot fp-num">
                    <UserBadge
                      name={ownerInfo.name}
                      role={
                        lookupEmployeeMeta(ownerInfo.name)?.role ??
                        (currentUser?.name === ownerInfo.name
                          ? currentUser.role
                          : undefined)
                      }
                      department={lookupEmployeeMeta(ownerInfo.name)?.department}
                      size="xs"
                      nameClassName="text-[12px] text-[#434f59]"
                    />
                    <span>
                      {item.size} · {item.modified}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Large Centered File Preview Modal */}
      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewItem(null);
            setPreviewFullscreen(false);
          }
        }}
      >
        <DialogContent
          className={`fp-preview-dialog overflow-hidden p-0 gap-0 ${
            previewFullscreen
              ? "is-fullscreen inset-0 translate-x-0 translate-y-0 w-screen max-w-none sm:max-w-none rounded-none"
              : "max-w-[1360px] sm:max-w-[1360px]"
          } ${
            previewItem &&
            getCadFormat(
              previewItem.originalName || previewItem.name,
              previewItem.mimeType,
            )
              ? "is-cad-preview"
              : ""
          }`}
          style={
            previewItem
              ? {
                  borderTop: `3px solid ${
                    getCadFormat(
                      previewItem.originalName || previewItem.name,
                      previewItem.mimeType,
                    )
                      ? "var(--brand-strong)"
                      : (FILE_VISUALS[previewItem.kind] ?? FILE_VISUALS.other)
                          .accent
                  }`,
                }
              : undefined
          }
        >
          {previewItem &&
            (() => {
              const previewCadFormat = getCadFormat(
                previewItem.originalName || previewItem.name,
                previewItem.mimeType,
              );
              const previewVisual =
                FILE_VISUALS[previewItem.kind] ?? FILE_VISUALS.other;
              return (
                <>
                  <DialogHeader
                    className="fp-preview-head border-b border-[#e3eaec] px-6 py-4 pr-14"
                    style={{
                      backgroundColor: previewCadFormat
                        ? "#fdf8ec"
                        : previewVisual.tileBg,
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {previewCadFormat ? (
                          <span className="w-fit">
                            <CadFormatBadge format={previewCadFormat} />
                          </span>
                        ) : (
                          <span
                            className="fp-tag fp-mono w-fit"
                            style={{
                              backgroundColor: "#ffffff",
                              borderColor: previewVisual.tileBorder,
                              color: previewVisual.accent,
                            }}
                          >
                            {getExtBadgeLabel(previewItem)}
                          </span>
                        )}
                        <DialogDescription className="text-[12.5px] text-[#54606b]">
                          {previewItem.folder
                            ? `Thư mục: ${previewItem.folder}`
                            : "Nằm ở thư mục gốc"}
                        </DialogDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="fp-btn fp-btn-secondary fp-btn-sm"
                          aria-pressed={previewFullscreen}
                          title={
                            previewFullscreen
                              ? "Thu gọn cửa sổ"
                              : "Xem toàn màn hình"
                          }
                          onClick={() =>
                            setPreviewFullscreen((prev) => !prev)
                          }
                        >
                          {previewFullscreen ? (
                            <>
                              <Minimize2 size={13} aria-hidden="true" />
                              Thu gọn
                            </>
                          ) : (
                            <>
                              <Maximize2 size={13} aria-hidden="true" />
                              Toàn màn hình
                            </>
                          )}
                        </button>
                        {previewItem.kind !== "folder" && (
                          <button
                            type="button"
                            className="fp-btn fp-btn-secondary fp-btn-sm"
                            onClick={() => setShareItem(previewItem)}
                          >
                            <Share2 size={13} aria-hidden="true" />
                            Chia sẻ
                          </button>
                        )}
                      </div>
                    </div>
                    <DialogTitle className="fp-drawer-title mt-1.5 text-[18px]">
                      {previewItem.name}
                    </DialogTitle>
                  </DialogHeader>

                  <DialogBody className="fp-preview-modal-body">
                    <div className="fp-preview-main">
                      <FilePreviewStage
                        item={previewItem}
                        onPreviewUpdated={handlePreviewUpdated}
                        onDownload={(file) => void handleOpenExternal(file)}
                        onOpenOnlyOffice={(file, cfg) =>
                          void handleOpenOnlyOffice(file, cfg)
                        }
                      />
                    </div>

                    <aside className="fp-preview-aside">
                      <div className="fp-spec-box is-teal">
                        <small>Kích thước</small>
                        <strong className="fp-num">{previewItem.size}</strong>
                      </div>
                      <div className="fp-spec-box is-blue">
                        <small>Cập nhật</small>
                        <strong className="fp-num">
                          {previewItem.modified}
                        </strong>
                      </div>
                      <div className="fp-spec-box is-amber">
                        <small>Dự án</small>
                        <strong>
                          {previewItem.projectId &&
                          projectNameById.get(previewItem.projectId)
                            ? `${projectNameById.get(previewItem.projectId)?.projectCode} · ${projectNameById.get(previewItem.projectId)?.name}`
                            : previewItem.projectId
                              ? `Dự án #${previewItem.projectId}`
                              : "-"}
                        </strong>
                      </div>
                      <div className="fp-spec-box is-emerald">
                        <small>Người tải lên</small>
                        <div className="mt-1.5">
                          <UserBadge
                            name={resolveOwnerDisplay(previewItem).name}
                            role={
                              lookupEmployeeMeta(
                                resolveOwnerDisplay(previewItem).name,
                              )?.role ??
                              (currentUser?.name ===
                              resolveOwnerDisplay(previewItem).name
                                ? currentUser.role
                                : undefined)
                            }
                            department={
                              lookupEmployeeMeta(
                                resolveOwnerDisplay(previewItem).name,
                              )?.department
                            }
                            size="xs"
                            nameClassName="text-[13px] font-semibold text-[#111820]"
                          />
                        </div>
                      </div>
                    </aside>
                  </DialogBody>

                  <DialogFooter className="fp-drawer-foot sm:justify-between">
                    <button
                      type="button"
                      className="fp-btn fp-btn-primary fp-btn-sm"
                      onClick={() => void handleOpenExternal(previewItem)}
                    >
                      <Download size={14} />
                      Mở / Tải xuống
                    </button>
                    <div className="fp-row-actions">
                      <button
                        type="button"
                        className="fp-btn fp-btn-secondary fp-btn-sm"
                        disabled={Boolean(previewItem.isReadOnly)}
                        title={
                          previewItem.isReadOnly
                            ? READ_ONLY_FILE_TOOLTIP
                            : "Đổi tên"
                        }
                        onClick={() => {
                          if (previewItem.isReadOnly) return;
                          setRenameItem(previewItem);
                          setRenameValue(previewItem.name);
                        }}
                      >
                        <Pencil size={14} />
                        Đổi tên
                      </button>
                      <button
                        type="button"
                        className="fp-btn fp-btn-danger fp-btn-sm"
                        disabled={Boolean(previewItem.isReadOnly)}
                        title={
                          previewItem.isReadOnly
                            ? READ_ONLY_FILE_TOOLTIP
                            : "Xóa"
                        }
                        onClick={() => {
                          if (previewItem.isReadOnly) return;
                          setDeleteItem(previewItem);
                        }}
                      >
                        <Trash2 size={14} />
                        Xóa
                      </button>
                    </div>
                  </DialogFooter>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

      {/* Modal 1: Create Folder */}
      <Dialog
        open={isCreateFolderOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreateFolderOpen(false);
            setNewFolderName("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {currentFolder
                ? `Tạo thư mục con trong "${getFolderName(currentFolder)}"`
                : "Tạo thư mục mới"}
            </DialogTitle>
            <DialogDescription>
              {currentFolder
                ? `Vị trí: ${rootCrumbLabel} / ${currentFolder.replace(/\//g, " / ")}`
                : "Thư mục dùng để phân loại tài liệu trong kho lưu trữ."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={submitCreateFolder}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-3">
              <div className="grid gap-1.5">
                <label
                  htmlFor="folder-name-input"
                  className="text-[13px] font-medium text-[#111820]"
                >
                  Tên thư mục <span className="text-[#c4242a]">*</span>
                </label>
                <div className="relative flex items-center">
                  <Folder
                    size={15}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 opacity-60"
                  />
                  <Input
                    id="folder-name-input"
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder={
                      currentFolder
                        ? "VD: Bản vẽ tầng 1, Hồ sơ nghiệm thu..."
                        : "VD: Bản vẽ kết cấu, Nhật ký công trình..."
                    }
                    className="h-[38px] rounded-[8px] border-[#cad5db] bg-white pl-9 pr-3 text-[14px] text-[#111820] focus-visible:border-[#00766b]"
                  />
                </div>
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="fp-btn fp-btn-secondary fp-btn-sm"
                onClick={() => {
                  setIsCreateFolderOpen(false);
                  setNewFolderName("");
                }}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!newFolderName.trim() || creatingFolder}
                className="fp-btn fp-btn-action fp-btn-sm"
              >
                {creatingFolder ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Đang tạo...
                  </>
                ) : (
                  <>
                    <FolderPlus size={14} />
                    {currentFolder ? "Tạo thư mục con" : "Tạo thư mục"}
                  </>
                )}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 2: Rename */}
      <Dialog
        open={Boolean(renameItem)}
        onOpenChange={(open) => {
          if (!open) {
            setRenameItem(null);
            setRenameValue("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {renameItem?.kind === "folder"
                ? "Đổi tên thư mục"
                : "Đổi tên tệp tài liệu"}
            </DialogTitle>
            <DialogDescription>
              Nhập tên mới cho{" "}
              {renameItem?.kind === "folder" ? "thư mục" : "tệp"}{" "}
              {renameItem?.name ? `"${renameItem.name}"` : ""}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitRename} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid gap-1.5">
              <label
                htmlFor="rename-input"
                className="text-[13px] font-medium text-[#111820]"
              >
                Tên mới <span className="text-[#c4242a]">*</span>
              </label>
              <Input
                id="rename-input"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="h-[38px] rounded-[8px] border-[#cad5db] bg-white px-3 text-[14px] text-[#111820] focus-visible:border-[#00766b]"
              />
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="fp-btn fp-btn-secondary fp-btn-sm"
                onClick={() => {
                  setRenameItem(null);
                  setRenameValue("");
                }}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  !renameValue.trim() ||
                  renameValue.trim() === renameItem?.name ||
                  renaming
                }
                className="fp-btn fp-btn-action fp-btn-sm"
              >
                {renaming ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 3: Delete Confirmation */}
      <Dialog
        open={Boolean(deleteItem)}
        onOpenChange={(open) => {
          if (!open) setDeleteItem(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>
              {deleteItem?.kind === "folder" ? "Xóa thư mục" : "Xóa tệp tài liệu"}
            </DialogTitle>
            <DialogDescription>
              Thao tác này sẽ xóa mục đã chọn khỏi hệ thống.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="grid gap-3">
            <p className="text-[13.5px] leading-[1.5]">
              Bạn có chắc chắn muốn xóa{" "}
              {deleteItem?.kind === "folder" ? "thư mục" : "tệp"}{" "}
              <strong>&ldquo;{deleteItem?.name}&rdquo;</strong> không?
            </p>
            {deleteItem?.kind === "folder" && (
              <p className="rounded-[8px] border border-[#f5c2be] bg-[#ffedea] px-3 py-2 text-[12.5px] leading-[1.45] text-[#831c1e]">
                Lưu ý: Tất cả thư mục con và tệp tin bên trong thư mục này cũng
                sẽ bị xóa vĩnh viễn.
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <button
              type="button"
              className="fp-btn fp-btn-secondary fp-btn-sm"
              onClick={() => setDeleteItem(null)}
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={deleting}
              className="fp-btn fp-btn-danger fp-btn-sm"
              onClick={() => void submitDelete()}
            >
              {deleting ? "Đang xóa..." : "Xác nhận xóa"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal 4: Public Share Link */}
      <FileShareDialog
        item={shareItem}
        open={Boolean(shareItem)}
        onOpenChange={(open) => {
          if (!open) setShareItem(null);
        }}
      />

      {/* Modal 5: ONLYOFFICE Full-Screen Editor */}
      <OnlyOfficeEditorModal
        open={Boolean(officeEditorTarget)}
        fileId={officeEditorTarget?.item.id}
        fileName={
          officeEditorTarget?.item.originalName ||
          officeEditorTarget?.item.name ||
          ""
        }
        mimeType={officeEditorTarget?.item.mimeType}
        initialConfig={officeEditorTarget?.initialConfig}
        isReadOnly={Boolean(officeEditorTarget?.item.isReadOnly)}
        onClose={() => setOfficeEditorTarget(null)}
        onSavedOrClosed={() =>
          handleOfficeSavedOrClosed(officeEditorTarget?.item.id)
        }
        onSwitchToFallback={() => {
          if (officeEditorTarget?.item) {
            setPreviewItem(officeEditorTarget.item);
          }
        }}
        onDownload={() => {
          if (officeEditorTarget?.item) {
            void handleOpenExternal(officeEditorTarget.item);
          }
        }}
      />
    </div>
  );
};

export default FilesPage;
