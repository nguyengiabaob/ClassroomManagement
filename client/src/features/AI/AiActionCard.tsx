import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  confirmAction,
  dispatchAiDomainUpdated,
  rejectAction,
} from "./aiStreamClient";
import { formatToolName, type AiActionProposal } from "./aiTypes";

interface AiActionCardProps {
  proposal: AiActionProposal;
  onUpdated: (next: AiActionProposal) => void;
}

function formatArgKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

function formatArgValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" || typeof value === "string") {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    const primitivesOnly = value.every(
      (item) =>
        typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean",
    );
    if (primitivesOnly) return value.join(", ");
    return `${value.length} items`;
  }
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > 120
      ? `${serialized.slice(0, 117)}...`
      : serialized;
  } catch {
    return String(value);
  }
}

export function AiActionCard({ proposal, onUpdated }: AiActionCardProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const [pendingAction, setPendingAction] = useState<
    "confirm" | "reject" | null
  >(null);
  const [expiredByClock, setExpiredByClock] = useState(false);

  useEffect(() => {
    if (proposal.status !== "PENDING" || !proposal.expiresAt) return;
    const expiresMs = Date.parse(proposal.expiresAt);
    if (!Number.isFinite(expiresMs)) return;

    const remainingMs = expiresMs - Date.now();
    const delay = remainingMs > 0 ? Math.min(remainingMs, 2_147_483_647) : 0;
    const timer = window.setTimeout(() => setExpiredByClock(true), delay);
    return () => window.clearTimeout(timer);
  }, [proposal.status, proposal.expiresAt]);

  const effectiveStatus =
    proposal.status === "PENDING" && expiredByClock
      ? "EXPIRED"
      : proposal.status;
  const isDestructive = proposal.riskLevel === "DESTRUCTIVE";

  const argEntries = Object.entries(proposal.args || {}).filter(
    ([, val]) => val !== undefined && val !== null && val !== "",
  );

  const handleConfirm = async () => {
    if (pendingAction) return;
    setPendingAction("confirm");
    try {
      const res = await confirmAction(proposal.id);
      onUpdated({
        ...proposal,
        status: "EXECUTED",
        result: res.result,
        summary: res.summary,
        affectedDomains: res.affectedDomains,
      });
      toast.success(
        res.summary ||
          (isEn
            ? "Action executed successfully"
            : "Đã thực hiện thao tác thành công"),
      );
      if (Array.isArray(res.affectedDomains) && res.affectedDomains.length > 0) {
        dispatchAiDomainUpdated(res.affectedDomains, {
          toolName: res.toolName,
          actionId: res.id,
        });
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not confirm this action"
            : "Không thể xác nhận thao tác";
      if (/expired/i.test(message)) {
        onUpdated({ ...proposal, status: "EXPIRED" });
      }
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  };

  const handleReject = async () => {
    if (pendingAction) return;
    setPendingAction("reject");
    try {
      await rejectAction(proposal.id);
      onUpdated({
        ...proposal,
        status: "REJECTED",
      });
      toast.message(isEn ? "Action cancelled" : "Đã hủy thao tác đề xuất");
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not cancel this action"
            : "Không thể hủy thao tác";
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div
      className="mt-2.5 rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] p-3.5 text-[#1a1409]"
      data-slot="ai-action-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
              isDestructive
                ? "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                : "border-[#e6ce9e] bg-[#f6ebd5] text-[#855f1b]"
            }`}
          >
            {isDestructive ? (
              <AlertTriangle className="size-3" aria-hidden="true" />
            ) : (
              <ShieldAlert className="size-3" aria-hidden="true" />
            )}
            <span>
              {isDestructive
                ? isEn
                  ? "DESTRUCTIVE"
                  : "RỦI RO CAO"
                : isEn
                  ? "WRITE"
                  : "GHI DỮ LIỆU"}
            </span>
          </span>
          <span className="truncate text-[12.5px] font-semibold text-[#6d4d13]">
            {formatToolName(proposal.toolName, isEn)}
          </span>
        </div>

        {effectiveStatus === "EXECUTED" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-0.5 text-[11px] font-semibold text-[#15803d]">
            <CheckCircle2 className="size-3" aria-hidden="true" />
            <span>{isEn ? "Executed" : "Đã thực hiện"}</span>
          </span>
        )}
        {effectiveStatus === "REJECTED" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8f0] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#64748b]">
            <XCircle className="size-3" aria-hidden="true" />
            <span>{isEn ? "Cancelled" : "Đã hủy"}</span>
          </span>
        )}
        {effectiveStatus === "EXPIRED" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">
            <Clock className="size-3" aria-hidden="true" />
            <span>{isEn ? "Expired" : "Đã hết hạn"}</span>
          </span>
        )}
      </div>

      <p className="mt-2 text-[13px] font-medium leading-snug text-[#1a1409]">
        {proposal.previewSummary}
      </p>

      {argEntries.length > 0 && (
        <dl className="mt-2.5 divide-y divide-[#efe4ce] rounded-lg border border-[#efe4ce] bg-white/85 px-2.5 py-1 text-[12px]">
          {argEntries.map(([key, val]) => (
            <div
              key={key}
              className="grid grid-cols-[minmax(82px,auto)_minmax(0,1fr)] gap-2 py-1.5"
            >
              <dt className="font-medium text-[#6b6150]">{formatArgKey(key)}</dt>
              <dd className="break-words text-right font-medium text-[#1a1409]">
                {formatArgValue(val)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {effectiveStatus === "PENDING" && (
        <div className="mt-3 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pendingAction !== null}
            onClick={() => void handleReject()}
            className="h-8 rounded-lg px-3 text-[12.5px] font-medium text-[#5f5543] hover:bg-[#f6ebd5] hover:text-[#1a1409]"
          >
            {pendingAction === "reject" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{isEn ? "Cancel" : "Hủy"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={pendingAction !== null}
            onClick={() => void handleConfirm()}
            className="h-8 rounded-lg bg-[#2563eb] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1d4ed8] active:bg-[#1e40af] focus-visible:ring-2 focus-visible:ring-[#2563eb]/35"
          >
            {pendingAction === "confirm" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : null}
            <span>{isEn ? "Confirm" : "Xác nhận"}</span>
          </Button>
        </div>
      )}

      {effectiveStatus === "EXECUTED" && proposal.summary && (
        <p className="mt-2.5 rounded-lg border border-[#dcfce7] bg-[#f0fdf4] px-2.5 py-1.5 text-[12px] text-[#166534]">
          {proposal.summary}
        </p>
      )}

      {effectiveStatus === "EXPIRED" && (
        <p className="mt-2 text-[11.5px] text-[#92400e]">
          {isEn
            ? "This action proposal expired. Ask Copilot again if you still want to run it."
            : "Đề xuất này đã hết hạn. Hãy yêu cầu Trợ lý AI tạo lại nếu vẫn cần thực hiện."}
        </p>
      )}
    </div>
  );
}
