import type {
  ActionApprovalItem,
  ChatLanguage,
  ChatSourceItem,
  McpBuiltInInfo,
  ProviderCatalogItem,
  ProviderId,
  ProviderModel,
  ToolEvent,
  WorkspaceSseEvent,
} from "./chatWorkspaceTypes.ts";

export const MAX_ATTACHMENTS = 4;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ProviderMetaInfo {
  id: ProviderId;
  shortLabel: string;
  consoleUrl: string;
  consoleLabel: string;
  keyPlaceholder: string;
}

export const PROVIDER_META: Record<ProviderId, ProviderMetaInfo> = {
  google: {
    id: "google",
    shortLabel: "Gemini",
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleLabel: "Google AI Studio",
    keyPlaceholder: "AIzaSy...",
  },
  anthropic: {
    id: "anthropic",
    shortLabel: "Claude",
    consoleUrl: "https://console.anthropic.com/settings/keys",
    consoleLabel: "Anthropic Console",
    keyPlaceholder: "sk-ant-api03-...",
  },
  openai: {
    id: "openai",
    shortLabel: "ChatGPT",
    consoleUrl: "https://platform.openai.com/api-keys",
    consoleLabel: "OpenAI Platform",
    keyPlaceholder: "sk-proj-...",
  },
  openrouter: {
    id: "openrouter",
    shortLabel: "OpenRouter",
    consoleUrl: "https://openrouter.ai/keys",
    consoleLabel: "OpenRouter",
    keyPlaceholder: "sk-or-v1-...",
  },
};

export const DEFAULT_MCP_BUILT_IN: McpBuiltInInfo = {
  id: "myoffice",
  label: "myoffice MCP",
  toolCount: 15,
};

export const DEFAULT_PROVIDER_CATALOG: ProviderCatalogItem[] = [
  {
    id: "google",
    label: "Google Gemini",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
      { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
      { id: "gemini-3-flash-preview", label: "Gemini 3 Flash Preview" },
      { id: "gemini-3.1-pro", label: "Gemini 3.1 Pro" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6" },
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
      { id: "claude-opus-5-6", label: "Claude Opus 5.6" },
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI ChatGPT",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol" },
      { id: "gpt-6-luna", label: "GPT-6 Luna" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini" },
      { id: "gpt-4o", label: "GPT-4o" },
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "google/gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (OR)" },
      { id: "anthropic/claude-sonnet-5-6", label: "Claude Sonnet 5.6 (OR)" },
      { id: "openai/gpt-6.1-terra", label: "GPT-6.1 Terra (OR)" },
    ],
  },
];

const SUPPORTED_TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".markdown",
  ".csv",
  ".json",
  ".xml",
  ".yaml",
  ".yml",
  ".log",
  ".tsv",
]);

const SUPPORTED_EXACT_MIMES = new Set([
  "application/pdf",
  "application/json",
  "application/xml",
  "text/xml",
  "text/csv",
  "text/markdown",
  "text/plain",
  "application/x-yaml",
  "text/yaml",
]);

export function isSupportedAttachmentType(
  mimeType: string | null | undefined,
  fileName: string | null | undefined,
): boolean {
  const mime = (mimeType || "").trim().toLowerCase();
  if (mime.startsWith("image/") || mime.startsWith("text/")) {
    return true;
  }
  if (SUPPORTED_EXACT_MIMES.has(mime)) {
    return true;
  }

  const name = (fileName || "").trim().toLowerCase();
  const dotIndex = name.lastIndexOf(".");
  if (dotIndex >= 0) {
    const ext = name.slice(dotIndex);
    if (SUPPORTED_TEXT_EXTENSIONS.has(ext) || ext === ".pdf") {
      return true;
    }
  }

  return false;
}

export type AttachmentValidationError =
  | "too_many"
  | "too_large"
  | "unsupported_type";

