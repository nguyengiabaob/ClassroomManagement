export type McpScope = "read" | "write";

export interface McpApiKeyItem {
  id: number;
  name: string;
  keyPrefix: string;
  scopes: McpScope[];
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string | null;
}

export type McpKeyStatus = "active" | "expired" | "revoked";

export type McpClientTabId = "cursor" | "claude-gemini" | "orca";

export interface McpSnippetBlock {
  id: string;
  label: string;
  fileHint: string;
  code: string;
}

export const MCP_TOKEN_PLACEHOLDER = "<YOUR_MCP_API_KEY>";

export function resolveMcpEndpointUrl(
  publicUrl?: string | null,
  endpointPath?: string | null,
  backendBaseUrl?: string | null,
): string {
  const cleanPublic = publicUrl?.trim();
  if (cleanPublic) {
    return cleanPublic.replace(/\/+$/, "");
  }

  const rawPath = endpointPath?.trim() || "/api/mcp";
  const normalizedPath = `/${rawPath.replace(/^\/+/, "").replace(/\/+$/, "")}`;
  const cleanBase = backendBaseUrl?.trim().replace(/\/+$/, "") || "";

  return cleanBase ? `${cleanBase}${normalizedPath}` : normalizedPath;
}

export function getMcpKeyStatus(
  key: Pick<McpApiKeyItem, "revokedAt" | "expiresAt">,
  now: Date = new Date(),
): McpKeyStatus {
  if (key.revokedAt) {
    return "revoked";
  }
  if (key.expiresAt) {
    const expiryMs = Date.parse(key.expiresAt);
    if (!Number.isNaN(expiryMs) && expiryMs <= now.getTime()) {
      return "expired";
    }
  }
  return "active";
}

const STATUS_RANK: Record<McpKeyStatus, number> = {
  active: 0,
  expired: 1,
  revoked: 2,
};

export function sortMcpKeys(
  items: McpApiKeyItem[],
  now: Date = new Date(),
): McpApiKeyItem[] {
  return [...items].sort((a, b) => {
    const statusDiff =
      STATUS_RANK[getMcpKeyStatus(a, now)] -
      STATUS_RANK[getMcpKeyStatus(b, now)];
    if (statusDiff !== 0) return statusDiff;

    const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (aTime !== bTime) return bTime - aTime;

    return b.id - a.id;
  });
}

export function buildMcpClientSnippets(
  endpointUrl: string,
  rawToken?: string | null,
): Record<McpClientTabId, McpSnippetBlock[]> {
  const token = rawToken?.trim() ? rawToken.trim() : MCP_TOKEN_PLACEHOLDER;

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "ldn-classroom": {
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );

  const geminiCliConfig = JSON.stringify(
    {
      mcpServers: {
        "ldn-classroom": {
          httpUrl: endpointUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );

  const claudeDesktopConfig = JSON.stringify(
    {
      mcpServers: {
        "ldn-classroom": {
          command: "npx",
          args: [
            "-y",
            "mcp-remote",
            endpointUrl,
            "--header",
            `Authorization: Bearer ${token}`,
          ],
        },
      },
    },
    null,
    2,
  );

  const orcaConfig = JSON.stringify(
    {
      mcpServers: {
        "ldn-classroom": {
          type: "http",
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );

  return {
    cursor: [
      {
        id: "cursor-json",
        label: "Cursor",
        fileHint: ".cursor/mcp.json",
        code: cursorConfig,
      },
    ],
    "claude-gemini": [
      {
        id: "gemini-cli-json",
        label: "Gemini CLI",
        fileHint: "~/.gemini/settings.json",
        code: geminiCliConfig,
      },
      {
        id: "claude-desktop-json",
        label: "Claude Desktop",
        fileHint: "claude_desktop_config.json",
        code: claudeDesktopConfig,
      },
    ],
    orca: [
      {
        id: "orca-json",
        label: "Orca",
        fileHint: "Streamable HTTP MCP",
        code: orcaConfig,
      },
    ],
  };
}
