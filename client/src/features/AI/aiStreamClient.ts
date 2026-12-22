import type {
  AiActionConfirmResponse,
  AiActionProposal,
  AiActionRejectResponse,
  AiAffectedDomain,
  AiChatStreamRequest,
  AiConversationDetail,
  AiConversationListResponse,
  AiDomainUpdatedDetail,
  AiProvidersResponse,
  AiStreamDoneEvent,
  AiStreamErrorEvent,
  AiStreamEvent,
  AiStreamMetaEvent,
  AiStreamTextDeltaEvent,
  AiStreamToolStatusEvent,
} from "./aiTypes";

export const AI_DOMAIN_UPDATED_EVENT = "cm-ai-domain-updated";

const getBackendBaseUrl = (): string => {
  const configured =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    typeof import.meta.env.VITE_BACKEND_URL === "string"
      ? import.meta.env.VITE_BACKEND_URL.trim()
      : "";
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
};

let activeRefreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) {
      throw new Error("Missing refresh token");
    }

    const res = await fetch(`${getBackendBaseUrl()}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      throw new Error(`Token refresh failed (${res.status})`);
    }

    const data = (await res.json()) as {
      accessToken?: string;
      refreshToken?: string;
    };

    if (!data?.accessToken) {
      throw new Error("Invalid refresh token response");
    }

    localStorage.setItem("access_token", data.accessToken);
    if (typeof data.refreshToken === "string" && data.refreshToken.trim()) {
      localStorage.setItem("refresh_token", data.refreshToken);
    }

    return data.accessToken;
  })();

  try {
    return await activeRefreshPromise;
  } finally {
    activeRefreshPromise = null;
  }
}

async function authorizedFetch(
  path: string,
  init: RequestInit = {},
  allowRetry = true,
): Promise<Response> {
  const buildHeaders = (token: string | null): Headers => {
    const headers = new Headers(init.headers);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  };

  const url = `${getBackendBaseUrl()}${path}`;
  const initialToken = localStorage.getItem("access_token");
  const response = await fetch(url, {
    ...init,
    headers: buildHeaders(initialToken),
  });

  if (response.status === 401 && allowRetry) {
    try {
      const nextToken = await refreshAccessToken();
      return await fetch(url, {
        ...init,
        headers: buildHeaders(nextToken),
      });
    } catch {
      return response;
    }
  }

  return response;
}

async function extractErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const text = await response.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        return parsed.message.trim();
      }
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        return parsed.error.trim();
      }
    } catch {
      return text.trim().slice(0, 240) || fallback;
    }
  } catch {
    // Ignore body read error
  }
  return fallback;
}

function parseSseFrame(rawFrame: string): AiStreamEvent | null {
  const lines = rawFrame.split("\n");
  let eventName = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    const colonIdx = line.indexOf(":");
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    if (field === "event") {
      eventName = value.trim();
    } else if (field === "data") {
      dataLines.push(value);
    }
  }

  if (!eventName || dataLines.length === 0) return null;

  const rawData = dataLines.join("\n").trim();
  if (!rawData) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }

  switch (eventName) {
    case "meta":
      return { type: "meta", data: parsed as AiStreamMetaEvent };
    case "text_delta":
      return { type: "text_delta", data: parsed as AiStreamTextDeltaEvent };
    case "tool_status":
      return { type: "tool_status", data: parsed as AiStreamToolStatusEvent };
    case "action_proposal":
      return { type: "action_proposal", data: parsed as AiActionProposal };
    case "done":
      return { type: "done", data: parsed as AiStreamDoneEvent };
    case "error":
      return { type: "error", data: parsed as AiStreamErrorEvent };
    default:
      return null;
  }
}

export function createSseParser(onEvent: (event: AiStreamEvent) => void) {
  let buffer = "";

  const emitBufferedFrames = (flushAll: boolean) => {
    const normalized = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const frames = normalized.split("\n\n");

    if (flushAll) {
      buffer = "";
      for (const frame of frames) {
        if (!frame.trim()) continue;
        const parsed = parseSseFrame(frame);
        if (parsed) onEvent(parsed);
      }
      return;
    }

    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      if (!frame.trim()) continue;
      const parsed = parseSseFrame(frame);
      if (parsed) onEvent(parsed);
    }
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      emitBufferedFrames(false);
    },
    finish() {
      if (buffer.trim()) {
        emitBufferedFrames(true);
      } else {
        buffer = "";
      }
    },
  };
}

export async function streamAiChat(
  request: AiChatStreamRequest,
  options: {
    onEvent: (event: AiStreamEvent) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  const response = await authorizedFetch("/api/ai/chat/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(request),
    signal: options.signal,
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `AI stream request failed (${response.status})`,
    );
    throw new Error(msg);
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  const parser = createSseParser(options.onEvent);

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        parser.push(decoder.decode(value, { stream: true }));
      }
    }
    const tail = decoder.decode();
    if (tail) parser.push(tail);
    parser.finish();
  } finally {
    reader.releaseLock();
  }
}

export async function getProviders(
  signal?: AbortSignal,
): Promise<AiProvidersResponse> {
  const response = await authorizedFetch("/api/ai/providers", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `Failed to load AI providers (${response.status})`,
    );
    throw new Error(msg);
  }

  return (await response.json()) as AiProvidersResponse;
}

export async function confirmAction(
  id: number,
): Promise<AiActionConfirmResponse> {
  const response = await authorizedFetch(`/api/ai/actions/${id}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `Failed to confirm action #${id} (${response.status})`,
    );
    throw new Error(msg);
  }

  return (await response.json()) as AiActionConfirmResponse;
}

