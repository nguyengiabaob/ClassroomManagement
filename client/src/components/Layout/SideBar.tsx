import { CircleHelp, CirclePlus, LogOut, UserRound } from "lucide-react";
import type { ElementType } from "react";
import { NavLink } from "react-router";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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
  brandName = "ConstructFriendly",
  user,
  onLogout,
  onNavigate,
}: SideBarProps) => {
  const { t } = useLanguage();
  return (
    <aside
      className="flex h-full min-h-0 w-full flex-col px-5 pb-5 pt-6 text-left"
      style={{ backgroundColor: "#ffffff", color: "#202124" }}
    >
      <NavLink
        to="/dashboard"
        aria-label={`${brandName} - ${t("Tổng quan")}`}
        onClick={onNavigate}
        className="mb-8 flex shrink-0 items-center gap-3 rounded-xl px-2 pr-8 text-slate-950 outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35"
      >
        <span
          className="size-10 shrink-0 rounded-xl border border-[#cfa65a]"
          style={{
            backgroundColor: "#deb975",
            boxShadow: "0 8px 18px rgba(184, 141, 62, 0.28)",
          }}
        />
        <span className="truncate text-xl font-bold tracking-tight">
          {brandName}
        </span>
      </NavLink>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
        <nav aria-label={t("Điều hướng chính")} className="space-y-5">
          {sections.map((section, sectionIndex) => (
            <section key={section.title || sectionIndex}>
              {section.title && (
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  {section.title && t(section.title)}
                </p>
              )}

              <ul className="space-y-1">
                {section.items.map((item) => (
                  <li key={`${item.title}-${item.url}`}>
                    <NavLink
                      to={item.url}
                      end={item.url === "/"}
                      onClick={onNavigate}
                      style={({ isActive }) => ({
                        backgroundColor: isActive ? "#deb975" : "transparent",
                        color: isActive ? "#1a1409" : "#4f4b43",
                        boxShadow: isActive
                          ? "0 7px 16px rgba(184, 141, 62, 0.24)"
                          : "none",
                      })}
                      className={({ isActive }) =>
                        cn(
                          "group flex h-11 items-center gap-3 rounded-xl px-4 text-sm font-semibold text-[#4f4b43] outline-none transition-colors hover:bg-[#fcf9f2] hover:text-[#855f1b] focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35",
                          isActive &&
                            "bg-[#deb975] text-[#1a1409] shadow-[0_7px_16px_rgba(184,141,62,0.24)] hover:bg-[#cfa65a] hover:text-[#1a1409]",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            aria-hidden="true"
                            className="size-[19px] shrink-0 transition-colors"
                            style={{ color: isActive ? "#1a1409" : "#6b6150" }}
                            strokeWidth={2}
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

        <Separator className="my-5 bg-[#efe9dc]" />

        <Button
          render={<NavLink to="/projects" onClick={onNavigate} />}
          variant="ghost"
          className="h-13 w-full justify-center gap-2 rounded-xl border border-[#e6ce9e] bg-[#f6ebd5] text-sm font-bold text-[#855f1b] hover:bg-[#efe0be] hover:text-[#6d4d13]"
          style={{ backgroundColor: "#f6ebd5", color: "#855f1b" }}
        >
          <CirclePlus className="size-[18px]" />
          {t("Dự án mới")}
        </Button>
      </div>

      <div className="mt-5 shrink-0 space-y-1">
        <Button
          type="button"
          variant="ghost"
          className="h-10 w-full justify-start gap-3 px-4 text-xs font-medium text-slate-600 hover:bg-[#fcf9f2] hover:text-[#855f1b]"
        >
          <CircleHelp className="size-[17px]" />
          {t("Hỗ trợ")}
        </Button>
        <NavLink
          to="/account"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex h-10 w-full items-center gap-3 rounded-xl px-4 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35",
              isActive
                ? "bg-[#f6ebd5] font-semibold text-[#6d4d13]"
                : "text-slate-600 hover:bg-[#fcf9f2] hover:text-[#855f1b]",
            )
          }
        >
          <UserRound className="size-[17px]" />
          <span>{t("Tài khoản")}</span>
        </NavLink>

        {user && (
          <div
            className="mt-4 flex items-center gap-3 rounded-2xl border p-3"
            style={{ backgroundColor: "#fcf9f2", borderColor: "#e9dec6" }}
          >
            <NavLink
              to="/account"
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35"
              title="Xem thông tin tài khoản"
            >
              <Avatar className="size-10 shrink-0 border border-white shadow-sm">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="size-full object-cover"
                  />
                ) : (
                  <AvatarFallback className="bg-[#deb975] text-xs font-bold text-[#1a1409]">
                    {user.initials || user.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                )}
              </Avatar>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold leading-4 text-slate-900">
                  {user.name}
                </p>
                <p className="mt-1 truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {user.role}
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
              className="text-slate-600 hover:bg-white hover:text-rose-600"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default AppSideBar;
