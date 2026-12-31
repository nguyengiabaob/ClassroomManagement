import { isAxiosError } from "axios";
import { toast } from "sonner";
import { AxiosClient } from "../../shared/axios.client";
import {
  getCadFormat,
  hasRasterCadThumbnail,
  normalizeConversionStatus,
  parsePreviewMetaJson,
  resolve3dPreviewSource,
  type CadFormat,
  type CadPreviewCandidate,
  type CadPreviewSource,
  type FileConversionStatus,
  type FilePreviewMeta,
} from "./cadPreviewHelpers";

export {
  getCadFormat,
  hasRasterCadThumbnail,
  resolve3dPreviewSource,
  type CadFormat,
  type CadPreviewCandidate,
  type CadPreviewSource,
  type FileConversionStatus,
  type FilePreviewMeta,
};

// ==================== MODELS & DTOs (from IFileService & NestJS FileService) ====================

/**
 * Kiểu đối tượng File trả về từ máy chủ (Prisma File model)
 */
export interface FileData {
  id: number;
  key?: string;
  fileName: string;
  originalName?: string | null;
  mimeType?: string | null;
  size?: number | null;
  url?: string | null;
  description?: string | null;
  projectId: number;
  taskId?: number | null;
  uploadedBy: number;
  previewUrl?: string | null;
  previewMimeType?: string | null;
  previewMetaJson?: FilePreviewMeta | string | null;
  conversionStatus?: FileConversionStatus | null;
  conversionError?: string | null;
  isReadOnly?: boolean;
  isSuperseded?: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Cấu trúc phân trang danh sách tệp trả về từ API getFiles
 */
export interface FileListData {
  data: FileData[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/**
 * Query parameters cho API getFiles
 */
export interface FileListQuery {
  projectId?: number;
  taskId?: number;
  search?: string;
  mimeType?: string;
  uploadedBy?: number;
  page?: number;
  pageSize?: number;
}

/**
 * Alias cho FileListQuery
 */
export type GetFilesParams = FileListQuery;

/**
 * Dữ liệu payload tạo file (Dùng cho createFile)
 */
export interface CreateFileData {
  projectId: number;
  taskId?: number;
  folder?: string;
  fileName?: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
  url?: string;
  description?: string;
}

/**
 * Payload mở rộng cho client khi tải file lên (kèm đối tượng File từ input)
 */
export interface CreateFilePayload {
  file?: File;
  projectId?: number;
  taskId?: number;
  folder?: string;
  fileName?: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
  url?: string;
  description?: string;
}

/**
 * Dữ liệu cập nhật file (Dùng cho updateFile)
 */
export interface UpdateFileData {
  fileName?: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
  url?: string;
  description?: string;
  taskId?: number;
  folder?: string;
  projectId?: number;
}

/**
 * Dữ liệu trả về khi tạo / cập nhật thư mục
 */
export interface FolderData {
  path: string;
}

// ==================== UI VIEW MODELS ====================

export type fileKind =
  | "folder"
  | "pdf"
  | "drawing"
  | "image"
  | "doc"
  | "sheet"
  | "slide"
  | "archive"
  | "video"
  | "code"
  | "other";

export interface fileItem {
  id: number;
  name: string;
  kind: fileKind;
  owner: string;
  initials: string;
  ownerTone: "teal" | "amber" | "slate";
  modified: string;
  size: string;
  rawSize?: number;
  uploadedBy?: number;
  url?: string | null;
  description?: string | null;
  projectId?: number;
  taskId?: number | null;
  folder?: string;
  path?: string;
  mimeType?: string | null;
  originalName?: string | null;
  previewUrl?: string | null;
  previewMimeType?: string | null;
  previewMetaJson?: FilePreviewMeta | null;
  conversionStatus?: FileConversionStatus;
  conversionError?: string | null;
  isReadOnly?: boolean;
  isSuperseded?: boolean;
}

export type FileItem = fileItem;

// ==================== UTILITY HELPERS ====================

export const formatFileSize = (bytes?: number | null): string => {
  if (bytes === undefined || bytes === null || isNaN(bytes)) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "bmp",
  "svg",
  "avif",
  "ico",
  "heic",
  "heif",
  "tif",
  "tiff",
]);

const getFileExtension = (name?: string | null): string => {
  if (!name) return "";
  const clean = name.split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  return dotIdx !== -1 ? clean.slice(dotIdx + 1).toLowerCase() : "";
};

export const isImageFile = (
  item?: Pick<fileItem, "kind" | "name" | "originalName" | "mimeType" | "url"> | null,
): boolean => {
  if (!item || item.kind === "folder") return false;
  if (item.kind === "image") return true;
  if (item.mimeType?.toLowerCase().startsWith("image/")) return true;
  return (
    IMAGE_EXTENSIONS.has(getFileExtension(item.name)) ||
    IMAGE_EXTENSIONS.has(getFileExtension(item.originalName)) ||
    IMAGE_EXTENSIONS.has(getFileExtension(item.url))
  );
};

const DRAWING_EXTENSIONS = new Set([
  "dwg",
  "dxf",
  "cad",
  "rvt",
  "rfa",
  "ifc",
  "skp",
  "glb",
  "gltf",
]);
const SHEET_EXTENSIONS = new Set(["xlsx", "xls", "csv", "ods"]);
const DOC_EXTENSIONS = new Set(["docx", "doc", "odt", "rtf", "txt"]);
const SLIDE_EXTENSIONS = new Set(["pptx", "ppt", "odp"]);
const ARCHIVE_EXTENSIONS = new Set(["zip", "rar", "7z", "tar", "gz"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "avi", "mkv", "webm"]);
const CODE_EXTENSIONS = new Set(["json", "xml", "yaml", "yml", "md"]);

export const getFileKind = (name?: string | null, mimeType?: string | null): fileKind => {
  const ext = getFileExtension(name);
  const mime = mimeType?.toLowerCase() || "";
  if (mime.startsWith("image/") || IMAGE_EXTENSIONS.has(ext)) return "image";
  if (mime.includes("pdf") || ext === "pdf") return "pdf";
  if (
    DRAWING_EXTENSIONS.has(ext) ||
    Boolean(getCadFormat(name, mimeType)) ||
    mime.includes("cad") ||
    mime.includes("dwg")
  )
    return "drawing";
  if (
    SHEET_EXTENSIONS.has(ext) ||
    mime.includes("spreadsheet") ||
    mime.includes("excel") ||
    mime.includes("csv")
  )
    return "sheet";
  if (
    DOC_EXTENSIONS.has(ext) ||
    mime.includes("word") ||
    mime.includes("msword") ||
    mime.startsWith("text/plain")
  )
    return "doc";
  if (
    SLIDE_EXTENSIONS.has(ext) ||
    mime.includes("presentation") ||
    mime.includes("powerpoint")
  )
    return "slide";
  if (
    ARCHIVE_EXTENSIONS.has(ext) ||
    mime.includes("zip") ||
    mime.includes("rar") ||
    mime.includes("compressed")
  )
    return "archive";
  if (mime.startsWith("video/") || VIDEO_EXTENSIONS.has(ext)) return "video";
  if (
    CODE_EXTENSIONS.has(ext) ||
    mime.includes("json") ||
    mime.includes("xml")
  )
    return "code";
  return "other";
};

const DEFAULT_BACKEND_ORIGIN = "https://techserver.longdainam.com";

const getConfiguredBackendBaseUrl = (): string => {
  try {
    const configuredBase = AxiosClient.init().defaults.baseURL;
    if (configuredBase) return configuredBase;
  } catch {
    // Fall back when AxiosClient/browser env is unavailable
  }
  return DEFAULT_BACKEND_ORIGIN;
};

export const isExternalHttpUrl = (
  url?: string | null,
  backendBaseUrl?: string,
): boolean => {
  if (!url) return false;
  const clean = url.trim().replace(/\\/g, "/");
  if (!clean) return false;

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  const pathLower = parsed.pathname.toLowerCase();
  if (pathLower === "/uploads" || pathLower.startsWith("/uploads/")) {
    const knownOrigins = new Set<string>();
    const candidates = [
      backendBaseUrl ?? getConfiguredBackendBaseUrl(),
      DEFAULT_BACKEND_ORIGIN,
      typeof window !== "undefined" ? window.location.origin : "",
    ];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        knownOrigins.add(new URL(candidate).origin.toLowerCase());
      } catch {
        // Ignore relative or invalid baseURL values
      }
    }
    if (knownOrigins.has(parsed.origin.toLowerCase())) {
      return false;
    }
  }

