import assert from "node:assert/strict";
import test from "node:test";

import {
  MCP_TOKEN_PLACEHOLDER,
  buildMcpClientSnippets,
  getMcpKeyStatus,
  resolveMcpEndpointUrl,
  sortMcpKeys,
} from "../src/features/MCP/mcpConfigHelpers.ts";

test("resolveMcpEndpointUrl prefers publicUrl and trims trailing slashes", () => {
  assert.equal(
    resolveMcpEndpointUrl(
      "https://api.longdainam.com/api/mcp/",
      "/api/mcp",
      "http://localhost:3000",
    ),
    "https://api.longdainam.com/api/mcp",
  );
});

test("resolveMcpEndpointUrl falls back to backendBaseUrl + endpointPath", () => {
  assert.equal(
    resolveMcpEndpointUrl("", "api/mcp/", "https://api.example.com/"),
    "https://api.example.com/api/mcp",
  );
  assert.equal(resolveMcpEndpointUrl(null, null, null), "/api/mcp");
});

test("getMcpKeyStatus distinguishes active, expired, and revoked keys", () => {
  const now = new Date("2026-12-22T10:00:00.000Z");

  assert.equal(getMcpKeyStatus({ revokedAt: null, expiresAt: null }, now), "active");
  assert.equal(
    getMcpKeyStatus(
      { revokedAt: null, expiresAt: "2027-01-01T00:00:00.000Z" },
      now,
    ),
    "active",
  );
  assert.equal(
    getMcpKeyStatus(
      { revokedAt: null, expiresAt: "2026-12-22T09:59:59.000Z" },
      now,
    ),
    "expired",
  );
  assert.equal(
    getMcpKeyStatus(
      {
        revokedAt: "2026-12-22T08:00:00.000Z",
        expiresAt: "2026-01-01T00:00:00.000Z",
      },
      now,
    ),
    "revoked",
  );
});

test("sortMcpKeys orders active before expired before revoked, newest first", () => {
  const now = new Date("2026-12-22T10:00:00.000Z");
  const sorted = sortMcpKeys(
    [
      {
        id: 1,
        name: "Revoked",
        keyPrefix: "cm_1",
        scopes: ["read"],
        revokedAt: "2026-12-20T00:00:00.000Z",
        createdAt: "2026-12-21T00:00:00.000Z",
      },
      {
        id: 2,
        name: "Older Active",
        keyPrefix: "cm_2",
        scopes: ["read"],
        createdAt: "2026-12-10T00:00:00.000Z",
      },
      {
        id: 3,
        name: "Expired",
        keyPrefix: "cm_3",
        scopes: ["read", "write"],
        expiresAt: "2026-12-01T00:00:00.000Z",
        createdAt: "2026-12-22T00:00:00.000Z",
      },
      {
        id: 4,
        name: "Newer Active",
        keyPrefix: "cm_4",
        scopes: ["read", "write"],
        createdAt: "2026-12-22T01:00:00.000Z",
      },
    ],
    now,
  );

  assert.deepEqual(
    sorted.map((item) => item.id),
    [4, 2, 3, 1],
  );
});

test("buildMcpClientSnippets fills valid JSON for Cursor, Claude Desktop, Gemini CLI, and Orca", () => {
  const url = "https://techserver.longdainam.com/api/mcp";
  const placeholderSnippets = buildMcpClientSnippets(url);

  for (const tab of ["cursor", "claude-gemini", "orca"]) {
    assert.ok(placeholderSnippets[tab].length > 0);
    for (const block of placeholderSnippets[tab]) {
      const parsed = JSON.parse(block.code);
      assert.ok(parsed.mcpServers["ldn-classroom"]);
      assert.ok(block.code.includes(url));
      assert.ok(block.code.includes(MCP_TOKEN_PLACEHOLDER));
    }
  }

  const liveSnippets = buildMcpClientSnippets(url, "cm_mcp_secret_token");
  assert.ok(liveSnippets.cursor[0].code.includes("Bearer cm_mcp_secret_token"));
  assert.ok(
    liveSnippets["claude-gemini"][1].code.includes(
      "Authorization: Bearer cm_mcp_secret_token",
    ),
  );
  assert.ok(liveSnippets.orca[0].code.includes("Bearer cm_mcp_secret_token"));
});
