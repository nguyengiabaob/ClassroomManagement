import React from "react";
import { Navigate, Route, Routes } from "react-router";
import LoginPage from "../features/login/LoginPage";
import DashboardPage from "../features/dashboard/DashboardPage";
import SetupPasswordPage from "../features/SetUpPassword/SetupPasswordPage";
import MainLayout from "../layout/MainLayout";
import ChatPage from "../features/chat/ChatPage";
import Projects from "@/features/Project/Projects";
import ProjectDetail from "@/features/Project/Detail/ProjectDetail";
import FilesPage from "@/features/FilesPage/FilesPage";
import PublicSharePage from "@/features/FilesPage/PublicSharePage";
import MaterialsPage from "@/features/Materials/MaterialsPage";
import ManagedFields from "@/features/ManagedFields/ManagedFields";
import UserManagement from "@/features/UserManagement/UserManagement";
import NotFound from "@/components/Layout/NotFound";
import DetailTask from "@/features/Task/detailTask";
import TasksListPage from "@/features/Task/TasksListPage";
import NotificationsPage from "@/features/Notifications/NotificationsPage";
import SettingsPage from "@/features/Settings/SettingsPage";
import SupportPage from "@/features/Support/SupportPage";
import AccountPage from "@/features/Account/AccountPage";
import WorkflowPage from "@/features/Workflow/WorkflowPage";
import WorkflowDesignerPage from "@/features/Workflow/WorkflowDesignerPage";

const RoutesApp = () => {
  return (
    <Routes>
      <Route path="setup-password" element={<SetupPasswordPage />} />
      <Route path="/share" element={<PublicSharePage />} />
      <Route path="/share/:token" element={<PublicSharePage />} />
      <Route path="/share/*" element={<PublicSharePage />} />
      <Route element={<LoginPage />} path="/login"></Route>
      <Route element={<ManagedFields />} path="/managed-fields"></Route>
      <Route path="*" element={<RoutesMainApp />}></Route>

      {/* <Route></Route> */}
    </Routes>
  );
};

const RoutesMainApp = () => {
  return (
    <MainLayout>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/files" element={<FilesPage />}></Route>
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/projects" element={<Projects />}></Route>
        <Route path="/projects/:projectId" element={<ProjectDetail />}></Route>
        <Route path="/tasks" element={<TasksListPage />}></Route>
        <Route path="/tasks/:taskId" element={<DetailTask />}></Route>
        <Route path="/personnel" element={<UserManagement />}></Route>
        <Route path="/users" element={<UserManagement />}></Route>
        <Route path="/workflows" element={<WorkflowPage />}></Route>
        <Route path="/workflows/:workflowId" element={<WorkflowDesignerPage />}></Route>
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/profile" element={<Navigate to="/account" replace />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MainLayout>
  );
};

export { RoutesApp, RoutesMainApp };
