export type ProviderId = "google" | "anthropic" | "openai" | "openrouter";

export type ExecutionMode = "approve" | "auto";

export type ChatLanguage = "vi" | "en";

export interface ProviderModel {
  id: string;
  label: string;
}

export type ModelSource = "live" | "fallback";

export interface ProviderModelsResponse {
  provider: ProviderId;
  source: ModelSource;
  models: ProviderModel[];
  warning?: string;
}

export interface ProviderCatalogItem {
  id: ProviderId;
  label: string;
  hasKey: boolean;
  keyHint: string | null;
  updatedAt: string | null;
  models: ProviderModel[];
}

export interface McpBuiltInInfo {
  id: "myoffice";
  label: string;
  toolCount: number;
}

export interface ProvidersResponse {
  providers: ProviderCatalogItem[];
  mcpBuiltIn: McpBuiltInInfo;
}

export interface SaveKeyPayload {
  provider: ProviderId;
  apiKey: string;
  label?: string;
}

export interface SaveKeyResponse {
  provider: ProviderId;
  hasKey: true;
  keyHint: string | null;
  updatedAt: string | null;
}

export interface DeleteKeyResponse {
  provider: ProviderId;
  deleted: true;
}

export interface ChatAttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatAttachmentInput {
  name: string;
  mimeType: string;
  dataBase64: string;
}

export interface PendingAttachment extends ChatAttachmentMeta {
  id: string;
  dataBase64: string;
  previewUrl?: string;
}

export type ToolEventStatus = "running" | "done" | "error";

export interface ToolEvent {
  toolCallId: string;
  toolName: string;
  status: ToolEventStatus;
  args?: unknown;
  summary?: string;
}

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";

export interface ActionApprovalItem {
  id: string;
  toolName: string;
  args: unknown;
  summary: string;
  status: ApprovalStatus;
  result?: unknown;
  expiresAt: string;
  createdAt?: string;
}

export interface ApproveActionResponse {
  id: string;
  toolName: string;
  status: "APPROVED";
  result?: unknown;
  summary?: string;
}

export interface RejectActionResponse {
  id: string;
  status: "REJECTED";
}

export interface ChatSourceItem {
  title: string;
  url: string;
}

export interface ChatProjectFileRef {
  id: number;
  name: string;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachmentMeta[];
  projectFiles?: ChatProjectFileRef[];
  toolEvents?: ToolEvent[];
  sources?: ChatSourceItem[];
  createdAt: string;
}

export interface ChatThreadSummary {
  id: string;
  title: string;
  provider: ProviderId;
  model: string;
  mcpEnabled: boolean;
  executionMode: ExecutionMode;
  updatedAt: string;
  createdAt: string;
}

export interface ChatThreadDetail extends ChatThreadSummary {
  messages: ChatMessageItem[];
  approvals: ActionApprovalItem[];
}

export interface ThreadsListResponse {
  items: ChatThreadSummary[];
}

export interface CreateThreadPayload {
  title?: string;
  provider: ProviderId;
  model: string;
  mcpEnabled?: boolean;
  executionMode?: ExecutionMode;
}

export interface UpdateThreadPayload {
  title?: string;
  provider?: ProviderId;
  model?: string;
  mcpEnabled?: boolean;
  executionMode?: ExecutionMode;
}

export interface StreamChatRequest {
  threadId?: string;
  message: string;
  provider: ProviderId;
  model: string;
  ephemeralApiKey?: string;
  mcpEnabled: boolean;
  executionMode: ExecutionMode;
  language: ChatLanguage;
  attachments?: ChatAttachmentInput[];
  projectId?: number;
  fileIds?: number[];
}

export interface SseMetaEvent {
  event: "meta";
  data: {
    threadId: string;
    title: string;
    provider: ProviderId;
    model: string;
  };
}

export interface SseTextDeltaEvent {
  event: "text_delta";
  data: {
    delta: string;
  };
}

export interface SseToolStatusEvent {
  event: "tool_status";
  data: ToolEvent;
}

export interface SseActionApprovalEvent {
  event: "action_approval";
  data: ActionApprovalItem;
}

export interface SseSourcesEvent {
  event: "sources";
  data: {
    sources: ChatSourceItem[];
  };
}

export interface SseDoneEvent {
  event: "done";
  data: {
    threadId: string;
    messageId: string;
  };
}

export interface SseErrorEvent {
  event: "error";
  data: {
    message: string;
    code?: string;
  };
}

export type WorkspaceSseEvent =
  | SseMetaEvent
  | SseTextDeltaEvent
  | SseToolStatusEvent
  | SseActionApprovalEvent
  | SseSourcesEvent
  | SseDoneEvent
  | SseErrorEvent;