export async function rejectAction(
  id: number,
  reason?: string,
): Promise<AiActionRejectResponse> {
  const response = await authorizedFetch(`/api/ai/actions/${id}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: reason ? JSON.stringify({ reason }) : JSON.stringify({}),
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `Failed to reject action #${id} (${response.status})`,
    );
    throw new Error(msg);
  }

  return (await response.json()) as AiActionRejectResponse;
}

export async function listConversations(
  signal?: AbortSignal,
): Promise<AiConversationListResponse> {
  const response = await authorizedFetch("/api/ai/conversations", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `Failed to load conversations (${response.status})`,
    );
    throw new Error(msg);
  }

  return (await response.json()) as AiConversationListResponse;
}

export async function getConversation(
  id: number,
  signal?: AbortSignal,
): Promise<AiConversationDetail> {
  const response = await authorizedFetch(`/api/ai/conversations/${id}`, {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    const msg = await extractErrorMessage(
      response,
      `Failed to load conversation #${id} (${response.status})`,
    );
    throw new Error(msg);
  }

  return (await response.json()) as AiConversationDetail;
}

export function dispatchAiDomainUpdated(
  domains: AiAffectedDomain[],
  meta?: { toolName?: string; actionId?: number },
): void {
  if (!Array.isArray(domains) || domains.length === 0) return;
  window.dispatchEvent(
    new CustomEvent<AiDomainUpdatedDetail>(AI_DOMAIN_UPDATED_EVENT, {
      detail: {
        domains,
        toolName: meta?.toolName,
        actionId: meta?.actionId,
      },
    }),
  );
}

export function subscribeAiDomainUpdated(
  handler: (detail: AiDomainUpdatedDetail) => void,
): () => void {
  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<AiDomainUpdatedDetail>;
    if (customEvent.detail && Array.isArray(customEvent.detail.domains)) {
      handler(customEvent.detail);
    }
  };
  window.addEventListener(AI_DOMAIN_UPDATED_EVENT, listener);
  return () => {
    window.removeEventListener(AI_DOMAIN_UPDATED_EVENT, listener);
  };
}
