import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  History,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
  Wrench,
  X,
} from "lucide-react";
import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/features/Language/LanguageContext";
import { AiActionCard } from "./AiActionCard";
import { useAiCopilot } from "./AiContextProvider";
import {
  getConversation,
  listConversations,
  streamAiChat,
} from "./aiStreamClient";
import {
  formatToolName,
  isAiProviderId,
  type AiActionProposal,
  type AiConversationSummary,
  type AiToolChip,
  type AiUiMessage,
} from "./aiTypes";

const XL_MEDIA_QUERY = "(min-width: 1280px)";

const STARTER_PROMPTS_VI = [
  "Tóm tắt các dự án hiện tại",
  "Tạo thư mục chuẩn cho dự án này",
  "Tạo 3 task kiểm tra tiến độ",
  "Liệt kê hồ sơ và bản vẽ gần đây",
];

const STARTER_PROMPTS_EN = [
  "Summarize current projects",
  "Create standard folders for this project",
  "Create 3 progress inspection tasks",
  "List recent files and drawings",
];

function subscribeXlDesktop(callback: () => void) {
  const mql = window.matchMedia(XL_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getXlDesktopSnapshot(): boolean {
  return typeof window !== "undefined"
    ? window.matchMedia(XL_MEDIA_QUERY).matches
    : true;
}

function useIsXlDesktop(): boolean {
  return useSyncExternalStore(
    subscribeXlDesktop,
    getXlDesktopSnapshot,
    () => true,
  );
}

function renderInlineFormatting(line: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={match.index} className="font-semibold text-[#1a1409]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={match.index}
          className="rounded bg-[#f6f1e6] px-1 py-0.5 font-mono text-[12px] text-[#6d4d13]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts;
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#1a1409]">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={index} className="h-1" />;
        }
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span
                className="mt-2 size-1.5 shrink-0 rounded-full bg-[#b88d3e]"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 break-words">
                {renderInlineFormatting(bulletMatch[1])}
              </span>
            </div>
          );
        }
        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={index} className="flex items-start gap-1.5 pl-0.5">
              <span className="shrink-0 font-semibold text-[#855f1b] tabular-nums">
                {numberedMatch[1]}
              </span>
              <span className="min-w-0 flex-1 break-words">
                {renderInlineFormatting(numberedMatch[2])}
              </span>
            </div>
          );
        }
        return (
          <p key={index} className="break-words">
            {renderInlineFormatting(line)}
          </p>
        );
      })}
    </div>
  );
}

