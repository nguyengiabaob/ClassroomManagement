import axios from "axios";

import { AxiosClient } from "@/shared/axios.client";
import {
  resolveMcpEndpointUrl,
  type McpApiKeyItem,
  type McpScope,
} from "./mcpConfigHelpers";

export type { McpApiKeyItem, McpScope } from "./mcpConfigHelpers";
export {
  MCP_TOKEN_PLACEHOLDER,
  buildMcpClientSnippets,
  getMcpKeyStatus,
  resolveMcpEndpointUrl,
  sortMcpKeys,
  type McpClientTabId,
  type McpKeyStatus,
  type McpSnippetBlock,
} from "./mcpConfigHelpers";

export interface McpKeysResponse {
  endpointPath: string;
  transport: string;
  publicUrl: string;
  items: McpApiKeyItem[];
}

export interface CreateMcpKeyPayload {
  name: string;
  scopes: McpScope[];
  expiresInDays?: number | null;
}

export interface CreateMcpKeyResponse {
  key: McpApiKeyItem;
  rawToken: string;
}

export interface RevokeMcpKeyResponse {
  id: number;
  revokedAt: string;
}

export type McpAuditMode = "READ" | "WRITE";
export type McpAuditStatus = "SUCCESS" | "ERROR" | "DENIED";

export interface McpAuditLogItem {
  id: number;
  toolName: string;
  mode?: McpAuditMode | string;
  status: McpAuditStatus | string;
  durationMs?: number | null;
  errorMessage?: string | null;
  keyId?: number | null;
  keyName?: string | null;
  keyPrefix?: string | null;
  createdAt: string;
}

export interface McpAuditResponse {
  items: McpAuditLogItem[];
}

export function getDefaultMcpEndpointUrl(
  publicUrl?: string | null,
  endpointPath?: string | null,
): string {
  return resolveMcpEndpointUrl(
    publicUrl,
    endpointPath,
    import.meta.env.VITE_BACKEND_URL,
  );
}

export function extractMcpErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { message?: unknown; error?: unknown }
      | undefined;
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message.trim();
    }
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error.trim();
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

export async function getMcpKeys(
  signal?: AbortSignal,
): Promise<McpKeysResponse> {
  const res = await AxiosClient.get<Partial<McpKeysResponse>>("/api/mcp/keys", {
    signal,
  });
  const data = res.data ?? {};
  return {
    endpointPath:
      typeof data.endpointPath === "string" && data.endpointPath.trim()
        ? data.endpointPath.trim()
        : "/api/mcp",
    transport:
      typeof data.transport === "string" && data.transport.trim()
        ? data.transport.trim()
        : "Streamable HTTP",
    publicUrl: typeof data.publicUrl === "string" ? data.publicUrl.trim() : "",
    items: Array.isArray(data.items) ? data.items : [],
  };
}

export async function createMcpKey(
  payload: CreateMcpKeyPayload,
): Promise<CreateMcpKeyResponse> {
  const res = await AxiosClient.post<CreateMcpKeyResponse>(
    "/api/mcp/keys",
    payload,
  );
  return res.data;
}

export async function revokeMcpKey(id: number): Promise<RevokeMcpKeyResponse> {
  const res = await AxiosClient.delete<RevokeMcpKeyResponse>(
    `/api/mcp/keys/${id}`,
  );
  return res.data;
}

export async function getMcpAuditLogs(
  limit = 30,
  signal?: AbortSignal,
): Promise<McpAuditResponse> {
  const res = await AxiosClient.get<Partial<McpAuditResponse>>(
    "/api/mcp/audit",
    {
      params: { limit },
      signal,
    },
  );
  const data = res.data ?? {};
  return {
    items: Array.isArray(data.items) ? data.items : [],
  };
}
