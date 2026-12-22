import { Menu, Search, Settings, Sparkles } from "lucide-react"
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AccountMenu, type AccountDropdownUser } from "@/features/Account/AccountMenu"
import { useOptionalAiCopilot } from "@/features/AI/AiContextProvider"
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
  const { t, language } = useLanguage()
  const ai = useOptionalAiCopilot()
  const isEn = language.toLowerCase().startsWith("en")

  const [localSearch, setLocalSearch] = useState("")
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const isControlled = searchValue !== undefined
  const activeSearchValue = isControlled ? searchValue : localSearch

  useEffect(() => {
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown)
    return () => window.removeEventListener("keydown", handleGlobalKeyDown)
  }, [])

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value
    if (!isControlled) {
      setLocalSearch(nextValue)
    }
    onSearchChange?.(nextValue)
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && ai) {
      const query = activeSearchValue.trim()
      if (!query) return
      event.preventDefault()
      ai.sendPrompt(query)
      if (!isControlled) {
        setLocalSearch("")
      }
    }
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
        <img
          src="/images/ldn-favicon.png"
          alt="LDN Design & Construction"
          className="size-8 shrink-0 object-contain"
        />
        <span className="hidden text-sm font-bold tracking-tight text-slate-900 sm:inline">
          LDN Design &amp; Construction
        </span>
      </div>

      <div className="mr-auto min-w-0 flex-1 pr-3 sm:pr-6 lg:max-w-md xl:max-w-lg">
        <label className="relative block">
          <span className="sr-only">{t("Tìm kiếm nhật ký")}</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 z-10 size-[19px] -translate-y-1/2 text-[#6b6150]"
          />
          <Input
            ref={searchInputRef}
            type="search"
            value={activeSearchValue}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            placeholder={
              ai
                ? isEn
                  ? "Search or ask AI Copilot..."
                  : "Tìm kiếm hoặc hỏi Trợ lý AI..."
                : t("Tìm kiếm nhật ký...")
            }
            className="h-10 rounded-xl border-[#ece4d3] bg-[#f6f1e6] pl-11 pr-14 text-sm text-[#1a1409] shadow-none placeholder:text-[#6b6150] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#e2d8c5] bg-[#fcf9f2] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#6b6150] sm:inline-block"
          >
            Ctrl K
          </kbd>
        </label>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {ai && (
          <Button
            type="button"
            variant="ghost"
            onClick={ai.toggleDrawer}
            aria-pressed={ai.isOpen}
            aria-label={t("Trợ lý AI")}
            className={`h-9 gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors ${
              ai.isOpen
                ? "border-[#cfa65a] bg-[#efe0be] text-[#553b0d] hover:bg-[#e8d5ab]"
                : "border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] hover:bg-[#efe0be]"
            }`}
          >
            <Sparkles className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Trợ lý AI")}</span>
          </Button>
        )}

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
