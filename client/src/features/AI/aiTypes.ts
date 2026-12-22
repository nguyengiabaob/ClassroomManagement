export type AiProviderId = "google" | "openai";

export type AiAffectedDomain = "projects" | "tasks" | "files" | "language";

export type AiRiskLevel = "WRITE" | "DESTRUCTIVE";

export type AiActionStatus = "PENDING" | "EXECUTED" | "REJECTED" | "EXPIRED";

export interface AiModelOption {
  id: string;
  label: string;
}

export interface AiProviderInfo {
  id: AiProviderId;
  label: string;
  configured: boolean;
  models: AiModelOption[];
}

export interface AiProvidersResponse {
  defaultProvider: AiProviderId | string;
  defaultModel: string;
  providers: AiProviderInfo[];
}

export interface AiPageContext {
  route?: string;
  projectId?: number | null;
  taskId?: number | null;
  workflowId?: string | null;
  language?: "vi" | "en";
  pageSummary?: Record<string, unknown>;
}

export interface AiChatStreamRequest {
  conversationId?: number;
  message: string;
  provider?: AiProviderId;
  model?: string;
  context?: AiPageContext;
}

export interface AiStreamMetaEvent {
  conversationId: number;
  provider: string;
  model: string;
}

export interface AiStreamTextDeltaEvent {
  delta: string;
}

export interface AiStreamToolStatusEvent {
  toolCallId: string;
  toolName: string;
  status: "running" | "done" | "error";
  summary?: string;
}

export interface AiActionProposal {
  id: number;
  toolName: string;
  riskLevel: AiRiskLevel;
  previewSummary: string;
  args: Record<string, unknown>;
  status: AiActionStatus;
  result?: unknown;
  summary?: string;
  affectedDomains?: AiAffectedDomain[];
  expiresAt: string;
}

export interface AiStreamDoneEvent {
  conversationId: number;
  messageId: number;
}

export interface AiStreamErrorEvent {
  message: string;
  code?: string;
}

export type AiStreamEvent =
  | { type: "meta"; data: AiStreamMetaEvent }
  | { type: "text_delta"; data: AiStreamTextDeltaEvent }
  | { type: "tool_status"; data: AiStreamToolStatusEvent }
  | { type: "action_proposal"; data: AiActionProposal }
  | { type: "done"; data: AiStreamDoneEvent }
  | { type: "error"; data: AiStreamErrorEvent };

export interface AiActionConfirmResponse {
  id: number;
  toolName: string;
  status: "EXECUTED";
  result: unknown;
  summary: string;
  affectedDomains: AiAffectedDomain[];
}

export interface AiActionRejectResponse {
  id: number;
  status: "REJECTED";
}

export interface AiConversationSummary {
  id: number;
  title: string;
  provider: string;
  model: string;
  updatedAt: string;
}

export interface AiConversationListResponse {
  items: AiConversationSummary[];
}

export interface AiConversationMessage {
  id: number;
  role: "user" | "assistant" | "system" | string;
  content: string;
  createdAt: string;
}

export interface AiConversationDetail {
  id: number;
  title: string;
  provider: string;
  model: string;
  messages: AiConversationMessage[];
  proposals: AiActionProposal[];
}

export interface AiLocalSettings {
  provider: AiProviderId;
  model: string;
}

export interface AiDomainUpdatedDetail {
  domains: AiAffectedDomain[];
  toolName?: string;
  actionId?: number;
}

export interface AiToolChip {
  toolCallId: string;
  toolName: string;
  status: "running" | "done" | "error";
  summary?: string;
}

export interface AiUiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
  tools?: AiToolChip[];
  proposals?: AiActionProposal[];
  isStreaming?: boolean;
  error?: string;
}

export const AI_SETTINGS_STORAGE_KEY = "cm_ai_settings_v1";
export const AI_SETTINGS_CHANGED_EVENT = "cm-ai-settings-changed";

export const FALLBACK_PROVIDERS: AiProviderInfo[] = [
  {
    id: "google",
    label: "Google Gemini",
    configured: false,
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI ChatGPT",
    configured: false,
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini" },
      { id: "gpt-4o", label: "GPT-4o" },
    ],
  },
];

export const DEFAULT_AI_SETTINGS: AiLocalSettings = {
  provider: "google",
  model: "gemini-2.5-flash",
};

export function isAiProviderId(value: unknown): value is AiProviderId {
  return value === "google" || value === "openai";
}

export function loadAiSettings(): AiLocalSettings {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AiLocalSettings> | null;
    const provider: AiProviderId = isAiProviderId(parsed?.provider)
      ? parsed.provider
      : DEFAULT_AI_SETTINGS.provider;
    const model =
      typeof parsed?.model === "string" && parsed.model.trim()
        ? parsed.model.trim()
        : DEFAULT_AI_SETTINGS.model;
    return { provider, model };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveAiSettings(next: AiLocalSettings): AiLocalSettings {
  const normalized: AiLocalSettings = {
    provider: isAiProviderId(next.provider)
      ? next.provider
      : DEFAULT_AI_SETTINGS.provider,
    model: next.model.trim() || DEFAULT_AI_SETTINGS.model,
  };
  try {
    localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(
      new CustomEvent<AiLocalSettings>(AI_SETTINGS_CHANGED_EVENT, {
        detail: normalized,
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function extractRouteContext(pathname: string): Pick<
  AiPageContext,
  "route" | "projectId" | "taskId" | "workflowId"
> {
  const cleanPath = pathname || "/";
  const projectMatch = cleanPath.match(/^\/projects\/(\d+)(?:\/|$)/);
  const taskMatch = cleanPath.match(/^\/tasks\/(\d+)(?:\/|$)/);
  const workflowMatch = cleanPath.match(/^\/workflows\/([^/]+)(?:\/|$)/);

  return {
    route: cleanPath,
    projectId: projectMatch ? Number(projectMatch[1]) : null,
    taskId: taskMatch ? Number(taskMatch[1]) : null,
    workflowId: workflowMatch ? decodeURIComponent(workflowMatch[1]) : null,
  };
}

const TOOL_LABELS_VI: Record<string, string> = {
  create_project: "Tạo dự án mới",
  update_project: "Cập nhật dự án",
  delete_project: "Xóa dự án",
  create_task: "Tạo công việc mới",
  create_tasks: "Tạo danh sách công việc",
  update_task: "Cập nhật công việc",
  delete_task: "Xóa công việc",
  create_folder: "Tạo thư mục hồ sơ",
  create_folders: "Tạo cấu trúc thư mục",
  rename_file: "Đổi tên tệp",
  rename_folder: "Đổi tên thư mục",
  delete_file: "Xóa tệp",
  delete_folder: "Xóa thư mục",
  set_language: "Đổi ngôn ngữ giao diện",
};

const TOOL_LABELS_EN: Record<string, string> = {
  create_project: "Create project",
  update_project: "Update project",
  delete_project: "Delete project",
  create_task: "Create task",
  create_tasks: "Create tasks",
  update_task: "Update task",
  delete_task: "Delete task",
  create_folder: "Create folder",
  create_folders: "Create folder structure",
  rename_file: "Rename file",
  rename_folder: "Rename folder",
  delete_file: "Delete file",
  delete_folder: "Delete folder",
  set_language: "Change language",
};

export function formatToolName(toolName: string, isEn: boolean): string {
  const dict = isEn ? TOOL_LABELS_EN : TOOL_LABELS_VI;
  if (dict[toolName]) return dict[toolName];
  return toolName
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
