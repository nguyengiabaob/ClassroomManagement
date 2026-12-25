import { LogOut, UserRound } from "lucide-react";
import type { ElementType } from "react";
import { NavLink } from "react-router";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { defaultSections } from "@/utils";
import { useLanguage } from "@/features/Language/LanguageContext";

export interface MenuItem {
  title: string;
  url: string;
  icon: ElementType;
}

export interface MenuSection {
  title?: string;
  items: MenuItem[];
}

export interface SidebarUser {
  name: string;
  role: string;
  avatarUrl?: string;
  initials?: string;
}

export interface SideBarProps {
  sections?: MenuSection[];
  brandName?: string;
  user?: SidebarUser;
  onLogout?: () => void;
  onNavigate?: () => void;
}

const AppSideBar = ({
  sections = defaultSections,
  brandName = "LDN Design & Construction",
  user,
  onLogout,
  onNavigate,
}: SideBarProps) => {
  const { t } = useLanguage();
  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-sidebar px-4 pb-5 pt-6 text-left text-sidebar-foreground">
      <NavLink
        to="/dashboard"
        aria-label={`${brandName} - ${t("Tổng quan")}`}
        onClick={onNavigate}
        className="mb-6 flex w-full shrink-0 items-center justify-center rounded-lg py-1 outline-none transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[#b88d3e]/60"
      >
        <img
          src="/images/ldn-logo.png"
          alt={brandName}
          className="h-14 w-auto max-w-full object-contain"
          style={{ filter: "brightness(0.5) contrast(1.25) saturate(1.65)" }}
        />
      </NavLink>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
        <nav aria-label={t("Điều hướng chính")} className="space-y-5">
          {sections.map((section, sectionIndex) => (
            <section
              key={section.title || sectionIndex}
              className={
                section.title === "Hỗ trợ"
                  ? "border-t border-sidebar-border pt-4"
                  : undefined
              }
            >
              {section.title && (
                <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
                  {t(section.title)}
                </p>
              )}

              <ul className="space-y-1">
                {section.items.map((item) => (
                  <li key={`${item.title}-${item.url}`}>
                    <NavLink
                      to={item.url}
                      end={item.url === "/"}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "group flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9",
                          isActive &&
                            "bg-[#f6ebd5] font-semibold text-[#6d4d13] hover:bg-[#f0e1c2] hover:text-[#6d4d13] dark:bg-sidebar-accent dark:text-sidebar-accent-foreground",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            aria-hidden="true"
                            className={cn(
                              "size-[18px] shrink-0 transition-colors",
                              isActive
                                ? "text-[#6d4d13] dark:text-sidebar-accent-foreground"
                                : "text-muted-foreground group-hover:text-foreground",
                            )}
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{t(item.title)}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </div>

      <div className="mt-5 shrink-0 space-y-1 border-t border-sidebar-border pt-3">
        <NavLink
          to="/account"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex min-h-11 w-full items-center gap-3 rounded-lg px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9",
              isActive
                ? "bg-[#f6ebd5] font-semibold text-[#6d4d13] dark:bg-sidebar-accent dark:text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )
          }
        >
          <UserRound className="size-[17px]" aria-hidden="true" />
          <span>{t("Tài khoản")}</span>
        </NavLink>

        {user && (
          <div className="mt-3 flex items-center gap-3 rounded-xl border border-sidebar-border bg-muted/40 p-3">
            <NavLink
              to="/account"
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={t("Xem thông tin tài khoản")}
            >
              <Avatar className="size-9 shrink-0 border border-border">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="size-full object-cover"
                  />
                ) : (
                  <AvatarFallback className="bg-[#f6ebd5] text-xs font-semibold text-[#6d4d13]">
                    {user.initials || user.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                )}
              </Avatar>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-4 text-foreground">
                  {user.name}
                </p>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {t(user.role)}
                </p>
              </div>
            </NavLink>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("Đăng xuất")}
              title={t("Đăng xuất")}
              onClick={() => {
                onNavigate?.();
                onLogout?.();
              }}
              className="min-h-9 min-w-9 text-muted-foreground hover:bg-card hover:text-destructive"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default AppSideBar;
