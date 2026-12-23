import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  deleteProviderKey,
  extractChatErrorMessage,
  saveProviderKey,
} from "./chatWorkspaceApi";
import { maskApiKeyHint, PROVIDER_META } from "./chatWorkspaceHelpers";
import type { ProviderCatalogItem, ProviderId } from "./chatWorkspaceTypes";

interface ApiKeyVaultDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providers: ProviderCatalogItem[];
  ephemeralKeys: Partial<Record<ProviderId, string>>;
  useEphemeralMode: boolean;
  onUseEphemeralModeChange: (next: boolean) => void;
  onSetEphemeralKey: (provider: ProviderId, key: string | null) => void;
  onProviderKeyUpdated: (
    provider: ProviderId,
    update: { hasKey: boolean; keyHint: string | null; updatedAt: string | null },
  ) => void;
}

export function ApiKeyVaultDialog({
  open,
  onOpenChange,
  providers,
  ephemeralKeys,
  useEphemeralMode,
  onUseEphemeralModeChange,
  onSetEphemeralKey,
  onProviderKeyUpdated,
}: ApiKeyVaultDialogProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const [drafts, setDrafts] = useState<Partial<Record<ProviderId, string>>>({});
  const [revealed, setRevealed] = useState<Partial<Record<ProviderId, boolean>>>(
    {},
  );
  const [busyProvider, setBusyProvider] = useState<ProviderId | null>(null);

  const handleSave = async (provider: ProviderId) => {
    const rawKey = (drafts[provider] ?? "").trim();
    if (!rawKey) {
      toast.error(
        isEn ? "Please enter an API key first." : "Vui lòng nhập API key.",
      );
      return;
    }

    if (useEphemeralMode) {
      onSetEphemeralKey(provider, rawKey);
      setDrafts((prev) => ({ ...prev, [provider]: "" }));
      toast.success(
        isEn
          ? `Stored temporary session key for ${PROVIDER_META[provider].shortLabel}.`
          : `Đã lưu key tạm phiên cho ${PROVIDER_META[provider].shortLabel} (không ghi DB).`,
      );
      return;
    }

    setBusyProvider(provider);
    try {
      const res = await saveProviderKey({
        provider,
        apiKey: rawKey,
      });
      onProviderKeyUpdated(provider, {
        hasKey: res.hasKey,
        keyHint: res.keyHint ?? maskApiKeyHint(rawKey),
        updatedAt: res.updatedAt,
      });
      setDrafts((prev) => ({ ...prev, [provider]: "" }));
      toast.success(
        isEn
          ? `Saved ${PROVIDER_META[provider].shortLabel} API key securely.`
          : `Đã mã hóa và lưu API key cho ${PROVIDER_META[provider].shortLabel}.`,
      );
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn ? "Could not save API key." : "Không thể lưu API key.",
        ),
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleDelete = async (provider: ProviderId, hasSavedKey: boolean) => {
    if (ephemeralKeys[provider]) {
      onSetEphemeralKey(provider, null);
    }

    if (!hasSavedKey) {
      toast.success(
        isEn
          ? `Cleared session key for ${PROVIDER_META[provider].shortLabel}.`
          : `Đã xóa key tạm phiên cho ${PROVIDER_META[provider].shortLabel}.`,
      );
      return;
    }

    setBusyProvider(provider);
    try {
      await deleteProviderKey(provider);
      onProviderKeyUpdated(provider, {
        hasKey: false,
        keyHint: null,
        updatedAt: null,
      });
      toast.success(
        isEn
          ? `Removed ${PROVIDER_META[provider].shortLabel} API key.`
          : `Đã xóa API key ${PROVIDER_META[provider].shortLabel}.`,
      );
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn ? "Could not remove API key." : "Không thể xóa API key.",
        ),
      );
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl border-[#e6e2d8] bg-white dark:border-border dark:bg-card">
        <DialogHeader className="border-[#ece7dc] bg-white dark:border-border dark:bg-card">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-8 items-center justify-center rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b] dark:border-[#855f1b]/50 dark:bg-[#2b200c] dark:text-[#deb975]">
              <KeyRound className="size-4" />
            </span>
            <div>
              <DialogTitle className="dark:text-foreground">
                {isEn ? "BYOK API Key Vault" : "Kho API Key cá nhân (BYOK)"}
              </DialogTitle>
              <DialogDescription className="dark:text-muted-foreground">
                {isEn
                  ? "Connect your own Google Gemini, Anthropic Claude, OpenAI ChatGPT, or OpenRouter API keys."
                  : "Kết nối API key riêng cho Google Gemini, Anthropic Claude, OpenAI ChatGPT hoặc OpenRouter."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] p-3.5 sm:flex-row sm:items-center dark:border-[#855f1b]/45 dark:bg-[#2b200c]/40">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#1a1409] dark:text-foreground">
                <ShieldCheck className="size-4 shrink-0 text-[#855f1b] dark:text-[#deb975]" />
                <span>
                  {isEn
                    ? "Session-only mode (do not save to DB)"
                    : "Chỉ dùng tạm phiên này (không lưu DB)"}
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5d5f60] dark:text-muted-foreground">
                {useEphemeralMode
                  ? isEn
                    ? "Keys entered below stay in browser memory only and vanish when you reload."
                    : "Key nhập bên dưới chỉ giữ trong bộ nhớ trình duyệt và tự xóa khi tải lại trang."
                  : isEn
                    ? "Saved keys are encrypted with AES-256-GCM on the server for your account."
                    : "Key đã lưu được mã hóa AES-256-GCM trên máy chủ và chỉ dùng cho tài khoản của bạn."}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={useEphemeralMode}
              aria-label={
                isEn
                  ? "Toggle session-only key mode"
                  : "Bật tắt chế độ chỉ dùng tạm phiên này"
              }
              onClick={() => onUseEphemeralModeChange(!useEphemeralMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/40 ${
                useEphemeralMode
                  ? "bg-[#2563eb]"
                  : "bg-[#d4d1c9] dark:bg-zinc-700"
              }`}
            >
              <span
                className={`inline-block size-4 rounded-full bg-white transition-transform ${
                  useEphemeralMode ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="space-y-3">
            {providers.map((provider) => {
              const meta = PROVIDER_META[provider.id];
              const ephemeralValue = ephemeralKeys[provider.id];
              const isBusy = busyProvider === provider.id;
              const isVisible = Boolean(revealed[provider.id]);
              const draft = drafts[provider.id] ?? "";
              const hasAnyKey = provider.hasKey || Boolean(ephemeralValue);

              return (
                <div
                  key={provider.id}
                  className="rounded-xl border border-[#e6e2d8] bg-white p-3.5 dark:border-border dark:bg-background/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#1a1409] dark:text-foreground">
                        {provider.label}
                      </span>

                      {ephemeralValue ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e6ce9e] bg-[#f6ebd5] px-2 py-0.5 text-[11px] font-medium text-[#6d4d13] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]">
                          <span>{isEn ? "Session key" : "Key tạm phiên"}</span>
                          <span className="font-mono">
                            ({maskApiKeyHint(ephemeralValue)})
                          </span>
                        </span>
                      ) : provider.hasKey ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <CheckCircle2 className="size-3" />
                          <span>{isEn ? "Connected" : "Đã kết nối"}</span>
                          {provider.keyHint && (
                            <span className="font-mono">
                              ({provider.keyHint})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#e6e2d8] bg-[#faf8f4] px-2 py-0.5 text-[11px] font-medium text-[#6b6b6b] dark:border-border dark:bg-muted dark:text-muted-foreground">
                          {isEn ? "Not configured" : "Chưa cấu hình"}
                        </span>
                      )}
                    </div>

                    <a
                      href={meta.consoleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#855f1b] hover:text-[#6d4d13] hover:underline dark:text-[#deb975]"
                    >
                      <span>{meta.consoleLabel}</span>
                      <ExternalLink className="size-3" />
                    </a>
                  </div>

                  <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Input
                        type={isVisible ? "text" : "password"}
                        autoComplete="off"
                        spellCheck={false}
                        value={draft}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [provider.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSave(provider.id);
                          }
                        }}
                        placeholder={
                          hasAnyKey
                            ? isEn
                              ? `Replace key (${meta.keyPlaceholder})`
                              : `Nhập key mới để thay thế (${meta.keyPlaceholder})`
                            : meta.keyPlaceholder
                        }
                        className="h-9 border-[#d9d4c7] bg-[#faf8f4]/70 pr-9 font-mono text-[12.5px] dark:border-input dark:bg-background"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRevealed((prev) => ({
                            ...prev,
                            [provider.id]: !prev[provider.id],
                          }))
                        }
                        aria-label={
                          isVisible
                            ? isEn
                              ? "Hide key"
                              : "Ẩn key"
                            : isEn
                              ? "Show key"
                              : "Hiện key"
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#6b6b6b] hover:text-[#1a1409] dark:text-muted-foreground dark:hover:text-foreground"
                      >
                        {isVisible ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy || !draft.trim()}
                        onClick={() => void handleSave(provider.id)}
                        className="h-9 bg-[#2563eb] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1d4ed8]"
                      >
                        {isBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : useEphemeralMode ? (
                          isEn ? (
                            "Use now"
                          ) : (
                            "Dùng tạm"
                          )
                        ) : isEn ? (
                          "Save"
                        ) : (
                          "Lưu key"
                        )}
                      </Button>

                      {hasAnyKey && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={isBusy}
                          aria-label={
                            isEn
                              ? `Delete ${provider.label} key`
                              : `Xóa API key ${provider.label}`
                          }
                          onClick={() =>
                            void handleDelete(provider.id, provider.hasKey)
                          }
                          className="size-9 border-[#e6e2d8] text-[#6b6b6b] hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-border dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="rounded-lg border border-[#ece7dc] bg-[#faf8f4] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#5d5f60] dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
            {isEn
              ? "Note: Web subscriptions like ChatGPT Plus, Claude Pro, or Gemini Advanced are billed separately from developer API keys. OpenRouter lets you access Gemini, Claude, and GPT models with one unified key."
              : "Lưu ý: Gói dùng web như ChatGPT Plus, Claude Pro hoặc Gemini Advanced tách biệt với API key lập trình. Bạn cũng có thể dùng một API key OpenRouter để gọi đồng thời nhiều model."}
          </p>
        </DialogBody>

        <DialogFooter className="border-[#ece7dc] bg-[#faf8f4] dark:border-border dark:bg-muted/30">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 border-[#d9d4c7] bg-white px-4 text-[13px] font-medium text-[#1a1409] hover:bg-[#f6f1e6] dark:border-border dark:bg-card dark:text-foreground"
          >
            {isEn ? "Done" : "Đóng"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ApiKeyVaultDialog;
