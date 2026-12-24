import { type FormEvent, useState } from "react";
import {
  Check,
  Copy,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCurrentUser } from "@/features/login/loginService";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import type { AppDispatch, RootState } from "@/redux/store";
import { saveUserlogined } from "@/redux/usersReducer";
import { logout } from "@/shared/auth.api";

interface StoredSessionSnapshot {
  id?: number;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  authentication?: boolean;
}

function readStoredSession(): StoredSessionSnapshot {
  try {
    const raw = localStorage.getItem("user_session");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as StoredSessionSnapshot)
      : {};
  } catch {
    return {};
  }
}

function formatRoleLabel(role?: string): string {
  if (!role) return "Thành viên";
  const upper = role.trim().toUpperCase();
  if (upper === "ADMIN") return "Quản trị viên";
  if (upper === "USER") return "Thành viên";
  if (role === "instructor") return "Chỉ huy trưởng · Quản lý";
  if (role === "student") return "Thành viên dự án";
  return role;
}

/**
 * Current signed-in user profile page linked from the sidebar account item and header avatar menu.
 */
export default function AccountPage() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const reduxUser = useSelector((state: RootState) => state.users);

  const fallbackSession = readStoredSession();
  const accountId = reduxUser.id ?? fallbackSession.id;
  const displayName = reduxUser.name || fallbackSession.name || "";
  const accountEmail = reduxUser.email || fallbackSession.email || "";
  const accountPhone = reduxUser.phone || fallbackSession.phone || "";
  const accountRole = reduxUser.role || fallbackSession.role || "";
  const isAuthenticated = Boolean(
    reduxUser.authentication ||
      fallbackSession.authentication ||
      localStorage.getItem("access_token"),
  );

  const [editedName, setEditedName] = useState<string | null>(null);
  const [editedPhone, setEditedPhone] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const nameInput = editedName ?? displayName;
  const phoneInput = editedPhone ?? accountPhone;

  const handleRefreshFromServer = async () => {
    setIsRefreshing(true);
    try {
      const { data: current } = await getCurrentUser();
      dispatch(
        saveUserlogined({
          id: current.id,
          name: current.name,
          email: current.email,
          phone: current.phone ?? "",
          role: current.role ?? accountRole,
          authentication: true,
        }),
      );
      localStorage.setItem(
        "user_session",
        JSON.stringify({
          ...readStoredSession(),
          ...current,
          authentication: true,
        }),
      );
      setEditedName(null);
      setEditedPhone(null);
      toast.success("Đã đồng bộ thông tin tài khoản mới nhất");
    } catch {
      toast.error("Không thể đồng bộ từ máy chủ lúc này");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSaveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = nameInput.trim();
    const trimmedPhone = phoneInput.trim();

    if (!trimmedName) {
      toast.error("Vui lòng nhập họ và tên hiển thị");
      return;
    }

    dispatch(
      saveUserlogined({
        name: trimmedName,
        phone: trimmedPhone,
      }),
    );

    const prevSnapshot = readStoredSession();
    try {
      localStorage.setItem(
        "user_session",
        JSON.stringify({
          ...prevSnapshot,
          id: accountId,
          name: trimmedName,
          email: accountEmail || prevSnapshot.email,
          phone: trimmedPhone,
          role: accountRole || prevSnapshot.role,
          authentication: isAuthenticated,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }

    setEditedName(null);
    setEditedPhone(null);
    toast.success("Đã cập nhật thông tin tài khoản trong phiên hiện tại");
  };

  const handleCopyEmail = async () => {
    if (!accountEmail) return;
    try {
      await navigator.clipboard.writeText(accountEmail);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      toast.error("Không thể sao chép email");
    }
  };

  const handleLogoutSession = async () => {
    try {
      await logout();
    } finally {
      dispatch(saveUserlogined(null));
      localStorage.removeItem("user_session");
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      navigate("/login", { replace: true });
    }
  };

  const initials = getInitials(displayName || accountEmail || "TK");
  const isDirty =
    nameInput.trim() !== displayName || phoneInput.trim() !== accountPhone;

  return (
    <section
      className="mx-auto w-full max-w-[980px] pb-8 text-left"
      aria-labelledby="account-page-title"
    >
      {/* Header */}
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1
            id="account-page-title"
            className="text-[24px] font-semibold tracking-tight text-[#111111]"
          >
            Thông tin tài khoản
          </h1>
          <p className="mt-1 text-[14px] text-[#5f6368]">
            Hồ sơ tài khoản đang đăng nhập, vai trò điều phối và trạng thái phiên
            làm việc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={handleRefreshFromServer}
            className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
          >
            <RefreshCw
              size={14}
              className={isRefreshing ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>Đồng bộ tài khoản</span>
          </Button>

          <Link
            to="/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#5f6368] transition-colors hover:bg-[#f8f7f4] hover:text-[#111111]"
          >
            <Settings size={14} aria-hidden="true" />
            <span>Cài đặt</span>
          </Link>
        </div>
      </header>

      {/* Section 1: Personal Profile Info */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#e6e4de] py-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8">
        <div>
          <div className="rounded-xl border border-[#e6e4de] bg-white p-5">
            <div className="flex items-center gap-3.5">
              <Avatar className="size-12 border border-[#e6ce9e]">
                <AvatarFallback className="bg-[#deb975] text-[15px] font-semibold text-[#1a1409]">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h2 className="truncate text-[16px] font-semibold text-[#111111]">
                  {displayName || "Chưa cập nhật tên"}
                </h2>
                <p className="mt-0.5 truncate text-[12.5px] text-[#6d4d13]">
                  {formatRoleLabel(accountRole)}
                </p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-[#f0efeb] pt-4 text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6b6b6b]">Mã tài khoản</dt>
                <dd className="font-medium text-[#111111] tabular-nums">
                  {accountId ? `#${accountId}` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6b6b6b]">Trạng thái</dt>
                <dd className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfae5] px-2 py-0.5 text-[11px] font-medium text-[#04250e]">
                  <span
                    className="size-1.5 rounded-full bg-[#247b50]"
                    aria-hidden="true"
                  />
                  {isAuthenticated ? "Đang hoạt động" : "Chưa xác thực"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6b6b6b]">Email</dt>
                <dd className="max-w-[165px] truncate font-medium text-[#111111]">
                  {accountEmail || "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-[#e6e4de] bg-white p-5"
        >
          <div className="mb-4 border-b border-[#f0efeb] pb-3">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#111111]">
              <UserRound size={16} className="text-[#6d4d13]" />
              <span>Thông tin cá nhân</span>
            </h3>
            <p className="mt-1 text-[12.5px] text-[#6b6b6b]">
              Kiểm tra và chỉnh sửa tên hiển thị hoặc số điện thoại liên hệ trên
              hệ thống.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="account-name"
                className="text-[13px] font-medium text-[#111111]"
              >
                Họ và tên
              </label>
              <Input
                id="account-name"
                value={nameInput}
                onChange={(event) => setEditedName(event.target.value)}
                placeholder="Nhập họ tên người dùng"
                className="h-9.5 border-[#d4d1c9] bg-white text-[13.5px]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="account-phone"
                className="flex items-center gap-1.5 text-[13px] font-medium text-[#111111]"
              >
                <Phone size={13} className="text-[#6b6b6b]" />
                <span>Số điện thoại</span>
              </label>
              <Input
                id="account-phone"
                value={phoneInput}
                onChange={(event) => setEditedPhone(event.target.value)}
                placeholder="Chưa có số điện thoại"
                className="h-9.5 border-[#d4d1c9] bg-white text-[13.5px] tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="account-email"
                className="flex items-center gap-1.5 text-[13px] font-medium text-[#111111]"
              >
                <Mail size={13} className="text-[#6b6b6b]" />
                <span>Email đăng nhập</span>
              </label>
              <div className="relative flex items-center">
                <Input
                  id="account-email"
                  value={accountEmail || "Chưa liên kết email"}
                  readOnly
                  className="h-9.5 border-[#e6e4de] bg-[#faf8f4] pr-9 text-[13.5px] text-[#5f6368]"
                />
                {accountEmail && (
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    title="Sao chép email"
                    aria-label="Sao chép email"
                    className="absolute right-2 inline-flex size-7 items-center justify-center rounded text-[#6b6b6b] hover:bg-[#ede9df] hover:text-[#111111]"
                  >
                    {copiedEmail ? (
                      <Check size={13.5} className="text-[#247b50]" />
                    ) : (
                      <Copy size={13.5} />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="account-role"
                className="flex items-center gap-1.5 text-[13px] font-medium text-[#111111]"
              >
                <ShieldCheck size={13} className="text-[#6b6b6b]" />
                <span>Vai trò hệ thống</span>
              </label>
              <Input
                id="account-role"
                value={formatRoleLabel(accountRole)}
                readOnly
                className="h-9.5 border-[#e6e4de] bg-[#faf8f4] text-[13.5px] text-[#5f6368]"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0efeb] pt-4">
            <span className="text-[12px] text-[#6b6b6b]">
              Thay đổi áp dụng ngay trong phiên hiện tại.
            </span>

            <Button
              type="submit"
              disabled={!isDirty}
              className="h-9 border border-[var(--action)] bg-[var(--action)] px-4 text-[13px] font-semibold text-white hover:border-[var(--action-hover)] hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
            >
              Lưu thay đổi
            </Button>
          </div>
        </form>
      </div>

      {/* Section 2: Active Session */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#e6e4de] py-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:gap-8">
        <div>
          <h2 className="text-[15px] font-semibold text-[#111111]">
            Phiên đăng nhập
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#6b6b6b]">
            Quản lý trạng thái xác thực và thoát an toàn khỏi trình duyệt dùng
            chung.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#e6e4de] bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[13.5px] font-medium text-[#111111]">
              Phiên trình duyệt hiện tại{" "}
              <span className="font-normal text-[#247b50]">
                {isAuthenticated ? "· Đã xác thực" : "· Chưa có token"}
              </span>
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#6b6b6b]">
              {accountEmail
                ? `Đăng nhập dưới tài khoản ${accountEmail}`
                : "Phiên làm việc cục bộ trên thiết bị này"}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleLogoutSession}
            className="h-9 shrink-0 gap-1.5 border-[#f5c2be] bg-white px-3.5 text-[13px] font-medium text-[#c4242a] hover:bg-[#ffedea] hover:text-[#831c1e]"
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Đăng xuất</span>
          </Button>
        </div>
      </div>
    </section>
  );
}
