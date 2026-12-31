import { useEffect, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  ShieldAlert,
  Wrench,
  XCircle,
} from "lucide-react";
import { Link } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  approveAction,
  extractChatErrorMessage,
  rejectAction,
} from "./chatWorkspaceApi";
import { extractQuotationLinkFromToolOrApproval } from "./chatWorkspaceHelpers";
import type { ActionApprovalItem } from "./chatWorkspaceTypes";

interface ActionApprovalCardProps {
  approval: ActionApprovalItem;
  fallbackProjectId?: number | null;
  onUpdated: (updated: ActionApprovalItem) => void;
}

function formatJsonPreview(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function ActionApprovalCard({
  approval,
  fallbackProjectId = null,
  onUpdated,
}: ActionApprovalCardProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const [submitting, setSubmitting] = useState<"approve" | "reject" | null>(
    null,
  );
  const [showRawArgs, setShowRawArgs] = useState(false);
  const [isExpiredByClock, setIsExpiredByClock] = useState(false);

  useEffect(() => {
    if (approval.status !== "PENDING" || !approval.expiresAt) {
      return;
    }
    const expiresMs = new Date(approval.expiresAt).getTime();
    if (Number.isNaN(expiresMs)) return;

    const remaining = expiresMs - Date.now();
    if (remaining <= 0) {
      const immediate = window.setTimeout(() => setIsExpiredByClock(true), 0);
      return () => window.clearTimeout(immediate);
    }

    const timer = window.setTimeout(() => setIsExpiredByClock(true), remaining);
    return () => window.clearTimeout(timer);
  }, [approval.status, approval.expiresAt]);

  const effectiveStatus =
    approval.status === "PENDING" && isExpiredByClock
      ? "EXPIRED"
      : approval.status;

  const handleApprove = async () => {
    setSubmitting("approve");
    try {
      const res = await approveAction(approval.id);
      onUpdated({
        ...approval,
        status: res.status,
        result: res.result,
        summary: res.summary || approval.summary,
      });
      toast.success(
        isEn
          ? `Executed ${approval.toolName}`
          : `Đã thực thi ${approval.toolName}`,
      );
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn
            ? "Could not execute this action."
            : "Không thể thực thi thao tác này.",
        ),
      );
    } finally {
      setSubmitting(null);
    }
  };

  const handleReject = async () => {
    setSubmitting("reject");
    try {
      const res = await rejectAction(approval.id);
      onUpdated({
        ...approval,
        status: res.status,
      });
      toast.info(
        isEn
          ? `Rejected ${approval.toolName}`
          : `Đã từ chối thao tác ${approval.toolName}`,
      );
    } catch (error) {
      toast.error(
        extractChatErrorMessage(
          error,
          isEn
            ? "Could not reject this action."
            : "Không thể từ chối thao tác này.",
        ),
      );
    } finally {
      setSubmitting(null);
    }
  };

  const argEntries = isPlainRecord(approval.args)
    ? Object.entries(approval.args)
    : [];
  const hasArgs =
    argEntries.length > 0 ||
    (approval.args !== undefined && approval.args !== null && approval.args !== "");
  const formattedArgs = formatJsonPreview(approval.args);
  const formattedResult = formatJsonPreview(approval.result);
  const quotationLink =
    effectiveStatus === "APPROVED"
      ? extractQuotationLinkFromToolOrApproval({
          toolName: approval.toolName,
          args: approval.args,
          result: approval.result,
          summary: approval.summary,
          fallbackProjectId,
        })
      : null;

  const statusMeta = {
    PENDING: {
      label: isEn ? "Awaiting approval" : "Chờ xác nhận",
      badgeClass:
        "border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]",
      icon: ShieldAlert,
    },
    APPROVED: {
      label: isEn ? "Approved & executed" : "Đã cho phép chạy",
      badgeClass:
        "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
      icon: CheckCircle2,
    },
    REJECTED: {
      label: isEn ? "Rejected" : "Đã từ chối",
      badgeClass:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
      icon: XCircle,
    },
    EXPIRED: {
      label: isEn ? "Expired" : "Đã hết hạn",
      badgeClass:
        "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
      icon: Clock,
    },
  }[effectiveStatus];

  const StatusIcon = statusMeta.icon;

  return (
    <div className="my-2.5 rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] p-3.5 text-[#1a1409] dark:border-[#855f1b]/50 dark:bg-[#241c0d]/70 dark:text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e6ce9e] bg-white px-2 py-0.5 font-mono text-[12px] font-medium text-[#855f1b] dark:border-[#855f1b]/50 dark:bg-zinc-900 dark:text-[#deb975]">
            <Wrench className="size-3.5 shrink-0" />
            <span className="truncate">{approval.toolName}</span>
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium ${statusMeta.badgeClass}`}
        >
          <StatusIcon className="size-3.5 shrink-0" />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      <p className="mt-2 text-[13.5px] leading-relaxed font-medium text-[#1a1409] dark:text-zinc-100">
        {approval.summary}
      </p>

      {hasArgs && (
        <div className="mt-2.5 rounded-lg border border-[#ebe1cb] bg-white/90 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
          {argEntries.length > 0 && !showRawArgs ? (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-[12.5px] sm:grid-cols-[minmax(110px,auto)_minmax(0,1fr)]">
              {argEntries.map(([key, val]) => (
                <div key={key} className="contents">
                  <dt className="font-mono text-[11.5px] text-[#6d4d13] dark:text-[#deb975]">
                    {key}
                  </dt>
                  <dd className="min-w-0 break-words text-[#1a1409] dark:text-zinc-200">
                    {typeof val === "object" && val !== null
                      ? JSON.stringify(val)
                      : String(val ?? "—")}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <pre className="max-h-48 overflow-auto font-mono text-[12px] leading-relaxed text-[#1a1409] dark:text-zinc-200">
              {formattedArgs}
            </pre>
          )}

          {argEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRawArgs((prev) => !prev)}
              className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#855f1b] hover:text-[#6d4d13] dark:text-[#deb975]"
            >
              {showRawArgs ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronRight className="size-3.5" />
              )}
              <span>
                {showRawArgs
                  ? isEn
                    ? "Show summary fields"
                    : "Xem dạng trường"
                  : isEn
                    ? "View raw JSON"
                    : "Xem JSON đầy đủ"}
              </span>
            </button>
          )}
        </div>
      )}

      {effectiveStatus === "PENDING" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#efe4cb] pt-3 dark:border-[#855f1b]/30">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={submitting !== null}
              onClick={handleApprove}
              className="h-8 gap-1.5 bg-[#2563eb] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1d4ed8] active:bg-[#1e40af]"
            >
              {submitting === "approve" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              <span>{isEn ? "Allow & run" : "Cho phép chạy"}</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={submitting !== null}
              onClick={handleReject}
              className="h-8 gap-1.5 px-3 text-[12.5px] font-medium text-[#5d5f60] hover:bg-[#f2e7cf] hover:text-[#1a1409] dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {submitting === "reject" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <XCircle className="size-3.5" />
              )}
              <span>{isEn ? "Reject" : "Từ chối"}</span>
            </Button>
          </div>

          {approval.expiresAt && (
            <span className="text-[11.5px] text-[#7a6b52] tabular-nums dark:text-zinc-400">
              {isEn ? "Expires " : "Hết hạn "}
              {new Intl.DateTimeFormat(isEn ? "en-US" : "vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              }).format(new Date(approval.expiresAt))}
            </span>
          )}
        </div>
      )}

      {effectiveStatus === "APPROVED" && (formattedResult || quotationLink) && (
        <div className="mt-2.5 space-y-2 rounded-lg border border-emerald-200/80 bg-white p-2.5 dark:border-emerald-900/60 dark:bg-zinc-950/70">
          {quotationLink && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e6ce9e] bg-[#fdf8ec] px-2.5 py-2 dark:border-[#855f1b]/60 dark:bg-[#2b200c]">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6d4d13] dark:text-[#deb975]">
                <Calculator className="size-3.5 shrink-0" />
                <span>
                  {quotationLink.quotationCode
                    ? isEn
                      ? `Draft ${quotationLink.quotationCode} ready for review`
                      : `Bản nháp ${quotationLink.quotationCode} đã sẵn sàng`
                    : isEn
                      ? "Quotation draft ready for review"
                      : "Báo giá dự thảo đã sẵn sàng rà soát"}
                </span>
              </span>
              <Link
                to={quotationLink.url}
                className="inline-flex items-center gap-1 rounded-md bg-[#2563eb] px-2.5 py-1 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
              >
                <span>{isEn ? "Open Quotations" : "Mở tab Báo giá"}</span>
                <ExternalLink className="size-3 shrink-0" />
              </Link>
            </div>
          )}
          {formattedResult && (
            <>
              <p className="text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                {isEn ? "Execution result" : "Kết quả thực thi"}
              </p>
              <pre className="max-h-40 overflow-auto font-mono text-[12px] leading-relaxed text-[#1a1409] dark:text-zinc-200">
                {formattedResult}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default ActionApprovalCard;
