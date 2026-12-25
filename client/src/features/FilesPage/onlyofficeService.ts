import {
  normalizeDocumentServerUrl,
  normalizeOnlyOfficeLang,
  type OnlyOfficeLang,
} from "./onlyofficeHelpers.ts";

export {
  DEFAULT_FALLBACK_MAX_ROWS,
  formatCellValue,
  getDocumentServerHostLabel,
  getExcelColumnLabel,
  getFallbackPreviewKind,
  getOfficeDocumentType,
  getOfficeExtension,
  isMixedContentDocumentServer,
  isOfficeDocument,
  normalizeDocumentServerUrl,
  normalizeOnlyOfficeLang,
  normalizeSheetRows,
  parseCsvText,
  type FallbackOfficePreviewKind,
  type OfficeDocumentType,
  type OnlyOfficeLang,
  type ParsedSheetResult,
  type ParsedWorkbookSheet,
} from "./onlyofficeHelpers.ts";

export interface OnlyOfficeConfigResponse {
  configured: boolean;
  documentServerUrl?: string;
  config?: Record<string, unknown>;
  token?: string;
  canEdit?: boolean;
}

const DEFAULT_BACKEND_URL = "http://localhost:3000";

const getConfiguredBackendUrl = (): string => {
  const envUrl = (
    import.meta as { env?: Record<string, string | undefined> }
  ).env?.VITE_BACKEND_URL;
  return (envUrl?.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, "");
};

const normalizeConfigPayload = (
  raw: unknown,
  options?: { forceViewOnly?: boolean },
): OnlyOfficeConfigResponse => {
  const unwrapped =
    raw &&
    typeof raw === "object" &&
    "data" in raw &&
    raw.data &&
    typeof raw.data === "object" &&
    "configured" in raw.data
      ? raw.data
      : raw;

  if (!unwrapped || typeof unwrapped !== "object") {
    return { configured: false };
  }

  const record = unwrapped as Record<string, unknown>;
  if (record.configured !== true) {
    return { configured: false };
  }

  const documentServerUrl = normalizeDocumentServerUrl(
    typeof record.documentServerUrl === "string"
      ? record.documentServerUrl
      : "",
  );
  const config =
    record.config &&
    typeof record.config === "object" &&
    !Array.isArray(record.config)
      ? (record.config as Record<string, unknown>)
      : undefined;

  if (!documentServerUrl || !config) {
    return { configured: false };
  }

  const token = typeof record.token === "string" ? record.token : undefined;
  const canEdit = options?.forceViewOnly ? false : Boolean(record.canEdit);

  return {
    configured: true,
    documentServerUrl,
    config,
    token,
    canEdit,
  };
};

/**
 * Authenticated ONLYOFFICE editor config:
 * GET /api/onlyoffice/config/:fileId?lang=vi|en
 */
export const fetchOnlyOfficeConfig = async (
  fileId: number,
  lang: OnlyOfficeLang = "vi",
  signal?: AbortSignal,
): Promise<OnlyOfficeConfigResponse> => {
  if (!Number.isInteger(fileId) || fileId <= 0) {
    return { configured: false };
  }

  const normalizedLang = normalizeOnlyOfficeLang(lang);
  const { AxiosClient } = await import("../../shared/axios.client");
  const { data } = await AxiosClient.get<OnlyOfficeConfigResponse>(
    `/api/onlyoffice/config/${fileId}`,
    {
      params: { lang: normalizedLang },
      signal,
    },
  );

  return normalizeConfigPayload(data);
};

/**
 * Public share view-only ONLYOFFICE config (plain fetch, NO Authorization header):
 * GET /api/public/files/:token/office-config?lang=vi|en
 */
export const fetchPublicOnlyOfficeConfig = async (
  token: string,
  lang: OnlyOfficeLang = "vi",
  signal?: AbortSignal,
  baseUrl?: string,
): Promise<OnlyOfficeConfigResponse> => {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { configured: false };
  }

  const normalizedLang = normalizeOnlyOfficeLang(lang);
  const root = (baseUrl?.trim() || getConfiguredBackendUrl()).replace(
    /\/+$/,
    "",
  );
  const url = `${root}/api/public/files/${encodeURIComponent(cleanToken)}/office-config?lang=${encodeURIComponent(normalizedLang)}`;

  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });

  if (!res.ok) {
    return { configured: false };
  }

  try {
    const body = (await res.json()) as unknown;
    return normalizeConfigPayload(body, { forceViewOnly: true });
  } catch {
    return { configured: false };
  }
};
