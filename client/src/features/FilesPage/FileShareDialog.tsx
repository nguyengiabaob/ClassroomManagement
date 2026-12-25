import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { fileItem } from "./fileService";
import {
  buildShareUrl,
  createFileShareLink,
  getShareApiErrorMessage,
  getShareApiErrorStatus,
  listFileShareLinks,
  revokeFileShareLink,
  type ShareLinkItem,
} from "./fileShareService";

type ExpiryOption = "24" | "168" | "720" | "never";

const EXPIRY_OPTIONS: Array<{ value: ExpiryOption; label: string }> = [
  { value: "24", label: "24 giờ" },
  { value: "168", label: "7 ngày" },
  { value: "720", label: "30 ngày" },
  { value: "never", label: "Không giới hạn" },
];

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return "Không giới hạn";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Không xác định";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

const getLinkStatus = (
  link: ShareLinkItem,
  nowMs: number,
): { key: "active" | "expired" | "revoked" | "invalid"; label: string } => {
  if (link.revokedAt) return { key: "revoked", label: "Đã thu hồi" };
  if (link.expiresAt) {
    const expiresMs = Date.parse(link.expiresAt);
    if (Number.isNaN(expiresMs)) {
      return { key: "invalid", label: "Hạn không hợp lệ" };
    }
    if (expiresMs <= nowMs) {
      return { key: "expired", label: "Hết hạn" };
    }
  }
  return { key: "active", label: "Đang hoạt động" };
};

const copyTextWithFallback = async (value: string): Promise<boolean> => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to execCommand fallback for non-HTTPS origins
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

