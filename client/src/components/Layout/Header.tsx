import { Bell, Menu, Search, Settings, UserRound } from "lucide-react";
import { type ChangeEvent, type KeyboardEvent, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AccountMenu,
  type AccountDropdownUser,
} from "@/features/Account/AccountMenu";
import { useLanguage } from "@/features/Language/LanguageContext";
import { NotificationDropdown } from "@/features/Notifications/NotificationDropdown";
import { defaultSections } from "@/utils";

export type UserProp = AccountDropdownUser;

export interface HeaderProps {
  user?: UserProp;
  notificationCount?: number;
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  onQuickNavigate?: (url: string) => void;
  onNotificationClick?: () => void;
  onNotificationNavigate?: (url: string) => void;
  onSettingsClick?: () => void;
  onProfileClick?: () => void;
  onLogoutClick?: () => void;
  onOpenMobileMenu?: () => void;
}

export const Header = ({
  user,
  notificationCount = 0,
  searchValue = "",
  searchPlaceholder,
  onSearchChange,
  onQuickNavigate,
  onNotificationClick,
  onNotificationNavigate,
  onSettingsClick,
  onProfileClick,
  onLogoutClick,
  onOpenMobileMenu,
}: HeaderProps) => {
  const { t } = useLanguage();
  const [searchFocused, setSearchFocused] = useState(false);

  const quickDestinations = useMemo(() => {
    const navItems = defaultSections.flatMap((section) =>
      section.items.map((item) => ({
        title: item.title,
        url: item.url,
        icon: item.icon,
      })),
    );
    return [
      ...navItems,
      { title: "Thông báo", url: "/notifications", icon: Bell },
      { title: "Tài khoản", url: "/account", icon: UserRound },
    ];
  }, []);

  const matchedDestinations = useMemo(() => {
    const query = searchValue.trim().toLocaleLowerCase("vi");
    if (!query) return [];
    return quickDestinations
      .filter((item) => {
        const label = t(item.title).toLocaleLowerCase("vi");
        const raw = item.title.toLocaleLowerCase("vi");
        return label.includes(query) || raw.includes(query) || item.url.includes(query);
      })
      .slice(0, 5);
  }, [quickDestinations, searchValue, t]);

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    onSearchChange?.(event.target.value);
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setSearchFocused(false);
    } else if (event.key === "Enter" && matchedDestinations.length > 0) {
      event.preventDefault();
      onQuickNavigate?.(matchedDestinations[0].url);
      setSearchFocused(false);
    }
  };

  const placeholderText =
    searchPlaceholder || t("Tìm dự án, công việc hoặc chuyển trang...");

  return (
    <header className="flex h-16 w-full shrink-0 items-center border-b border-border bg-[#fcf9f2] px-3 sm:px-6 lg:px-8 dark:bg-card">
      {/* Mobile Hamburger Menu Button */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("Mở menu thanh bên")}
        onClick={onOpenMobileMenu}
        className="-ml-1 mr-1 size-11 shrink-0 rounded-lg text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] focus-visible:ring-2 focus-visible:ring-ring lg:hidden dark:text-[#deb975] dark:hover:bg-accent"
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      {/* Mobile Brand Indicator */}
      <div className="mr-2 flex shrink-0 items-center gap-2 lg:hidden">
        <img
          src="/images/ldn-favicon.png"
          alt="LDN Design & Construction"
          className="size-8 shrink-0 object-contain"
        />
        <span className="hidden text-sm font-semibold tracking-tight text-foreground sm:inline">
          LDN Design &amp; Construction
        </span>
      </div>

      <div className="relative mr-auto min-w-0 flex-1 pr-3 sm:pr-6 lg:max-w-md xl:max-w-lg">
        <label className="relative block">
          <span className="sr-only">{placeholderText}</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-[17px] -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={searchValue}
            onChange={handleSearchChange}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => {
              // Allow click on suggestion item before closing
              window.setTimeout(() => setSearchFocused(false), 120);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={placeholderText}
            className="h-10 rounded-lg border-border bg-card pl-10 pr-4 text-sm text-foreground shadow-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/20"
          />
        </label>

        {searchFocused && matchedDestinations.length > 0 && (
          <div
            role="listbox"
            aria-label={t("Chuyển nhanh")}
            className="absolute left-0 right-3 top-full z-40 mt-1.5 overflow-hidden rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-md sm:right-6"
          >
            <p className="px-3 py-1 text-xs font-medium text-muted-foreground">
              {t("Chuyển nhanh")}
            </p>
            {matchedDestinations.map((dest) => (
              <button
                key={dest.url}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onQuickNavigate?.(dest.url);
                  setSearchFocused(false);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-foreground hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
              >
                <dest.icon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="truncate">{t(dest.title)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <NotificationDropdown
          notificationCount={notificationCount}
          onNavigate={onNotificationNavigate}
          onViewAll={onNotificationClick}
        />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("Cài đặt")}
          onClick={onSettingsClick}
          className="hidden size-10 rounded-lg text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] sm:inline-flex dark:text-[#deb975] dark:hover:bg-accent"
        >
          <Settings className="size-5" strokeWidth={1.85} aria-hidden="true" />
        </Button>

        {user && (
          <AccountMenu
            user={user}
            onOpenProfile={onProfileClick}
            onOpenSettings={onSettingsClick}
            onLogout={onLogoutClick}
          />
        )}
      </div>
    </header>
  );
};

export default Header;