export function validateAttachmentFile(
  file: { name: string; type?: string; size: number },
  existingCount: number,
): { ok: true } | { ok: false; reason: AttachmentValidationError } {
  if (existingCount >= MAX_ATTACHMENTS) {
    return { ok: false, reason: "too_many" };
  }
  if (!isSupportedAttachmentType(file.type, file.name)) {
    return { ok: false, reason: "unsupported_type" };
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  return { ok: true };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function maskApiKeyHint(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

export function getProviderLabel(
  providers: ProviderCatalogItem[],
  providerId: ProviderId,
): string {
  return (
    providers.find((item) => item.id === providerId)?.label ??
    PROVIDER_META[providerId]?.shortLabel ??
    providerId
  );
}

export function getModelLabel(
  providers: ProviderCatalogItem[],
  providerId: ProviderId,
  modelId: string,
): string {
  const provider = providers.find((item) => item.id === providerId);
  const found = provider?.models.find((m) => m.id === modelId);
  return found?.label ?? modelId;
}

export function normalizeProviderSelection(
  providers: ProviderCatalogItem[],
  preferredProvider?: ProviderId | null,
  preferredModel?: string | null,
  ephemeralKeys?: Partial<Record<ProviderId, string>>,
): { provider: ProviderId; model: string } {
  const catalog = providers.length > 0 ? providers : DEFAULT_PROVIDER_CATALOG;

  const findProvider = (id?: ProviderId | null) =>
    id ? catalog.find((p) => p.id === id) : undefined;

  const requested = findProvider(preferredProvider);
  if (requested) {
    const trimmedModel = (preferredModel || "").trim();
    return {
      provider: requested.id,
      model: trimmedModel || requested.models[0]?.id || "",
    };
  }

  const configured = catalog.find(
    (p) => p.hasKey || Boolean(ephemeralKeys?.[p.id]?.trim()),
  );
  const chosen = configured ?? catalog[0];
  return {
    provider: chosen.id,
    model: chosen.models[0]?.id || "",
  };
}

export function normalizeProviderModels(
  rawModels: Array<ProviderModel | string> | null | undefined,
): ProviderModel[] {
  if (!Array.isArray(rawModels)) return [];
  const seen = new Set<string>();
  const normalized: ProviderModel[] = [];

  for (const item of rawModels) {
    const id =
      typeof item === "string"
        ? item.trim()
        : typeof item?.id === "string"
          ? item.id.trim()
          : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const label =
      typeof item === "object" &&
      item !== null &&
      typeof item.label === "string" &&
      item.label.trim()
        ? item.label.trim()
        : id;
    normalized.push({ id, label });
  }

  return normalized;
}

export function resolveRecommendedModel(
  models: ProviderModel[],
  currentModel: string | null | undefined,
): { isListed: boolean; recommendedModel: string | null } {
  const trimmed = (currentModel || "").trim();
  const firstModel = models[0]?.id ?? null;
  if (!trimmed) {
    return { isListed: false, recommendedModel: firstModel };
  }
  const isListed = models.some((item) => item.id === trimmed);
  return {
    isListed,
    recommendedModel: firstModel,
  };
}

export function classifyChatError(
  message: string,
  code?: string,
): {
  isKeyRelated: boolean;
  isModelRelated: boolean;
  isQuotaRelated: boolean;
} {
  const haystack = `${code || ""} ${message || ""}`;
  const isKeyRelated =
    /api.?key|unauthoriz|invalid.?key|authentication|permission.?denied|credential|missing.?key|forbidden|401|403/i.test(
      haystack,
    );
  const isQuotaRelated =
    /quota|rate.?limit|resource.?exhausted|too.?many.?requests|billing|credit|429/i.test(
      haystack,
    );
  const isModelRelated =
    /model.?(not.?found|unavailable|deprecated|unsupported|invalid|does.?not.?exist)|not.?found.?for.?api.?version|unsupported.?model|unknown.?model|404/i.test(
      haystack,
    );

  return { isKeyRelated, isModelRelated, isQuotaRelated };
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getSourceHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export function sanitizeChatSources(rawSources: unknown): ChatSourceItem[] {
  if (!Array.isArray(rawSources)) return [];
  const seen = new Set<string>();
  const result: ChatSourceItem[] = [];

  for (const item of rawSources) {
    if (!item || typeof item !== "object") continue;
    const rawUrl = (item as { url?: unknown }).url;
    if (typeof rawUrl !== "string") continue;
    const url = rawUrl.trim();
    if (!isSafeHttpUrl(url) || seen.has(url)) continue;

    seen.add(url);
    const rawTitle = (item as { title?: unknown }).title;
    const title =
      typeof rawTitle === "string" && rawTitle.trim()
        ? rawTitle.trim()
        : getSourceHostname(url);
    result.push({ title, url });
  }

  return result;
}

const VALID_SSE_EVENTS = new Set([
  "meta",
  "text_delta",
  "tool_status",
  "action_approval",
  "sources",
  "done",
  "error",
]);

/**
 * Incrementally parses SSE frames separated by a blank line (`\n\n` or `\r\n\r\n`).
 * Returns parsed typed workspace events plus any incomplete trailing buffer.
 */
export function parseSseChunk(buffer: string): {
  events: WorkspaceSseEvent[];
  remainder: string;
} {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const events: WorkspaceSseEvent[] = [];

  let cursor = 0;
  while (true) {
    const boundary = normalized.indexOf("\n\n", cursor);
    if (boundary === -1) {
      break;
    }

    const rawFrame = normalized.slice(cursor, boundary);
    cursor = boundary + 2;

    if (!rawFrame.trim()) continue;

    let eventName = "";
    const dataLines: string[] = [];

    for (const line of rawFrame.split("\n")) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const value = line.slice(5);
        dataLines.push(value.startsWith(" ") ? value.slice(1) : value);
      }
    }

    if (!eventName || !VALID_SSE_EVENTS.has(eventName) || dataLines.length === 0) {
      continue;
    }

    const rawJson = dataLines.join("\n").trim();
    if (!rawJson) continue;

    try {
      const parsed = JSON.parse(rawJson);
      events.push({
        event: eventName,
        data: parsed,
      } as WorkspaceSseEvent);
    } catch {
      // Ignore malformed JSON frames without tearing down the stream
    }
  }

  return {
    events,
    remainder: normalized.slice(cursor),
  };
}

export function upsertToolEvent(
  existing: ToolEvent[] | undefined,
  incoming: ToolEvent,
): ToolEvent[] {
  const list = existing ? [...existing] : [];
  const index = list.findIndex((item) => item.toolCallId === incoming.toolCallId);
  if (index >= 0) {
    list[index] = {
      ...list[index],
      ...incoming,
      args: incoming.args !== undefined ? incoming.args : list[index].args,
      summary:
        incoming.summary !== undefined ? incoming.summary : list[index].summary,
    };
  } else {
    list.push(incoming);
  }
  return list;
}

export function upsertApproval(
  existing: ActionApprovalItem[],
  incoming: ActionApprovalItem,
): ActionApprovalItem[] {
  const list = [...existing];
  const index = list.findIndex((item) => item.id === incoming.id);
  if (index >= 0) {
    list[index] = { ...list[index], ...incoming };
  } else {
    list.push(incoming);
  }
  return list;
}

export function formatRelativeTime(
  isoString: string | null | undefined,
  language: ChatLanguage,
  now: Date = new Date(),
): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (language === "en") {
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    }).format(date);
  }

  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays === 1) return "Hôm qua";
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

