import {
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowUp,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  MessageSquare,
  PanelLeft,
  Paperclip,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  extractFileList,
  getFiles,
  normalizeFileItem,
  uploadFiles,
  type FileItem,
} from "@/features/FilesPage/fileService";
import { useLanguage } from "@/features/Language/LanguageContext";
import { getProjects, type ProjectItem } from "@/features/Project/projectService";
import { cn } from "@/lib/utils";
import { ActionApprovalCard } from "./ActionApprovalCard";
import { ApiKeyVaultDialog } from "./ApiKeyVaultDialog";
import {
  ChatWorkspaceApiError,
  deleteThread,
  extractChatErrorMessage,
  fetchProviderModels,
  fetchProviders,
  fetchThreadDetail,
  fetchThreads,
  streamWorkspaceChat,
  updateThread,
} from "./chatWorkspaceApi";
import {
  CHAT_PROJECT_FILE_ACCEPT,
  classifyChatError,
  DEFAULT_MCP_BUILT_IN,
  DEFAULT_PROVIDER_CATALOG,
  extractQuotationLinkFromToolOrApproval,
  formatFileSize,
  formatRelativeTime,
  getModelLabel,
  getProviderLabel,
  getSourceHostname,
  maskApiKeyHint,
  MAX_ATTACHMENTS,
  MAX_CHAT_PROJECT_FILES,
  normalizeProviderSelection,
  PROVIDER_META,
  resolveRecommendedModel,
  sanitizeChatSources,
  upsertApproval,
  upsertToolEvent,
  validateAttachmentFile,
} from "./chatWorkspaceHelpers";
import type {
  ActionApprovalItem,
  ChatLanguage,
  ChatMessageItem,
  ChatSourceItem,
  ChatThreadSummary,
  ExecutionMode,
  McpBuiltInInfo,
  ModelSource,
  PendingAttachment,
  ProviderCatalogItem,
  ProviderId,
  ToolEvent,
} from "./chatWorkspaceTypes";
import { MarkdownMessage } from "./MarkdownMessage";

const STARTER_PROMPTS: Record<
  ChatLanguage,
  Array<{ title: string; prompt: string; prefillOnly?: boolean }>
> = {
  vi: [
    {
      title: "Tóm tắt toàn bộ dự án & tiến độ",
      prompt:
        "Tóm tắt toàn bộ dự án hiện có, tiến độ hoàn thành và các hạng mục cần lưu ý ngay.",
    },
    {
      title: "Công việc ưu tiên cao đang mở",
      prompt:
        "Liệt kê các công việc ưu tiên cao đang mở theo từng dự án và người phụ trách.",
    },
    {
      title: "Tạo thư mục Hồ sơ nghiệm thu",
      prompt: "Tạo thư mục Hồ sơ nghiệm thu cho dự án ",
      prefillOnly: true,
    },
    {
      title: "Kiểm tra danh sách tài liệu mới nhất",
      prompt:
        "Kiểm tra danh sách hồ sơ, bản vẽ và tài liệu mới nhất được tải lên gần đây.",
    },
    {
      title: "Rà soát vật tư sắp hết & CO/CQ",
      prompt:
        "Rà soát các vật tư tồn kho thấp hoặc chưa đầy đủ chứng chỉ CO/CQ cần xử lý.",
    },
    {
      title: "Đề xuất kế hoạch xử lý tuần này",
      prompt:
        "Phân tích các nút thắt tiến độ hiện tại và đề xuất danh sách ưu tiên hành động trong tuần này.",
    },
  ],
  en: [
    {
      title: "Summarize all projects & progress",
      prompt:
        "Summarize all active projects, completion progress, and key blockers right now.",
    },
    {
      title: "High-priority open tasks",
      prompt:
        "List all open high-priority tasks grouped by project with assignees and due dates.",
    },
    {
      title: "Create Acceptance Folder for a project",
      prompt: "Create a folder named Acceptance Records for project ",
      prefillOnly: true,
    },
    {
      title: "Check latest uploaded files",
      prompt:
        "Check the most recently uploaded project files, drawings, and documents.",
    },
    {
      title: "Audit low-stock materials & CO/CQ",
      prompt:
        "Review low-stock materials and items missing CO/CQ compliance certificates.",
    },
    {
      title: "Weekly action plan",
      prompt:
        "Analyze current schedule risks and propose a prioritized action list for this week.",
    },
  ],
};

let localMessageCounter = 0;

function nextLocalMessageId(prefix: string): string {
  localMessageCounter += 1;
  return `${prefix}-${localMessageCounter}`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

async function copyMessageText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const PROJECT_CONTEXT_PRESETS: Record<
  ChatLanguage,
  Array<{ label: string; prompt: string }>
> = {
  vi: [
    {
      label: "Bóc tách DWG thành Báo giá nháp",
      prompt:
        "Hãy phân tích các bản vẽ/tài liệu đính kèm của dự án và bóc tách khối lượng thành bảng Báo giá nháp (DRAFT BOQ) kèm đơn giá tham chiếu.",
    },
    {
      label: "Tạo Phụ lục phát sinh",
      prompt:
        "Dựa trên tài liệu đính kèm và báo giá hiện có của dự án, hãy lập Phụ lục phát sinh (Variation Order) nháp với các hạng mục thay đổi/bổ sung.",
    },
  ],
  en: [
    {
      label: "Extract DWG to Draft Quotation",
      prompt:
        "Analyze the attached project drawings/documents and extract quantities into a structured DRAFT BOQ quotation with reference unit rates.",
    },
    {
      label: "Create Variation Order / Addendum",
      prompt:
        "Based on the attached project files and existing quotation, draft a Variation Order / Addendum listing the added or revised work items.",
    },
  ],
};

function getProjectFileFormatTag(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".dwg")) return "DWG";
  if (lower.endsWith(".dxf")) return "DXF";
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "XLSX";
  if (lower.endsWith(".csv")) return "CSV";
  if (/\.(png|jpe?g|webp|gif)$/i.test(lower)) return "IMG";
  return "FILE";
}

