import {
  normalizeProviderModels,
  parseSseChunk,
  sanitizeChatSources,
} from "./chatWorkspaceHelpers";
import type {
  ActionApprovalItem,
  ApproveActionResponse,
  ChatSourceItem,
  ChatThreadDetail,
  ChatThreadSummary,
  CreateThreadPayload,
  DeleteKeyResponse,
  ModelSource,
  ProviderId,
  ProviderModelsResponse,
  ProvidersResponse,
  RejectActionResponse,
  SaveKeyPayload,
  SaveKeyResponse,
  StreamChatRequest,
  ThreadsListResponse,
  ToolEvent,
  UpdateThreadPayload,
} from "./chatWorkspaceTypes";

const BASE_PATH = "/api/chat-workspace";

function getBackendBaseUrl(): string {
  const raw = (import.meta.env.VITE_BACKEND_URL as string | undefined) ?? "";
  return raw.trim().replace(/\/+$/, "");
}

function buildUrl(path: string): string {
  const base = getBackendBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

let activeRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) return null;

    try {
      const response = await fetch(buildUrl("/api/auth/refresh"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) return null;

      const data = (await response.json()) as {
        accessToken?: string;
        refreshToken?: string;
      };
      if (!data.accessToken) return null;

      localStorage.setItem("access_token", data.accessToken);
      if (data.refreshToken) {
        localStorage.setItem("refresh_token", data.refreshToken);
      }
      return data.accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function authorizedFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const execute = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(buildUrl(path), {
      ...init,
      headers,
    });
  };

  const initialToken = localStorage.getItem("access_token");
  let response = await execute(initialToken);

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await execute(refreshed);
    }
  }

  return response;
}

export class ChatWorkspaceApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ChatWorkspaceApiError";
    this.status = status;
    this.code = code;
  }
}

async function parseErrorResponse(response: Response): Promise<ChatWorkspaceApiError> {
  let message = `Request failed (${response.status})`;
  let code: string | undefined;

  try {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        code?: string;
      };
      if (typeof payload.message === "string" && payload.message.trim()) {
        message = payload.message.trim();
      } else if (typeof payload.error === "string" && payload.error.trim()) {
        message = payload.error.trim();
      }
      if (typeof payload.code === "string") {
        code = payload.code;
      }
    } else {
      const text = await response.text();
      if (text.trim()) {
        message = text.trim().slice(0, 300);
      }
    }
  } catch {
    // Keep fallback status message
  }

  return new ChatWorkspaceApiError(message, response.status, code);
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await authorizedFetch(path, {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function fetchProviders(): Promise<ProvidersResponse> {
  return requestJson<ProvidersResponse>(`${BASE_PATH}/providers`, {
    method: "GET",
  });
}

export async function fetchProviderModels(
  provider: ProviderId,
  ephemeralApiKey?: string,
): Promise<ProviderModelsResponse> {
  const headers: Record<string, string> = {};
  const trimmedKey = ephemeralApiKey?.trim();
  if (trimmedKey) {
    headers["x-ephemeral-api-key"] = trimmedKey;
  }

  const raw = await requestJson<{
    provider?: ProviderId;
    source?: ModelSource;
    models?: Array<{ id: string; label: string } | string>;
    warning?: string;
  }>(`${BASE_PATH}/providers/${encodeURIComponent(provider)}/models`, {
    method: "GET",
    headers,
  });

  return {
    provider: raw.provider ?? provider,
    source: raw.source === "live" ? "live" : "fallback",
    models: normalizeProviderModels(raw.models),
    warning: raw.warning,
  };
}

export async function saveProviderKey(
  payload: SaveKeyPayload,
): Promise<SaveKeyResponse> {
  return requestJson<SaveKeyResponse>(`${BASE_PATH}/keys`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteProviderKey(
  provider: ProviderId,
): Promise<DeleteKeyResponse> {
  return requestJson<DeleteKeyResponse>(
    `${BASE_PATH}/keys/${encodeURIComponent(provider)}`,
    { method: "DELETE" },
  );
}

export async function fetchThreads(search = ""): Promise<ThreadsListResponse> {
  const query = search.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : "";
  return requestJson<ThreadsListResponse>(`${BASE_PATH}/threads${query}`, {
    method: "GET",
  });
}

export async function createThread(
  payload: CreateThreadPayload,
): Promise<ChatThreadSummary> {
  return requestJson<ChatThreadSummary>(`${BASE_PATH}/threads`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchThreadDetail(id: string): Promise<ChatThreadDetail> {
  return requestJson<ChatThreadDetail>(
    `${BASE_PATH}/threads/${encodeURIComponent(id)}`,
    { method: "GET" },
  );
}

export async function updateThread(
  id: string,
  payload: UpdateThreadPayload,
): Promise<ChatThreadSummary> {
  return requestJson<ChatThreadSummary>(
    `${BASE_PATH}/threads/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteThread(id: string): Promise<void> {
  await requestJson<unknown>(
    `${BASE_PATH}/threads/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export async function approveAction(id: string): Promise<ApproveActionResponse> {
  return requestJson<ApproveActionResponse>(
    `${BASE_PATH}/approvals/${encodeURIComponent(id)}/approve`,
    { method: "POST" },
  );
}

export async function rejectAction(
  id: string,
  reason?: string,
): Promise<RejectActionResponse> {
  return requestJson<RejectActionResponse>(
    `${BASE_PATH}/approvals/${encodeURIComponent(id)}/reject`,
    {
      method: "POST",
      body: JSON.stringify(reason ? { reason } : {}),
    },
  );
}

export interface StreamWorkspaceCallbacks {
  onMeta?: (data: {
    threadId: string;
    title: string;
    provider: ProviderId;
    model: string;
  }) => void;
  onTextDelta?: (delta: string) => void;
  onToolStatus?: (event: ToolEvent) => void;
  onActionApproval?: (approval: ActionApprovalItem) => void;
  onSources?: (sources: ChatSourceItem[]) => void;
  onDone?: (data: { threadId: string; messageId: string }) => void;
  onError?: (error: { message: string; code?: string }) => void;
}

export async function streamWorkspaceChat(
  request: StreamChatRequest,
  callbacks: StreamWorkspaceCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const response = await authorizedFetch(`${BASE_PATH}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (!response.body) {
    throw new ChatWorkspaceApiError("Streaming response body is unavailable.", 500);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const dispatchEvent = (evt: ReturnType<typeof parseSseChunk>["events"][number]) => {
    switch (evt.event) {
      case "meta":
        callbacks.onMeta?.(evt.data);
        break;
      case "text_delta":
        callbacks.onTextDelta?.(evt.data.delta);
        break;
      case "tool_status":
        callbacks.onToolStatus?.(evt.data);
        break;
      case "action_approval":
        callbacks.onActionApproval?.(evt.data);
        break;
      case "sources": {
        const safeSources = sanitizeChatSources(evt.data?.sources);
        if (safeSources.length > 0) {
          callbacks.onSources?.(safeSources);
        }
        break;
      }
      case "done":
        callbacks.onDone?.(evt.data);
        break;
      case "error":
        callbacks.onError?.(evt.data);
        break;
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = parseSseChunk(buffer);
      buffer = remainder;
      for (const evt of events) {
        dispatchEvent(evt);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const { events } = parseSseChunk(`${buffer}\n\n`);
      for (const evt of events) {
        dispatchEvent(evt);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function extractChatErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ChatWorkspaceApiError) {
    return error.message || fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}