interface FileShareDialogProps {
  item: fileItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function FileShareDialogInner({
  item,
  onClose,
  onCreatingChange,
}: {
  item: fileItem;
  onClose: () => void;
  onCreatingChange: (busy: boolean) => void;
}) {
  const [expiry, setExpiry] = useState<ExpiryOption>("168");
  const [allowDownload, setAllowDownload] = useState<boolean>(true);
  const [links, setLinks] = useState<ShareLinkItem[]>([]);
  const [loadingLinks, setLoadingLinks] = useState<boolean>(true);
  const [forbidden, setForbidden] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>("");
  const [creating, setCreating] = useState<boolean>(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);
  const [newShareUrl, setNewShareUrl] = useState<string>("");
  const [newShareLinkId, setNewShareLinkId] = useState<number | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const fetchSeqRef = useRef(0);

  const fetchLinks = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoadingLinks(true);
    setLoadError("");
    setForbidden(false);
    try {
      const res = await listFileShareLinks(item.id);
      if (seq !== fetchSeqRef.current) return;
      setLinks(Array.isArray(res?.items) ? res.items : []);
      setNowMs(Date.now());
    } catch (error) {
      if (seq !== fetchSeqRef.current) return;
      if (getShareApiErrorStatus(error) === 403) {
        setForbidden(true);
        setLinks([]);
      } else {
        setLoadError(
          getShareApiErrorMessage(
            error,
            "Không thể tải danh sách liên kết chia sẻ.",
          ),
        );
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoadingLinks(false);
      }
    }
  }, [item.id]);

  useEffect(() => {
    const seq = ++fetchSeqRef.current;
    listFileShareLinks(item.id)
      .then((res) => {
        if (seq !== fetchSeqRef.current) return;
        setLinks(Array.isArray(res?.items) ? res.items : []);
        setNowMs(Date.now());
      })
      .catch((error: unknown) => {
        if (seq !== fetchSeqRef.current) return;
        if (getShareApiErrorStatus(error) === 403) {
          setForbidden(true);
          setLinks([]);
        } else {
          setLoadError(
            getShareApiErrorMessage(
              error,
              "Không thể tải danh sách liên kết chia sẻ.",
            ),
          );
        }
      })
      .finally(() => {
        if (seq === fetchSeqRef.current) setLoadingLinks(false);
      });
    return () => {
      fetchSeqRef.current += 1;
    };
  }, [item.id]);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    onCreatingChange(true);
    setCopied(false);
    try {
      const expiresInHours = expiry === "never" ? null : Number(expiry);
      const res = await createFileShareLink(item.id, {
        expiresInHours,
        allowDownload,
      });
      if (!res?.rawToken) {
        throw new Error("Phản hồi máy chủ thiếu mã liên kết chia sẻ.");
      }
      setNewShareUrl(buildShareUrl(res.rawToken));
      setNewShareLinkId(res.link?.id ?? null);
      if (res.link) {
        setLinks((prev) => [
          res.link,
          ...prev.filter((l) => l.id !== res.link.id),
        ]);
      } else {
        void fetchLinks();
      }
      setNowMs(Date.now());
      toast.success("Đã tạo liên kết chia sẻ công khai");
    } catch (error) {
      if (getShareApiErrorStatus(error) === 403) {
        setForbidden(true);
        toast.error("Bạn không có quyền tạo liên kết chia sẻ cho tệp này.");
      } else {
        toast.error(
          getShareApiErrorMessage(error, "Không thể tạo liên kết chia sẻ."),
        );
      }
    } finally {
      setCreating(false);
      onCreatingChange(false);
    }
  };

  const handleCopy = async () => {
    if (!newShareUrl) return;
    const ok = await copyTextWithFallback(newShareUrl);
    if (ok) {
      setCopied(true);
      toast.success("Đã sao chép liên kết chia sẻ");
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      toast.error("Không thể tự sao chép. Vui lòng bôi đen và copy thủ công.");
    }
  };

  const handleRevoke = async (link: ShareLinkItem) => {
    if (revokingId !== null) return;
    setRevokingId(link.id);
    try {
      const res = await revokeFileShareLink(link.id);
      setLinks((prev) =>
        prev.map((row) =>
          row.id === link.id
            ? { ...row, revokedAt: res?.revokedAt ?? new Date().toISOString() }
            : row,
        ),
      );
      if (newShareLinkId === link.id) {
        setNewShareUrl("");
        setNewShareLinkId(null);
      }
      setConfirmRevokeId(null);
      toast.success("Đã thu hồi liên kết chia sẻ");
    } catch (error) {
      if (getShareApiErrorStatus(error) === 403) {
        setForbidden(true);
        toast.error("Bạn không có quyền thu hồi liên kết chia sẻ này.");
      } else {
        toast.error(
          getShareApiErrorMessage(error, "Không thể thu hồi liên kết chia sẻ."),
        );
      }
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <DialogContent
      showCloseButton={!creating}
      className="overflow-hidden p-0 gap-0 sm:max-w-[640px]"
      style={{ borderTop: "3px solid #b88d3e" }}
    >
      <DialogHeader className="border-b border-[#ece3d0] bg-[#fdf8ec] px-6 py-4 pr-14">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-[#ead4a8] bg-white text-[#855f1b]">
            <Share2 size={18} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-[16px] font-semibold text-[#1e1c22]">
              Chia sẻ liên kết công khai
            </DialogTitle>
            <DialogDescription className="mt-0.5 truncate text-[12.5px] text-[#5c5140]">
              {item.name} · Người có liên kết có thể xem mà không cần đăng nhập.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="grid gap-4 bg-[#faf8f4] px-6 py-5">
        {forbidden && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-[#fecdd3] bg-[#fff1f2] px-3.5 py-3 text-[12.5px] text-[#be123c]"
          >
            <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Không đủ quyền quản lý chia sẻ</p>
              <p className="mt-0.5 text-[12px] text-[#9f1239]">
                Tài khoản của bạn không có quyền xem hoặc tạo liên kết chia sẻ
                công khai cho tệp này (403 Forbidden). Vui lòng liên hệ người tải
                lên hoặc quản trị viên dự án.
              </p>
            </div>
          </div>
        )}

        {/* Create new share link card */}
        {!forbidden && (
          <section className="grid gap-3 rounded-[11px] border border-[#ead4a8] border-l-[3px] border-l-[#b88d3e] bg-white p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1e1c22]">
              <Globe size={15} className="text-[#b88d3e]" aria-hidden="true" />
              <span>Tạo liên kết mới</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <div className="grid gap-1.5">
                <label
                  htmlFor="share-expiry-select"
                  className="text-[12px] font-semibold text-[#4b4234]"
                >
                  Thời hạn hiệu lực
                </label>
                <Select
                  value={expiry}
                  onValueChange={(value) => {
                    if (value) setExpiry(value as ExpiryOption);
                  }}
                  disabled={creating}
                >
                  <SelectTrigger
                    id="share-expiry-select"
                    className="h-9 w-full border-[#d8cbb2] bg-white text-[13px]"
                  >
                    <SelectValue>
                      {EXPIRY_OPTIONS.find((opt) => opt.value === expiry)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {EXPIRY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-[8px] border border-[#e6decb] bg-[#fdfaf2] px-3 text-[12.5px] font-medium text-[#2c261b]">
                <Checkbox
                  checked={allowDownload}
                  onCheckedChange={(checked) =>
                    setAllowDownload(checked === true)
                  }
                  disabled={creating}
                />
                <span>Cho phép tải xuống</span>
              </label>
            </div>

            <div className="flex justify-end pt-0.5">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#9e762c] bg-[#b88d3e] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#9e762c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b88d3e] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Link2 size={14} aria-hidden="true" />
                )}
                <span>
                  {creating ? "Đang tạo..." : "Tạo liên kết chia sẻ"}
                </span>
              </button>
            </div>
          </section>
        )}

        {/* One-time full URL banner */}
        {newShareUrl && (
          <section
            role="status"
            aria-live="polite"
            className="grid gap-2.5 rounded-[11px] border border-[#deb975] bg-[#fdf8ec] p-4"
          >
            <div className="flex items-start gap-2 text-[12.5px] text-[#6d4d13]">
              <AlertTriangle
                size={15}
                className="mt-0.5 shrink-0 text-[#b45309]"
                aria-hidden="true"
              />
              <p className="font-medium leading-[1.45]">
                Liên kết đầy đủ chỉ hiển thị <strong>một lần duy nhất</strong>.
                Vui lòng sao chép và gửi ngay trước khi đóng hộp thoại này.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                value={newShareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Liên kết chia sẻ công khai"
                className="h-9 min-w-0 flex-1 rounded-[7px] border border-[#dec796] bg-white px-3 text-[12.5px] font-medium text-[#1e1c22] tabular-nums outline-none"
              />
              <button
                type="button"
                aria-label="Sao chép liên kết chia sẻ"
                onClick={() => void handleCopy()}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[7px] border border-[#b88d3e] bg-white px-3 text-xs font-semibold text-[#855f1b] transition-colors hover:bg-[#f6ebd5]"
              >
                {copied ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          </section>
        )}

        {/* Existing share links list */}
        <section className="grid gap-2.5 rounded-[11px] border border-[#e6e0d4] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-[#1e1c22]">
              Liên kết đã tạo ({links.length})
            </h3>
            {!forbidden && (
              <button
                type="button"
                onClick={() => void fetchLinks()}
                disabled={loadingLinks}
                className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-[#e2dcd0] bg-[#faf8f4] px-2 text-[11.5px] font-medium text-[#5c5140] hover:bg-[#f1ece2] disabled:opacity-50"
              >
                <RefreshCw
                  size={12}
                  className={loadingLinks ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                Làm mới
              </button>
            )}
          </div>

          {loadingLinks ? (
            <div className="flex items-center justify-center gap-2 py-6 text-[12.5px] text-[#6b6152]">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              <span>Đang tải danh sách liên kết...</span>
            </div>
          ) : loadError ? (
            <p
              role="alert"
              className="rounded-[8px] border border-[#fecdd3] bg-[#fff1f2] px-3 py-2.5 text-[12.5px] text-[#be123c]"
            >
              {loadError}
            </p>
          ) : links.length === 0 ? (
            <p className="rounded-[8px] border border-dashed border-[#dfd7c5] bg-[#faf8f4] px-3 py-5 text-center text-[12.5px] text-[#6b6152]">
              Chưa có liên kết chia sẻ nào cho tệp này.
            </p>
          ) : (
            <ul className="grid gap-2 max-h-[240px] overflow-y-auto pr-0.5">
              {links.map((link) => {
                const status = getLinkStatus(link, nowMs);
                const isConfirming = confirmRevokeId === link.id;
                const isRevokingThis = revokingId === link.id;
                return (
                  <li
                    key={link.id}
                    className="flex flex-col gap-2 rounded-[9px] border border-[#ece6d9] bg-[#fdfcfa] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 grid gap-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <code className="rounded border border-[#e5d4b2] bg-[#f6ebd5] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#6d4d13]">
                          {link.tokenPrefix}…
                        </code>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                            status.key === "active"
                              ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
                              : status.key === "expired" || status.key === "invalid"
                                ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                                : "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]"
                          }`}
                        >
                          {status.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                            link.allowDownload
                              ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                              : "border-[#e2e8f0] bg-[#f1f5f9] text-[#475569]"
                          }`}
                        >
                          {link.allowDownload ? (
                            <Download size={10} aria-hidden="true" />
                          ) : (
                            <Eye size={10} aria-hidden="true" />
                          )}
                          {link.allowDownload ? "Cho phép tải" : "Chỉ xem"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-[#6b6152] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Eye size={12} aria-hidden="true" />
                          {link.viewCount} lượt xem
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} aria-hidden="true" />
                          Hết hạn: {formatDateTime(link.expiresAt)}
                        </span>
                      </div>
                    </div>

                    {status.key !== "revoked" && !forbidden && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={revokingId !== null}
                              onClick={() => void handleRevoke(link)}
                              aria-label={`Xác nhận thu hồi liên kết ${link.tokenPrefix}`}
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-[7px] border border-[#e11d48] bg-[#e11d48] px-2.5 text-[11.5px] font-semibold text-white hover:bg-[#be123c] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isRevokingThis && (
                                <Loader2
                                  size={12}
                                  className="animate-spin"
                                  aria-hidden="true"
                                />
                              )}
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              disabled={revokingId !== null}
                              onClick={() => setConfirmRevokeId(null)}
                              className="inline-flex h-8 items-center justify-center rounded-[7px] border border-[#d4cbba] bg-white px-2 text-[11.5px] font-medium text-[#4b4234] hover:bg-[#f4f1ea] disabled:opacity-50"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={revokingId !== null}
                            onClick={() => setConfirmRevokeId(link.id)}
                            aria-label={`Thu hồi liên kết ${link.tokenPrefix}`}
                            className="inline-flex h-8 items-center justify-center gap-1 rounded-[7px] border border-[#fecdd3] bg-white px-2.5 text-[11.5px] font-semibold text-[#be123c] transition-colors hover:bg-[#fff1f2] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Ban size={12} aria-hidden="true" />
                            Thu hồi
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </DialogBody>

      <DialogFooter className="border-t border-[#ece6d9] bg-[#fdfcfa] px-6 py-3">
        <button
          type="button"
          disabled={creating}
          onClick={onClose}
          aria-label="Đóng hộp thoại chia sẻ"
          className="inline-flex h-9 items-center justify-center rounded-[8px] border border-[#d4cbba] bg-white px-4 text-xs font-semibold text-[#3c362c] hover:bg-[#f4f1ea] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Đóng
        </button>
      </DialogFooter>
    </DialogContent>
  );
}

export default function FileShareDialog({
  item,
  open,
  onOpenChange,
}: FileShareDialogProps) {
  const [creating, setCreating] = useState(false);

  return (
    <Dialog
      open={open && Boolean(item)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && creating) return;
        onOpenChange(nextOpen);
      }}
    >
      {item && (
        <FileShareDialogInner
          key={`${item.id}-${open}`}
          item={item}
          onClose={() => {
            if (!creating) onOpenChange(false);
          }}
          onCreatingChange={setCreating}
        />
      )}
    </Dialog>
  );
}
