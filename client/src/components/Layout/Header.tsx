import { Menu, Search, Settings } from "lucide-react"
import type { ChangeEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AccountMenu, type AccountDropdownUser } from "@/features/Account/AccountMenu"
import { useLanguage } from "@/features/Language/LanguageContext"
import { NotificationDropdown } from "@/features/Notifications/NotificationDropdown"

export type UserProp = AccountDropdownUser

export interface HeaderProps {
  title?: string
  user?: UserProp
  notificationCount?: number
  searchValue?: string
  onSearchChange?: (value: string) => void
  onNotificationClick?: () => void
  onNotificationNavigate?: (url: string) => void
  onSettingsClick?: () => void
  onProfileClick?: () => void
  onLogoutClick?: () => void
  onNavigationChange?: (item: string) => void
  onOpenMobileMenu?: () => void
}

export const Header = ({
  user,
  notificationCount = 0,
  searchValue,
  onSearchChange,
  onNotificationClick,
  onNotificationNavigate,
  onSettingsClick,
  onProfileClick,
  onLogoutClick,
  onOpenMobileMenu,
}: HeaderProps) => {
  const { t } = useLanguage()
  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    onSearchChange?.(event.target.value)
  }

  return (
    <header className="flex h-16 w-full shrink-0 items-center border-b border-[#ece7dc] bg-[#fcf9f2] px-3 sm:px-6 lg:px-8">
      {/* Mobile Hamburger Menu Button */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("Mở menu thanh bên")}
        onClick={onOpenMobileMenu}
        className="-ml-1 mr-1 size-9 shrink-0 rounded-xl text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35 lg:hidden"
      >
        <Menu className="size-5" />
      </Button>

      {/* Mobile Brand Indicator */}
      <div className="mr-2 flex shrink-0 items-center gap-2 lg:hidden">
        <span
          className="size-7 shrink-0 rounded-lg border border-[#cfa65a]"
          style={{
            backgroundColor: "#deb975",
            boxShadow: "0 4px 10px rgba(184, 141, 62, 0.24)",
          }}
        />
        <span className="hidden text-sm font-bold tracking-tight text-slate-900 sm:inline">
          ConstructFriendly
        </span>
      </div>

      <div className="mr-auto min-w-0 flex-1 pr-3 sm:pr-6 lg:max-w-md xl:max-w-lg">
        <label className="relative block">
          <span className="sr-only">{t("Tìm kiếm nhật ký")}</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 z-10 size-[19px] -translate-y-1/2 text-[#6b6150]" />
          <Input
            type="search"
            value={searchValue}
            onChange={handleSearchChange}
            placeholder={t("Tìm kiếm nhật ký...")}
            className="h-10 rounded-xl border-[#ece4d3] bg-[#f6f1e6] pl-11 pr-4 text-sm text-[#1a1409] shadow-none placeholder:text-[#6b6150] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
          />
        </label>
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
          className="hidden size-9 rounded-full text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] sm:inline-flex"
        >
          <Settings className="size-5" strokeWidth={2} />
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
  )
}

export default Header
