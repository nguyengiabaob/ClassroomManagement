import { isAxiosError } from "axios";

export interface ShareLinkItem {
  id: number;
  fileId: number;
  tokenPrefix: string;
  allowDownload: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
  createdAt: string;
}

export interface CreateShareLinkPayload {
  expiresInHours?: number | null;
  allowDownload?: boolean;
}

export interface CreateShareLinkResponse {
  link: ShareLinkItem;
  rawToken: string;
  sharePath: string;
  publicUrl?: string;
}

export interface ShareLinkListResponse {
  items: ShareLinkItem[];
}

export interface RevokeShareLinkResponse {
  id: number;
  revokedAt: string;
}

export interface PublicFileMeta {
  fileName: string;
  mimeType?: string | null;
  size?: number | null;
  allowDownload: boolean;
  expiresAt: string | null;
  viewCount: number;
  createdAt: string;
  isExternalUrl?: boolean;
}

export class PublicFileError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "PublicFileError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const DEFAULT_BACKEND_URL = "http://localhost:3000";

const getConfiguredBackendUrl = (): string => {
  const envUrl = (
    import.meta as { env?: Record<string, string | undefined> }
  ).env?.VITE_BACKEND_URL;
  return (envUrl?.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, "");
};

const getExtension = (fileName?: string | null): string => {
  if (!fileName) return "";
  const clean = fileName.split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  return dotIdx !== -1 ? clean.slice(dotIdx + 1).toLowerCase() : "";
};

const normalizeMime = (mimeType?: string | null): string =>
  (mimeType ?? "").split(";")[0].trim().toLowerCase();

const SAFE_PUBLIC_IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
]);

const SAFE_PUBLIC_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const BLOCKED_ACTIVE_EXTENSIONS = new Set([
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "xml",
  "js",
  "mjs",
  "cjs",
]);

const isBlockedActiveMime = (mime: string): boolean =>
  mime.includes("svg") ||
  mime.includes("html") ||
  mime.includes("xml") ||
  mime.includes("javascript") ||
  mime.includes("ecmascript") ||
  mime.startsWith("text/");

const isGenericFallbackMime = (mime: string): boolean =>
  !mime || mime === "application/octet-stream";

/**
 * Explicitly blocks SVG, HTML, XML, JS, and text/* active content.
 * Falls back to extension only when MIME is empty or application/octet-stream.
 */
export const isPreviewablePublicImage = (
  mimeType?: string | null,
  fileName?: string | null,
): boolean => {
  const mime = normalizeMime(mimeType);
  const ext = getExtension(fileName);

  if (BLOCKED_ACTIVE_EXTENSIONS.has(ext) || isBlockedActiveMime(mime)) {
    return false;
  }

  if (SAFE_PUBLIC_IMAGE_MIME_TYPES.has(mime)) {
    return true;
  }

  if (isGenericFallbackMime(mime)) {
    return SAFE_PUBLIC_IMAGE_EXTENSIONS.has(ext);
  }

  return false;
};

/**
 * Allows PDF only when MIME is application/pdf, or empty/octet-stream with .pdf extension.
 * Rejects active markup MIMEs even when disguised with a .pdf filename.
 */
export const isPreviewablePublicPdf = (
  mimeType?: string | null,
  fileName?: string | null,
): boolean => {
  const mime = normalizeMime(mimeType);
  const ext = getExtension(fileName);

  if (BLOCKED_ACTIVE_EXTENSIONS.has(ext) || isBlockedActiveMime(mime)) {
    return false;
  }

  if (mime === "application/pdf") return true;

  if (isGenericFallbackMime(mime)) {
    return ext === "pdf";
  }

  return false;
};

export const parseRetryAfterSeconds = (
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | undefined => {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs >= 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return undefined;
  return Math.max(0, Math.ceil((dateMs - nowMs) / 1000));
};

export const buildShareUrl = (rawToken: string, origin?: string): string => {
  const cleanToken = rawToken.trim();
  const resolvedOrigin = (
    origin ??
    (typeof window !== "undefined" ? window.location.origin : "")
  ).replace(/\/+$/, "");
  return `${resolvedOrigin}/share/${encodeURIComponent(cleanToken)}`;
};

export const getPublicFileContentUrl = (
  token: string,
  options?: { download?: boolean },
  baseUrl?: string,
): string => {
  const root = (baseUrl?.trim() || getConfiguredBackendUrl()).replace(
    /\/+$/,
    "",
  );
  const path = `${root}/api/public/files/${encodeURIComponent(token.trim())}/content`;
  return options?.download ? `${path}?download=1` : path;
};

export const getShareApiErrorStatus = (error: unknown): number | undefined => {
  if (isAxiosError(error)) return error.response?.status;
  return undefined;
};

export const getShareApiErrorMessage = (
  error: unknown,
  fallback: string,
): string => {
  if (isAxiosError<{ message?: string | string[] }>(error)) {
    if (error.response?.status === 429) {
      return "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.";
    }
    const apiMessage = error.response?.data?.message;
    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
      return apiMessage.join(". ");
    }
    if (typeof apiMessage === "string" && apiMessage.trim()) {
      return apiMessage;
    }
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
};

export const createFileShareLink = async (
  fileId: number,
  payload: CreateShareLinkPayload,
): Promise<CreateShareLinkResponse> => {
  const { AxiosClient } = await import("../../shared/axios.client");
  const { data } = await AxiosClient.post<CreateShareLinkResponse>(
    `/api/file/${fileId}/share-links`,
    payload,
  );
  return data;
};

export const listFileShareLinks = async (
  fileId: number,
): Promise<ShareLinkListResponse> => {
  const { AxiosClient } = await import("../../shared/axios.client");
  const { data } = await AxiosClient.get<ShareLinkListResponse>(
    `/api/file/${fileId}/share-links`,
  );
  return data;
};

export const revokeFileShareLink = async (
  linkId: number,
): Promise<RevokeShareLinkResponse> => {
  const { AxiosClient } = await import("../../shared/axios.client");
  const { data } = await AxiosClient.delete<RevokeShareLinkResponse>(
    `/api/file/share-links/${linkId}`,
  );
  return data;
};

/**
 * Plain fetch with NO Authorization header and NO 401 redirect to /login.
 */
export const getPublicFileMeta = async (
  token: string,
  signal?: AbortSignal,
  baseUrl?: string,
): Promise<PublicFileMeta> => {
  const root = (baseUrl?.trim() || getConfiguredBackendUrl()).replace(
    /\/+$/,
    "",
  );
  const res = await fetch(
    `${root}/api/public/files/${encodeURIComponent(token.trim())}`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    },
  );

  if (!res.ok) {
    let message = "Không thể tải thông tin tệp được chia sẻ.";
    try {
      const body = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(body.message) && body.message.length > 0) {
        message = body.message.join(". ");
      } else if (typeof body.message === "string" && body.message.trim()) {
        message = body.message;
      }
    } catch {
      // Keep default message when error body is not JSON
    }
    const retryAfterSeconds =
      res.status === 429
        ? parseRetryAfterSeconds(res.headers?.get("Retry-After"))
        : undefined;
    throw new PublicFileError(res.status, message, retryAfterSeconds);
  }

  return (await res.json()) as PublicFileMeta;
};
