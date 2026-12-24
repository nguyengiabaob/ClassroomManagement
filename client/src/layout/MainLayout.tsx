import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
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
  const [view, setView] = useState("Quản lý Công trường");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(() =>
    getUnreadNotificationCount(),
  );
  const dispatch = useDispatch();
  const navigate = useNavigate();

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

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      dispatch(saveUserlogined(null));
      localStorage.removeItem("user_session");
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      navigate("/login", { replace: true });
      setView("dashboard");
    }
  };

  const formatLayoutRole = (role?: string, compact = false) => {
    const upper = (role ?? "").trim().toUpperCase();
    if (upper === "ADMIN") return compact ? "Admin" : "Quản trị viên";
    if (upper === "USER") return compact ? "Thành viên" : "Thành viên";
    if (role === "instructor") {
      return compact ? "Site Superintendent" : "Chỉ huy trưởng · Quản lý";
    }
    if (role === "student") {
      return compact ? "Học viên" : "Thành viên dự án";
    }
    return role?.trim() || "Thành viên";
  };

  const sidebarUserData = user
    ? {
        name: user.name,
        role: formatLayoutRole(user.role, true),
        avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix",
      }
    : undefined;

  const headerUserData = user
    ? {
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: formatLayoutRole(user.role, false),
        avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Felix",
      }
    : undefined;

  return (
    <div className="flex min-h-dvh w-full bg-[#faf8f4]">
      {/* Desktop Persistent Sidebar */}
      <aside className="sticky top-0 z-10 hidden h-dvh w-[280px] shrink-0 border-r border-slate-100 bg-white shadow-none lg:block">
        <AppSideBar
          user={sidebarUserData}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile Responsive Drawer Sidebar */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent
          side="left"
          className="w-[285px] sm:w-[320px] max-w-[85vw] p-0 border-r border-slate-200 bg-white shadow-2xl focus:outline-none"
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

      <div className="flex min-w-0 flex-1 flex-col bg-[#faf8f4]">
        <div className="sticky top-0 z-30 shrink-0">
          <AppHeader
            title={view}
            notificationCount={unreadNotifications}
            user={headerUserData}
            onNotificationClick={() => navigate("/notifications")}
            onNotificationNavigate={(url) => navigate(url)}
            onSettingsClick={() => navigate("/settings")}
            onProfileClick={() => navigate("/account")}
            onLogoutClick={handleLogout}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNavigationChange={(item) => setView(item)}
          />
        </div>

        <main className="min-w-0 flex-1 p-3 sm:p-5 md:p-6">
          <div className="mx-auto w-full min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
