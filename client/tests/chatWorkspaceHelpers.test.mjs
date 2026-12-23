import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_PROVIDER_CATALOG,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  classifyChatError,
  formatFileSize,
  formatRelativeTime,
  getSourceHostname,
  isSafeHttpUrl,
  isSupportedAttachmentType,
  maskApiKeyHint,
  normalizeProviderModels,
  normalizeProviderSelection,
  parseSseChunk,
  resolveRecommendedModel,
  sanitizeChatSources,
  upsertApproval,
  upsertToolEvent,
  validateAttachmentFile,
} from "../src/features/chat/chatWorkspaceHelpers.ts";

test("parseSseChunk parses complete SSE frames and preserves incomplete remainder", () => {
  const chunk1 = [
    "event: meta",
    'data: {"threadId":"t1","title":"Dự án A","provider":"google","model":"gemini-2.5-flash"}',
    "",
    "event: text_delta",
    'data: {"delta":"Xin chào "}',
    "",
    "event: text_delta",
    'data: {"del',
  ].join("\n");

  const first = parseSseChunk(chunk1);
  assert.equal(first.events.length, 2);
  assert.equal(first.events[0].event, "meta");
  assert.equal(first.events[0].data.threadId, "t1");
  assert.equal(first.events[1].event, "text_delta");
  assert.equal(first.events[1].data.delta, "Xin chào ");
  assert.ok(first.remainder.includes('data: {"del'));

  const chunk2 = `${first.remainder}ta":"LDN!"}\n\nevent: done\ndata: {"threadId":"t1","messageId":"m9"}\n\n`;
  const second = parseSseChunk(chunk2);
  assert.equal(second.events.length, 2);
  assert.equal(second.events[0].event, "text_delta");
  assert.equal(second.events[0].data.delta, "LDN!");
  assert.equal(second.events[1].event, "done");
  assert.equal(second.events[1].data.messageId, "m9");
  assert.equal(second.remainder, "");
});

test("parseSseChunk handles CRLF frames, tool_status, action_approval, and ignores bad JSON", () => {
  const payload =
    'event: tool_status\r\ndata: {"toolCallId":"c1","toolName":"list_projects","status":"running"}\r\n\r\n' +
    'event: action_approval\r\ndata: {"id":"a1","toolName":"create_folder","args":{"name":"QA"},"summary":"Create QA folder","status":"PENDING","expiresAt":"2026-12-23T10:00:00.000Z"}\r\n\r\n' +
    "event: text_delta\r\ndata: {invalid json}\r\n\r\n" +
    'event: unknown_evt\r\ndata: {"ignored":true}\r\n\r\n';

  const parsed = parseSseChunk(payload);
  assert.equal(parsed.events.length, 2);
  assert.equal(parsed.events[0].event, "tool_status");
  assert.equal(parsed.events[0].data.toolName, "list_projects");
  assert.equal(parsed.events[1].event, "action_approval");
  assert.equal(parsed.events[1].data.id, "a1");
});

test("validateAttachmentFile enforces type, size (5 MB), and max count (4)", () => {
  assert.equal(isSupportedAttachmentType("image/png", "photo.png"), true);
  assert.equal(isSupportedAttachmentType("application/pdf", "spec.pdf"), true);
  assert.equal(isSupportedAttachmentType("", "notes.md"), true);
  assert.equal(isSupportedAttachmentType("", "data.csv"), true);
  assert.equal(isSupportedAttachmentType("application/json", "cfg.json"), true);
  assert.equal(
    isSupportedAttachmentType("application/zip", "archive.zip"),
    false,
  );

  assert.deepEqual(
    validateAttachmentFile(
      { name: "plan.pdf", type: "application/pdf", size: 1024 * 500 },
      0,
    ),
    { ok: true },
  );

  assert.deepEqual(
    validateAttachmentFile(
      {
        name: "huge.pdf",
        type: "application/pdf",
        size: MAX_ATTACHMENT_BYTES + 1,
      },
      0,
    ),
    { ok: false, reason: "too_large" },
  );

  assert.deepEqual(
    validateAttachmentFile(
      { name: "fifth.png", type: "image/png", size: 1200 },
      MAX_ATTACHMENTS,
    ),
    { ok: false, reason: "too_many" },
  );

  assert.deepEqual(
    validateAttachmentFile(
      { name: "malware.exe", type: "application/x-msdownload", size: 100 },
      0,
    ),
    { ok: false, reason: "unsupported_type" },
  );
});

test("normalizeProviderSelection defaults to December 2026 models and prefers configured keys", () => {
  assert.deepEqual(normalizeProviderSelection(DEFAULT_PROVIDER_CATALOG), {
    provider: "google",
    model: "gemini-3.5-flash-lite",
  });

  const providers = DEFAULT_PROVIDER_CATALOG.map((p) =>
    p.id === "anthropic" ? { ...p, hasKey: true, keyHint: "sk-a...1234" } : p,
  );

  assert.deepEqual(normalizeProviderSelection(providers), {
    provider: "anthropic",
    model: "claude-sonnet-5-6",
  });

  assert.deepEqual(
    normalizeProviderSelection(DEFAULT_PROVIDER_CATALOG, null, null, {
      openrouter: "sk-or-v1-test",
    }),
    {
      provider: "openrouter",
      model: "google/gemini-3.5-flash-lite",
    },
  );

  assert.deepEqual(
    normalizeProviderSelection(providers, "openai", null),
    {
      provider: "openai",
      model: "gpt-6.1-terra",
    },
  );

  assert.deepEqual(
    normalizeProviderSelection(providers, "openai", "custom-gpt-model"),
    {
      provider: "openai",
      model: "custom-gpt-model",
    },
  );
});