function ToolEventsPanel({
  events,
  isEn,
  fallbackProjectId = null,
}: {
  events: ToolEvent[];
  isEn: boolean;
  fallbackProjectId?: number | null;
}) {
  const hasRunning = events.some((item) => item.status === "running");
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);
  const [expandedToolIds, setExpandedToolIds] = useState<Record<string, boolean>>(
    {},
  );

  const isOpen = manualExpanded ?? hasRunning;
  const doneCount = events.filter((e) => e.status === "done").length;
  const errorCount = events.filter((e) => e.status === "error").length;
  const allWebSearch = events.every((e) => e.toolName === "web_search");
  const hasWebSearch = events.some((e) => e.toolName === "web_search");

  const quotationLinks = useMemo(() => {
    const map = new Map<string, { url: string; quotationCode?: string }>();
    for (const evt of events) {
      if (evt.status !== "done") continue;
      const target = extractQuotationLinkFromToolOrApproval({
        toolName: evt.toolName,
        args: evt.args,
        summary: evt.summary,
        fallbackProjectId,
      });
      if (target && !map.has(target.url)) {
        map.set(target.url, {
          url: target.url,
          quotationCode: target.quotationCode,
        });
      }
    }
    return Array.from(map.values());
  }, [events, fallbackProjectId]);

  const headerLabel = allWebSearch
    ? isEn
      ? "Web Search"
      : "Tìm kiếm Web"
    : hasWebSearch
      ? isEn
        ? "Tools & Web Search"
        : "Công cụ & Tìm kiếm Web"
      : isEn
        ? "myoffice MCP tool calls"
        : "Gọi công cụ myoffice MCP";

  return (
    <div className="mb-2.5 rounded-xl border border-[#e6e2d8] bg-[#faf8f4] dark:border-border dark:bg-muted/35">
      <button
        type="button"
        onClick={() => setManualExpanded(!isOpen)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-medium text-[#5d5f60] transition-colors hover:text-[#1a1409] dark:text-muted-foreground dark:hover:text-foreground"
      >
        <span className="flex min-w-0 items-center gap-2">
          {hasRunning ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin text-[#855f1b] dark:text-[#deb975]" />
          ) : errorCount > 0 ? (
            <AlertCircle className="size-3.5 shrink-0 text-red-600 dark:text-red-400" />
          ) : allWebSearch ? (
            <Globe className="size-3.5 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
          ) : (
            <Wrench className="size-3.5 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
          )}
          <span className="truncate font-semibold text-[#1a1409] dark:text-foreground">
            {headerLabel}
          </span>
          <span className="rounded-full border border-[#e6e2d8] bg-white px-2 py-0.5 text-[11px] text-[#5d5f60] tabular-nums dark:border-border dark:bg-card dark:text-muted-foreground">
            {doneCount}/{events.length}
          </span>
        </span>

        {isOpen ? (
          <ChevronDown className="size-3.5 shrink-0" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" />
        )}
      </button>

      {quotationLinks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ece7dc] bg-[#fdf8ec]/85 px-3 py-2 dark:border-border dark:bg-[#2b200c]/55">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6d4d13] dark:text-[#deb975]">
            <Calculator className="size-3.5 shrink-0" />
            <span>
              {isEn
                ? "Quotation tool completed"
                : "Công cụ báo giá đã hoàn tất"}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {quotationLinks.map((item) => (
              <Link
                key={item.url}
                to={item.url}
                className="inline-flex items-center gap-1 rounded-md bg-[#2563eb] px-2.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
              >
                <span>
                  {item.quotationCode
                    ? isEn
                      ? `Open ${item.quotationCode}`
                      : `Mở ${item.quotationCode}`
                    : isEn
                      ? "Open Project Quotations"
                      : "Mở tab Báo giá dự án"}
                </span>
                <ExternalLink className="size-3 shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {isOpen && (
        <div className="divide-y divide-[#ece7dc] border-t border-[#ece7dc] dark:divide-border dark:border-border">
          {events.map((evt) => {
            const showDetails = Boolean(expandedToolIds[evt.toolCallId]);
            const isWebSearch = evt.toolName === "web_search";
            const hasArgs =
              evt.args !== undefined &&
              evt.args !== null &&
              (typeof evt.args !== "object" ||
                Object.keys(evt.args as Record<string, unknown>).length > 0);

            return (
              <div key={evt.toolCallId} className="px-3 py-2 text-[12px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {evt.status === "running" && (
                      <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin text-[#855f1b] dark:text-[#deb975]" />
                    )}
                    {evt.status === "done" && (
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {evt.status === "error" && (
                      <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-red-600 dark:text-red-400" />
                    )}
                    <div className="min-w-0">
                      {isWebSearch ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#1a1409] dark:text-foreground">
                          <Globe className="size-3.5 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
                          <span>{isEn ? "Web Search" : "Tìm kiếm Web"}</span>
                        </span>
                      ) : (
                        <span className="font-mono text-[12px] font-medium text-[#1a1409] dark:text-foreground">
                          {evt.toolName}
                        </span>
                      )}
                      {evt.summary && (
                        <p className="mt-0.5 text-[12px] text-[#5d5f60] dark:text-muted-foreground">
                          {evt.summary}
                        </p>
                      )}
                    </div>
                  </div>

                  {hasArgs && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedToolIds((prev) => ({
                          ...prev,
                          [evt.toolCallId]: !prev[evt.toolCallId],
                        }))
                      }
                      className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#855f1b] hover:bg-[#f6ebd5]/60 dark:text-[#deb975] dark:hover:bg-muted"
                    >
                      {showDetails
                        ? isEn
                          ? "Hide args"
                          : "Ẩn tham số"
                        : isEn
                          ? "Args"
                          : "Tham số"}
                    </button>
                  )}
                </div>

                {showDetails && hasArgs && (
                  <pre className="mt-2 max-h-36 overflow-auto rounded-md border border-[#e6e2d8] bg-white p-2 font-mono text-[11.5px] leading-relaxed text-[#1a1409] dark:border-border dark:bg-zinc-950 dark:text-zinc-200">
                    {typeof evt.args === "string"
                      ? evt.args
                      : JSON.stringify(evt.args, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SourcesCitationSection({
  sources,
  isEn,
}: {
  sources: ChatSourceItem[];
  isEn: boolean;
}) {
  const safeSources = useMemo(() => sanitizeChatSources(sources), [sources]);
  if (safeSources.length === 0) return null;

  return (
    <div className="mt-3 border-t border-[#efe9dc] pt-3 dark:border-border">
      <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-[#855f1b] dark:text-[#deb975]">
        <Globe className="size-3.5 shrink-0" />
        <span>{isEn ? "Sources" : "Nguồn tham khảo"}</span>
        <span className="rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-1.5 py-0.2 text-[10.5px] font-medium text-[#6d4d13] tabular-nums dark:border-[#855f1b]/50 dark:bg-[#2b200c] dark:text-[#deb975]">
          {safeSources.length}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {safeSources.map((source) => {
          const hostname = getSourceHostname(source.url);
          return (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${source.title} — ${source.url}`}
              className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-1 text-[12px] text-[#6d4d13] transition-colors hover:border-[#b88d3e] hover:bg-[#f6ebd5]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35 dark:border-[#855f1b]/50 dark:bg-[#2b200c]/60 dark:text-[#deb975] dark:hover:border-[#deb975]/70 dark:hover:bg-[#2b200c]"
            >
              <Globe className="size-3 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
              <span className="shrink-0 font-semibold">{hostname}</span>
              {source.title && source.title !== hostname && (
                <>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span className="max-w-[200px] truncate font-normal text-[#4b3b1e] dark:text-zinc-200">
                    {source.title}
                  </span>
                </>
              )}
              <ExternalLink className="size-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
            </a>
          );
        })}
      </div>
    </div>
  );
}

interface ThreadSidebarContentProps {
  isEn: boolean;
  chatLang: ChatLanguage;
  threads: ChatThreadSummary[];
  loadingThreads: boolean;
  activeThreadId: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onNewThread: () => void;
  onSelectThread: (id: string) => void;
  onRenameThread: (id: string, title: string) => Promise<void>;
  onDeleteThread: (id: string) => Promise<void>;
  providers: ProviderCatalogItem[];
}

function ThreadSidebarContent({
  isEn,
  chatLang,
  threads,
  loadingThreads,
  activeThreadId,
  searchQuery,
  onSearchChange,
  onNewThread,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  providers,
}: ThreadSidebarContentProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const commitRename = async (id: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    setMutatingId(id);
    try {
      await onRenameThread(id, trimmed);
      setEditingId(null);
    } finally {
      setMutatingId(null);
    }
  };

  const commitDelete = async (id: string) => {
    setMutatingId(id);
    try {
      await onDeleteThread(id);
      setConfirmDeleteId(null);
    } finally {
      setMutatingId(null);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fcfbf8] dark:bg-card">
      <div className="shrink-0 space-y-2.5 border-b border-[#ece7dc] p-3 dark:border-border">
        <Button
          type="button"
          onClick={onNewThread}
          className="h-9 w-full justify-center gap-2 rounded-lg bg-[#2563eb] text-[13px] font-semibold text-white hover:bg-[#1d4ed8] active:bg-[#1e40af]"
        >
          <Plus className="size-4" />
          <span>{isEn ? "New conversation" : "Cuộc trò chuyện mới"}</span>
        </Button>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#7a6b52] dark:text-muted-foreground"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              isEn ? "Search conversations..." : "Tìm cuộc trò chuyện..."
            }
            className="h-8.5 border-[#e6e2d8] bg-white pl-8 text-[12.5px] shadow-none placeholder:text-[#7a6b52] focus-visible:border-[#b88d3e] dark:border-border dark:bg-background"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]">
        {loadingThreads && threads.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-[#6b6b6b] dark:text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>{isEn ? "Loading history..." : "Đang tải lịch sử..."}</span>
          </div>
        ) : threads.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <MessageSquare className="mx-auto size-6 text-[#b88d3e]/65" />
            <p className="mt-2 text-[12.5px] font-medium text-[#5d5f60] dark:text-muted-foreground">
              {searchQuery.trim()
                ? isEn
                  ? "No matching conversations"
                  : "Không tìm thấy hội thoại phù hợp"
                : isEn
                  ? "No conversations yet"
                  : "Chưa có cuộc trò chuyện nào"}
            </p>
            <p className="mt-1 text-[11.5px] text-[#7a6b52] dark:text-muted-foreground">
              {isEn
                ? "Start by asking a question on the right."
                : "Hãy gửi câu hỏi đầu tiên ở khung bên phải."}
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {threads.map((thread) => {
              const isActive = thread.id === activeThreadId;
              const isEditing = editingId === thread.id;
              const isConfirmingDelete = confirmDeleteId === thread.id;
              const isMutating = mutatingId === thread.id;
              const providerShort =
                PROVIDER_META[thread.provider]?.shortLabel ??
                getProviderLabel(providers, thread.provider);

              return (
                <li key={thread.id}>
                  <div
                    className={cn(
                      "group relative rounded-lg border transition-colors",
                      isActive
                        ? "border-[#e6ce9e] bg-[#f6ebd5]/65 text-[#6d4d13] dark:border-[#855f1b]/60 dark:bg-[#2b200c]/70 dark:text-[#deb975]"
                        : "border-transparent bg-transparent text-[#1a1409] hover:border-[#ece7dc] hover:bg-white dark:text-foreground dark:hover:border-border dark:hover:bg-muted/40",
                    )}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1 p-1.5">
                        <Input
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void commitRename(thread.id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="h-7 flex-1 border-[#b88d3e] bg-white px-2 text-[12.5px] text-[#1a1409] dark:bg-background dark:text-foreground"
                        />
                        <Button
                          type="button"
                          size="icon-xs"
                          disabled={isMutating}
                          onClick={() => void commitRename(thread.id)}
                          aria-label={isEn ? "Save title" : "Lưu tên"}
                          className="bg-[#2563eb] text-white hover:bg-[#1d4ed8]"
                        >
                          <Check className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setEditingId(null)}
                          aria-label={isEn ? "Cancel" : "Hủy"}
                        >
                          <X className="size-3" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-start gap-1.5 px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => onSelectThread(thread.id)}
                          className="min-w-0 flex-1 text-left outline-none"
                        >
                          <p className="truncate text-[13px] font-medium leading-snug">
                            {thread.title ||
                              (isEn ? "Untitled chat" : "Cuộc trò chuyện mới")}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#6b6b6b] dark:text-muted-foreground">
                            <span className="max-w-[130px] truncate rounded border border-[#e6e2d8] bg-white/80 px-1.5 py-0.2 font-medium text-[#5d5f60] dark:border-border dark:bg-background/60 dark:text-muted-foreground">
                              {providerShort}
                            </span>
                            <span className="truncate tabular-nums">
                              {formatRelativeTime(
                                thread.updatedAt || thread.createdAt,
                                chatLang,
                              )}
                            </span>
                          </div>
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex shrink-0 items-center gap-1 pt-0.5">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => void commitDelete(thread.id)}
                              className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700"
                            >
                              {isMutating
                                ? "..."
                                : isEn
                                  ? "Delete"
                                  : "Xóa"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded px-1 py-0.5 text-[11px] text-[#5d5f60] hover:bg-black/5 dark:text-muted-foreground"
                            >
                              {isEn ? "No" : "Hủy"}
                            </button>
                          </div>
                        ) : (
                          <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                                setEditingId(thread.id);
                                setEditingTitle(thread.title);
                              }}
                              aria-label={isEn ? "Rename" : "Đổi tên"}
                              title={isEn ? "Rename" : "Đổi tên"}
                              className="rounded p-1 text-[#6b6b6b] hover:bg-[#ece4d3]/70 hover:text-[#1a1409] dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(thread.id);
                              }}
                              aria-label={isEn ? "Delete" : "Xóa"}
                              title={isEn ? "Delete" : "Xóa"}
                              className="rounded p-1 text-[#6b6b6b] hover:bg-red-50 hover:text-red-600 dark:text-muted-foreground dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-[#ece7dc] p-2.5 dark:border-border">
        <Link
          to="/settings?section=mcp"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#ece7dc] bg-white px-3 py-2 text-[12.5px] font-medium text-[#5d5f60] transition-colors hover:border-[#e6ce9e] hover:bg-[#fcf9f2] hover:text-[#6d4d13] dark:border-border dark:bg-background dark:text-muted-foreground dark:hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <Plug className="size-3.5 text-[#855f1b] dark:text-[#deb975]" />
            <span>{isEn ? "External MCP Setup" : "Kết nối MCP"}</span>
          </span>
          <ChevronRight className="size-3.5 opacity-70" />
        </Link>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const chatLang: ChatLanguage = isEn ? "en" : "vi";

  // Catalog & keys state
  const [providers, setProviders] = useState<ProviderCatalogItem[]>(
    DEFAULT_PROVIDER_CATALOG,
  );
  const [mcpBuiltIn, setMcpBuiltIn] =
    useState<McpBuiltInInfo>(DEFAULT_MCP_BUILT_IN);
  const [ephemeralKeys, setEphemeralKeys] = useState<
    Partial<Record<ProviderId, string>>
  >({});
  const [useEphemeralMode, setUseEphemeralMode] = useState(false);
  const [keyDialogOpen, setKeyDialogOpen] = useState(false);

  // Active model & MCP config
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>("google");
  const [selectedModel, setSelectedModel] = useState<string>(
    DEFAULT_PROVIDER_CATALOG[0].models[0].id,
  );
  const [modelSources, setModelSources] = useState<
    Partial<Record<ProviderId, ModelSource>>
  >({});
  const [refreshingProvider, setRefreshingProvider] =
    useState<ProviderId | null>(null);
  const [isManualCustomModel, setIsManualCustomModel] = useState(false);
  const [mcpEnabled, setMcpEnabled] = useState(true);
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("approve");

  // Model selector popover
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [customProvider, setCustomProvider] = useState<ProviderId>("openrouter");
  const [customModelId, setCustomModelId] = useState("");
  const modelPickerRef = useRef<HTMLDivElement | null>(null);

  // Threads & active conversation
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeThreadTitle, setActiveThreadTitle] = useState<string>("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [approvals, setApprovals] = useState<ActionApprovalItem[]>([]);

  // Sidebar layout state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileThreadsOpen, setMobileThreadsOpen] = useState(false);

  // Composer & streaming state
  const [composerText, setComposerText] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  // Project & Project-File context picker state
  const [projectsList, setProjectsList] = useState<ProjectItem[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [projectFilesList, setProjectFilesList] = useState<FileItem[]>([]);
  const [projectFilesLoading, setProjectFilesLoading] = useState(false);
  const [projectFileSearch, setProjectFileSearch] = useState("");
  const [selectedProjectFileIds, setSelectedProjectFileIds] = useState<number[]>([]);
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [uploadingProjectFiles, setUploadingProjectFiles] = useState(false);
  const projectPickerRef = useRef<HTMLDivElement | null>(null);
  const projectUploadInputRef = useRef<HTMLInputElement | null>(null);
  const projectFilesReqIdRef = useRef(0);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null,
  );
  const [streamError, setStreamError] = useState<{
    message: string;
    code?: string;
    isKeyRelated: boolean;
    isModelRelated: boolean;
    isQuotaRelated: boolean;
  } | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const autoScrollLockedRef = useRef(true);
  const selectedProviderRef = useRef<ProviderId>(selectedProvider);
  const selectedModelRef = useRef<string>(selectedModel);
  const ephemeralKeysRef = useRef(ephemeralKeys);
  const isManualCustomModelRef = useRef(isManualCustomModel);

  useEffect(() => {
    selectedProviderRef.current = selectedProvider;
    selectedModelRef.current = selectedModel;
    ephemeralKeysRef.current = ephemeralKeys;
    isManualCustomModelRef.current = isManualCustomModel;
  }, [selectedProvider, selectedModel, ephemeralKeys, isManualCustomModel]);

  const activeProviderObj = useMemo(
    () =>
      providers.find((item) => item.id === selectedProvider) ??
      DEFAULT_PROVIDER_CATALOG[0],
    [providers, selectedProvider],
  );

  const activeEphemeralKey = ephemeralKeys[selectedProvider]?.trim() || "";
  const hasActiveProviderKey =
    Boolean(activeEphemeralKey) || Boolean(activeProviderObj.hasKey);
  const activeModelSource = modelSources[selectedProvider];
  const modelResolution = useMemo(
    () => resolveRecommendedModel(activeProviderObj.models, selectedModel),
    [activeProviderObj.models, selectedModel],
  );
  const showUnlistedModelBanner =
    activeModelSource === "live" &&
    !isManualCustomModel &&
    !modelResolution.isListed &&
    Boolean(modelResolution.recommendedModel);

  const loadProviderModels = useCallback(
    async (
      providerId: ProviderId,
      options?: {
        ephemeralKey?: string;
        notifyOnResult?: boolean;
        autoSwitchIfUnlisted?: boolean;
      },
    ) => {
      const ephKey =
        options?.ephemeralKey !== undefined
          ? options.ephemeralKey
          : ephemeralKeysRef.current[providerId];

      setRefreshingProvider(providerId);
      try {
        const res = await fetchProviderModels(providerId, ephKey);
        setModelSources((prev) => ({ ...prev, [providerId]: res.source }));

        if (res.models.length > 0) {
          setProviders((prev) =>
            prev.map((item) =>
              item.id === providerId ? { ...item, models: res.models } : item,
            ),
          );

          if (
            res.source === "live" &&
            options?.autoSwitchIfUnlisted &&
            selectedProviderRef.current === providerId &&
            !isManualCustomModelRef.current
          ) {
            const resolved = resolveRecommendedModel(
              res.models,
              selectedModelRef.current,
            );
            if (!resolved.isListed && resolved.recommendedModel) {
              setSelectedModel(resolved.recommendedModel);
            }
          }
        }

        if (options?.notifyOnResult) {
          if (res.source === "live") {
            toast.success(
              isEn
                ? `Loaded ${res.models.length} live ${PROVIDER_META[providerId].shortLabel} models.`
                : `Đã tải ${res.models.length} model Live của ${PROVIDER_META[providerId].shortLabel}.`,
            );
          } else {
            toast.info(
              res.warning ||
                (isEn
                  ? `Showing default ${PROVIDER_META[providerId].shortLabel} model catalog.`
                  : `Đang hiển thị danh sách model mặc định của ${PROVIDER_META[providerId].shortLabel}.`),
            );
          }
        }
      } catch (error) {
        if (options?.notifyOnResult) {
          toast.error(
            extractChatErrorMessage(
              error,
              isEn
                ? "Could not refresh models."
                : "Không thể tải danh sách model.",
            ),
          );
        }
      } finally {
        setRefreshingProvider((prev) => (prev === providerId ? null : prev));
      }
    },
    [isEn],
  );

  // Initial load: providers catalog + live models for active configured provider
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchProviders();
        if (cancelled) return;
        const catalog =
          Array.isArray(res.providers) && res.providers.length > 0
            ? res.providers
            : DEFAULT_PROVIDER_CATALOG;
        setProviders(catalog);
        if (res.mcpBuiltIn) {
          setMcpBuiltIn(res.mcpBuiltIn);
        }
        const initial = normalizeProviderSelection(catalog);
        setSelectedProvider(initial.provider);
        setSelectedModel(initial.model);
        selectedProviderRef.current = initial.provider;
        selectedModelRef.current = initial.model;

        const initialProvider = catalog.find((p) => p.id === initial.provider);
        if (initialProvider?.hasKey) {
          void loadProviderModels(initial.provider, {
            autoSwitchIfUnlisted: true,
          });
        }
      } catch {
        // Keep fallback catalog silently so workspace remains usable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadProviderModels]);

  // Load threads list (with debounced search)
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoadingThreads(true);
      try {
        const res = await fetchThreads(searchQuery);
        if (!cancelled) {
          setThreads(Array.isArray(res.items) ? res.items : []);
        }
      } catch {
        if (!cancelled) {
          setThreads((prev) => prev);
        }
      } finally {
        if (!cancelled) {
          setLoadingThreads(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  // Close model picker on outside click or Escape
  useEffect(() => {
    if (!modelPickerOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        modelPickerRef.current &&
        !modelPickerRef.current.contains(event.target as Node)
      ) {
        setModelPickerOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setModelPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [modelPickerOpen]);

  // Close project context picker on outside click or Escape
  useEffect(() => {
    if (!projectPickerOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        projectPickerRef.current &&
        !projectPickerRef.current.contains(event.target as Node)
      ) {
        setProjectPickerOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setProjectPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [projectPickerOpen]);

  const handleToggleProjectPicker = () => {
    const nextOpen = !projectPickerOpen;
    setProjectPickerOpen(nextOpen);
    if (nextOpen && projectsList.length === 0 && !projectsLoading) {
      setProjectsLoading(true);
      void getProjects()
        .then((res) => {
          setProjectsList(res.data);
        })
        .catch(() => {
          // Non-blocking
        })
        .finally(() => {
          setProjectsLoading(false);
        });
    }
  };

  const activeContextProject = useMemo(
    () => projectsList.find((p) => p.id === selectedProjectId) ?? null,
    [projectsList, selectedProjectId],
  );

  const selectedProjectFiles = useMemo(
    () =>
      selectedProjectFileIds
        .map((id) => projectFilesList.find((f) => f.id === id))
        .filter((f): f is FileItem => Boolean(f)),
    [selectedProjectFileIds, projectFilesList],
  );

  const filteredProjectContextFiles = useMemo(() => {
    const q = projectFileSearch.trim().toLowerCase();
    if (!q) return projectFilesList;
    return projectFilesList.filter(
      (file) =>
        file.name.toLowerCase().includes(q) ||
        (file.originalName ?? "").toLowerCase().includes(q),
    );
  }, [projectFilesList, projectFileSearch]);

  const handleSelectContextProject = (nextId: number | null) => {
    projectFilesReqIdRef.current += 1;
    const reqId = projectFilesReqIdRef.current;
    setSelectedProjectId(nextId);
    setSelectedProjectFileIds([]);
    setProjectFileSearch("");
    setProjectFilesList([]);

    if (!nextId) {
      setProjectFilesLoading(false);
      return;
    }

    setProjectFilesLoading(true);
    void getFiles({ projectId: nextId, pageSize: 100 })
      .then((res) => {
        if (projectFilesReqIdRef.current !== reqId) return;
        const items = extractFileList(res.data).filter(
          (f) => f.kind !== "folder" && f.id > 0,
        );
        setProjectFilesList(items);
      })
      .catch(() => {
        if (projectFilesReqIdRef.current === reqId) {
          setProjectFilesList([]);
        }
      })
      .finally(() => {
        if (projectFilesReqIdRef.current === reqId) {
          setProjectFilesLoading(false);
        }
      });
  };

  const resetProjectContext = useCallback(() => {
    projectFilesReqIdRef.current += 1;
    setSelectedProjectId(null);
    setSelectedProjectFileIds([]);
    setProjectFilesList([]);
    setProjectFileSearch("");
    setProjectFilesLoading(false);
    setProjectPickerOpen(false);
  }, []);

  const handleToggleProjectContextFile = (fileId: number) => {
    if (
      !selectedProjectFileIds.includes(fileId) &&
      selectedProjectFileIds.length >= MAX_CHAT_PROJECT_FILES
    ) {
      toast.error(
        isEn
          ? `You can attach up to ${MAX_CHAT_PROJECT_FILES} project files per message.`
          : `Chỉ được đính kèm tối đa ${MAX_CHAT_PROJECT_FILES} tệp dự án cho mỗi tin nhắn.`,
      );
      return;
    }
    setSelectedProjectFileIds((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : prev.length >= MAX_CHAT_PROJECT_FILES
          ? prev
          : [...prev, fileId],
    );
  };

  const handleUploadProjectContextFiles = async (files: FileList | File[]) => {
    if (!selectedProjectId) return;
    const arr = Array.from(files);
    if (arr.length === 0) return;

    const uploadProjectId = selectedProjectId;
    const reqId = projectFilesReqIdRef.current;

    setUploadingProjectFiles(true);
    try {
      const responses = await uploadFiles(arr, { projectId: uploadProjectId });
      if (projectFilesReqIdRef.current !== reqId) return;
      const uploaded = responses
        .map((res) => {
          const payload =
            res.data &&
            typeof res.data === "object" &&
            "data" in res.data &&
            (res.data as { data?: unknown }).data
              ? (res.data as { data: Record<string, unknown> }).data
              : (res.data as unknown as Record<string, unknown>);
          return normalizeFileItem(payload);
        })
        .filter((item) => item.id > 0);

      if (uploaded.length > 0) {
        setProjectFilesList((prev) => {
          const existing = new Set(prev.map((f) => f.id));
          return [...uploaded.filter((u) => !existing.has(u.id)), ...prev];
        });

        const remainingSlots = Math.max(
          0,
          MAX_CHAT_PROJECT_FILES - selectedProjectFileIds.length,
        );
        const idsToAttach = uploaded
          .map((u) => u.id)
          .filter((id) => !selectedProjectFileIds.includes(id))
          .slice(0, remainingSlots);

        if (idsToAttach.length > 0) {
          setSelectedProjectFileIds((prev) =>
            Array.from(new Set([...prev, ...idsToAttach])).slice(
              0,
              MAX_CHAT_PROJECT_FILES,
            ),
          );
        }

        if (idsToAttach.length < uploaded.length) {
          toast.warning(
            isEn
              ? `Uploaded ${uploaded.length} file(s), but only ${MAX_CHAT_PROJECT_FILES} project files can be attached at once.`
              : `Đã tải lên ${uploaded.length} tệp, nhưng chỉ đính kèm tối đa ${MAX_CHAT_PROJECT_FILES} tệp dự án cùng lúc.`,
          );
        } else {
          toast.success(
            isEn
              ? `Uploaded & attached ${uploaded.length} project file(s).`
              : `Đã tải lên dự án & đính kèm ${uploaded.length} tệp.`,
          );
        }
      }
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn
            ? "Could not upload files to project."
            : "Không thể tải tệp lên dự án.",
        ),
      );
    } finally {
      setUploadingProjectFiles(false);
      if (projectUploadInputRef.current) {
        projectUploadInputRef.current.value = "";
      }
    }
  };

  // Abort active stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
  }, [composerText]);

  // Scroll to bottom when messages update if user hasn't scrolled up
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || !autoScrollLockedRef.current) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, approvals, isStreaming]);

  const handleFeedScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    autoScrollLockedRef.current = distanceFromBottom < 80;
  };

  const syncThreadSettings = useCallback(
    async (
      threadId: string | null,
      patch: {
        provider?: ProviderId;
        model?: string;
        mcpEnabled?: boolean;
        executionMode?: ExecutionMode;
      },
    ) => {
      if (!threadId) return;
      try {
        const updated = await updateThread(threadId, patch);
        setThreads((prev) =>
          prev.map((item) =>
            item.id === threadId ? { ...item, ...updated } : item,
          ),
        );
      } catch {
        // Non-blocking sync; next message request sends authoritative config anyway
      }
    },
    [],
  );

  const handleSelectModel = (
    provider: ProviderId,
    model: string,
    isCustom = false,
  ) => {
    const trimmedModel = model.trim();
    if (!trimmedModel) return;
    const providerChanged = provider !== selectedProvider;
    setSelectedProvider(provider);
    setSelectedModel(trimmedModel);
    setIsManualCustomModel(isCustom);
    setModelPickerOpen(false);
    setStreamError((prev) => (prev?.isModelRelated ? null : prev));
    void syncThreadSettings(activeThreadId, {
      provider,
      model: trimmedModel,
    });

    if (providerChanged) {
      const targetProvider = providers.find((item) => item.id === provider);
      const hasKey =
        Boolean(targetProvider?.hasKey) ||
        Boolean(ephemeralKeys[provider]?.trim());
      if (hasKey) {
        void loadProviderModels(provider, {
          autoSwitchIfUnlisted: !isCustom,
        });
      }
    }
  };

  const handleToggleMcp = () => {
    const next = !mcpEnabled;
    setMcpEnabled(next);
    void syncThreadSettings(activeThreadId, { mcpEnabled: next });
  };

  const handleExecutionModeChange = (mode: ExecutionMode) => {
    if (mode === executionMode) return;
    setExecutionMode(mode);
    void syncThreadSettings(activeThreadId, { executionMode: mode });
  };

  const handleNewThread = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    resetProjectContext();
    setActiveThreadId(null);
    setActiveThreadTitle("");
    setMessages([]);
    setApprovals([]);
    setStreamError(null);
    setIsManualCustomModel(false);
    if (
      activeModelSource === "live" &&
      !modelResolution.isListed &&
      modelResolution.recommendedModel
    ) {
      setSelectedModel(modelResolution.recommendedModel);
    }
    setMobileThreadsOpen(false);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSelectThread = async (threadId: string) => {
    if (threadId === activeThreadId && messages.length > 0) {
      setMobileThreadsOpen(false);
      return;
    }
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    resetProjectContext();
    setActiveThreadId(threadId);
    setMobileThreadsOpen(false);
    setStreamError(null);
    setLoadingMessages(true);
    autoScrollLockedRef.current = true;

    try {
      const detail = await fetchThreadDetail(threadId);
      setActiveThreadTitle(detail.title);
      setSelectedProvider(detail.provider);
      setSelectedModel(detail.model);
      setIsManualCustomModel(false);
      setMcpEnabled(detail.mcpEnabled);
      setExecutionMode(detail.executionMode);
      setMessages(Array.isArray(detail.messages) ? detail.messages : []);
      setApprovals(Array.isArray(detail.approvals) ? detail.approvals : []);

      const threadProvider = providers.find((p) => p.id === detail.provider);
      if (
        threadProvider?.hasKey ||
        Boolean(ephemeralKeys[detail.provider]?.trim())
      ) {
        void loadProviderModels(detail.provider, {
          autoSwitchIfUnlisted: false,
        });
      }
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn
            ? "Could not load conversation."
            : "Không thể tải nội dung cuộc trò chuyện.",
        ),
      );
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleRenameThread = async (threadId: string, title: string) => {
    try {
      const updated = await updateThread(threadId, { title });
      setThreads((prev) =>
        prev.map((item) =>
          item.id === threadId ? { ...item, ...updated, title } : item,
        ),
      );
      if (activeThreadId === threadId) {
        setActiveThreadTitle(title);
      }
      toast.success(isEn ? "Renamed conversation" : "Đã đổi tên hội thoại");
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn ? "Could not rename conversation." : "Không thể đổi tên hội thoại.",
        ),
      );
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await deleteThread(threadId);
      setThreads((prev) => prev.filter((item) => item.id !== threadId));
      if (activeThreadId === threadId) {
        resetProjectContext();
        setActiveThreadId(null);
        setActiveThreadTitle("");
        setMessages([]);
        setApprovals([]);
      }
      toast.success(isEn ? "Deleted conversation" : "Đã xóa hội thoại");
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn ? "Could not delete conversation." : "Không thể xóa hội thoại.",
        ),
      );
    }
  };

  const addFilesToAttachments = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      let currentCount = pendingAttachments.length;
      const accepted: PendingAttachment[] = [];

      for (const file of fileArray) {
        const validation = validateAttachmentFile(file, currentCount);
        if (!validation.ok) {
          if (validation.reason === "too_many") {
            toast.error(
              isEn
                ? `You can attach up to ${MAX_ATTACHMENTS} files per message.`
                : `Tối đa ${MAX_ATTACHMENTS} tệp đính kèm cho mỗi tin nhắn.`,
            );
            break;
          }
          if (validation.reason === "too_large") {
            toast.error(
              isEn
                ? `"${file.name}" exceeds the 5 MB limit.`
                : `"${file.name}" vượt quá giới hạn 5 MB.`,
            );
            continue;
          }
          toast.error(
            isEn
              ? `"${file.name}" is not a supported file type (images, PDF, text/CSV/Markdown/JSON).`
              : `"${file.name}" không đúng định dạng hỗ trợ (ảnh, PDF, text/CSV/Markdown/JSON).`,
          );
          continue;
        }

        try {
          const dataBase64 = await readFileAsBase64(file);
          const mimeType = file.type || "application/octet-stream";
          const previewUrl = mimeType.startsWith("image/")
            ? URL.createObjectURL(file)
            : undefined;
          accepted.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType,
            size: file.size,
            dataBase64,
            previewUrl,
          });
          currentCount += 1;
        } catch {
          toast.error(
            isEn
              ? `Could not read "${file.name}".`
              : `Không thể đọc tệp "${file.name}".`,
          );
        }
      }

      if (accepted.length > 0) {
        setPendingAttachments((prev) => [...prev, ...accepted]);
      }
    },
    [isEn, pendingAttachments.length],
  );

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void addFilesToAttachments(event.target.files);
    }
    event.target.value = "";
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleComposerPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      void addFilesToAttachments(files);
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const handleSendMessage = async (overrideMessage?: string) => {
    const text = (overrideMessage ?? composerText).trim();
    if ((!text && pendingAttachments.length === 0) || isStreaming) {
      return;
    }

    if (!hasActiveProviderKey) {
      if (overrideMessage) {
        setComposerText(overrideMessage);
      }
      setKeyDialogOpen(true);
      toast.info(
        isEn
          ? `Configure an API key for ${activeProviderObj.label} to start chatting.`
          : `Hãy cấu hình API key cho ${activeProviderObj.label} trước khi gửi tin nhắn.`,
      );
      return;
    }

    let modelToUse = selectedModel;
    if (
      activeModelSource === "live" &&
      !isManualCustomModel &&
      !modelResolution.isListed &&
      modelResolution.recommendedModel
    ) {
      modelToUse = modelResolution.recommendedModel;
      setSelectedModel(modelToUse);
      void syncThreadSettings(activeThreadId, {
        provider: selectedProvider,
        model: modelToUse,
      });
      toast.info(
        isEn
          ? `Switched from unlisted model to ${getModelLabel(providers, selectedProvider, modelToUse)}.`
          : `Đã tự động chuyển sang model Live: ${getModelLabel(providers, selectedProvider, modelToUse)}.`,
      );
    }

    const attachmentsToSend = [...pendingAttachments];
    const projectFilesToSend = [...selectedProjectFiles];
    const projectIdToSend = selectedProjectId ?? undefined;
    const fileIdsToSend =
      selectedProjectFileIds.length > 0 ? [...selectedProjectFileIds] : undefined;
    const nowIso = new Date().toISOString();
    const userMsgId = nextLocalMessageId("local-user");
    const assistantTempId = nextLocalMessageId("local-assistant");

    const userMessage: ChatMessageItem = {
      id: userMsgId,
      role: "user",
      content: text,
      attachments:
        attachmentsToSend.length > 0
          ? attachmentsToSend.map(({ name, mimeType, size }) => ({
              name,
              mimeType,
              size,
            }))
          : undefined,
      projectFiles:
        projectFilesToSend.length > 0
          ? projectFilesToSend.map((f) => ({
              id: f.id,
              name: f.originalName || f.name,
            }))
          : undefined,
      createdAt: nowIso,
    };

    const assistantPlaceholder: ChatMessageItem = {
      id: assistantTempId,
      role: "assistant",
      content: "",
      toolEvents: [],
      createdAt: nowIso,
    };

    setComposerText("");
    setPendingAttachments((prev) => {
      prev.forEach((att) => {
        if (att.previewUrl) URL.revokeObjectURL(att.previewUrl);
      });
      return [];
    });
    setStreamError(null);
    autoScrollLockedRef.current = true;
    setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
    setIsStreaming(true);
    setStreamingMessageId(assistantTempId);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let resolvedThreadId = activeThreadId;

    try {
      await streamWorkspaceChat(
        {
          threadId: activeThreadId ?? undefined,
          message: text,
          provider: selectedProvider,
          model: modelToUse,
          ephemeralApiKey: activeEphemeralKey || undefined,
          mcpEnabled,
          executionMode,
          language: chatLang,
          attachments:
            attachmentsToSend.length > 0
              ? attachmentsToSend.map(({ name, mimeType, dataBase64 }) => ({
                  name,
                  mimeType,
                  dataBase64,
                }))
              : undefined,
          projectId: projectIdToSend,
          fileIds: fileIdsToSend,
        },
        {
          onMeta: (meta) => {
            resolvedThreadId = meta.threadId;
            setActiveThreadId(meta.threadId);
            setActiveThreadTitle(meta.title);
            const timestamp = new Date().toISOString();
            setThreads((prev) => {
              const exists = prev.some((t) => t.id === meta.threadId);
              const nextSummary: ChatThreadSummary = {
                id: meta.threadId,
                title: meta.title,
                provider: meta.provider,
                model: meta.model,
                mcpEnabled,
                executionMode,
                createdAt: timestamp,
                updatedAt: timestamp,
              };
              if (!exists) {
                return [nextSummary, ...prev];
              }
              return [
                nextSummary,
                ...prev.filter((t) => t.id !== meta.threadId),
              ];
            });
          },
          onTextDelta: (delta) => {
            if (!delta) return;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantTempId
                  ? { ...msg, content: msg.content + delta }
                  : msg,
              ),
            );
          },
          onToolStatus: (toolEvt) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantTempId
                  ? {
                      ...msg,
                      toolEvents: upsertToolEvent(msg.toolEvents, toolEvt),
                    }
                  : msg,
              ),
            );
          },
          onActionApproval: (approval) => {
            setApprovals((prev) => upsertApproval(prev, approval));
          },
          onSources: (incomingSources) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantTempId
                  ? {
                      ...msg,
                      sources: sanitizeChatSources([
                        ...(msg.sources ?? []),
                        ...incomingSources,
                      ]),
                    }
                  : msg,
              ),
            );
          },
          onDone: (done) => {
            resolvedThreadId = done.threadId || resolvedThreadId;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantTempId && done.messageId
                  ? { ...msg, id: done.messageId }
                  : msg,
              ),
            );
          },
          onError: (err) => {
            const msgText =
              err.message ||
              (isEn ? "Stream failed." : "Phản hồi bị gián đoạn.");
            const flags = classifyChatError(msgText, err.code);
            setStreamError({
              message: msgText,
              code: err.code,
              ...flags,
            });
            toast.error(msgText);
          },
        },
        controller.signal,
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        toast.info(isEn ? "Stopped generating" : "Đã dừng tạo phản hồi");
      } else {
        const msgText = extractChatErrorMessage(
          error,
          isEn
            ? "Could not complete the AI request."
            : "Không thể hoàn tất yêu cầu AI.",
        );
        const errCode =
          error instanceof ChatWorkspaceApiError ? error.code : undefined;
        const flags = classifyChatError(msgText, errCode);
        setStreamError({
          message: msgText,
          code: errCode,
          ...flags,
        });
        toast.error(msgText);
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
      setStreamingMessageId(null);
      // Drop empty placeholder if stream failed before any text or tool event arrived
      setMessages((prev) =>
        prev.filter(
          (msg) =>
            msg.id !== assistantTempId ||
            msg.content.trim().length > 0 ||
            (msg.toolEvents && msg.toolEvents.length > 0),
        ),
      );
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  };

  const handleStarterClick = (item: {
    title: string;
    prompt: string;
    prefillOnly?: boolean;
  }) => {
    if (item.prefillOnly || !hasActiveProviderKey) {
      setComposerText(item.prompt);
      textareaRef.current?.focus();
      if (!hasActiveProviderKey) {
        setKeyDialogOpen(true);
      }
      return;
    }
    void handleSendMessage(item.prompt);
  };

  const handleCopyAssistant = async (msg: ChatMessageItem) => {
    const ok = await copyMessageText(msg.content);
    if (!ok) {
      toast.error(isEn ? "Could not copy message" : "Không thể sao chép nội dung");
      return;
    }
    setCopiedMessageId(msg.id);
    toast.success(isEn ? "Copied response" : "Đã sao chép phản hồi");
    window.setTimeout(() => {
      setCopiedMessageId((prev) => (prev === msg.id ? null : prev));
    }, 1800);
  };

  const handleProviderKeyUpdated = (
    providerId: ProviderId,
    update: { hasKey: boolean; keyHint: string | null; updatedAt: string | null },
  ) => {
    setProviders((prev) =>
      prev.map((item) =>
        item.id === providerId ? { ...item, ...update } : item,
      ),
    );
    if (update.hasKey) {
      void loadProviderModels(providerId, {
        autoSwitchIfUnlisted: true,
      });
    } else {
      setModelSources((prev) => ({ ...prev, [providerId]: "fallback" }));
    }
  };

  const handleSetEphemeralKey = (providerId: ProviderId, key: string | null) => {
    setEphemeralKeys((prev) => {
      const next = { ...prev };
      if (!key) {
        delete next[providerId];
      } else {
        next[providerId] = key;
      }
      return next;
    });
    if (key?.trim()) {
      void loadProviderModels(providerId, {
        ephemeralKey: key.trim(),
        autoSwitchIfUnlisted: true,
      });
    }
  };

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q),
    );
  }, [searchQuery, threads]);

  const activeModelLabel = getModelLabel(
    providers,
    selectedProvider,
    selectedModel,
  );
  const activeProviderShort =
    PROVIDER_META[selectedProvider]?.shortLabel ?? selectedProvider;

  const canSend =
    !isStreaming &&
    (composerText.trim().length > 0 || pendingAttachments.length > 0);

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-0 w-full overflow-hidden rounded-xl border border-[#e6e2d8] bg-white sm:h-[calc(100dvh-6.5rem)] md:h-[calc(100dvh-7rem)] dark:border-border dark:bg-card">
      {/* Desktop Left Thread Sidebar */}
      {!sidebarCollapsed && (
        <aside className="hidden h-full w-[272px] shrink-0 border-r border-[#ece7dc] lg:block dark:border-border">
          <ThreadSidebarContent
            isEn={isEn}
            chatLang={chatLang}
            threads={filteredThreads}
            loadingThreads={loadingThreads}
            activeThreadId={activeThreadId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onNewThread={handleNewThread}
            onSelectThread={(id) => void handleSelectThread(id)}
            onRenameThread={handleRenameThread}
            onDeleteThread={handleDeleteThread}
            providers={providers}
          />
        </aside>
      )}

      {/* Mobile Thread Drawer */}
      <Sheet open={mobileThreadsOpen} onOpenChange={setMobileThreadsOpen}>
        <SheetContent
          side="left"
          className="w-[290px] max-w-[85vw] gap-0 border-r border-[#ece7dc] p-0 dark:border-border"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>
              {isEn ? "Conversations" : "Danh sách cuộc trò chuyện"}
            </SheetTitle>
            <SheetDescription>
              {isEn
                ? "Switch or manage your AI Workspace threads"
                : "Chuyển đổi hoặc quản lý các cuộc trò chuyện AI Workspace"}
            </SheetDescription>
          </SheetHeader>
          <ThreadSidebarContent
            isEn={isEn}
            chatLang={chatLang}
            threads={filteredThreads}
            loadingThreads={loadingThreads}
            activeThreadId={activeThreadId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onNewThread={handleNewThread}
            onSelectThread={(id) => void handleSelectThread(id)}
            onRenameThread={handleRenameThread}
            onDeleteThread={handleDeleteThread}
            providers={providers}
          />
        </SheetContent>
      </Sheet>

      {/* Main Workspace Column */}
      <section className="flex min-w-0 flex-1 flex-col bg-white dark:bg-card">
        {/* Top Workspace Bar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#ece7dc] bg-[#fcf9f2]/75 px-3 py-2 sm:px-4 dark:border-border dark:bg-card">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile Drawer Trigger */}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileThreadsOpen(true)}
              aria-label={isEn ? "Open conversations" : "Mở lịch sử trò chuyện"}
              className="text-[#5d5f60] hover:bg-[#f6ebd5] hover:text-[#6d4d13] lg:hidden dark:text-muted-foreground"
            >
              <PanelLeft className="size-4" />
            </Button>

            {/* Desktop Collapse Trigger */}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={
                sidebarCollapsed
                  ? isEn
                    ? "Show sidebar"
                    : "Hiện danh sách hội thoại"
                  : isEn
                    ? "Hide sidebar"
                    : "Thu gọn danh sách hội thoại"
              }
              title={
                sidebarCollapsed
                  ? isEn
                    ? "Show conversations"
                    : "Hiện danh sách hội thoại"
                  : isEn
                    ? "Hide conversations"
                    : "Thu gọn danh sách hội thoại"
              }
              className="hidden text-[#5d5f60] hover:bg-[#f6ebd5] hover:text-[#6d4d13] lg:inline-flex dark:text-muted-foreground"
            >
              <PanelLeft className="size-4" />
            </Button>

            {/* Provider & Model Selector */}
            <div ref={modelPickerRef} className="relative flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setModelPickerOpen((prev) => !prev)}
                aria-expanded={modelPickerOpen}
                className="inline-flex h-8.5 max-w-[235px] items-center gap-2 rounded-lg border border-[#e0d8c8] bg-white px-2.5 text-[13px] font-medium text-[#1a1409] transition-colors hover:border-[#b88d3e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/30 sm:max-w-[320px] dark:border-border dark:bg-background dark:text-foreground"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    activeEphemeralKey
                      ? "bg-amber-500"
                      : activeProviderObj.hasKey
                        ? "bg-emerald-500"
                        : "bg-slate-300 dark:bg-zinc-600",
                  )}
                />
                <span className="shrink-0 text-[12px] font-semibold text-[#855f1b] dark:text-[#deb975]">
                  {activeProviderShort}
                </span>
                <span className="truncate text-[#1a1409] dark:text-foreground">
                  {activeModelLabel}
                </span>
                {activeModelSource === "live" && (
                  <span className="hidden shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Live
                  </span>
                )}
                <ChevronDown
                  className={cn(
                    "size-3.5 shrink-0 text-[#5d5f60] transition-transform",
                    modelPickerOpen && "rotate-180",
                  )}
                />
              </button>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={refreshingProvider === selectedProvider}
                onClick={() =>
                  void loadProviderModels(selectedProvider, {
                    notifyOnResult: true,
                    autoSwitchIfUnlisted: messages.length === 0,
                  })
                }
                aria-label={isEn ? "Refresh models" : "Làm mới danh sách model"}
                title={isEn ? "Refresh live models" : "Làm mới danh sách model Live"}
                className="size-8 shrink-0 text-[#5d5f60] hover:bg-[#f6ebd5] hover:text-[#6d4d13] dark:text-muted-foreground"
              >
                <RefreshCw
                  className={cn(
                    "size-3.5",
                    refreshingProvider === selectedProvider && "animate-spin",
                  )}
                />
              </Button>

              {modelPickerOpen && (
                <div className="absolute top-full left-0 z-40 mt-1.5 w-[330px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[#e6e2d8] bg-white shadow-[0_14px_34px_-10px_rgba(26,20,9,0.18)] dark:border-border dark:bg-popover">
                  <div className="max-h-[330px] overflow-y-auto p-1.5 [scrollbar-width:thin]">
                    {providers.map((provider) => {
                      const hasEph = Boolean(ephemeralKeys[provider.id]?.trim());
                      const configured = provider.hasKey || hasEph;
                      const isLive = modelSources[provider.id] === "live";
                      const isRefreshingThis = refreshingProvider === provider.id;
                      return (
                        <div key={provider.id} className="mb-1.5 last:mb-0">
                          <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11.5px] font-semibold text-[#5d5f60] dark:text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                              <span>{provider.label}</span>
                              {isLive && (
                                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  Live
                                </span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-normal">
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  hasEph
                                    ? "bg-amber-500"
                                    : provider.hasKey
                                      ? "bg-emerald-500"
                                      : "bg-slate-300 dark:bg-zinc-600",
                                )}
                              />
                              <span>
                                {configured
                                  ? isEn
                                    ? "Ready"
                                    : "Sẵn sàng"
                                  : isEn
                                    ? "No key"
                                    : "Chưa có key"}
                              </span>
                              {configured && (
                                <button
                                  type="button"
                                  disabled={isRefreshingThis}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void loadProviderModels(provider.id, {
                                      notifyOnResult: true,
                                      autoSwitchIfUnlisted: false,
                                    });
                                  }}
                                  aria-label={
                                    isEn
                                      ? `Refresh ${provider.label} models`
                                      : `Làm mới model ${provider.label}`
                                  }
                                  title={
                                    isEn ? "Refresh models" : "Làm mới model"
                                  }
                                  className="rounded p-0.5 text-[#6b6b6b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] dark:hover:bg-muted"
                                >
                                  <RefreshCw
                                    className={cn(
                                      "size-3",
                                      isRefreshingThis && "animate-spin",
                                    )}
                                  />
                                </button>
                              )}
                            </span>
                          </div>

                          <div className="space-y-0.5">
                            {provider.models.map((model) => {
                              const isSelected =
                                selectedProvider === provider.id &&
                                selectedModel === model.id;
                              return (
                                <button
                                  key={`${provider.id}:${model.id}`}
                                  type="button"
                                  onClick={() =>
                                    handleSelectModel(provider.id, model.id, false)
                                  }
                                  className={cn(
                                    "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors",
                                    isSelected
                                      ? "bg-[#f6ebd5] font-semibold text-[#6d4d13] dark:bg-accent dark:text-accent-foreground"
                                      : "text-[#1a1409] hover:bg-[#faf8f4] dark:text-foreground dark:hover:bg-muted",
                                  )}
                                >
                                  <span className="min-w-0 truncate">
                                    {model.label}
                                  </span>
                                  {isSelected && (
                                    <Check className="size-3.5 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Custom Model ID entry */}
                  <div className="border-t border-[#ece7dc] bg-[#faf8f4] p-2.5 dark:border-border dark:bg-muted/40">
                    <p className="mb-1.5 text-[11.5px] font-semibold text-[#5d5f60] dark:text-muted-foreground">
                      {isEn ? "Custom model ID" : "Nhập mã model tùy chỉnh"}
                    </p>
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {providers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setCustomProvider(p.id)}
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors",
                            customProvider === p.id
                              ? "border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]"
                              : "border-[#e6e2d8] bg-white text-[#5d5f60] hover:text-[#1a1409] dark:border-border dark:bg-background dark:text-muted-foreground",
                          )}
                        >
                          {PROVIDER_META[p.id].shortLabel}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <Input
                        value={customModelId}
                        onChange={(e) => setCustomModelId(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && customModelId.trim()) {
                            e.preventDefault();
                            handleSelectModel(customProvider, customModelId, true);
                            setCustomModelId("");
                          }
                        }}
                        placeholder="e.g. google/gemini-3.5-flash-lite"
                        className="h-7.5 flex-1 border-[#d9d4c7] bg-white font-mono text-[12px] dark:border-border dark:bg-background"
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!customModelId.trim()}
                        onClick={() => {
                          handleSelectModel(customProvider, customModelId, true);
                          setCustomModelId("");
                        }}
                        className="h-7.5 bg-[#2563eb] px-2.5 text-[12px] font-semibold text-white hover:bg-[#1d4ed8]"
                      >
                        {isEn ? "Use" : "Chọn"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Controls: API Keys, MCP Toggle, Execution Mode */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setKeyDialogOpen(true)}
              className={cn(
                "inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35",
                !hasActiveProviderKey
                  ? "border-[#deb975] bg-[#fcf9f2] text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#b88d3e] dark:bg-[#2b200c] dark:text-[#deb975]"
                  : "border-[#e0d8c8] bg-white text-[#1a1409] hover:border-[#b88d3e] hover:bg-[#faf8f4] dark:border-border dark:bg-background dark:text-foreground",
              )}
            >
              <KeyRound className="size-3.5 shrink-0" />
              <span>API Keys</span>
              {!hasActiveProviderKey && (
                <span
                  aria-label={isEn ? "Key required" : "Cần cấu hình key"}
                  className="size-2 rounded-full bg-amber-500"
                />
              )}
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={mcpEnabled}
              onClick={handleToggleMcp}
              className={cn(
                "inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35",
                mcpEnabled
                  ? "border-[#d8e6df] bg-[#eef7f2] text-[#1f6a45] hover:bg-[#e3f2ea] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-[#e0d8c8] bg-white text-[#5d5f60] hover:bg-[#faf8f4] dark:border-border dark:bg-background dark:text-muted-foreground",
              )}
            >
              <Plug className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">{mcpBuiltIn.label}</span>
              <span className="sm:hidden">MCP</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 text-[11px] font-semibold tabular-nums",
                  mcpEnabled
                    ? "bg-white/90 text-[#1f6a45] dark:bg-emerald-900/60 dark:text-emerald-200"
                    : "bg-[#f4f1ea] text-[#6b6b6b] dark:bg-muted dark:text-muted-foreground",
                )}
              >
                {mcpBuiltIn.toolCount} {isEn ? "tools" : "tools"}
              </span>
            </button>

            {mcpEnabled && (
              <div
                role="group"
                aria-label={isEn ? "MCP execution mode" : "Chế độ thực thi MCP"}
                className="inline-flex h-8.5 items-center rounded-lg border border-[#e0d8c8] bg-[#f6f1e6] p-0.5 dark:border-border dark:bg-muted"
              >
                <button
                  type="button"
                  onClick={() => handleExecutionModeChange("approve")}
                  className={cn(
                    "inline-flex h-full items-center gap-1 rounded-md px-2 text-[12px] font-medium transition-colors",
                    executionMode === "approve"
                      ? "bg-white text-[#6d4d13] shadow-[0_1px_2px_rgba(26,20,9,0.08)] dark:bg-card dark:text-[#deb975]"
                      : "text-[#5d5f60] hover:text-[#1a1409] dark:text-muted-foreground dark:hover:text-foreground",
                  )}
                >
                  <ShieldCheck className="size-3.5 shrink-0" />
                  <span>{isEn ? "Approve" : "Hỏi xác nhận"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExecutionModeChange("auto")}
                  className={cn(
                    "inline-flex h-full items-center gap-1 rounded-md px-2 text-[12px] font-medium transition-colors",
                    executionMode === "auto"
                      ? "bg-white text-[#1a1409] shadow-[0_1px_2px_rgba(26,20,9,0.08)] dark:bg-card dark:text-foreground"
                      : "text-[#5d5f60] hover:text-[#1a1409] dark:text-muted-foreground dark:hover:text-foreground",
                  )}
                >
                  <Zap className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{isEn ? "Auto" : "Tự động"}</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Unlisted / Deprecated Model Notice */}
        {showUnlistedModelBanner && modelResolution.recommendedModel && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e6ce9e] bg-[#fcf9f2] px-3 py-2 text-[12.5px] text-[#6d4d13] sm:px-6 dark:border-[#855f1b]/50 dark:bg-[#2b200c]/50 dark:text-[#deb975]">
            <div className="flex min-w-0 items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span className="truncate">
                {isEn
                  ? `Model "${selectedModel}" is not in ${activeProviderObj.label}'s live model list.`
                  : `Model "${selectedModel}" không có trong danh sách Live của ${activeProviderObj.label}.`}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                handleSelectModel(
                  selectedProvider,
                  modelResolution.recommendedModel!,
                  false,
                )
              }
              className="h-7 shrink-0 bg-[#2563eb] px-2.5 text-[12px] font-semibold text-white hover:bg-[#1d4ed8]"
            >
              {isEn
                ? `Switch to ${getModelLabel(providers, selectedProvider, modelResolution.recommendedModel)}`
                : `Chuyển sang ${getModelLabel(providers, selectedProvider, modelResolution.recommendedModel)}`}
            </Button>
          </div>
        )}

        {/* Message Feed */}
        <div
          ref={messagesContainerRef}
          onScroll={handleFeedScroll}
          className="min-h-0 flex-1 overflow-y-auto bg-[#faf8f4]/55 px-3 py-5 sm:px-6 dark:bg-background/40"
        >
          <div className="mx-auto w-full max-w-[820px]">
            {loadingMessages ? (
              <div className="flex flex-col items-center justify-center gap-2 py-24 text-[13px] text-[#5d5f60] dark:text-muted-foreground">
                <Loader2 className="size-5 animate-spin text-[#855f1b] dark:text-[#deb975]" />
                <span>
                  {isEn ? "Loading conversation..." : "Đang tải cuộc trò chuyện..."}
                </span>
              </div>
            ) : messages.length === 0 ? (
              /* Welcome / Empty State */
              <div className="py-4 sm:py-8">
                <div className="flex items-start gap-3.5">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]">
                    <Sparkles className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h1 className="text-[22px] font-bold tracking-tight text-[#1a1409] dark:text-foreground">
                      AI Workspace
                    </h1>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#5d5f60] dark:text-muted-foreground">
                      {isEn
                        ? `Chat directly with ${activeProviderObj.label} (${activeModelLabel}) connected to ${mcpBuiltIn.toolCount} live myoffice workspace tools.`
                        : `Trò chuyện trực tiếp với ${activeProviderObj.label} (${activeModelLabel}), kết nối sẵn ${mcpBuiltIn.toolCount} công cụ dữ liệu thực tế từ myoffice.`}
                    </p>
                  </div>
                </div>

                {!hasActiveProviderKey && (
                  <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] p-4 sm:flex-row sm:items-center dark:border-[#855f1b]/50 dark:bg-[#2b200c]/45">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#6d4d13] dark:text-[#deb975]">
                        {isEn
                          ? `Connect your ${activeProviderObj.label} API key to begin`
                          : `Kết nối API key ${activeProviderObj.label} để bắt đầu`}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#5d5f60] dark:text-muted-foreground">
                        {isEn
                          ? "Bring your own key (saved encrypted with AES-256-GCM or kept in memory for this session only)."
                          : "Sử dụng API key cá nhân (mã hóa AES-256-GCM hoặc chỉ dùng tạm trong phiên hiện tại)."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => setKeyDialogOpen(true)}
                      className="h-9 shrink-0 gap-1.5 bg-[#2563eb] px-4 text-[13px] font-semibold text-white hover:bg-[#1d4ed8]"
                    >
                      <KeyRound className="size-4" />
                      <span>
                        {isEn ? "Configure API Key" : "Cấu hình API Key"}
                      </span>
                    </Button>
                  </div>
                )}

                <div className="mt-6">
                  <p className="mb-2.5 text-[12.5px] font-medium text-[#5d5f60] dark:text-muted-foreground">
                    {isEn
                      ? "Suggested myoffice prompts"
                      : "Gợi ý nhanh với dữ liệu myoffice"}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {STARTER_PROMPTS[chatLang].map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => handleStarterClick(item)}
                        className="group flex flex-col justify-between gap-1.5 rounded-xl border border-[#e6e2d8] bg-white p-3.5 text-left transition-colors hover:border-[#b88d3e] hover:bg-[#fcf9f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35 dark:border-border dark:bg-card dark:hover:border-[#b88d3e]/60 dark:hover:bg-muted/40"
                      >
                        <span className="text-[13.5px] font-semibold text-[#1a1409] group-hover:text-[#6d4d13] dark:text-foreground dark:group-hover:text-[#deb975]">
                          {item.title}
                        </span>
                        <span className="line-clamp-2 text-[12px] leading-relaxed text-[#5d5f60] dark:text-muted-foreground">
                          {item.prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Active Message Feed */
              <div className="space-y-5">
                {activeThreadTitle && (
                  <div className="border-b border-[#ece7dc] pb-2.5 dark:border-border">
                    <h1 className="truncate text-[16px] font-semibold text-[#1a1409] dark:text-foreground">
                      {activeThreadTitle}
                    </h1>
                  </div>
                )}

                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const isCurrentlyStreaming =
                    isStreaming && streamingMessageId === msg.id;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] sm:max-w-[78%]">
                          <div className="rounded-2xl rounded-tr-sm border border-[#e6ce9e] bg-[#f6ebd5]/80 px-4 py-3 text-[14px] leading-[1.6] text-[#1a1409] dark:border-[#855f1b]/55 dark:bg-[#2b200c] dark:text-zinc-100">
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="mb-2 flex flex-wrap gap-1.5">
                                {msg.attachments.map((att, idx) => (
                                  <span
                                    key={`${att.name}-${idx}`}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-[#e6ce9e] bg-white/85 px-2 py-1 text-[11.5px] font-medium text-[#6d4d13] dark:border-[#855f1b]/50 dark:bg-zinc-900 dark:text-[#deb975]"
                                  >
                                    {att.mimeType.startsWith("image/") ? (
                                      <ImageIcon className="size-3.5 shrink-0" />
                                    ) : (
                                      <FileText className="size-3.5 shrink-0" />
                                    )}
                                    <span className="max-w-[160px] truncate">
                                      {att.name}
                                    </span>
                                    <span className="text-[10.5px] opacity-75 tabular-nums">
                                      {formatFileSize(att.size)}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}

                            {msg.projectFiles && msg.projectFiles.length > 0 && (
                              <div className="mb-2 flex flex-wrap gap-1.5">
                                {msg.projectFiles.map((pf) => (
                                  <span
                                    key={`pf-${pf.id}`}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-[#e6ce9e] bg-white/90 px-2 py-0.5 text-[11px] font-medium text-[#6d4d13] dark:border-[#855f1b]/60 dark:bg-zinc-900 dark:text-[#deb975]"
                                  >
                                    <Layers className="size-3 shrink-0" />
                                    <span className="max-w-[180px] truncate">
                                      {pf.name}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}

                            {msg.content && (
                              <p className="break-words whitespace-pre-wrap">
                                {msg.content}
                              </p>
                            )}
                          </div>
                          <p className="mt-1 pr-1 text-right text-[11px] text-[#7a6b52] tabular-nums dark:text-muted-foreground">
                            {formatRelativeTime(msg.createdAt, chatLang)}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 inline-flex size-7.5 shrink-0 items-center justify-center rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b] dark:border-[#855f1b]/50 dark:bg-[#2b200c] dark:text-[#deb975]"
                      >
                        <Sparkles className="size-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        {msg.toolEvents && msg.toolEvents.length > 0 && (
                          <ToolEventsPanel
                            events={msg.toolEvents}
                            isEn={isEn}
                            fallbackProjectId={selectedProjectId}
                          />
                        )}

                        <div className="rounded-2xl rounded-tl-sm border border-[#e6e2d8] bg-white px-4 py-3 dark:border-border dark:bg-card">
                          {msg.content ? (
                            <MarkdownMessage
                              content={msg.content}
                              isStreaming={isCurrentlyStreaming}
                            />
                          ) : isCurrentlyStreaming ? (
                            <div className="flex items-center gap-2 text-[13px] text-[#6b6b6b] dark:text-muted-foreground">
                              <Loader2 className="size-3.5 animate-spin text-[#855f1b] dark:text-[#deb975]" />
                              <span>
                                {isEn ? "Thinking..." : "Đang phân tích..."}
                              </span>
                            </div>
                          ) : null}

                          {msg.sources && msg.sources.length > 0 && (
                            <SourcesCitationSection
                              sources={msg.sources}
                              isEn={isEn}
                            />
                          )}
                        </div>

                        {!isCurrentlyStreaming && msg.content.trim() && (
                          <div className="mt-1.5 flex items-center gap-2 pl-1">
                            <button
                              type="button"
                              onClick={() => void handleCopyAssistant(msg)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[#6b6b6b] transition-colors hover:bg-[#ece7dc]/70 hover:text-[#1a1409] dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground"
                            >
                              {copiedMessageId === msg.id ? (
                                <>
                                  <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>{isEn ? "Copied" : "Đã chép"}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" />
                                  <span>{isEn ? "Copy" : "Sao chép"}</span>
                                </>
                              )}
                            </button>
                            <span className="text-[11px] text-[#7a6b52] tabular-nums dark:text-muted-foreground">
                              {formatRelativeTime(msg.createdAt, chatLang)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Thread Action Approvals */}
                {approvals.length > 0 && (
                  <div className="space-y-2 pl-0 sm:pl-10">
                    {approvals.map((approval) => (
                      <ActionApprovalCard
                        key={approval.id}
                        approval={approval}
                        fallbackProjectId={selectedProjectId}
                        onUpdated={(updated) =>
                          setApprovals((prev) => upsertApproval(prev, updated))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Inline Stream Error Alert */}
            {streamError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-[13px] text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">
                          {streamError.isKeyRelated
                            ? isEn
                              ? "API key authentication failed"
                              : "Lỗi xác thực API key"
                            : streamError.isQuotaRelated
                              ? isEn
                                ? "Provider quota or rate limit reached"
                                : "Hết hạn mức hoặc vượt giới hạn gọi API"
                              : streamError.isModelRelated
                                ? isEn
                                  ? "Selected model is unavailable"
                                  : "Model đã chọn không khả dụng"
                                : isEn
                                  ? "AI provider returned an error"
                                  : "Nhà cung cấp AI trả về lỗi"}
                        </p>
                        {streamError.code && (
                          <span className="rounded border border-red-200 bg-white px-1.5 py-0.2 font-mono text-[11px] text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                            {streamError.code}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 break-words text-[12.5px] leading-relaxed text-red-800 dark:text-red-200">
                        {streamError.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStreamError(null)}
                    aria-label={isEn ? "Dismiss error" : "Đóng thông báo lỗi"}
                    className="shrink-0 rounded p-1 text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 pl-6.5">
                  {(streamError.isKeyRelated ||
                    streamError.isQuotaRelated ||
                    !hasActiveProviderKey) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setKeyDialogOpen(true)}
                      className="h-7.5 gap-1.5 border-red-300 bg-white px-2.5 text-[12px] font-medium text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                    >
                      <KeyRound className="size-3.5" />
                      <span>{isEn ? "Open API Keys" : "Mở API Keys"}</span>
                    </Button>
                  )}

                  {streamError.isModelRelated &&
                    modelResolution.recommendedModel &&
                    modelResolution.recommendedModel !== selectedModel && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          handleSelectModel(
                            selectedProvider,
                            modelResolution.recommendedModel!,
                            false,
                          );
                          setStreamError(null);
                        }}
                        className="h-7.5 bg-[#2563eb] px-3 text-[12px] font-semibold text-white hover:bg-[#1d4ed8]"
                      >
                        {isEn
                          ? `Use ${getModelLabel(providers, selectedProvider, modelResolution.recommendedModel)}`
                          : `Dùng ${getModelLabel(providers, selectedProvider, modelResolution.recommendedModel)}`}
                      </Button>
                    )}

                  {(streamError.isModelRelated ||
                    streamError.isQuotaRelated) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setModelPickerOpen(true)}
                      className="h-7.5 border-red-300 bg-white px-2.5 text-[12px] font-medium text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                    >
                      <span>{isEn ? "Switch model" : "Đổi model khác"}</span>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Composer Bar */}
        <footer className="shrink-0 border-t border-[#ece7dc] bg-white px-3 py-3 sm:px-6 dark:border-border dark:bg-card">
          <div className="mx-auto w-full max-w-[820px]">
            {/* Attached Project & Project Files Context Bar + Quick Presets */}
            {(activeContextProject || selectedProjectFiles.length > 0) && (
              <div className="mb-2 space-y-1.5 rounded-xl border border-[#e6ce9e] bg-[#fdf8ec]/75 px-3 py-2 dark:border-[#855f1b]/50 dark:bg-[#2b200c]/45">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeContextProject && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#d6b779] bg-white px-2 py-0.5 text-[11.5px] font-semibold text-[#6d4d13] dark:border-[#855f1b]/70 dark:bg-zinc-900 dark:text-[#deb975]">
                      <FolderKanban className="size-3.5 shrink-0" />
                      <span className="max-w-[200px] truncate">
                        {activeContextProject.projectCode} · {activeContextProject.name}
                      </span>
                      <Link
                        to={`/projects/${activeContextProject.id}?tab=quotations`}
                        title={
                          isEn
                            ? "Open Project Quotations & BOQ"
                            : "Mở tab Báo giá & Dự toán dự án"
                        }
                        className="rounded p-0.5 text-[#2563eb] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50"
                      >
                        <ExternalLink className="size-3" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleSelectContextProject(null)}
                        aria-label={isEn ? "Clear project context" : "Bỏ chọn dự án"}
                        className="rounded p-0.5 hover:bg-black/10"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )}

                  {selectedProjectFiles.map((file) => {
                    const displayName = file.originalName || file.name;
                    const tag = getProjectFileFormatTag(displayName);
                    return (
                      <span
                        key={`ctx-file-${file.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#e6e2d8] bg-white px-2 py-0.5 text-[11.5px] font-medium text-[#1a1409] dark:border-border dark:bg-card dark:text-foreground"
                      >
                        <span className="rounded bg-[#f6ebd5] px-1 py-0.2 text-[10px] font-bold text-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]">
                          {tag}
                        </span>
                        <span className="max-w-[160px] truncate">{displayName}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleProjectContextFile(file.id)}
                          aria-label={isEn ? `Detach ${displayName}` : `Gỡ ${displayName}`}
                          className="rounded p-0.5 text-[#6b6b6b] hover:bg-black/10 dark:text-muted-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>

                {/* Quick Quotation / Addendum Prompt Presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-medium text-[#7a6b52] dark:text-muted-foreground">
                    {isEn ? "Quick prompts:" : "Gợi ý nhanh:"}
                  </span>
                  {PROJECT_CONTEXT_PRESETS[chatLang].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => {
                        setComposerText(preset.prompt);
                        textareaRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e6ce9e] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#6d4d13] transition-colors hover:border-[#b88d3e] hover:bg-[#f6ebd5]/60 dark:border-[#855f1b]/60 dark:bg-zinc-900 dark:text-[#deb975] dark:hover:bg-[#2b200c]"
                    >
                      <Sparkles className="size-2.5 shrink-0" />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pendingAttachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-lg border border-[#e6e2d8] bg-[#faf8f4] py-1 pr-1.5 pl-2 text-[12px] text-[#1a1409] dark:border-border dark:bg-muted/60 dark:text-foreground"
                  >
                    {att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="size-7 rounded object-cover"
                      />
                    ) : (
                      <FileText className="size-4 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
                    )}
                    <div className="min-w-0">
                      <p className="max-w-[150px] truncate font-medium leading-tight">
                        {att.name}
                      </p>
                      <p className="text-[10.5px] text-[#6b6b6b] tabular-nums dark:text-muted-foreground">
                        {formatFileSize(att.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(att.id)}
                      aria-label={
                        isEn ? `Remove ${att.name}` : `Gỡ tệp ${att.name}`
                      }
                      className="rounded p-1 text-[#6b6b6b] hover:bg-[#e6e2d8]/70 hover:text-[#1a1409] dark:text-muted-foreground dark:hover:bg-muted"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="relative flex items-end gap-2 rounded-xl border border-[#d9d4c7] bg-[#faf8f4]/70 p-2 transition-colors focus-within:border-[#b88d3e] focus-within:bg-white dark:border-input dark:bg-background">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,application/pdf,.txt,.md,.markdown,.csv,.json,.xml,.yaml,.yml,.log,.tsv"
                onChange={handleFileInputChange}
                className="hidden"
              />

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={isStreaming || pendingAttachments.length >= MAX_ATTACHMENTS}
                onClick={() => fileInputRef.current?.click()}
                aria-label={
                  isEn
                    ? "Attach files (images, PDF, text, CSV, Markdown, JSON)"
                    : "Đính kèm tệp (ảnh, PDF, text, CSV, Markdown, JSON)"
                }
                title={
                  isEn
                    ? "Attach files (max 4 files, 5 MB each)"
                    : "Đính kèm tệp (tối đa 4 tệp, mỗi tệp 5 MB)"
                }
                className="size-8.5 shrink-0 text-[#5d5f60] hover:bg-[#f6ebd5] hover:text-[#6d4d13] dark:text-muted-foreground dark:hover:bg-muted"
              >
                <Paperclip className="size-4" />
              </Button>

              {/* Project & Project-Files Picker Popover */}
              <div ref={projectPickerRef} className="relative shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isStreaming}
                  onClick={handleToggleProjectPicker}
                  aria-expanded={projectPickerOpen}
                  title={
                    isEn
                      ? "Attach Project & DWG/PDF/Excel files"
                      : "Chọn Dự án & tệp bản vẽ DWG/PDF/Excel"
                  }
                  className={cn(
                    "h-8.5 gap-1.5 px-2 text-[12px] font-medium",
                    selectedProjectId
                      ? "border border-[#e6ce9e] bg-[#fdf8ec] text-[#6d4d13] hover:bg-[#f6ebd5] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]"
                      : "text-[#5d5f60] hover:bg-[#f6ebd5] hover:text-[#6d4d13] dark:text-muted-foreground dark:hover:bg-muted",
                  )}
                >
                  <FolderKanban className="size-4 shrink-0" />
                  <span className="hidden max-w-[110px] truncate sm:inline">
                    {activeContextProject
                      ? activeContextProject.projectCode
                      : isEn
                        ? "Project"
                        : "Dự án"}
                  </span>
                  {selectedProjectFileIds.length > 0 && (
                    <span className="rounded-full bg-[#855f1b] px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums dark:bg-[#deb975] dark:text-[#1a1409]">
                      {selectedProjectFileIds.length}
                    </span>
                  )}
                </Button>

                {projectPickerOpen && (
                  <div className="absolute bottom-full left-0 z-40 mb-2 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[#e6e2d8] bg-white shadow-[0_14px_34px_-10px_rgba(26,20,9,0.22)] dark:border-border dark:bg-popover">
                    <div className="flex items-center justify-between gap-2 border-b border-[#ece7dc] bg-[#fcfbf8] px-3 py-2.5 dark:border-border dark:bg-card">
                      <span className="text-[12.5px] font-semibold text-[#1a1409] dark:text-foreground">
                        {isEn
                          ? "Project & Files Context (DWG / Docs)"
                          : "Ngữ cảnh Dự án & Tệp (DWG / Tài liệu)"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setProjectPickerOpen(false)}
                        aria-label={isEn ? "Close picker" : "Đóng"}
                        className="rounded p-1 text-[#6b6b6b] hover:bg-black/5 dark:text-muted-foreground"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>

                    <div className="space-y-3 p-3">
                      {/* Project Selector */}
                      <div className="space-y-1">
                        <label
                          htmlFor="chat-project-context-select"
                          className="text-[11.5px] font-medium text-[#5d5f60] dark:text-muted-foreground"
                        >
                          {isEn ? "Active project" : "Chọn dự án"}
                        </label>
                        {projectsLoading ? (
                          <div className="flex items-center gap-2 py-1.5 text-xs text-[#64748b]">
                            <Loader2 className="size-3.5 animate-spin" />
                            <span>{isEn ? "Loading projects..." : "Đang tải dự án..."}</span>
                          </div>
                        ) : (
                          <select
                            id="chat-project-context-select"
                            value={selectedProjectId ?? ""}
                            onChange={(e) =>
                              handleSelectContextProject(
                                e.target.value ? Number(e.target.value) : null,
                              )
                            }
                            className="h-8.5 w-full rounded-lg border border-[#d9d4c7] bg-white px-2.5 text-xs text-[#1a1409] outline-none focus:border-[#b88d3e] dark:border-border dark:bg-background dark:text-foreground"
                          >
                            <option value="">
                              {isEn ? "— None (general workspace) —" : "— Không chọn dự án —"}
                            </option>
                            {projectsList.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.projectCode} — {p.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {/* Project Files Selection + Direct Upload */}
                      {selectedProjectId && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-medium text-[#5d5f60] dark:text-muted-foreground">
                              {isEn
                                ? `Project files (${selectedProjectFileIds.length}/${MAX_CHAT_PROJECT_FILES} selected)`
                                : `Tệp dự án (${selectedProjectFileIds.length}/${MAX_CHAT_PROJECT_FILES} đã chọn)`}
                            </span>
                            <div>
                              <input
                                ref={projectUploadInputRef}
                                type="file"
                                multiple
                                accept={CHAT_PROJECT_FILE_ACCEPT}
                                onChange={(e) => {
                                  if (e.target.files) {
                                    void handleUploadProjectContextFiles(e.target.files);
                                  }
                                }}
                                className="sr-only"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={uploadingProjectFiles}
                                onClick={() => projectUploadInputRef.current?.click()}
                                className="h-7 gap-1 border-[#b88d3e] bg-[#fdf8ec] px-2 text-[11px] font-semibold text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]"
                              >
                                {uploadingProjectFiles ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Upload className="size-3" />
                                )}
                                <span>{isEn ? "Upload DWG/Doc" : "Tải tệp lên DA"}</span>
                              </Button>
                            </div>
                          </div>

                          <div className="relative">
                            <Search
                              aria-hidden="true"
                              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#7a6b52] dark:text-muted-foreground"
                            />
                            <Input
                              type="search"
                              value={projectFileSearch}
                              onChange={(e) => setProjectFileSearch(e.target.value)}
                              placeholder={
                                isEn ? "Filter DWG, DXF, PDF, XLSX..." : "Tìm DWG, DXF, PDF, XLSX..."
                              }
                              className="h-8 bg-white pl-8 text-xs dark:bg-background"
                            />
                          </div>

                          {projectFilesLoading ? (
                            <div className="flex items-center gap-2 py-4 text-xs text-[#64748b]">
                              <Loader2 className="size-3.5 animate-spin" />
                              <span>{isEn ? "Loading files..." : "Đang tải tệp..."}</span>
                            </div>
                          ) : filteredProjectContextFiles.length === 0 ? (
                            <p className="rounded-lg border border-[#ece7dc] bg-[#faf8f4] px-3 py-3 text-center text-[11.5px] text-[#64748b] dark:border-border dark:bg-muted/30 dark:text-muted-foreground">
                              {isEn
                                ? "No files found in this project yet. Upload one above."
                                : "Dự án chưa có tệp nào phù hợp. Nhấn Tải tệp lên DA ở trên."}
                            </p>
                          ) : (
                            <div className="max-h-[180px] divide-y divide-[#f1f0ec] overflow-y-auto rounded-lg border border-[#e6e4de] dark:divide-border dark:border-border">
                              {filteredProjectContextFiles.map((file) => {
                                const checked = selectedProjectFileIds.includes(file.id);
                                const displayName = file.originalName || file.name;
                                const tag = getProjectFileFormatTag(displayName);
                                return (
                                  <button
                                    key={file.id}
                                    type="button"
                                    onClick={() => handleToggleProjectContextFile(file.id)}
                                    className={cn(
                                      "flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[12px] transition-colors",
                                      checked
                                        ? "bg-[#fdf8ec] dark:bg-[#2b200c]/55"
                                        : "hover:bg-[#faf8f4] dark:hover:bg-muted/40",
                                    )}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className={cn(
                                          "grid size-3.5 shrink-0 place-items-center rounded border",
                                          checked
                                            ? "border-[#855f1b] bg-[#855f1b] text-white dark:border-[#deb975] dark:bg-[#deb975] dark:text-[#1a1409]"
                                            : "border-[#cbd5e1] bg-white dark:border-zinc-600 dark:bg-zinc-900",
                                        )}
                                      >
                                        {checked && <Check className="size-2.5" />}
                                      </span>
                                      {tag === "XLSX" || tag === "CSV" ? (
                                        <FileSpreadsheet className="size-3.5 shrink-0 text-emerald-600" />
                                      ) : tag === "DWG" || tag === "DXF" ? (
                                        <Layers className="size-3.5 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
                                      ) : tag === "IMG" ? (
                                        <ImageIcon className="size-3.5 shrink-0 text-[#64748b]" />
                                      ) : (
                                        <FileText className="size-3.5 shrink-0 text-[#2563eb]" />
                                      )}
                                      <span className="truncate font-medium text-[#1a1409] dark:text-foreground">
                                        {displayName}
                                      </span>
                                    </span>
                                    <span className="shrink-0 text-[10.5px] text-[#64748b] tabular-nums dark:text-muted-foreground">
                                      {tag} · {file.size}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <textarea
                ref={textareaRef}
                rows={1}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handleComposerPaste}
                placeholder={
                  isEn
                    ? `Ask ${activeProviderShort} (${activeModelLabel})...`
                    : `Nhập yêu cầu cho ${activeProviderShort} (${activeModelLabel})...`
                }
                className="max-h-44 min-h-[34px] flex-1 resize-none bg-transparent py-1.5 text-[14px] leading-relaxed text-[#1a1409] outline-none placeholder:text-[#7a6b52] dark:text-foreground dark:placeholder:text-muted-foreground"
              />

              {isStreaming ? (
                <Button
                  type="button"
                  size="icon-sm"
                  onClick={handleStopStreaming}
                  aria-label={isEn ? "Stop generating" : "Dừng phản hồi"}
                  title={isEn ? "Stop generating" : "Dừng phản hồi"}
                  className="size-8.5 shrink-0 rounded-lg bg-[#1a1409] text-white hover:bg-[#2b200c] dark:bg-zinc-100 dark:text-zinc-950"
                >
                  <Square className="size-3.5 fill-current" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="icon-sm"
                  disabled={!canSend}
                  onClick={() => void handleSendMessage()}
                  aria-label={isEn ? "Send message" : "Gửi tin nhắn"}
                  title={isEn ? "Send message" : "Gửi tin nhắn"}
                  className="size-8.5 shrink-0 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] disabled:bg-[#cbd5e1] disabled:text-white dark:disabled:bg-muted dark:disabled:text-muted-foreground"
                >
                  <ArrowUp className="size-4" />
                </Button>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px] text-[#7a6b52] dark:text-muted-foreground">
              <span>
                {isEn
                  ? "Enter to send · Shift+Enter for new line · Up to 4 files (5 MB each)"
                  : "Enter để gửi · Shift+Enter xuống dòng · Tối đa 4 tệp (5 MB/tệp)"}
              </span>

              <button
                type="button"
                onClick={() => setKeyDialogOpen(true)}
                className="inline-flex items-center gap-1.5 font-medium hover:text-[#6d4d13] hover:underline dark:hover:text-[#deb975]"
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    activeEphemeralKey
                      ? "bg-amber-500"
                      : activeProviderObj.hasKey
                        ? "bg-emerald-500"
                        : "bg-slate-400",
                  )}
                />
                <span>
                  {activeEphemeralKey
                    ? isEn
                      ? `Session key (${maskApiKeyHint(activeEphemeralKey)})`
                      : `Key tạm phiên (${maskApiKeyHint(activeEphemeralKey)})`
                    : activeProviderObj.hasKey
                      ? isEn
                        ? `Saved key${activeProviderObj.keyHint ? ` (${activeProviderObj.keyHint})` : ""}`
                        : `BYOK đã lưu${activeProviderObj.keyHint ? ` (${activeProviderObj.keyHint})` : ""}`
                      : isEn
                        ? "No API key configured"
                        : "Chưa cấu hình API key"}
                </span>
              </button>
            </div>
          </div>
        </footer>
      </section>

      {/* BYOK API Key Vault Dialog */}
      <ApiKeyVaultDialog
        open={keyDialogOpen}
        onOpenChange={setKeyDialogOpen}
        providers={providers}
        ephemeralKeys={ephemeralKeys}
        useEphemeralMode={useEphemeralMode}
        onUseEphemeralModeChange={setUseEphemeralMode}
        onSetEphemeralKey={handleSetEphemeralKey}
        onProviderKeyUpdated={handleProviderKeyUpdated}
      />
    </div>
  );
}
