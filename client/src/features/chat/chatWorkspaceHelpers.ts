import type {
  ActionApprovalItem,
  ChatLanguage,
  McpBuiltInInfo,
  ProviderCatalogItem,
  ProviderId,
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
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    ],
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI ChatGPT",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4o-mini", label: "GPT-4o Mini" },
      { id: "o3-mini", label: "o3-mini" },
    ],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    hasKey: false,
    keyHint: null,
    updatedAt: null,
    models: [
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (OR)" },
      { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4 (OR)" },
      { id: "openai/gpt-4o", label: "GPT-4o (OR)" },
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

const VALID_SSE_EVENTS = new Set([
  "meta",
  "text_delta",
  "tool_status",
  "action_approval",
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