test("normalizeProviderModels and resolveRecommendedModel handle live lists and deprecated models", () => {
  const liveModels = normalizeProviderModels([
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
    "gemini-3.6-flash",
    { id: "gemini-3.5-flash-lite", label: "Duplicate" },
    { id: "  ", label: "Blank" },
  ]);

  assert.deepEqual(liveModels, [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
    { id: "gemini-3.6-flash", label: "gemini-3.6-flash" },
  ]);

  assert.deepEqual(resolveRecommendedModel(liveModels, "gemini-2.5-flash"), {
    isListed: false,
    recommendedModel: "gemini-3.5-flash-lite",
  });

  assert.deepEqual(resolveRecommendedModel(liveModels, "gemini-3.6-flash"), {
    isListed: true,
    recommendedModel: "gemini-3.5-flash-lite",
  });
});

test("classifyChatError distinguishes key, quota, and model errors", () => {
  assert.deepEqual(
    classifyChatError("API key not valid. Please pass a valid API key.", "401"),
    { isKeyRelated: true, isModelRelated: false, isQuotaRelated: false },
  );
  assert.deepEqual(
    classifyChatError("You exceeded your current quota, check billing.", "429"),
    { isKeyRelated: false, isModelRelated: false, isQuotaRelated: true },
  );
  assert.deepEqual(
    classifyChatError(
      "models/gemini-2.5-flash is not found for API version v1beta",
      "404",
    ),
    { isKeyRelated: false, isModelRelated: true, isQuotaRelated: false },
  );
});

test("upsertToolEvent and upsertApproval update entries immutably", () => {
  const initialTools = [
    { toolCallId: "t1", toolName: "list_tasks", status: "running" },
  ];
  const updatedTools = upsertToolEvent(initialTools, {
    toolCallId: "t1",
    toolName: "list_tasks",
    status: "done",
    summary: "Found 8 tasks",
  });
  assert.equal(initialTools[0].status, "running");
  assert.equal(updatedTools.length, 1);
  assert.equal(updatedTools[0].status, "done");
  assert.equal(updatedTools[0].summary, "Found 8 tasks");

  const approvals = upsertApproval([], {
    id: "ap1",
    toolName: "create_task",
    args: { title: "Inspect rebar" },
    summary: "Create task",
    status: "PENDING",
    expiresAt: "2026-12-23T12:00:00.000Z",
  });
  const approved = upsertApproval(approvals, {
    ...approvals[0],
    status: "APPROVED",
    result: { id: 99 },
  });
  assert.equal(approvals[0].status, "PENDING");
  assert.equal(approved[0].status, "APPROVED");
});

test("parseSseChunk parses event: sources frames cleanly", () => {
  const frame =
    'event: sources\ndata: {"sources":[{"title":"Google Cloud Docs","url":"https://cloud.google.com/docs"},{"title":"Bad XSS","url":"javascript:alert(1)"}]}\n\n';

  const parsed = parseSseChunk(frame);
  assert.equal(parsed.events.length, 1);
  assert.equal(parsed.events[0].event, "sources");
  assert.equal(parsed.events[0].data.sources.length, 2);

  const safe = sanitizeChatSources(parsed.events[0].data.sources);
  assert.deepEqual(safe, [
    { title: "Google Cloud Docs", url: "https://cloud.google.com/docs" },
  ]);
});

test("isSafeHttpUrl and sanitizeChatSources allow only http/https URLs and deduplicate", () => {
  assert.equal(isSafeHttpUrl("https://example.com/news"), true);
  assert.equal(isSafeHttpUrl("http://localhost:3000/docs"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeHttpUrl("vbscript:msgbox(1)"), false);
  assert.equal(isSafeHttpUrl("file:///etc/passwd"), false);
  assert.equal(isSafeHttpUrl("not a url"), false);
  assert.equal(isSafeHttpUrl(""), false);

  assert.equal(getSourceHostname("https://www.reuters.com/world/news"), "reuters.com");

  const sanitized = sanitizeChatSources([
    { title: "Reuters Article", url: "https://www.reuters.com/world/news" },
    { title: "Duplicate", url: "https://www.reuters.com/world/news" },
    { title: "", url: "https://docs.python.org/3/" },
    { title: "XSS", url: "javascript:void(0)" },
    { title: "Data URI", url: "data:text/plain,hello" },
    null,
  ]);

  assert.deepEqual(sanitized, [
    { title: "Reuters Article", url: "https://www.reuters.com/world/news" },
    { title: "docs.python.org", url: "https://docs.python.org/3/" },
  ]);
});

test("formatting helpers mask keys, sizes, and relative timestamps", () => {
  assert.equal(maskApiKeyHint("AIzaSyABC1239f3a"), "AIza...9f3a");
  assert.equal(maskApiKeyHint("short"), "••••••••");
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(2048), "2.0 KB");
  assert.equal(formatFileSize(2.5 * 1024 * 1024), "2.5 MB");

  const now = new Date("2026-12-23T10:00:00.000Z");
  assert.equal(
    formatRelativeTime("2026-12-23T09:59:40.000Z", "vi", now),
    "Vừa xong",
  );
  assert.equal(
    formatRelativeTime("2026-12-23T09:45:00.000Z", "en", now),
    "15m ago",
  );
});
