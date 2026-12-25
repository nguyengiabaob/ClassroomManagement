export type CadFormat = "glb" | "gltf" | "ifc" | "rvt" | "rfa" | "skp";

export type FileConversionStatus =
  | "NONE"
  | "PENDING"
  | "READY"
  | "PARTIAL"
  | "FAILED";

export interface FilePreviewMeta {
  format?: string;
  revitVersion?: string;
  build?: string;
  worksharing?: string;
  username?: string;
  centralFileName?: string;
  locale?: string;
  converter?: string;
  has3d?: boolean;
  note?: string;
}

export interface CadPreviewSource {
  kind: "gltf" | "ifc";
  variant: "original" | "preview";
}

export interface CadPreviewCandidate {
  name?: string | null;
  fileName?: string | null;
  originalName?: string | null;
  mimeType?: string | null;
  previewUrl?: string | null;
  previewMimeType?: string | null;
  conversionStatus?: FileConversionStatus | string | null;
}

const CAD_EXTENSION_SET = new Set<CadFormat>([
  "glb",
  "gltf",
  "ifc",
  "rvt",
  "rfa",
  "skp",
]);

const getCleanExtension = (name?: string | null): string => {
  if (!name) return "";
  const clean = name.trim().split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  return dotIdx !== -1 ? clean.slice(dotIdx + 1).toLowerCase() : "";
};

const isGlbPreviewAsset = (
  previewUrl?: string | null,
  previewMimeType?: string | null,
): boolean => {
  const mime = (previewMimeType ?? "").trim().toLowerCase();
  if (mime === "model/gltf-binary" || mime === "model/gltf+json") {
    return true;
  }
  const ext = getCleanExtension(previewUrl);
  return ext === "glb" || ext === "gltf";
};

export const parsePreviewMetaJson = (
  raw: unknown,
): FilePreviewMeta | null => {
  if (!raw) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as FilePreviewMeta;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as FilePreviewMeta;
  }
  return null;
};

export const normalizeConversionStatus = (
  raw: unknown,
): FileConversionStatus | undefined => {
  if (typeof raw !== "string") return undefined;
  const upper = raw.trim().toUpperCase();
  if (
    upper === "NONE" ||
    upper === "PENDING" ||
    upper === "READY" ||
    upper === "PARTIAL" ||
    upper === "FAILED"
  ) {
    return upper;
  }
  return undefined;
};

export const getCadFormat = (
  fileName?: string | null,
  mimeType?: string | null,
): CadFormat | null => {
  const ext = getCleanExtension(fileName);
  if (CAD_EXTENSION_SET.has(ext as CadFormat)) {
    return ext as CadFormat;
  }

  const mime = (mimeType ?? "").trim().toLowerCase();
  if (!mime) return null;
  if (mime === "model/gltf-binary") return "glb";
  if (mime === "model/gltf+json") return "gltf";
  if (
    mime === "application/x-step" ||
    mime === "model/ifc" ||
    mime.includes("ifc")
  ) {
    return "ifc";
  }
  if (mime.includes("sketchup")) return "skp";
  if (mime.includes("revit")) return "rvt";

  return null;
};

export const resolve3dPreviewSource = (
  item?: CadPreviewCandidate | null,
): CadPreviewSource | null => {
  if (!item) return null;

  const format = getCadFormat(
    item.originalName || item.fileName || item.name,
    item.mimeType,
  );
  if (!format) return null;

  if (format === "glb" || format === "gltf") {
    return { kind: "gltf", variant: "original" };
  }

  if (format === "ifc") {
    return { kind: "ifc", variant: "original" };
  }

  // Converted .skp / .rvt / .rfa -> binary .glb preview streamed via ?variant=preview
  if (isGlbPreviewAsset(item.previewUrl, item.previewMimeType)) {
    return { kind: "gltf", variant: "preview" };
  }

  return null;
};

export const hasRasterCadThumbnail = (
  item?: CadPreviewCandidate | null,
): boolean => {
  if (!item) return false;
  if (isGlbPreviewAsset(item.previewUrl, item.previewMimeType)) {
    return false;
  }
  const mime = (item.previewMimeType ?? "").trim().toLowerCase();
  return mime === "image/png";
};
