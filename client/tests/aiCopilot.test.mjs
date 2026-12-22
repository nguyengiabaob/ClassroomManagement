import test from "node:test";
import assert from "node:assert/strict";

import { createSseParser } from "../src/features/AI/aiStreamClient.ts";
import {
  extractRouteContext,
  formatToolName,
} from "../src/features/AI/aiTypes.ts";

test("createSseParser handles chunked frames, CRLF, multi-line data, and malformed JSON", () => {
  const events = [];
  const parser = createSseParser((ev) => events.push(ev));

  // Split across chunks with CRLF and comments
  parser.push(": keepalive\r\n\r\nevent: meta\r\ndata: {\"conversationId\":42,");
  parser.push("\"provider\":\"google\",\"model\":\"gemini-2.5-flash\"}\r\n\r\n");

  // Two text deltas and a tool_status
  parser.push(
    'event: text_delta\ndata: {"delta":"Xin "}\n\nevent: text_delta\ndata: {"delta":"chao"}\n\n',
  );
  parser.push(
    'event: tool_status\ndata: {"toolCallId":"tc1","toolName":"list_projects","status":"running"}\n\n',
  );

  // Malformed JSON should be ignored safely without throwing
  parser.push("event: text_delta\ndata: {not-valid-json}\n\n");

  // Multi-line JSON action_proposal + final done event without trailing blank line (flushed on finish)
  parser.push(
    'event: action_proposal\ndata: {\ndata: "id": 7,\ndata: "toolName": "create_task",\ndata: "riskLevel": "WRITE",\ndata: "previewSummary": "Tao task kiem tra",\ndata: "args": {"title": "Check slab"},\ndata: "status": "PENDING",\ndata: "expiresAt": "2099-01-01T00:00:00.000Z"\ndata: }\n\nevent: done\ndata: {"conversationId":42,"messageId":99}',
  );
  parser.finish();

  assert.equal(events.length, 6);
  assert.deepEqual(events[0], {
    type: "meta",
    data: { conversationId: 42, provider: "google", model: "gemini-2.5-flash" },
  });
  assert.deepEqual(events[1], { type: "text_delta", data: { delta: "Xin " } });
  assert.deepEqual(events[2], { type: "text_delta", data: { delta: "chao" } });
  assert.deepEqual(events[3], {
    type: "tool_status",
    data: { toolCallId: "tc1", toolName: "list_projects", status: "running" },
  });
  assert.equal(events[4].type, "action_proposal");
  assert.equal(events[4].data.id, 7);
  assert.equal(events[4].data.toolName, "create_task");
  assert.deepEqual(events[5], {
    type: "done",
    data: { conversationId: 42, messageId: 99 },
  });
});

test("extractRouteContext extracts projectId, taskId, and workflowId cleanly", () => {
  assert.deepEqual(extractRouteContext("/projects/15"), {
    route: "/projects/15",
    projectId: 15,
    taskId: null,
    workflowId: null,
  });

  assert.deepEqual(extractRouteContext("/tasks/88"), {
    route: "/tasks/88",
    projectId: null,
    taskId: 88,
    workflowId: null,
  });

  assert.deepEqual(extractRouteContext("/workflows/wf-approval-01"), {
    route: "/workflows/wf-approval-01",
    projectId: null,
    taskId: null,
    workflowId: "wf-approval-01",
  });

  assert.deepEqual(extractRouteContext("/files"), {
    route: "/files",
    projectId: null,
    taskId: null,
    workflowId: null,
  });
});

test("formatToolName localizes known tools and humanizes unknown snake_case names", () => {
  assert.equal(formatToolName("create_task", false), "Tạo công việc mới");
  assert.equal(formatToolName("create_task", true), "Create task");
  assert.equal(
    formatToolName("assign_site_engineer", true),
    "Assign Site Engineer",
  );
});