export const MAX_CHAT_PROJECT_FILES = 4;

export const CHAT_PROJECT_FILE_ACCEPT =
  ".dwg,.dxf,.pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,image/*";

const QUOTATION_TOOL_PATTERN =
  /quotation|boq|addendum|variation[_-]?order|estimate/i;

function parseMaybeJsonObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function readPositiveIntFromRecord(
  record: Record<string, unknown> | null,
  keys: string[],
): number | null {
  if (!record) return null;
  for (const key of keys) {
    const num = Number(record[key]);
    if (Number.isInteger(num) && num > 0) return num;
  }
  const nestedData = parseMaybeJsonObject(record.data ?? record.quotation);
  if (nestedData) {
    for (const key of keys) {
      const num = Number(nestedData[key]);
      if (Number.isInteger(num) && num > 0) return num;
    }
  }
  return null;
}

function readStringFromRecord(
  record: Record<string, unknown> | null,
  keys: string[],
): string | undefined {
  if (!record) return undefined;
  for (const key of keys) {
    const val = record[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  const nestedData = parseMaybeJsonObject(record.data ?? record.quotation);
  if (nestedData) {
    for (const key of keys) {
      const val = nestedData[key];
      if (typeof val === "string" && val.trim()) return val.trim();
    }
  }
  return undefined;
}

export interface QuotationLinkTarget {
  projectId: number;
  quotationCode?: string;
  url: string;
}

/**
 * Extracts a clickable `/projects/:projectId?tab=quotations` target when a quotation-related
 * MCP tool event or ActionApprovalCard succeeds.
 */
export function extractQuotationLinkFromToolOrApproval(input: {
  toolName?: string | null;
  args?: unknown;
  result?: unknown;
  summary?: string | null;
  fallbackProjectId?: number | null;
}): QuotationLinkTarget | null {
  const toolName = (input.toolName ?? "").trim();
  const summary = (input.summary ?? "").trim();
  const isQuotationTool =
    QUOTATION_TOOL_PATTERN.test(toolName) ||
    QUOTATION_TOOL_PATTERN.test(summary);
  if (!isQuotationTool) return null;

  const resultObj = parseMaybeJsonObject(input.result);
  const argsObj = parseMaybeJsonObject(input.args);

  const projectId =
    readPositiveIntFromRecord(resultObj, ["projectId", "project_id"]) ??
    readPositiveIntFromRecord(argsObj, ["projectId", "project_id"]) ??
    (input.fallbackProjectId &&
    Number.isInteger(input.fallbackProjectId) &&
    input.fallbackProjectId > 0
      ? input.fallbackProjectId
      : null);

  if (!projectId) return null;

  const quotationCode =
    readStringFromRecord(resultObj, ["code", "quotationCode", "quotation_code"]) ??
    readStringFromRecord(argsObj, ["code", "quotationCode"]);

  return {
    projectId,
    ...(quotationCode ? { quotationCode } : {}),
    url: `/projects/${projectId}?tab=quotations`,
  };
}

