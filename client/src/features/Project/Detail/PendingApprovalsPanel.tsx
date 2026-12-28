import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  RefreshCw,
  ShieldCheck,
  XCircle,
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  canActOnPendingApproval,
  getApprovalEntityMeta,
  getApprovalError,
  getProjectPendingApprovals,
  submitApprovalDecision,
  type PendingApprovalItem,
} from "../financialApprovalsService";
import { formatCompactVnd, formatShortDate, formatVnd } from "../projectOverviewHelpers";
import type { ProjectFinancialPermissions } from "../projectPermissionsHelpers";

interface PendingApprovalsPanelProps {
  projectId: number;
  financialPermissions: ProjectFinancialPermissions;
  isEn: boolean;
  onDecisionCompleted: () => void;
}

const ENTITY_BADGE_TONES: Record<
  "quotation" | "expense" | "material" | "labor" | "subcontract",
  string
> = {
  quotation:
    "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]",
  expense:
    "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]",
  material:
    "border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]",
  labor:
    "border-[#99f6e4] bg-[#f0fdfa] text-[#0f766e] dark:border-[#115e59] dark:bg-[#0f2926] dark:text-[#5eead4]",
  subcontract:
    "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]",
};

export default function PendingApprovalsPanel({
  projectId,
  financialPermissions,
  isEn,
  onDecisionCompleted,
}: PendingApprovalsPanelProps) {
  const [reloadTick, setReloadTick] = useState(0);
  const [items, setItems] = useState<PendingApprovalItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<PendingApprovalItem | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const reload = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getProjectPendingApprovals(projectId, controller.signal)
      .then((res) => {
        if (!active || controller.signal.aborted) return;
        setItems(res.items);
        setTotal(res.total);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return;
        setError(getApprovalError(err, isEn));
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [projectId, reloadTick, isEn]);

  const canActOnItem = (item: PendingApprovalItem): boolean =>
    canActOnPendingApproval(item, financialPermissions);

  const handleApprove = async (item: PendingApprovalItem) => {
    const key = `${item.entityType}-${item.entityId}`;
    if (busyKey || !canActOnItem(item)) return;
    setBusyKey(key);
    try {
      await submitApprovalDecision(
        projectId,
        item.entityType,
        item.entityId,
        { action: "APPROVE" },
      );
      toast.success(
        isEn
          ? `Approved: ${item.title}`
          : `Đã phê duyệt: ${item.title}`,
      );
      reload();
      onDecisionCompleted();
    } catch (err) {
      toast.error(getApprovalError(err, isEn));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmReject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rejectTarget || rejecting || !canActOnItem(rejectTarget)) return;
    setRejecting(true);
    try {
      await submitApprovalDecision(
        projectId,
        rejectTarget.entityType,
        rejectTarget.entityId,
        {
          action: "REJECT",
          reason: rejectReason.trim() || undefined,
        },
      );
      toast.success(
        isEn
          ? `Rejected: ${rejectTarget.title}`
          : `Đã từ chối: ${rejectTarget.title}`,
      );
      setRejectTarget(null);
      setRejectReason("");
      reload();
      onDecisionCompleted();
    } catch (err) {
      toast.error(getApprovalError(err, isEn));
    } finally {
      setRejecting(false);
    }
  };

  // Hide panel completely when loaded with zero pending items and no error
  if (!loading && !error && total === 0 && items.length === 0) {
    return null;
  }

  return (
    <>
      <article className="project-overview-card is-amber-accent">
        <div className="project-overview-section-header is-amber">
          <div className="project-overview-section-title-group">
            <h3>
              <ShieldCheck size={16} aria-hidden="true" />
              <span>
                {isEn ? "Pending Approvals" : "Chờ phê duyệt tài chính"}
              </span>
              {total > 0 && (
                <span className="ml-1 inline-flex items-center rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                  {total}
                </span>
              )}
            </h3>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={reload}
            aria-label={isEn ? "Refresh approvals" : "Làm mới danh sách chờ duyệt"}
            className="h-7 gap-1 px-2 text-[11px]"
          >
            <RefreshCw
              size={12}
              className={loading ? "animate-spin" : undefined}
              aria-hidden="true"
            />
            <span>{isEn ? "Refresh" : "Làm mới"}</span>
          </Button>
        </div>

        <div className="p-4">
          {loading && items.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "Checking pending approvals..."
                : "Đang kiểm tra chứng từ chờ duyệt..."}
            </p>
          ) : error ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#be123c] dark:text-[#fda4af]">
              <span>{error}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={reload}
                className="h-7 text-xs"
              >
                {isEn ? "Retry" : "Thử lại"}
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {items.map((item) => {
                const key = `${item.entityType}-${item.entityId}`;
                const meta = getApprovalEntityMeta(item.entityType, isEn);
                const requiresDirectorApproval =
                  item.needsDirectorApproval !== false;
                const allowed = canActOnItem(item);
                const blockedByDirector =
                  requiresDirectorApproval &&
                  !financialPermissions.canApproveAboveThreshold;
                const isBusy = busyKey === key;

                return (
                  <li
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ENTITY_BADGE_TONES[meta.tone]}`}
                        >
                          {meta.label}
                        </span>
                        {requiresDirectorApproval && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]">
                            <AlertTriangle size={10} aria-hidden="true" />
                            <span>
                              {isEn
                                ? "Director (ADMIN) Approval"
                                : "Cần Giám đốc (ADMIN) duyệt"}
                            </span>
                          </span>
                        )}
                        <span className="text-[10.5px] text-muted-foreground tabular-nums">
                          {formatShortDate(item.createdAt)}
                        </span>
                      </div>

                      <p className="truncate font-semibold text-foreground">
                        {item.title}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <strong className="text-foreground">
                          {formatVnd(item.amountNet)}
                        </strong>
                        <span>({isEn ? "Net" : "Trước VAT"})</span>
                        {item.vatAmount > 0 && (
                          <span>
                            · VAT {formatCompactVnd(item.vatAmount, isEn)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!allowed || Boolean(busyKey)}
                        title={
                          blockedByDirector
                            ? isEn
                              ? "Director (ADMIN) approval required"
                              : "Cần Giám đốc (ADMIN) duyệt"
                            : !allowed
                              ? isEn
                                ? "No approval permission"
                                : "Bạn không có quyền phê duyệt"
                              : undefined
                        }
                        onClick={() => void handleApprove(item)}
                        className="h-7 gap-1 border-[#a7f3d0] bg-[#ecfdf5] px-2 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-45 dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                      >
                        <Check size={12} aria-hidden="true" />
                        <span>
                          {isBusy
                            ? isEn
                              ? "..."
                              : "..."
                            : isEn
                              ? "Approve"
                              : "Duyệt"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!allowed || Boolean(busyKey)}
                        title={
                          blockedByDirector
                            ? isEn
                              ? "Director (ADMIN) approval required"
                              : "Cần Giám đốc (ADMIN) duyệt"
                            : !allowed
                              ? isEn
                                ? "No approval permission"
                                : "Bạn không có quyền phê duyệt"
                              : undefined
                        }
                        onClick={() => {
                          setRejectTarget(item);
                          setRejectReason("");
                        }}
                        className="h-7 gap-1 border-[#fecdd3] bg-[#fff1f2] px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] disabled:opacity-45 dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]"
                      >
                        <XCircle size={12} aria-hidden="true" />
                        <span>{isEn ? "Reject" : "Từ chối"}</span>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </article>

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open && !rejecting) {
            setRejectTarget(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Reject Approval Item" : "Từ chối phê duyệt chứng từ"}
            </DialogTitle>
            <DialogDescription>
              {rejectTarget?.title}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmReject(e)}>
            <DialogBody className="space-y-3">
              <div className="grid gap-1.5">
                <Label htmlFor="approval-reject-reason">
                  {isEn ? "Reason (optional)" : "Lý do từ chối (khuyến nghị)"}
                </Label>
                <Textarea
                  id="approval-reject-reason"
                  rows={3}
                  maxLength={400}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={
                    isEn
                      ? "Explain why this item is rejected..."
                      : "Nhập lý do yêu cầu điều chỉnh hoặc từ chối..."
                  }
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={rejecting}
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason("");
                }}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={rejecting}
                className="bg-[#c4242a] text-white hover:bg-[#a61d22]"
              >
                {rejecting
                  ? isEn
                    ? "Rejecting..."
                    : "Đang từ chối..."
                  : isEn
                    ? "Confirm Reject"
                    : "Xác nhận từ chối"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
