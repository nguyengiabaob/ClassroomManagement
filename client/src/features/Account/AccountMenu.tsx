import { useEffect, useRef, useState } from "react";
import { LogOut, Settings, UserRound } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import { useLanguage } from "@/features/Language/LanguageContext";

export interface AccountDropdownUser {
  name: string;
  role: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  initials?: string;
}

interface AccountMenuProps {
  user: AccountDropdownUser;
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
  onLogout?: () => void;
}

/**
 * Header user avatar trigger that opens an account dropdown with personal info, settings, and sign-out.
 */
export function AccountMenu({
  user,
  onOpenProfile,
  onOpenSettings,
  onLogout,
}: AccountMenuProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const initials =
    user.initials || getInitials(user.name || user.email || "TK");
  const subtitle = user.email || user.phone || user.role;

  return (
    <div className="relative" ref={containerRef}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Tài khoản của ${user.name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`ml-1 size-10 rounded-full p-0 hover:ring-2 hover:ring-[#b88d3e]/30 ${
          open ? "ring-2 ring-[#b88d3e]/40" : ""
        }`}
      >
        <Avatar className="size-9 border border-white">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="size-full object-cover"
            />
          ) : (
            <AvatarFallback className="bg-[#deb975] text-xs font-bold text-[#1a1409]">
              {initials}
            </AvatarFallback>
          )}
        </Avatar>
      </Button>

      {open && (
        <div
          data-ui
          role="menu"
          aria-label="Menu tài khoản"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-xl border border-[#e6e4de] bg-white text-left shadow-[0_14px_34px_-10px_rgba(26,20,9,0.16),0_2px_8px_-2px_rgba(26,20,9,0.06)]" /* taste-skill-ignore */
        >
          {/* Current Account Summary */}
          <div className="flex items-center gap-3 border-b border-[#f0efeb] px-3.5 py-3">
            <Avatar className="size-9 shrink-0 border border-[#e6ce9e]">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="size-full object-cover"
                />
              ) : (
                <AvatarFallback className="bg-[#deb975] text-xs font-bold text-[#1a1409]">
                  {initials}
                </AvatarFallback>
              )}
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[#111111]">
                {user.name || t("Tài khoản")}
              </p>
              <p className="truncate text-[11.5px] text-[#5f6368]">{subtitle}</p>
            </div>
          </div>

          {/* Options */}
          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfile?.();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#111111] transition-colors hover:bg-[#fcf9f2] hover:text-[#6d4d13]"
            >
              <UserRound size={15} className="shrink-0 text-[#6d4d13]" />
              <span>Thông tin cá nhân</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings?.();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#111111] transition-colors hover:bg-[#fcf9f2] hover:text-[#6d4d13]"
            >
              <Settings size={15} className="shrink-0 text-[#5f6368]" />
              <span>{t("Cài đặt")}</span>
            </button>
          </div>

          {onLogout && (
            <div className="border-t border-[#f0efeb] p-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#c4242a] transition-colors hover:bg-[#ffedea] hover:text-[#831c1e]"
              >
                <LogOut size={15} className="shrink-0" />
                <span>{t("Đăng xuất")}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AccountMenu;
