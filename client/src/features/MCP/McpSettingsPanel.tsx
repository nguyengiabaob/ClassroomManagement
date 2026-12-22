import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  buildMcpClientSnippets,
  createMcpKey,
  extractMcpErrorMessage,
  getDefaultMcpEndpointUrl,
  getMcpAuditLogs,
  getMcpKeys,
  getMcpKeyStatus,
  revokeMcpKey,
  sortMcpKeys,
  type McpApiKeyItem,
  type McpAuditLogItem,
  type McpClientTabId,
  type McpKeysResponse,
  type McpScope,
} from "./mcpService";

interface McpSettingsPanelProps {
  onBack: () => void;
}

type PermissionPreset = "read" | "read_write";
type ExpiryOption = "never" | "30" | "90" | "180";

function McpSectionRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 border-t border-[#e6e4de] py-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8">
      <div className="pt-1">
        <h2 className="text-[15px] font-semibold text-[#111111]">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[#6b6b6b]">
          {description}
        </p>
      </div>
      <div className="min-w-0 rounded-xl border border-[#e6e4de] bg-white p-5">
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </div>
  );
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea selection below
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

function formatDateTime(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDateOnly(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDuration(ms?: number | null): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)} ms`;
}

export default function McpSettingsPanel({ onBack }: McpSettingsPanelProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");
  const locale = isEn ? "en-US" : "vi-VN";

  // Keys state
  const [keysMeta, setKeysMeta] = useState<McpKeysResponse | null>(null);
  const [keysLoading, setKeysLoading] = useState(true);
  const [keysError, setKeysError] = useState<string | null>(null);

  // Audit log state
  const [auditItems, setAuditItems] = useState<McpAuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Create key form state
  const [keyName, setKeyName] = useState("");
  const [permissionPreset, setPermissionPreset] =
    useState<PermissionPreset>("read");
  const [expiryOption, setExpiryOption] = useState<ExpiryOption>("90");
  const [creating, setCreating] = useState(false);

  // One-time revealed token after key creation
  const [createdToken, setCreatedToken] = useState<{
    name: string;
    rawToken: string;
  } | null>(null);

  // Config snippets tab
  const [activeClientTab, setActiveClientTab] =
    useState<McpClientTabId>("cursor");

  // Copy feedback keyed by slot id
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline revoke confirmation & in-flight state
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const loadKeys = useCallback(
    async (signal?: AbortSignal) => {
      setKeysLoading(true);
      setKeysError(null);
      try {
        const data = await getMcpKeys(signal);
        if (signal?.aborted) return;
        setKeysMeta(data);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setKeysError(
          extractMcpErrorMessage(
            err,
            isEn
              ? "Could not load MCP API keys."
              : "Không thể tải danh sách API key MCP.",
          ),
        );
      } finally {
        if (!signal?.aborted) setKeysLoading(false);
      }
    },
    [isEn],
  );

  const loadAudit = useCallback(
    async (signal?: AbortSignal) => {
      setAuditLoading(true);
      setAuditError(null);
      try {
        const data = await getMcpAuditLogs(30, signal);
        if (signal?.aborted) return;
        setAuditItems(data.items);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setAuditError(
          extractMcpErrorMessage(
            err,
            isEn
              ? "Could not load recent MCP activity."
              : "Không thể tải nhật ký hoạt động MCP.",
          ),
        );
      } finally {
        if (!signal?.aborted) setAuditLoading(false);
      }
    },
    [isEn],
  );

  useEffect(() => {
    const controller = new AbortController();

    getMcpKeys(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setKeysMeta(data);
        setKeysError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setKeysError(
          extractMcpErrorMessage(
            err,
            isEn
              ? "Could not load MCP API keys."
              : "Không thể tải danh sách API key MCP.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setKeysLoading(false);
      });

    getMcpAuditLogs(30, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setAuditItems(data.items);
        setAuditError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setAuditError(
          extractMcpErrorMessage(
            err,
            isEn
              ? "Could not load recent MCP activity."
              : "Không thể tải nhật ký hoạt động MCP.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setAuditLoading(false);
      });

    return () => controller.abort();
  }, [isEn]);

  const endpointUrl = useMemo(
    () =>
      getDefaultMcpEndpointUrl(keysMeta?.publicUrl, keysMeta?.endpointPath),
    [keysMeta?.publicUrl, keysMeta?.endpointPath],
  );

  const transportLabel = useMemo(() => {
    const raw = keysMeta?.transport?.trim();
    if (!raw || raw.toLowerCase() === "streamable-http") {
      return "Streamable HTTP";
    }
    return raw;
  }, [keysMeta?.transport]);

  const sortedKeys = useMemo(
    () => sortMcpKeys(keysMeta?.items ?? []),
    [keysMeta?.items],
  );

  const activeKeyCount = useMemo(
    () => sortedKeys.filter((k) => getMcpKeyStatus(k) === "active").length,
    [sortedKeys],
  );

  const snippetsByTab = useMemo(
    () => buildMcpClientSnippets(endpointUrl, createdToken?.rawToken),
    [endpointUrl, createdToken?.rawToken],
  );

  const handleCopy = async (id: string, value: string, successLabel: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedId(id);
      toast.success(successLabel);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } else {
      toast.error(
        isEn
          ? "Could not copy to clipboard."
          : "Không thể sao chép vào bộ nhớ tạm.",
      );
    }
  };

  const handleCreateKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = keyName.trim();
    if (!trimmedName) {
      toast.error(
        isEn
          ? "Please enter a name for the API key."
          : "Vui lòng nhập tên cho API key.",
      );
      return;
    }

    const scopes: McpScope[] =
      permissionPreset === "read_write" ? ["read", "write"] : ["read"];
    const expiresInDays =
      expiryOption === "never" ? null : Number(expiryOption);

    setCreating(true);
    try {
      const result = await createMcpKey({
        name: trimmedName,
        scopes,
        expiresInDays,
      });

      setCreatedToken({
        name: result.key?.name || trimmedName,
        rawToken: result.rawToken,
      });
      setKeysMeta((prev) => {
        const base: McpKeysResponse = prev ?? {
          endpointPath: "/api/mcp",
          transport: "Streamable HTTP",
          publicUrl: "",
          items: [],
        };
        return {
          ...base,
          items: [result.key, ...base.items.filter((i) => i.id !== result.key.id)],
        };
      });
      setKeyName("");
      toast.success(
        isEn
          ? `Created API key "${trimmedName}". Copy it now — it won't be shown again.`
          : `Đã tạo API key "${trimmedName}". Hãy sao chép ngay vì chỉ hiển thị một lần.`,
      );
    } catch (err: unknown) {
      toast.error(
        extractMcpErrorMessage(
          err,
          isEn ? "Failed to create MCP API key." : "Không thể tạo API key MCP.",
        ),
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeKey = async (item: McpApiKeyItem) => {
    setRevokingId(item.id);
    try {
      const res = await revokeMcpKey(item.id);
      setKeysMeta((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((k) =>
            k.id === item.id
              ? { ...k, revokedAt: res.revokedAt || new Date().toISOString() }
              : k,
          ),
        };
      });
      setConfirmRevokeId(null);
      toast.success(
        isEn
          ? `Revoked API key "${item.name}".`
          : `Đã thu hồi API key "${item.name}".`,
      );
    } catch (err: unknown) {
      toast.error(
        extractMcpErrorMessage(
          err,
          isEn
            ? "Failed to revoke API key."
            : "Không thể thu hồi API key.",
        ),
      );
    } finally {
      setRevokingId(null);
    }
  };

  const expiryLabel = (val: ExpiryOption): string => {
    if (val === "never") return isEn ? "No expiration" : "Không hết hạn";
    return isEn ? `${val} days` : `${val} ngày`;
  };

  const clientTabs: { id: McpClientTabId; label: string }[] = [
    { id: "cursor", label: "Cursor" },
    { id: "claude-gemini", label: "Claude Desktop & Gemini CLI" },
    { id: "orca", label: "Orca" },
  ];

  const renderScopeBadges = (scopes: McpScope[]) => {
    const hasRead = scopes.includes("read");
    const hasWrite = scopes.includes("write");
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {hasRead && (
          <span className="inline-flex items-center rounded-md border border-[#d8e6df] bg-[#eef7f2] px-2 py-0.5 text-[11px] font-semibold text-[#1f6a45]">
            Read
          </span>
        )}
        {hasWrite && (
          <span className="inline-flex items-center rounded-md border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#92400e]">
            Write
          </span>
        )}
      </div>
    );
  };

  const renderAuditStatusBadge = (rawStatus: string) => {
    const normalized = rawStatus.toUpperCase();
    if (normalized === "SUCCESS") {
      return (
        <span className="inline-flex items-center rounded-md border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-0.5 text-[11px] font-semibold text-[#15803d]">
          SUCCESS
        </span>
      );
    }
    if (normalized === "DENIED") {
      return (
        <span className="inline-flex items-center rounded-md border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#92400e]">
          DENIED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md border border-[#fecaca] bg-[#fef2f2] px-2 py-0.5 text-[11px] font-semibold text-[#b91c1c]">
        {normalized || "ERROR"}
      </span>
    );
  };

  const renderAuditModeBadge = (rawMode?: string) => {
    const normalized = (rawMode || "READ").toUpperCase();
    if (normalized === "WRITE") {
      return (
        <span className="inline-flex items-center rounded-md border border-[#e6ce9e] bg-[#fcf9f2] px-2 py-0.5 text-[11px] font-semibold text-[#855f1b]">
          WRITE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md border border-[#e6e4de] bg-[#f8f7f4] px-2 py-0.5 text-[11px] font-semibold text-[#5f6368]">
        READ
      </span>
    );
  };

  return (
    <section
      className="mx-auto w-full max-w-[1040px] space-y-6 pb-10"
      aria-labelledby="mcp-settings-title"
    >
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="h-8 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
        >
          <ChevronLeft size={15} />
          <span>{isEn ? "Back to Settings" : "Quay lại Cài đặt"}</span>
        </Button>
      </div>

      <header className="flex flex-col justify-between gap-4 pb-2 md:flex-row md:items-end">
        <div className="flex items-start gap-3.5">
          <span
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b]"
            aria-hidden="true"
          >
            <Plug size={19} strokeWidth={1.85} />
          </span>
          <div>
            <h1
              id="mcp-settings-title"
              className="text-[22px] font-semibold tracking-tight text-[#111111]"
            >
              {isEn ? "MCP Server" : "Kết nối MCP"}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#5f6368]">
              {isEn
                ? "Connect Cursor, Claude Desktop, Gemini CLI, or Orca to your workspace over Streamable HTTP with scoped API keys."
                : "Kết nối Cursor, Claude Desktop, Gemini CLI hoặc Orca tới không gian làm việc qua Streamable HTTP bằng API key phân quyền."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void loadKeys();
              void loadAudit();
            }}
            disabled={keysLoading || auditLoading}
            className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
          >
            {keysLoading || auditLoading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} />
            )}
            <span>{isEn ? "Refresh" : "Làm mới"}</span>
          </Button>
        </div>
      </header>

      <div>
        {/* 1. Connection Info Card */}
        <McpSectionRow
          title={isEn ? "Connection Endpoint" : "Thông tin kết nối"}
          description={
            isEn
              ? "Use this Streamable HTTP endpoint with a Bearer API key in your MCP-compatible client."
              : "Sử dụng địa chỉ Streamable HTTP này cùng Bearer API key trong các ứng dụng hỗ trợ MCP."
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#111111]">
              {isEn ? "MCP Endpoint URL" : "Địa chỉ MCP Endpoint"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#855f1b]">
                <Terminal size={12} aria-hidden="true" />
                <span>{transportLabel}</span>
              </span>
              <span className="inline-flex items-center rounded-full border border-[#e6e4de] bg-[#faf8f4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#5f6368] tabular-nums">
                {activeKeyCount} {isEn ? "active keys" : "key đang hoạt động"}
              </span>
            </div>
          </div>

          <div className="flex items-stretch">
            <Input
              type="text"
              readOnly
              value={endpointUrl}
              aria-label={isEn ? "MCP Endpoint URL" : "Địa chỉ MCP Endpoint"}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 rounded-r-none border-[#d4d1c9] bg-[#faf8f4] font-mono text-[12.5px] text-[#111111] shadow-none focus-visible:z-10"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void handleCopy(
                  "endpoint-url",
                  endpointUrl,
                  isEn ? "Copied MCP endpoint URL" : "Đã sao chép địa chỉ MCP",
                )
              }
              className="h-10 shrink-0 gap-1.5 rounded-l-none border-l-0 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#fcf9f2] hover:text-[#855f1b]"
            >
              {copiedId === "endpoint-url" ? (
                <Check size={14} className="text-[#15803d]" />
              ) : (
                <Copy size={14} />
              )}
              <span>
                {copiedId === "endpoint-url"
                  ? isEn
                    ? "Copied"
                    : "Đã chép"
                  : isEn
                    ? "Copy"
                    : "Sao chép"}
              </span>
            </Button>
          </div>
        </McpSectionRow>

        {/* 2. Create API Key Form */}
        <McpSectionRow
          title={isEn ? "Create API Key" : "Tạo API key mới"}
          description={
            isEn
              ? "Issue a dedicated key per client so you can control read/write access and revoke individually at any time."
              : "Cấp riêng từng key cho mỗi ứng dụng để dễ kiểm soát quyền đọc/ghi và thu hồi độc lập bất cứ lúc nào."
          }
        >
          <form onSubmit={handleCreateKey} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
              <div>
                <label
                  htmlFor="mcp-key-name"
                  className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                >
                  {isEn ? "Key name" : "Tên API key"}
                </label>
                <Input
                  id="mcp-key-name"
                  type="text"
                  maxLength={80}
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder={
                    isEn
                      ? "e.g. Cursor, Claude Desktop, Gemini CLI"
                      : "VD: Cursor, Claude Desktop, Gemini CLI"
                  }
                  className="h-9 border-[#cdced1] bg-white text-[13.5px]"
                />
              </div>

              <div>
                <label
                  htmlFor="mcp-key-expiry"
                  className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                >
                  {isEn ? "Expiration" : "Thời hạn"}
                </label>
                <Select
                  value={expiryOption}
                  onValueChange={(val) => {
                    if (
                      val === "never" ||
                      val === "30" ||
                      val === "90" ||
                      val === "180"
                    ) {
                      setExpiryOption(val);
                    }
                  }}
                >
                  <SelectTrigger
                    id="mcp-key-expiry"
                    className="h-9 w-full bg-white text-[13px]"
                  >
                    <SelectValue>{expiryLabel(expiryOption)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="never">
                      {expiryLabel("never")}
                    </SelectItem>
                    <SelectItem value="30">{expiryLabel("30")}</SelectItem>
                    <SelectItem value="90">{expiryLabel("90")}</SelectItem>
                    <SelectItem value="180">{expiryLabel("180")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[#111111]">
                {isEn ? "Permission scope" : "Phạm vi quyền"}
              </span>
              <div
                role="radiogroup"
                aria-label={isEn ? "Permission scope" : "Phạm vi quyền"}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={permissionPreset === "read"}
                  onClick={() => setPermissionPreset("read")}
                  className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                    permissionPreset === "read"
                      ? "border-[#cfa65a] bg-[#fcf9f2]"
                      : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                  }`}
                >
                  <ShieldCheck
                    size={16}
                    className={`mt-0.5 shrink-0 ${
                      permissionPreset === "read"
                        ? "text-[#855f1b]"
                        : "text-[#6b6b6b]"
                    }`}
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-[#111111]">
                      {isEn ? "Read-only" : "Chỉ đọc (Read-only)"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#5f6368]">
                      {isEn
                        ? "Query projects, tasks, files, and materials without modifying data."
                        : "Tra cứu dự án, công việc, hồ sơ và vật tư; không thay đổi dữ liệu."}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={permissionPreset === "read_write"}
                  onClick={() => setPermissionPreset("read_write")}
                  className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                    permissionPreset === "read_write"
                      ? "border-[#cfa65a] bg-[#fcf9f2]"
                      : "border-[#e6e4de] bg-white hover:bg-[#faf8f4]"
                  }`}
                >
                  <KeyRound
                    size={16}
                    className={`mt-0.5 shrink-0 ${
                      permissionPreset === "read_write"
                        ? "text-[#855f1b]"
                        : "text-[#6b6b6b]"
                    }`}
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-[#111111]">
                      {isEn
                        ? "Read + Write"
                        : "Đọc & Thực thi (Read + Write)"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#5f6368]">
                      {isEn
                        ? "Full read access plus creating or updating workspace items via MCP tools."
                        : "Đọc dữ liệu và cho phép tạo/cập nhật công việc, thư mục qua MCP."}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                disabled={creating || !keyName.trim()}
                className="h-9 gap-1.5 bg-[var(--action)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                <span>{isEn ? "Create API key" : "Tạo API key"}</span>
              </Button>
            </div>
          </form>

          {createdToken && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    size={17}
                    className="mt-0.5 shrink-0 text-[#855f1b]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#1a1409]">
                      {isEn
                        ? `API key "${createdToken.name}" created`
                        : `Đã tạo API key "${createdToken.name}"`}
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-[#6d4d13]">
                      {isEn
                        ? "Copy and store this token now. For security, the full token is only shown once and cannot be retrieved later."
                        : "Hãy sao chép và lưu token này ngay bây giờ. Vì lý do bảo mật, mã key đầy đủ chỉ hiển thị duy nhất một lần."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatedToken(null)}
                  aria-label={isEn ? "Dismiss token" : "Ẩn token"}
                  className="rounded-md p-1 text-[#855f1b] hover:bg-[#f6ebd5]"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="mt-3 flex items-stretch">
                <Input
                  type="text"
                  readOnly
                  value={createdToken.rawToken}
                  aria-label={isEn ? "New MCP API key" : "Mã API key mới"}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-9 rounded-r-none border-[#e6ce9e] bg-white font-mono text-[12.5px] text-[#1a1409] shadow-none focus-visible:z-10"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void handleCopy(
                      "created-raw-token",
                      createdToken.rawToken,
                      isEn ? "Copied API key" : "Đã sao chép API key",
                    )
                  }
                  className="h-9 shrink-0 gap-1.5 rounded-l-none border-l-0 border-[#e6ce9e] bg-white px-3 text-[12.5px] font-semibold text-[#6d4d13] hover:bg-[#f6ebd5]"
                >
                  {copiedId === "created-raw-token" ? (
                    <Check size={14} className="text-[#15803d]" />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span>
                    {copiedId === "created-raw-token"
                      ? isEn
                        ? "Copied"
                        : "Đã chép"
                      : isEn
                        ? "Copy key"
                        : "Sao chép"}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </McpSectionRow>

        {/* 3. Ready-to-Paste Client Config Tabs */}
        <McpSectionRow
          title={isEn ? "Client Configuration" : "Cấu hình nhanh cho Client"}
          description={
            isEn
              ? "Copy a ready-to-use configuration snippet for your preferred MCP client."
              : "Sao chép đoạn cấu hình có sẵn để dán trực tiếp vào AI client bạn đang dùng."
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label={isEn ? "MCP client configurations" : "Cấu hình MCP client"}
              className="inline-flex flex-wrap rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-1"
            >
              {clientTabs.map((tab) => {
                const selected = activeClientTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveClientTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                      selected
                        ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                        : "text-[#5f6368] hover:text-[#111111]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {createdToken && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#15803d]">
                <Check size={12} aria-hidden="true" />
                <span>
                  {isEn
                    ? `Pre-filled with "${createdToken.name}"`
                    : `Đã điền key "${createdToken.name}"`}
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {snippetsByTab[activeClientTab].map((block) => (
              <div
                key={block.id}
                className="overflow-hidden rounded-lg border border-[#e6e4de] bg-[#faf8f4]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#ece7dc] bg-[#f6f1e6] px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-[#1a1409]">
                      {block.label}
                    </span>
                    <span className="truncate font-mono text-[11.5px] text-[#6b6150]">
                      {block.fileHint}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void handleCopy(
                        block.id,
                        block.code,
                        isEn
                          ? `Copied ${block.label} config`
                          : `Đã sao chép cấu hình ${block.label}`,
                      )
                    }
                    className="h-7 gap-1.5 border-[#e2d8c5] bg-white px-2.5 text-[12px] font-medium text-[#6d4d13] hover:bg-[#fcf9f2]"
                  >
                    {copiedId === block.id ? (
                      <Check size={13} className="text-[#15803d]" />
                    ) : (
                      <Copy size={13} />
                    )}
                    <span>
                      {copiedId === block.id
                        ? isEn
                          ? "Copied"
                          : "Đã chép"
                        : isEn
                          ? "Copy"
                          : "Sao chép"}
                    </span>
                  </Button>
                </div>
                <pre className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed text-[#1a1409]">
                  <code>{block.code}</code>
                </pre>
              </div>
            ))}
          </div>

          <p className="rounded-lg border border-[#ece7dc] bg-[#fcf9f2] px-3.5 py-2.5 text-[12.5px] text-[#5f6368]">
            {isEn
              ? "Note: OAuth 2.1 browser sign-in for ChatGPT and Claude Web connectors will be added in Phase 2B."
              : "Lưu ý: Hỗ trợ OAuth 2.1 để kết nối trực tiếp từ ChatGPT và Claude Web sẽ được bổ sung ở Giai đoạn 2B."}
          </p>
        </McpSectionRow>

        {/* 4. Active & Revoked Keys List */}
        <McpSectionRow
          title={isEn ? "API Keys" : "Danh sách API key"}
          description={
            isEn
              ? "Active and revoked MCP keys issued for your account. Revoking a key immediately blocks further requests."
              : "Các MCP API key đang hoạt động hoặc đã thu hồi của tài khoản. Thu hồi key sẽ chặn truy cập ngay lập tức."
          }
        >
          {keysError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[12.5px] text-[#b91c1c]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{keysError}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadKeys()}
                className="h-7 border-[#fecaca] bg-white px-2.5 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2]"
              >
                {isEn ? "Retry" : "Thử lại"}
              </Button>
            </div>
          )}

          {keysLoading && !keysMeta ? (
            <div className="space-y-2.5" aria-busy="true">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-4 rounded-lg border border-[#f0efeb] p-3.5"
                >
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded bg-[#efede8]" />
                    <div className="h-3 w-52 rounded bg-[#f5f3ef]" />
                  </div>
                  <div className="h-8 w-20 rounded bg-[#efede8]" />
                </div>
              ))}
            </div>
          ) : sortedKeys.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#dcd8ce] bg-[#faf8f4] px-4 py-6 text-center text-[13px] text-[#5f6368]">
              {isEn
                ? "No MCP API keys yet. Create your first key above to connect an external AI client."
                : "Chưa có MCP API key nào. Hãy tạo key đầu tiên ở trên để kết nối AI client bên ngoài."}
            </div>
          ) : (
            <div className="divide-y divide-[#f0efeb] rounded-lg border border-[#ece7dc]">
              {sortedKeys.map((item) => {
                const status = getMcpKeyStatus(item);
                const isActive = status === "active";
                const isConfirming = confirmRevokeId === item.id;
                const isRevoking = revokingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center ${
                      isActive ? "bg-white" : "bg-[#faf9f6]"
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[13.5px] font-semibold ${
                            isActive
                              ? "text-[#111111]"
                              : "text-[#6b6b6b] line-through"
                          }`}
                        >
                          {item.name}
                        </span>
                        <code className="rounded border border-[#e6e4de] bg-[#faf8f4] px-1.5 py-0.5 font-mono text-[11.5px] text-[#5f6368]">
                          {item.keyPrefix}
                        </code>
                        {renderScopeBadges(item.scopes)}
                        {status === "revoked" && (
                          <span className="inline-flex items-center rounded-md border border-[#e6e4de] bg-[#f3f2ee] px-2 py-0.5 text-[11px] font-medium text-[#6b6b6b]">
                            {isEn ? "Revoked" : "Đã thu hồi"}
                          </span>
                        )}
                        {status === "expired" && (
                          <span className="inline-flex items-center rounded-md border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-medium text-[#92400e]">
                            {isEn ? "Expired" : "Hết hạn"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6b6b6b] tabular-nums">
                        <span>
                          {isEn ? "Last used:" : "Dùng gần nhất:"}{" "}
                          {item.lastUsedAt
                            ? formatDateTime(item.lastUsedAt, locale)
                            : isEn
                              ? "Never"
                              : "Chưa sử dụng"}
                        </span>
                        <span>
                          {isEn ? "Expires:" : "Hết hạn:"}{" "}
                          {item.expiresAt
                            ? formatDateOnly(item.expiresAt, locale)
                            : isEn
                              ? "Never"
                              : "Không hết hạn"}
                        </span>
                        {item.revokedAt && (
                          <span>
                            {isEn ? "Revoked:" : "Thu hồi lúc:"}{" "}
                            {formatDateTime(item.revokedAt, locale)}
                          </span>
                        )}
                      </div>
                    </div>

                    {isActive && (
                      <div className="flex shrink-0 items-center gap-2">
                        {isConfirming ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isRevoking}
                              onClick={() => setConfirmRevokeId(null)}
                              className="h-8 border-[#d4d1c9] bg-white px-2.5 text-[12px] text-[#5f6368] hover:bg-[#f8f7f4]"
                            >
                              {isEn ? "Cancel" : "Hủy"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isRevoking}
                              onClick={() => void handleRevokeKey(item)}
                              className="h-8 gap-1.5 bg-[#c4242a] px-3 text-[12px] font-semibold text-white hover:bg-[#a61d22]"
                            >
                              {isRevoking ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                              <span>
                                {isEn ? "Confirm revoke" : "Xác nhận thu hồi"}
                              </span>
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmRevokeId(item.id)}
                            className="h-8 gap-1.5 border-[#fecaca] bg-white px-3 text-[12.5px] font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                          >
                            <Trash2 size={13} />
                            <span>{isEn ? "Revoke" : "Thu hồi"}</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </McpSectionRow>

        {/* 5. Recent MCP Activity Log */}
        <McpSectionRow
          title={isEn ? "Recent MCP Activity" : "Nhật ký hoạt động MCP"}
          description={
            isEn
              ? "Latest tool invocations executed through your MCP API keys."
              : "Các lượt gọi công cụ gần nhất được thực thi thông qua MCP API key của bạn."
          }
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] text-[#5f6368] tabular-nums">
              {isEn
                ? `Showing ${auditItems.length} recent calls`
                : `Hiển thị ${auditItems.length} lượt gọi gần nhất`}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={auditLoading}
              onClick={() => void loadAudit()}
              className="h-8 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[12.5px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
            >
              {auditLoading ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              <span>{isEn ? "Refresh" : "Làm mới"}</span>
            </Button>
          </div>

          {auditError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[12.5px] text-[#b91c1c]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{auditError}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadAudit()}
                className="h-7 border-[#fecaca] bg-white px-2.5 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2]"
              >
                {isEn ? "Retry" : "Thử lại"}
              </Button>
            </div>
          )}

          {auditLoading && auditItems.length === 0 ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#f0efeb] px-3.5 py-2.5"
                >
                  <div className="h-4 w-44 rounded bg-[#efede8]" />
                  <div className="h-4 w-24 rounded bg-[#f5f3ef]" />
                </div>
              ))}
            </div>
          ) : auditItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#dcd8ce] bg-[#faf8f4] px-4 py-6 text-center text-[13px] text-[#5f6368]">
              {isEn
                ? "No MCP tool calls recorded yet."
                : "Chưa có lượt gọi công cụ MCP nào được ghi nhận."}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#ece7dc]">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#ece7dc] bg-[#faf8f4] text-[12px] font-medium text-[#5f6368]">
                    <th className="px-3.5 py-2.5 font-medium">
                      {isEn ? "Tool" : "Công cụ"}
                    </th>
                    <th className="px-3 py-2.5 font-medium">
                      {isEn ? "Mode" : "Chế độ"}
                    </th>
                    <th className="px-3 py-2.5 font-medium">
                      {isEn ? "Status" : "Trạng thái"}
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium">
                      {isEn ? "Duration" : "Thời lượng"}
                    </th>
                    <th className="px-3.5 py-2.5 text-right font-medium">
                      {isEn ? "Time" : "Thời gian"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0efeb] bg-white">
                  {auditItems.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#fcfbf8]">
                      <td className="px-3.5 py-2.5 align-top">
                        <p className="font-mono text-[12px] font-medium text-[#111111]">
                          {entry.toolName}
                        </p>
                        {(entry.keyName || entry.keyPrefix) && (
                          <p className="mt-0.5 text-[11.5px] text-[#6b6b6b]">
                            {entry.keyName || entry.keyPrefix}
                          </p>
                        )}
                        {entry.errorMessage && (
                          <p className="mt-0.5 max-w-[300px] truncate text-[11.5px] text-[#b91c1c]">
                            {entry.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                        {renderAuditModeBadge(entry.mode)}
                      </td>
                      <td className="px-3 py-2.5 align-top whitespace-nowrap">
                        {renderAuditStatusBadge(entry.status)}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top whitespace-nowrap text-[#5f6368] tabular-nums">
                        {formatDuration(entry.durationMs)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right align-top whitespace-nowrap text-[#5f6368] tabular-nums">
                        <span className="inline-flex items-center justify-end gap-1">
                          <Clock size={12} aria-hidden="true" />
                          <span>{formatDateTime(entry.createdAt, locale)}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </McpSectionRow>
      </div>
    </section>
  );
}