function ToolStatusList({
  tools,
  isEn,
}: {
  tools: AiToolChip[];
  isEn: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  if (tools.length === 0) return null;

  const runningCount = tools.filter((t) => t.status === "running").length;
  const errorCount = tools.filter((t) => t.status === "error").length;

  return (
    <div className="mb-2 rounded-lg border border-[#ece7dc] bg-[#faf8f4] text-[12px]">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[#5f5543] hover:text-[#1a1409]"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {runningCount > 0 ? (
            <Loader2
              className="size-3.5 shrink-0 animate-spin text-[#855f1b]"
              aria-hidden="true"
            />
          ) : errorCount > 0 ? (
            <AlertCircle
              className="size-3.5 shrink-0 text-[#c4242a]"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="size-3.5 shrink-0 text-[#1e7b4f]"
              aria-hidden="true"
            />
          )}
          <span className="truncate font-medium">
            {runningCount > 0
              ? isEn
                ? `Running ${formatToolName(tools[tools.length - 1].toolName, isEn)}...`
                : `Đang chạy ${formatToolName(tools[tools.length - 1].toolName, isEn)}...`
              : isEn
                ? `Checked ${tools.length} ${tools.length === 1 ? "tool" : "tools"}`
                : `Đã truy vấn ${tools.length} công cụ`}
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <ul className="space-y-1 border-t border-[#ece7dc] px-2.5 py-2">
          {tools.map((tool) => (
            <li
              key={tool.toolCallId}
              className="flex items-start gap-2 text-[11.5px]"
            >
              {tool.status === "running" ? (
                <Loader2
                  className="mt-0.5 size-3 shrink-0 animate-spin text-[#855f1b]"
                  aria-hidden="true"
                />
              ) : tool.status === "error" ? (
                <AlertCircle
                  className="mt-0.5 size-3 shrink-0 text-[#c4242a]"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 size-3 shrink-0 text-[#1e7b4f]"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <span className="font-medium text-[#1a1409]">
                  {formatToolName(tool.toolName, isEn)}
                </span>
                {tool.summary && (
                  <p className="mt-0.5 break-words text-[#6b6150]">
                    {tool.summary}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatRelativeTime(iso: string, isEn: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return isEn ? "Just now" : "Vừa xong";
  if (diffMin < 60) return isEn ? `${diffMin}m ago` : `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isEn ? `${diffHr}h ago` : `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  return isEn ? `${diffDay}d ago` : `${diffDay} ngày trước`;
}

export function AiCopilotDrawer() {
  const {
    isOpen,
    closeDrawer,
    pendingPrompt,
    clearPendingPrompt,
    provider,
    model,
    setProviderAndModel,
    providers,
    providersLoading,
    providersError,
    refreshProviders,
    context,
  } = useAiCopilot();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const isXlDesktop = useIsXlDesktop();

  const isEn = language.toLowerCase().startsWith("en");

  const [conversationId, setConversationId] = useState<number | undefined>(
    undefined,
  );
  const [messages, setMessages] = useState<AiUiMessage[]>([]);
  const [composerValue, setComposerValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);

  // History dropdown state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AiConversationSummary[]>(
    [],
  );
  const [loadingConversationId, setLoadingConversationId] = useState<
    number | null
  >(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const consumedPromptIdRef = useRef<number | null>(null);

  const selectedProviderInfo = useMemo(
    () => providers.find((item) => item.id === provider) ?? providers[0],
    [providers, provider],
  );

  const modelOptions = selectedProviderInfo?.models ?? [];

  const contextLabel = useMemo(() => {
    if (context.projectId) {
      return isEn ? `Project #${context.projectId}` : `Dự án #${context.projectId}`;
    }
    if (context.taskId) {
      return isEn ? `Task #${context.taskId}` : `Công việc #${context.taskId}`;
    }
    if (context.workflowId) {
      return isEn
        ? `Workflow: ${context.workflowId}`
        : `Quy trình: ${context.workflowId}`;
    }
    return isEn
      ? `Current page: ${context.route || "/"}`
      : `Trang hiện tại: ${context.route || "/"}`;
  }, [context, isEn]);

  // Close history popover on outside click / Escape
  useEffect(() => {
    if (!historyOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        historyRef.current &&
        event.target instanceof Node &&
        !historyRef.current.contains(event.target)
      ) {
        setHistoryOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setHistoryOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [historyOpen]);

  // Auto-scroll message feed when new deltas arrive
  useEffect(() => {
    if (!shouldAutoScrollRef.current || !feedRef.current) return;
    feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [messages]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 80;
  };

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((msg) =>
        msg.isStreaming ? { ...msg, isStreaming: false } : msg,
      ),
    );
  }, []);

  const startNewChat = useCallback(() => {
    stopStreaming();
    setConversationId(undefined);
    setMessages([]);
    setHistoryOpen(false);
  }, [stopStreaming]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await listConversations();
      setConversations(Array.isArray(res.items) ? res.items : []);
    } catch (err: unknown) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not load chat history"
            : "Không thể tải lịch sử hội thoại",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [isEn]);

  const toggleHistory = () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next) {
      void loadHistory();
    }
  };

  const handleSelectConversation = async (id: number) => {
    stopStreaming();
    setLoadingConversationId(id);
    try {
      const detail = await getConversation(id);
      setConversationId(detail.id);
      if (isAiProviderId(detail.provider) && detail.model) {
        setProviderAndModel(detail.provider, detail.model);
      }

      const hydrated: AiUiMessage[] = detail.messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          id: `srv-${m.id}`,
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
          createdAt: m.createdAt,
        }));

      // Attach historical action proposals onto the latest assistant message (or create a dedicated host bubble)
      if (Array.isArray(detail.proposals) && detail.proposals.length > 0) {
        let lastAssistantIdx = -1;
        for (let i = hydrated.length - 1; i >= 0; i -= 1) {
          if (hydrated[i].role === "assistant") {
            lastAssistantIdx = i;
            break;
          }
        }
        if (lastAssistantIdx >= 0) {
          hydrated[lastAssistantIdx] = {
            ...hydrated[lastAssistantIdx],
            proposals: detail.proposals,
          };
        } else {
          hydrated.push({
            id: `srv-proposals-${detail.id}`,
            role: "assistant",
            content: "",
            proposals: detail.proposals,
          });
        }
      }

      setMessages(hydrated);
      setHistoryOpen(false);
      shouldAutoScrollRef.current = true;
    } catch (err: unknown) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not open conversation"
            : "Không thể mở hội thoại",
      );
    } finally {
      setLoadingConversationId(null);
    }
  };

  const updateProposalInMessages = useCallback(
    (updated: AiActionProposal) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (!msg.proposals || msg.proposals.length === 0) return msg;
          const hasMatch = msg.proposals.some((p) => p.id === updated.id);
          if (!hasMatch) return msg;
          return {
            ...msg,
            proposals: msg.proposals.map((p) =>
              p.id === updated.id ? updated : p,
            ),
          };
        }),
      );
    },
    [],
  );

  const dispatchMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isStreaming) return;

      const userMsgId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const assistantMsgId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      shouldAutoScrollRef.current = true;
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: "user", content: text },
        {
          id: assistantMsgId,
          role: "assistant",
          content: "",
          tools: [],
          proposals: [],
          isStreaming: true,
        },
      ]);
      setComposerValue("");
      setIsStreaming(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        await streamAiChat(
          {
            conversationId,
            message: text,
            provider,
            model,
            context,
          },
          {
            signal: controller.signal,
            onEvent: (event) => {
              switch (event.type) {
                case "meta": {
                  setConversationId(event.data.conversationId);
                  break;
                }
                case "text_delta": {
                  const delta = event.data.delta || "";
                  if (!delta) break;
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMsgId
                        ? { ...msg, content: msg.content + delta }
                        : msg,
                    ),
                  );
                  break;
                }
                case "tool_status": {
                  const chip = event.data;
                  setMessages((prev) =>
                    prev.map((msg) => {
                      if (msg.id !== assistantMsgId) return msg;
                      const currentTools = msg.tools ?? [];
                      const exists = currentTools.some(
                        (t) => t.toolCallId === chip.toolCallId,
                      );
                      const nextTools = exists
                        ? currentTools.map((t) =>
                            t.toolCallId === chip.toolCallId
                              ? { ...t, ...chip }
                              : t,
                          )
                        : [...currentTools, chip];
                      return { ...msg, tools: nextTools };
                    }),
                  );
                  break;
                }
                case "action_proposal": {
                  const proposal = event.data;
                  setMessages((prev) =>
                    prev.map((msg) => {
                      if (msg.id !== assistantMsgId) return msg;
                      const current = msg.proposals ?? [];
                      const exists = current.some((p) => p.id === proposal.id);
                      return {
                        ...msg,
                        proposals: exists
                          ? current.map((p) =>
                              p.id === proposal.id ? proposal : p,
                            )
                          : [...current, proposal],
                      };
                    }),
                  );
                  break;
                }
                case "done": {
                  setConversationId(event.data.conversationId);
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMsgId
                        ? { ...msg, isStreaming: false }
                        : msg,
                    ),
                  );
                  break;
                }
                case "error": {
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMsgId
                        ? {
                            ...msg,
                            isStreaming: false,
                            error:
                              event.data.message ||
                              (isEn
                                ? "AI returned an error"
                                : "Trợ lý AI gặp lỗi khi phản hồi"),
                          }
                        : msg,
                    ),
                  );
                  break;
                }
              }
            },
          },
        );
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId ? { ...msg, isStreaming: false } : msg,
            ),
          );
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : isEn
              ? "Could not connect to AI Copilot"
              : "Không thể kết nối với Trợ lý AI";
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? { ...msg, isStreaming: false, error: message }
              : msg,
          ),
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId ? { ...msg, isStreaming: false } : msg,
          ),
        );
      }
    },
    [conversationId, context, isEn, isStreaming, model, provider],
  );

  // Consume prompts sent via Header search (Ctrl+K) or other triggers
  useEffect(() => {
    if (!isOpen || !pendingPrompt) return;
    if (consumedPromptIdRef.current === pendingPrompt.id) return;
    consumedPromptIdRef.current = pendingPrompt.id;
    clearPendingPrompt();
    void dispatchMessage(pendingPrompt.text);
  }, [clearPendingPrompt, dispatchMessage, isOpen, pendingPrompt]);

  // Abort active stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!isStreaming && composerValue.trim()) {
        void dispatchMessage(composerValue);
      }
    }
  };

  const handleProviderChange = (nextProvider: string | null) => {
    if (!nextProvider || !isAiProviderId(nextProvider)) return;
    const providerObj = providers.find((item) => item.id === nextProvider);
    const firstModel = providerObj?.models[0]?.id ?? model;
    setProviderAndModel(nextProvider, firstModel);
  };

  const handleModelChange = (nextModel: string | null) => {
    if (!nextModel) return;
    setProviderAndModel(provider, nextModel);
  };

  const starterPrompts = isEn ? STARTER_PROMPTS_EN : STARTER_PROMPTS_VI;
  const showUnconfiguredBanner =
    !providersLoading &&
    !providersError &&
    selectedProviderInfo &&
    !selectedProviderInfo.configured;

  const panelBody = (
    <div className="flex h-full min-h-0 flex-col bg-white text-[#1a1409]">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#ece7dc] bg-[#fcf9f2] px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#e6ce9e] bg-[#f6ebd5] text-[#855f1b]">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[14.5px] font-semibold tracking-tight text-[#1a1409]">
              {isEn ? "AI Copilot" : "Trợ lý AI"}
            </h2>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={startNewChat}
            title={isEn ? "New chat" : "Hội thoại mới"}
            aria-label={isEn ? "New chat" : "Hội thoại mới"}
            className="size-8 rounded-lg text-[#6d4d13] hover:bg-[#f6ebd5] hover:text-[#1a1409]"
          >
            <Plus className="size-4" />
          </Button>

          <div ref={historyRef} className="relative">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleHistory}
              title={isEn ? "Conversation history" : "Lịch sử hội thoại"}
              aria-label={isEn ? "Conversation history" : "Lịch sử hội thoại"}
              aria-expanded={historyOpen}
              className={`size-8 rounded-lg text-[#6d4d13] hover:bg-[#f6ebd5] hover:text-[#1a1409] ${
                historyOpen ? "bg-[#f6ebd5] text-[#1a1409]" : ""
              }`}
            >
              <History className="size-4" />
            </Button>

            {historyOpen && (
              <div
                role="dialog"
                aria-label={isEn ? "Chat history" : "Lịch sử hội thoại"}
                className="absolute top-10 right-0 z-50 w-72 overflow-hidden rounded-xl border border-[#e6e4de] bg-white shadow-[0_12px_32px_-8px_rgba(26,20,9,0.16)]"
              >
                <div className="flex items-center justify-between border-b border-[#ece7dc] bg-[#fcf9f2] px-3 py-2">
                  <span className="text-[12.5px] font-semibold text-[#1a1409]">
                    {isEn ? "Recent chats" : "Hội thoại gần đây"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadHistory()}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#855f1b] hover:text-[#6d4d13]"
                  >
                    <RefreshCw
                      className={`size-3 ${historyLoading ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>{isEn ? "Refresh" : "Làm mới"}</span>
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto p-1.5">
                  {historyLoading && (
                    <div className="flex items-center justify-center gap-2 py-6 text-[12.5px] text-[#6b6150]">
                      <Loader2 className="size-4 animate-spin text-[#855f1b]" />
                      <span>{isEn ? "Loading..." : "Đang tải..."}</span>
                    </div>
                  )}

                  {!historyLoading && historyError && (
                    <div className="p-3 text-center text-[12px] text-[#b91c1c]">
                      <p>{historyError}</p>
                    </div>
                  )}

                  {!historyLoading &&
                    !historyError &&
                    conversations.length === 0 && (
                      <div className="flex flex-col items-center gap-1.5 py-6 text-center text-[12px] text-[#6b6150]">
                        <MessageSquare className="size-4 text-[#b88d3e]" />
                        <span>
                          {isEn
                            ? "No saved conversations yet"
                            : "Chưa có hội thoại nào"}
                        </span>
                      </div>
                    )}

                  {!historyLoading &&
                    !historyError &&
                    conversations.map((item) => {
                      const isActive = item.id === conversationId;
                      const isLoadingThis = loadingConversationId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={loadingConversationId !== null}
                          onClick={() => void handleSelectConversation(item.id)}
                          className={`flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            isActive
                              ? "bg-[#fcf9f2] text-[#6d4d13]"
                              : "hover:bg-[#faf8f4]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12.5px] font-medium text-[#1a1409]">
                              {item.title ||
                                (isEn
                                  ? `Conversation #${item.id}`
                                  : `Hội thoại #${item.id}`)}
                            </span>
                            {isLoadingThis && (
                              <Loader2 className="size-3 shrink-0 animate-spin text-[#855f1b]" />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6b6150]">
                            <span className="truncate">{item.model}</span>
                            <span className="shrink-0 tabular-nums">
                              {formatRelativeTime(item.updatedAt, isEn)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={closeDrawer}
            title={isEn ? "Close" : "Đóng"}
            aria-label={isEn ? "Close AI Copilot" : "Đóng Trợ lý AI"}
            className="size-8 rounded-lg text-[#5f5543] hover:bg-[#f6ebd5] hover:text-[#1a1409]"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {/* Compact Provider & Model Bar */}
      <div className="shrink-0 space-y-2 border-b border-[#ece7dc] bg-[#faf8f4] px-3.5 py-2.5">
        <div className="grid grid-cols-2 gap-2">
          <Select value={provider} onValueChange={handleProviderChange}>
            <SelectTrigger
              size="sm"
              aria-label={isEn ? "AI provider" : "Nhà cung cấp AI"}
              className="h-8 w-full border-[#e2dccf] bg-white px-2.5 text-[12px]"
            >
              <SelectValue>
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${
                      selectedProviderInfo?.configured
                        ? "bg-[#1e7b4f]"
                        : "bg-[#d97706]"
                    }`}
                  />
                  <span className="truncate">
                    {selectedProviderInfo?.label || provider}
                  </span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {providers.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span
                    className={`size-2 shrink-0 rounded-full ${
                      item.configured ? "bg-[#1e7b4f]" : "bg-[#d97706]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={model} onValueChange={handleModelChange}>
            <SelectTrigger
              size="sm"
              aria-label={isEn ? "AI model" : "Mô hình AI"}
              className="h-8 w-full border-[#e2dccf] bg-white px-2.5 text-[12px]"
            >
              <SelectValue>
                <span className="truncate">
                  {modelOptions.find((m) => m.id === model)?.label || model}
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {modelOptions.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Context Pill Row */}
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-0.5 text-[#6d4d13]">
            <Compass className="size-3 shrink-0 text-[#855f1b]" aria-hidden="true" />
            <span className="truncate font-medium">{contextLabel}</span>
          </span>

          <span className="shrink-0 rounded-full border border-[#e2dccf] bg-white px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#5f5543]">
            {context.language || (isEn ? "en" : "vi")}
          </span>
        </div>

        {/* Graceful Status Banners */}
        {providersError && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-2.5 py-2 text-[11.5px] text-[#92400e]">
            <div className="flex items-start gap-1.5">
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {isEn
                  ? "AI backend is currently unreachable. Check server connection."
                  : "Chưa kết nối được máy chủ AI. Hãy kiểm tra dịch vụ backend."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshProviders()}
              className="shrink-0 font-semibold underline hover:text-[#78350f]"
            >
              {isEn ? "Retry" : "Thử lại"}
            </button>
          </div>
        )}

        {showUnconfiguredBanner && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-2 text-[11.5px] text-[#6d4d13]">
            <div className="flex items-start gap-1.5">
              <Settings2
                className="mt-0.5 size-3.5 shrink-0 text-[#855f1b]"
                aria-hidden="true"
              />
              <span>
                {isEn
                  ? `${selectedProviderInfo.label} API key is not configured on the server yet.`
                  : `Chưa cấu hình API key cho ${selectedProviderInfo.label} trên máy chủ.`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate("/settings?section=ai")}
              className="shrink-0 font-semibold text-[#855f1b] underline hover:text-[#6d4d13]"
            >
              {isEn ? "Settings" : "Cài đặt"}
            </button>
          </div>
        )}
      </div>

      {/* Message Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-between gap-6">
            <div className="pt-4">
              <p className="text-[15px] font-semibold text-[#1a1409]">
                {isEn
                  ? "Ask or act on your workspace"
                  : "Tra cứu và thao tác nhanh trên công trình"}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#6b6150]">
                {isEn
                  ? "Copilot reads your current project context and previews every write action for your confirmation before executing."
                  : "Trợ lý AI hiểu ngữ cảnh trang hiện tại và luôn tạo thẻ xác nhận trước khi thực hiện mọi thao tác thay đổi dữ liệu."}
              </p>

              <div className="mt-4 space-y-2">
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#855f1b]">
                  {isEn ? "Suggested prompts" : "Gợi ý bắt đầu"}
                </p>
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void dispatchMessage(prompt)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#ece7dc] bg-[#fcfbf8] px-3 py-2.5 text-left text-[13px] font-medium text-[#1a1409] transition-colors hover:border-[#deb975] hover:bg-[#fcf9f2]"
                  >
                    <span>{prompt}</span>
                    <ArrowUp
                      className="size-3.5 shrink-0 rotate-45 text-[#855f1b]"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-[#ece7dc] bg-[#faf8f4] px-3 py-2 text-[11.5px] text-[#6b6150]">
              <Wrench className="size-3.5 shrink-0 text-[#855f1b]" aria-hidden="true" />
              <span>
                {isEn
                  ? "Tip: Press Ctrl/Cmd + K from anywhere to ask AI directly."
                  : "Mẹo: Nhấn Ctrl/Cmd + K bất kỳ lúc nào rồi gõ câu hỏi và Enter."}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-[#e6ce9e] bg-[#f6ebd5]/80 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#1a1409]">
                      <p className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col items-start">
                  <div className="w-full">
                    {msg.tools && msg.tools.length > 0 && (
                      <ToolStatusList tools={msg.tools} isEn={isEn} />
                    )}

                    {msg.content ? (
                      <FormattedMessageText text={msg.content} />
                    ) : msg.isStreaming ? (
                      <div className="inline-flex items-center gap-2 py-1 text-[13px] text-[#6b6150]">
                        <Loader2
                          className="size-3.5 animate-spin text-[#855f1b]"
                          aria-hidden="true"
                        />
                        <span>
                          {isEn ? "Thinking..." : "Đang phân tích..."}
                        </span>
                      </div>
                    ) : null}

                    {msg.isStreaming && msg.content && (
                      <span
                        className="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-[#b88d3e] align-middle"
                        aria-hidden="true"
                      />
                    )}

                    {msg.proposals &&
                      msg.proposals.map((proposal) => (
                        <AiActionCard
                          key={proposal.id}
                          proposal={proposal}
                          onUpdated={updateProposalInMessages}
                        />
                      ))}

                    {msg.error && (
                      <div
                        role="alert"
                        className="mt-2 flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12.5px] text-[#b91c1c]"
                      >
                        <AlertCircle
                          className="mt-0.5 size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="break-words">{msg.error}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Composer Footer */}
      <div className="shrink-0 border-t border-[#ece7dc] bg-[#fcfbf8] p-3">
        <div className="rounded-xl border border-[#e2dccf] bg-white p-2 transition-colors focus-within:border-[#b88d3e] focus-within:ring-2 focus-within:ring-[#b88d3e]/15">
          <Textarea
            value={composerValue}
            onChange={(e) => setComposerValue(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            rows={2}
            placeholder={
              isEn
                ? "Ask Copilot or describe an action..."
                : "Nhập câu hỏi hoặc yêu cầu thao tác..."
            }
            aria-label={
              isEn ? "Message AI Copilot" : "Nhập tin nhắn cho Trợ lý AI"
            }
            className="max-h-36 min-h-[44px] resize-none border-0 bg-transparent px-1.5 py-1 text-[13.5px] text-[#1a1409] shadow-none placeholder:text-[#847967] focus-visible:ring-0"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] text-[#847967]">
              {isEn
                ? "Enter to send · Shift+Enter newline"
                : "Enter để gửi · Shift+Enter xuống dòng"}
            </span>

            {isStreaming ? (
              <Button
                type="button"
                size="sm"
                onClick={stopStreaming}
                className="h-7 gap-1.5 rounded-lg bg-[#1a1409] px-2.5 text-[12px] font-medium text-white hover:bg-[#332713]"
              >
                <Square className="size-3 fill-current" aria-hidden="true" />
                <span>{isEn ? "Stop" : "Dừng"}</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="icon-sm"
                disabled={!composerValue.trim()}
                onClick={() => void dispatchMessage(composerValue)}
                aria-label={isEn ? "Send message" : "Gửi tin nhắn"}
                className="size-7 rounded-lg bg-[#2563eb] text-white hover:bg-[#1d4ed8] disabled:bg-[#cbd5e1] disabled:text-white"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // Desktop xl+: dockable non-blocking right panel
  if (isXlDesktop) {
    if (!isOpen) return null;
    return (
      <aside
        aria-label={isEn ? "AI Copilot panel" : "Khung Trợ lý AI"}
        className="sticky top-0 z-20 hidden h-dvh w-[400px] shrink-0 border-l border-[#ece7dc] bg-white xl:flex xl:flex-col 2xl:w-[430px]"
      >
        {panelBody}
      </aside>
    );
  }

  // Below xl: slide-over Sheet using existing @base-ui/react Sheet primitive
  return (
    <Sheet open={isOpen} onOpenChange={(next) => !next && closeDrawer()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full max-w-[100vw] gap-0 border-l border-[#ece7dc] bg-white p-0 sm:w-[420px] sm:max-w-[92vw]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{isEn ? "AI Copilot" : "Trợ lý AI"}</SheetTitle>
          <SheetDescription>
            {isEn
              ? "Interactive AI assistant with action confirmations"
              : "Trợ lý AI hỗ trợ tra cứu và xác nhận thao tác"}
          </SheetDescription>
        </SheetHeader>
        {panelBody}
      </SheetContent>
    </Sheet>
  );
}