  return true;
};

const sanitizeDownloadFileName = (name?: string | null): string => {
  if (!name) return "";
  const base = name.trim().split(/[/\\]/).pop() ?? "";
  let cleaned = "";
  for (const ch of base) {
    const code = ch.charCodeAt(0);
    cleaned += code < 32 || '<>:"|?*'.includes(ch) ? "_" : ch;
  }
  return cleaned.trim();
};

const parseContentDispositionFileName = (
  header?: string | null,
): string | undefined => {
  if (!header) return undefined;

  const utf8Match = header.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    const raw = utf8Match[1].trim().replace(/^["']|["']$/g, "");
    try {
      const decoded = sanitizeDownloadFileName(decodeURIComponent(raw));
      if (decoded) return decoded;
    } catch {
      const fallback = sanitizeDownloadFileName(raw);
      if (fallback) return fallback;
    }
  }

  const quotedMatch = header.match(/filename\s*=\s*"([^"]+)"/i);
  if (quotedMatch?.[1]) {
    const clean = sanitizeDownloadFileName(quotedMatch[1]);
    if (clean) return clean;
  }

  const plainMatch = header.match(/filename\s*=\s*([^;\r\n]+)/i);
  if (plainMatch?.[1]) {
    const clean = sanitizeDownloadFileName(plainMatch[1].replace(/^["']|["']$/g, ""));
    if (clean) return clean;
  }

  return undefined;
};

export type FileDownloadVariant = "original" | "preview";

export interface AuthenticatedFileBlob {
  blob: Blob;
  contentType: string;
  fileName?: string;
}

export const fetchAuthenticatedFileBlob = async (
  fileId: number,
  variantOrSignal?: FileDownloadVariant | AbortSignal,
  signalArg?: AbortSignal,
): Promise<AuthenticatedFileBlob> => {
  const variant: FileDownloadVariant =
    variantOrSignal === "preview" || variantOrSignal === "original"
      ? variantOrSignal
      : "original";
  const signal =
    variantOrSignal instanceof AbortSignal ? variantOrSignal : signalArg;

  const res = await AxiosClient.init().get<Blob>(`/api/file/download/${fileId}`, {
    params: variant === "preview" ? { variant: "preview" } : undefined,
    responseType: "blob",
    signal,
  });

  const headers = res.headers as Record<string, unknown> | undefined;
  const rawContentType =
    typeof headers?.["content-type"] === "string"
      ? headers["content-type"]
      : res.data.type || "application/octet-stream";
  const contentType =
    rawContentType.split(";")[0].trim() || "application/octet-stream";
  const rawDisposition =
    typeof headers?.["content-disposition"] === "string"
      ? headers["content-disposition"]
      : undefined;
  const fileName = parseContentDispositionFileName(rawDisposition);
  const blob =
    res.data.type || !contentType
      ? res.data
      : new Blob([res.data], { type: contentType });

  return { blob, contentType, fileName };
};

export const getFileDownloadUrl = (url?: string | null): string => {
  if (!url || !isExternalHttpUrl(url)) return "";
  const clean = url.trim().replace(/\\/g, "/");
  try {
    return decodeURI(clean) === clean ? encodeURI(clean) : clean;
  } catch {
    return clean;
  }
};

export const downloadFileAuthenticated = async (item: {
  id: number;
  name?: string;
  fileName?: string;
  originalName?: string | null;
  url?: string | null;
}): Promise<void> => {
  if (isExternalHttpUrl(item.url)) {
    const externalUrl = getFileDownloadUrl(item.url);
    if (externalUrl) {
      window.open(externalUrl, "_blank", "noopener,noreferrer");
    }
    return;
  }

  if (!Number.isInteger(item.id) || item.id <= 0) {
    toast.error("Tệp không có đường dẫn tải hợp lệ");
    return;
  }

  try {
    const { blob, fileName } = await fetchAuthenticatedFileBlob(item.id);
    const safeName =
      sanitizeDownloadFileName(
        fileName || item.originalName || item.fileName || item.name,
      ) || `file-${item.id}`;
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch (err: unknown) {
    const status = isAxiosError(err) ? err.response?.status : undefined;
    if (status === 403) {
      toast.error("Bạn không có quyền truy cập hoặc tải xuống tệp này");
    } else if (status === 404) {
      toast.error("Không tìm thấy tệp trên máy chủ");
    } else if (status === 401) {
      toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại");
    } else {
      toast.error("Không thể tải tệp xuống. Vui lòng thử lại");
    }
  }
};

export const normalizeFolderPath = (path?: string | null): string => {
  if (!path) return "";
  return path.replace(/\\/g, "/").split("/").filter(Boolean).join("/");
};

export const extractFolderFromUrl = (url?: string | null): string => {
  if (!url) return "";
  let pathPart = url.trim().replace(/\\/g, "/");
  if (pathPart.startsWith("http://") || pathPart.startsWith("https://")) {
    try {
      pathPart = new URL(pathPart).pathname;
    } catch {
      // Keep raw string if URL parsing fails
    }
  }
  try {
    pathPart = decodeURIComponent(pathPart);
  } catch {
    // Keep raw string if percent-encoding is malformed
  }

  const uploadsIdx = pathPart.toLowerCase().indexOf("/uploads/");
  if (uploadsIdx === -1) return "";

  const rel = pathPart
    .slice(uploadsIdx + "/uploads/".length)
    .replace(/^\/+|\/+$/g, "");
  const parts = rel.split("/").filter(Boolean);
  // Final segment is the stored file name; preceding segments are the folder path.
  if (parts.length <= 1) return "";
  return parts.slice(0, -1).join("/");
};

export const normalizeFileItem = (
  raw: FileData | fileItem | Record<string, unknown>,
): fileItem => {
  if (!raw) {
    return {
      id: 0,
      name: "Không tên",
      kind: "other",
      owner: "-",
      initials: "-",
      ownerTone: "slate",
      modified: "-",
      size: "-",
      rawSize: 0,
    };
  }

  const item = raw as Partial<FileData & fileItem>;
  const name =
    item.fileName || item.originalName || item.name || "Tài liệu";

  const owner =
    item.owner ||
    (item.uploadedBy ? `Thành viên #${item.uploadedBy}` : "-");

  const initials =
    item.initials ||
    (owner === "-"
      ? "-"
      : owner
          .split(" ")
          .filter(Boolean)
          .map((w: string) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase() || "TV");

  const rawDate = item.modified || item.updatedAt || item.createdAt;
  const modified = rawDate
    ? new Date(rawDate).toLocaleDateString("vi-VN", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "-";

  const rawSize = typeof item.size === "number" && item.size >= 0 ? item.size : 0;
  const size =
    typeof item.size === "number"
      ? formatFileSize(item.size)
      : typeof item.size === "string"
        ? item.size
        : "-";

  const isFolder =
    item.kind === "folder" ||
    (!item.mimeType && !item.size && !item.url && name.startsWith("Thư mục"));

  const kind: fileKind = isFolder
    ? "folder"
    : item.kind || getFileKind(item.originalName || name || item.url, item.mimeType);

  const rawUrl =
    item.url ||
    (item.key ? `/uploads/${item.key.replace(/^\/+/, "")}` : undefined);

  const folder =
    normalizeFolderPath(item.folder) ||
    (kind === "folder" ? "" : extractFolderFromUrl(rawUrl));

  return {
    id: item.id ?? 0,
    name,
    kind,
    owner,
    initials,
    ownerTone: item.ownerTone || (kind === "folder" ? "amber" : "teal"),
    modified,
    size: kind === "folder" ? "-" : size,
    rawSize: kind === "folder" ? 0 : rawSize,
    uploadedBy: item.uploadedBy,
    url: rawUrl,
    description: item.description,
    projectId: item.projectId,
    taskId: item.taskId,
    folder,
    mimeType: item.mimeType,
    originalName: item.originalName,
    previewUrl: item.previewUrl ?? null,
    previewMimeType: item.previewMimeType ?? null,
    previewMetaJson: parsePreviewMetaJson(item.previewMetaJson),
    conversionStatus: normalizeConversionStatus(item.conversionStatus),
    conversionError: item.conversionError ?? null,
    isReadOnly: Boolean(item.isReadOnly),
    isSuperseded: Boolean(item.isSuperseded),
  };
};

export const extractFileList = (
  resData?:
    | FileListData
    | FileData[]
    | fileItem[]
    | { data?: FileListData | FileData[] }
    | null,
): fileItem[] => {
  if (!resData) return [];
  if (Array.isArray(resData)) {
    return resData.map(normalizeFileItem);
  }
  if ("data" in resData && Array.isArray(resData.data)) {
    return resData.data.map(normalizeFileItem);
  }
  if (
    "data" in resData &&
    resData.data &&
    typeof resData.data === "object" &&
    "data" in resData.data &&
    Array.isArray(resData.data.data)
  ) {
    return resData.data.data.map(normalizeFileItem);
  }
  return [];
};

// ==================== STRONGLY TYPED APIS ====================

/**
 * GET /api/file/getFiles
 * Lấy danh sách files theo query: projectId, taskId, search, mimeType, uploadedBy, page, pageSize
 * @returns Promise<AxiosResponse<FileListData>>
 */
export const getFiles = async (params?: FileListQuery) => {
  return await AxiosClient.get<FileListData>("/api/file/getFiles", { params });
};

/**
 * GET /api/file/getFile/:id
 * Lấy chi tiết một file theo ID
 * @returns Promise<AxiosResponse<FileData>>
 */
export const getFile = async (id: number) => {
  return await AxiosClient.get<FileData>(`/api/file/getFile/${id}`);
};

/**
 * POST /api/file/createFile
 * Tải lên một file với multipart/form-data
 * @returns Promise<AxiosResponse<FileData>>
 */
export const createFile = async (payload: CreateFilePayload) => {
  const formData = new FormData();
  if (payload.file) {
    formData.append("file", payload.file);
  }
  if (payload.projectId !== undefined && payload.projectId !== null) {
    formData.append("projectId", String(payload.projectId));
  }
  if (payload.taskId !== undefined && payload.taskId !== null) {
    formData.append("taskId", String(payload.taskId));
  }
  if (payload.folder) {
    formData.append("folder", payload.folder);
  }
  if (payload.fileName) {
    formData.append("fileName", payload.fileName);
  }
  if (payload.originalName) {
    formData.append("originalName", payload.originalName);
  }
  if (payload.mimeType) {
    formData.append("mimeType", payload.mimeType);
  }
  if (payload.size !== undefined && payload.size !== null) {
    formData.append("size", String(payload.size));
  }
  if (payload.url) {
    formData.append("url", payload.url);
  }
  if (payload.description) {
    formData.append("description", payload.description);
  }

  return await AxiosClient.post<FileData>("/api/file/createFile", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
};

/**
 * POST /api/file/updateFile/:id
 * Cập nhật thông tin file
 * @returns Promise<AxiosResponse<FileData>>
 */
export const updateFile = async (id: number, data: UpdateFileData) => {
  return await AxiosClient.post<FileData>(`/api/file/updateFile/${id}`, data);
};

/**
 * POST /api/file/createFolder
 * Tạo thư mục mới
 * @returns Promise<AxiosResponse<FolderData>>
 */
export const createFolder = async (name: string) => {
  return await AxiosClient.post<FolderData>("/api/file/createFolder", { name });
};

/**
 * POST /api/file/updateFolder
 * Cập nhật / đổi tên thư mục
 * @returns Promise<AxiosResponse<FolderData>>
 */
export const updateFolder = async (oldName: string, newName: string) => {
  return await AxiosClient.post<FolderData>("/api/file/updateFolder", {
    oldName,
    newName,
  });
};

/**
 * POST /api/file/deleteFolder
 * Xóa thư mục
 * @returns Promise<AxiosResponse<void>>
 */
export const deleteFolder = async (name: string) => {
  return await AxiosClient.post<void>("/api/file/deleteFolder", { name });
};

/**
 * POST /api/file/:id/generate-preview
 * Kích hoạt hoặc tạo lại bản xem trước 3D / thumbnail cho tệp CAD/BIM
 * @returns Promise<FileItem>
 */
export const generateFilePreview = async (fileId: number): Promise<fileItem> => {
  const res = await AxiosClient.post<FileData | { data?: FileData }>(
    `/api/file/${fileId}/generate-preview`,
  );
  const payload =
    res.data &&
    typeof res.data === "object" &&
    "data" in res.data &&
    res.data.data
      ? res.data.data
      : res.data;
  return normalizeFileItem(payload as FileData);
};

/**
 * POST /api/file/deleteFile/:id
 * Xóa file theo ID
 * @returns Promise<AxiosResponse<void>>
 */
export const deleteFile = async (id: number) => {
  return await AxiosClient.post<void>(`/api/file/deleteFile/${id}`);
};

/**
 * Helper: upload nhiều file cùng lúc
 * @returns Promise<AxiosResponse<FileData>[]>
 */
export const uploadFiles = async (
  files: File[],
  options?: { projectId?: number; folder?: string; taskId?: number },
) => {
  const uploads = files.map((file) =>
    createFile({
      file,
      projectId: options?.projectId ?? 1,
      folder: options?.folder,
      fileName: file.name,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
    }),
  );
  return await Promise.all(uploads);
};
