import type { MenuSection } from "@/components/Layout/SideBar";
import {
  Building,
  Files,
  GitBranch,
  Home,
  ListTodo,
  Package,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";

export const defaultSections: MenuSection[] = [
  {
    title: "Chính",
    items: [
      { title: "Tổng quan", url: "/dashboard", icon: Home },
      { title: "AI Workspace", url: "/chat", icon: Sparkles },
      { title: "Dự án", url: "/projects", icon: Building },
      { title: "Hồ sơ & bản vẽ", url: "/files", icon: Files },
      { title: "Công việc", url: "/tasks", icon: ListTodo },
    ],
  },
  {
    title: "Vận hành",
    items: [
      { title: "Vật tư", url: "/materials", icon: Package },
      { title: "Nhân sự", url: "/personnel", icon: Users },
      { title: "Quy trình", url: "/workflows", icon: GitBranch },
      { title: "Cài đặt", url: "/settings", icon: Settings },
    ],
  },
];
