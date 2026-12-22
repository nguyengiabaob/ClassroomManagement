import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import AppHeader from "@/components/Layout/Header";
import AppSideBar from "@/components/Layout/SideBar";
import {
  getUnreadNotificationCount,
  NOTIFICATION_CHANGE_EVENT,
} from "@/features/Notifications/notificationService";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { saveUserlogined } from "../redux/usersReducer";
import type { RootState } from "../redux/store";
import { logout } from "../shared/auth.api";

interface MainLayoutProps {
  children: React.ReactNode;
}

const MainLayout = (props: MainLayoutProps) => {
  const { children } = props;
  const user = useSelector((state: RootState) => state.users);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [unreadNotifications, setUnreadNotifications] = useState<number>(() =>
    getUnreadNotificationCount(),
  );
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const isDashboard = location.pathname === "/dashboard";
  const headerSearchValue = isDashboard
    ? (searchParams.get("q") ?? "")
    : navSearch;

  useEffect(() => {
    const syncUnread = () =>
      setUnreadNotifications(getUnreadNotificationCount());
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, syncUnread);
    window.addEventListener("storage", syncUnread);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, syncUnread);
      window.removeEventListener("storage", syncUnread);
    };
  }, []);

  const handleSearchChange = (value: string) => {
    if (isDashboard) {
      const next = new URLSearchParams(searchParams);
      if (value.trim()) {
        next.set("q", value);
      } else {
        next.delete("q");
      }
      setSearchParams(next, { replace: true });
    } else {
      setNavSearch(value);
    }
  };

  const handleQuickNavigate = (url: string) => {
    setNavSearch("");
    navigate(url);
  };

  const handleLogout = async () => {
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

  const sidebarUserData = user
    ? {
        name: user.name,
        role:
          user.role === "instructor" ? "Chỉ huy trưởng" : "Thành viên dự án",
        avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix",
      }
    : undefined;

  const headerUserData = user
    ? {
        name: user.name,
        email: user.email,
        phone: user.phone,
        role:
          user.role === "instructor"
            ? "Chỉ huy trưởng · Quản lý"
            : "Thành viên dự án",
        avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix",
      }
    : undefined;

  return (
    <div className="flex min-h-dvh w-full bg-[#faf8f4] text-foreground dark:bg-background">
      {/* Desktop Persistent Sidebar */}
      <aside className="sticky top-0 z-10 hidden h-dvh w-[264px] shrink-0 border-r border-sidebar-border bg-sidebar shadow-none lg:block">
        <AppSideBar user={sidebarUserData} onLogout={handleLogout} />
      </aside>

      {/* Mobile Responsive Drawer Sidebar */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="left"
          className="w-[285px] max-w-[85vw] border-r border-sidebar-border bg-sidebar p-0 shadow-2xl focus:outline-none sm:w-[320px]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menu điều hướng</SheetTitle>
            <SheetDescription>Thanh bên điều hướng ứng dụng</SheetDescription>
          </SheetHeader>
          <AppSideBar
            user={sidebarUserData}
            onLogout={() => {
              setMobileMenuOpen(false);
              handleLogout();
            }}
            onNavigate={() => setMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col bg-[#faf8f4] dark:bg-background">
        <div className="sticky top-0 z-30 shrink-0">
          <AppHeader
            notificationCount={unreadNotifications}
            user={headerUserData}
            searchValue={headerSearchValue}
            onSearchChange={handleSearchChange}
            onQuickNavigate={handleQuickNavigate}
            onNotificationClick={() => navigate("/notifications")}
            onNotificationNavigate={(url) => navigate(url)}
            onSettingsClick={() => navigate("/settings")}
            onProfileClick={() => navigate("/account")}
            onLogoutClick={handleLogout}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
          />
        </div>

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
