import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Crown,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useSelector } from "react-redux";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/features/Language/LanguageContext";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import type { RootState } from "@/redux/store";
import {
  canManageProject,
  fetchProjectUsers,
  getEffectiveProjectRole,
  getFunctionalRoleLabel,
  getProjectError,
  PROJECT_FUNCTIONAL_ROLES,
  resolveProjectFinancialPermissions,
  updateProjectMemberRoles,
  updateProjectPermissions,
  type ProjectEffectiveRole,
  type ProjectFinancialPermissions,
  type ProjectFunctionalRole,
  type ProjectItem,
  type ProjectUserOption,
} from "../projectService";
import type { ProjectCostConfigData } from "../projectQuotationHelpers";
import ProjectCostConfigCard from "./ProjectCostConfigCard";
import {
  loadProjectTaskSettings,
  resetToDefaults,
  saveProjectTaskSettings,
  type ProjectTaskDefaultPriority,
  type ProjectTaskDefaultType,
  type ProjectTaskDisplaySettings,
  type ProjectTaskSortBy,
  type ProjectTaskVisibleColumns,
  type ProjectTaskVisibleStatuses,
} from "./projectTaskSettings";

interface ProjectSettingsTabProps {
  project: ProjectItem;
  costConfig?: ProjectCostConfigData;
  financialPermissions?: ProjectFinancialPermissions;
  onProjectUpdated?: (updated?: ProjectItem) => void;
}

interface SessionUserFallback {
  id?: number;
  role?: string;
}

function readStoredSessionUser(): SessionUserFallback {
  try {
    const raw = localStorage.getItem("user_session");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as SessionUserFallback)
      : {};
  } catch {
    return {};
  }
}

function sameIdList(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

function formatEffectiveRoleBadge(
  role: ProjectEffectiveRole,
  isEn: boolean,
): { label: string; className: string } {
  switch (role) {
    case "ADMIN":
      return {
        label: isEn ? "Admin" : "Quản trị viên",
        className: "border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13]",
      };
    case "CREATOR":
      return {
        label: isEn ? "Project Creator" : "Chủ dự án",
        className: "border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b]",
      };
    case "MANAGER":
      return {
        label: isEn ? "Manager" : "Quản lý",
        className: "border-[#d8e6df] bg-[#eef7f2] text-[#1f6a45]",
      };
    case "PARTICIPANT":
      return {
        label: isEn ? "Member" : "Thành viên",
        className: "border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]",
      };
    default:
      return {
        label: isEn ? "Viewer" : "Thành viên",
        className: "border-[#e6e4de] bg-[#f8f7f4] text-[#5f6368]",
      };
  }
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-[#f0efeb] bg-[#fcfbf8] px-3.5 py-3">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="cursor-pointer text-[12.5px] font-medium text-[#111111]"
        >
          {label}
        </label>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6b6b6b]">
          {hint}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[#247b50]" : "bg-[#d4d1c9]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export default function ProjectSettingsTab({
  project,
  costConfig,
  financialPermissions,
  onProjectUpdated,
}: ProjectSettingsTabProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const reduxUser = useSelector((state: RootState) => state.users);
  const currentUser = useMemo(() => {
    const fallback = readStoredSessionUser();
    return {
      id: reduxUser.id ?? fallback.id,
      role: reduxUser.role || fallback.role || "",
    };
  }, [reduxUser.id, reduxUser.role]);

  const effectiveRole = useMemo(
    () => getEffectiveProjectRole(currentUser, project),
    [currentUser, project],
  );
  const canManage = useMemo(
    () => canManageProject(currentUser, project),
    [currentUser, project],
  );
  const finPerms = useMemo(
    () =>
      financialPermissions ??
      resolveProjectFinancialPermissions(currentUser, project),
    [financialPermissions, currentUser, project],
  );

  // Permissions state
  const [users, setUsers] = useState<ProjectUserOption[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [usersReload, setUsersReload] = useState(0);
  const [userSearch, setUserSearch] = useState("");

  const [managerIds, setManagerIds] = useState<number[]>(
    () => project.managerIds ?? [],
  );
  const [participantIds, setParticipantIds] = useState<number[]>(() =>
    (project.participantIds ?? []).filter(
      (id) => !(project.managerIds ?? []).includes(id),
    ),
  );
  const [savingPermissions, setSavingPermissions] = useState(false);

  // Member Functional Roles state (PM | QS | ACCOUNTANT | SITE_ENGINEER)
  const [memberRolesDraft, setMemberRolesDraft] = useState<
    Record<string, ProjectFunctionalRole>
  >(() => ({ ...(project.memberRoles ?? {}) }));
  const [savingMemberRoles, setSavingMemberRoles] = useState(false);

  // Task display settings state
  const [taskSettings, setTaskSettings] = useState<ProjectTaskDisplaySettings>(
    () => loadProjectTaskSettings(project.id),
  );
  const [savedTaskSettings, setSavedTaskSettings] =
    useState<ProjectTaskDisplaySettings>(() =>
      loadProjectTaskSettings(project.id),
    );

  useEffect(() => {
    const controller = new AbortController();

    fetchProjectUsers(undefined, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setUsers(list);
          setUsersError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setUsersError(getProjectError(error, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setUsersLoading(false);
        }
      });

    return () => controller.abort();
  }, [usersReload, isEn]);

  const handleRetryUsers = () => {
    setUsersLoading(true);
    setUsersError("");
    setUsersReload((n) => n + 1);
  };

  const userMap = useMemo(() => {
    const map = new Map<number, ProjectUserOption>();
    for (const user of users) {
      map.set(user.id, user);
    }
    return map;
  }, [users]);

  const creatorUser = project.createdBy
    ? userMap.get(project.createdBy)
    : undefined;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLocaleLowerCase("vi");
    if (!q) return users;
    return users.filter((u) =>
      `${u.name} ${u.email} ${u.role} #${u.id}`
        .toLocaleLowerCase("vi")
        .includes(q),
    );
  }, [users, userSearch]);

  const initialManagerIds = project.managerIds ?? [];
  const initialParticipantIds = (project.participantIds ?? []).filter(
    (id) => !initialManagerIds.includes(id),
  );
  const permissionsDirty =
    !sameIdList(managerIds, initialManagerIds) ||
    !sameIdList(participantIds, initialParticipantIds);

  const memberIdsForFunctionalRoles = useMemo(() => {
    const set = new Set<number>();
    if (project.createdBy) set.add(project.createdBy);
    for (const id of project.managerIds ?? []) set.add(id);
    for (const id of project.participantIds ?? []) set.add(id);
    for (const key of Object.keys(project.memberRoles ?? {})) {
      const n = Number(key);
      if (Number.isInteger(n) && n > 0) set.add(n);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [project.createdBy, project.managerIds, project.participantIds, project.memberRoles]);

  const memberRolesDirty = useMemo(() => {
    const base = project.memberRoles ?? {};
    const keys = new Set([
      ...Object.keys(base),
      ...Object.keys(memberRolesDraft),
    ]);
    for (const k of keys) {
      if (base[k] !== memberRolesDraft[k]) return true;
    }
    return false;
  }, [project.memberRoles, memberRolesDraft]);

  const handleSaveMemberRoles = async () => {
    if (!finPerms.canManageMemberRoles || savingMemberRoles) return;
    setSavingMemberRoles(true);
    try {
      const updated = await updateProjectMemberRoles(project.id, memberRolesDraft);
      if (updated.memberRoles) {
        setMemberRolesDraft({ ...updated.memberRoles });
      }
      toast.success(
        isEn
          ? "Updated member functional roles"
          : "Đã lưu vai trò chức năng thành viên",
      );
      onProjectUpdated?.(updated);
    } catch (error) {
      toast.error(getProjectError(error, isEn));
    } finally {
      setSavingMemberRoles(false);
    }
  };

  const taskSettingsDirty =
    JSON.stringify(taskSettings) !== JSON.stringify(savedTaskSettings);

  const setUserAssignment = (
    userId: number,
    assignment: "none" | "participant" | "manager",
  ) => {
    if (assignment === "manager") {
      setManagerIds((prev) =>
        prev.includes(userId) ? prev : [...prev, userId],
      );
      setParticipantIds((prev) => prev.filter((id) => id !== userId));
      return;
    }
    if (assignment === "participant") {
      setParticipantIds((prev) =>
        prev.includes(userId) ? prev : [...prev, userId],
      );
      setManagerIds((prev) => prev.filter((id) => id !== userId));
      return;
    }
    setManagerIds((prev) => prev.filter((id) => id !== userId));
    setParticipantIds((prev) => prev.filter((id) => id !== userId));
  };

  const handleSavePermissions = async () => {
    setSavingPermissions(true);
    try {
      const updated = await updateProjectPermissions(project.id, {
        managerIds,
        participantIds,
      });
      const nextManagers = updated.managerIds ?? managerIds;
      setManagerIds(nextManagers);
      setParticipantIds(
        (updated.participantIds ?? participantIds).filter(
          (id) => !nextManagers.includes(id),
        ),
      );
      toast.success(
        isEn
          ? "Project permissions updated"
          : "Đã lưu phân quyền dự án",
      );
      onProjectUpdated?.(updated);
    } catch (error) {
      toast.error(getProjectError(error, isEn));
    } finally {
      setSavingPermissions(false);
    }
  };

  const handleToggleColumn = (key: keyof ProjectTaskVisibleColumns) => {
    setTaskSettings((prev) => ({
      ...prev,
      visibleColumns: {
        ...prev.visibleColumns,
        [key]: !prev.visibleColumns[key],
      },
    }));
  };

  const handleToggleStatus = (key: keyof ProjectTaskVisibleStatuses) => {
    setTaskSettings((prev) => {
      const nextStatuses = {
        ...prev.visibleStatuses,
        [key]: !prev.visibleStatuses[key],
      };
      const anyVisible = Object.values(nextStatuses).some(Boolean);
      if (!anyVisible) {
        toast.error(
          isEn
            ? "Keep at least one task status visible."
            : "Cần bật hiển thị ít nhất một trạng thái công việc.",
        );
        return prev;
      }
      return {
        ...prev,
        visibleStatuses: nextStatuses,
      };
    });
  };

  const handleSaveTaskSettings = () => {
    const saved = saveProjectTaskSettings(project.id, taskSettings);
    setTaskSettings(saved);
    setSavedTaskSettings(saved);
    toast.success(
      isEn
        ? "Project task display settings saved"
        : "Đã lưu tùy chỉnh hiển thị công việc cho dự án",
    );
  };

  const handleResetTaskSettings = () => {
    const defaults = resetToDefaults(project.id);
    setTaskSettings(defaults);
    setSavedTaskSettings(defaults);
    toast.success(
      isEn
        ? "Restored default project task settings"
        : "Đã khôi phục cài đặt công việc mặc định",
    );
  };

  const roleBadge = formatEffectiveRoleBadge(effectiveRole, isEn);

  const columnOptions: Array<{
    key: keyof ProjectTaskVisibleColumns;
    label: string;
  }> = [
    { key: "key", label: isEn ? "Task Key" : "Mã task" },
    { key: "type", label: isEn ? "Type" : "Loại" },
    { key: "status", label: isEn ? "Status" : "Trạng thái" },
    { key: "priority", label: isEn ? "Priority" : "Ưu tiên" },
    { key: "assignee", label: isEn ? "Assignee" : "Người phụ trách" },
    { key: "dueDate", label: isEn ? "Due Date" : "Hạn" },
    { key: "storyPoints", label: "Story points" },
  ];

  const statusOptions: Array<{
    key: keyof ProjectTaskVisibleStatuses;
    label: string;
    dot: string;
  }> = [
    { key: "TODO", label: isEn ? "To Do" : "Cần làm", dot: "#64748b" },
    {
      key: "IN_PROGRESS",
      label: isEn ? "In Progress" : "Đang thực hiện",
      dot: "#b88d3e",
    },
    {
      key: "IN_REVIEW",
      label: isEn ? "In Review" : "Chờ nghiệm thu",
      dot: "#d97706",
    },
    { key: "DONE", label: isEn ? "Done" : "Hoàn thành", dot: "#059669" },
  ];

  const priorityOptions: Array<{
    value: ProjectTaskDefaultPriority;
    label: string;
  }> = [
    { value: "LOW", label: isEn ? "Low" : "Thấp" },
    { value: "MEDIUM", label: isEn ? "Medium" : "Trung bình" },
    { value: "HIGH", label: isEn ? "High" : "Cao" },
  ];

  const typeOptions: Array<{
    value: ProjectTaskDefaultType;
    label: string;
  }> = [
    { value: "TASK", label: isEn ? "Task" : "Công việc (TASK)" },
    { value: "STORY", label: isEn ? "Story" : "Hạng mục (STORY)" },
    { value: "BUG", label: isEn ? "Bug" : "Sự cố (BUG)" },
    { value: "EPIC", label: isEn ? "Epic" : "Giai đoạn (EPIC)" },
  ];

  const sortOptions: Array<{ value: ProjectTaskSortBy; label: string }> = [
    { value: "newest", label: isEn ? "Newest first" : "Mới nhất trước" },
    { value: "priority", label: isEn ? "Priority (highest)" : "Ưu tiên cao nhất" },
    { value: "dueDate", label: isEn ? "Due date (soonest)" : "Hạn hoàn thành sớm nhất" },
    { value: "status", label: isEn ? "Workflow status" : "Theo trạng thái xử lý" },
  ];

  const renderUserChip = (
    userId: number,
    tone: "manager" | "participant",
    removable: boolean,
  ) => {
    const user = userMap.get(userId);
    const displayName = user?.name || `User #${userId}`;
    const chipClasses =
      tone === "manager"
        ? "border-[#e6ce9e] bg-[#fcf9f2] text-[#6d4d13]"
        : "border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]";

    return (
      <span
        key={`${tone}-${userId}`}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium ${chipClasses}`}
      >
        <span className="truncate max-w-[180px]">{displayName}</span>
        {removable && (
          <button
            type="button"
            onClick={() => setUserAssignment(userId, "none")}
            aria-label={`${isEn ? "Remove" : "Gỡ"} ${displayName}`}
            className="inline-flex size-4 items-center justify-center rounded-full hover:bg-black/10"
          >
            <X size={11} />
          </button>
        )}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Card 1: Project Permissions */}
      <section
        aria-labelledby="project-permissions-heading"
        className="rounded-xl border border-[#e6e4de] bg-white"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-[#f0efeb] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b]"
              aria-hidden="true"
            >
              <ShieldCheck size={18} />
            </span>
            <div>
              <h2
                id="project-permissions-heading"
                className="text-[14.5px] font-semibold text-[#111111]"
              >
                {isEn ? "Project Permissions" : "Phân quyền dự án"}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#5f6368]">
                {isEn
                  ? "Control who can manage project settings and who can collaborate on tasks and files."
                  : "Thiết lập người quản lý dự án và thành viên tham gia thực hiện công việc, hồ sơ."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium ${roleBadge.className}`}
            >
              <UserCog size={13} aria-hidden="true" />
              <span>
                {isEn ? "Your role: " : "Quyền của bạn: "}
                {roleBadge.label}
              </span>
            </span>
          </div>
        </div>

        <div className="space-y-5 p-5">
          {/* Creator & Access Policy Strip */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#ece8e0] bg-[#fcf9f2] p-3.5 md:grid-cols-3">
            <div className="flex items-center gap-2.5">
              <span
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#deb975] text-[11px] font-bold text-[#1a1409]"
                aria-hidden="true"
              >
                <Crown size={14} />
              </span>
              <div className="min-w-0">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "Project Creator" : "Chủ dự án / Người tạo"}
                </span>
                <strong className="block truncate text-[13px] font-semibold text-[#111111]">
                  {creatorUser
                    ? creatorUser.name
                    : project.createdBy
                      ? `User #${project.createdBy}`
                      : isEn
                        ? "Not specified"
                        : "Chưa xác định"}
                </strong>
              </div>
            </div>

            <div className="text-[12px] leading-relaxed text-[#5f6368] md:col-span-2">
              <p>
                <strong className="font-semibold text-[#111111]">
                  {isEn ? "Project Managers" : "Quản lý dự án"}
                </strong>{" "}
                ({managerIds.length}):{" "}
                {isEn
                  ? "Read/write tasks & files, edit/delete project, manage permissions."
                  : "Xem & chỉnh sửa công việc, tệp, sửa/xóa dự án và phân quyền thành viên."}
              </p>
              <p className="mt-1">
                <strong className="font-semibold text-[#111111]">
                  {isEn ? "Participants" : "Thành viên tham gia"}
                </strong>{" "}
                ({participantIds.length}):{" "}
                {isEn
                  ? "Read project and create/update tasks & files. Project creator and Admins always retain full access."
                  : "Xem dự án và tạo/cập nhật công việc, tệp (không sửa/xóa dự án hay phân quyền). Người tạo dự án và Quản trị viên luôn có toàn quyền."}
              </p>
            </div>
          </div>

          {/* Current Selected Chips */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#e6e4de] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#111111]">
                  <UserCog size={14} className="text-[#855f1b]" />
                  <span>{isEn ? "Project Managers" : "Quản lý dự án"}</span>
                </span>
                <span className="text-[12px] font-medium text-[#6b6b6b] tabular-nums">
                  {managerIds.length}
                </span>
              </div>
              {managerIds.length === 0 ? (
                <p className="text-[12.5px] text-[#6b6b6b]">
                  {isEn
                    ? "No additional managers assigned."
                    : "Chưa gán thêm quản lý nào ngoài chủ dự án & quản trị viên."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {managerIds.map((id) =>
                    renderUserChip(id, "manager", canManage),
                  )}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[#e6e4de] bg-white p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#111111]">
                  <Users size={14} className="text-[#1d4c85]" />
                  <span>{isEn ? "Participants" : "Thành viên tham gia"}</span>
                </span>
                <span className="text-[12px] font-medium text-[#6b6b6b] tabular-nums">
                  {participantIds.length}
                </span>
              </div>
              {participantIds.length === 0 ? (
                <p className="text-[12.5px] text-[#6b6b6b]">
                  {isEn
                    ? "No participants assigned yet."
                    : "Chưa có thành viên tham gia nào được gán."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {participantIds.map((id) =>
                    renderUserChip(id, "participant", canManage),
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Picker (Managers/Admins/Creator) or Read-only Notice */}
          {!canManage ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#e6e4de] bg-[#f8f7f4] px-3.5 py-3 text-[12.5px] text-[#5f6368]">
              <Lock size={15} className="mt-0.5 shrink-0 text-[#855f1b]" />
              <p>
                {isEn
                  ? "Read-only view. Only System Admins, the project creator, or assigned project managers can update project permissions."
                  : "Chế độ chỉ xem. Chỉ Quản trị viên hệ thống, người tạo dự án hoặc Quản lý dự án mới có quyền cập nhật phân quyền."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1 sm:max-w-[360px]">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6b6b6b]"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? "Search users by name or email..."
                        : "Tìm người dùng theo tên, email..."
                    }
                    aria-label={
                      isEn ? "Search project users" : "Tìm người dùng hệ thống"
                    }
                    className="h-9 border-[#d4d1c9] bg-white pl-9 text-[13px]"
                  />
                </div>
                <span className="text-[12px] text-[#6b6b6b] tabular-nums">
                  {usersLoading
                    ? isEn
                      ? "Loading users..."
                      : "Đang tải danh sách tài khoản..."
                    : isEn
                      ? `${filteredUsers.length} / ${users.length} users`
                      : `${filteredUsers.length} / ${users.length} tài khoản`}
                </span>
              </div>

              {usersError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f5c2be] bg-[#ffedea] px-3.5 py-3 text-[13px] text-[#831c1e]"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{usersError}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRetryUsers}
                    className="h-8 gap-1.5 border-[#e8a7a1] bg-white text-[12px] text-[#831c1e] hover:bg-[#fff6f5]"
                  >
                    <RefreshCw size={13} />
                    <span>{isEn ? "Retry" : "Thử lại"}</span>
                  </Button>
                </div>
              ) : usersLoading ? (
                <div className="rounded-lg border border-[#e6e4de] bg-[#fcfbf8] p-4 text-[13px] text-[#6b6b6b]">
                  {isEn
                    ? "Fetching active workspace users..."
                    : "Đang đồng bộ danh sách người dùng từ máy chủ..."}
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#d4d1c9] bg-[#fcfbf8] p-4 text-center text-[13px] text-[#6b6b6b]">
                  {isEn
                    ? "No matching users found."
                    : "Không tìm thấy người dùng phù hợp."}
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto rounded-lg border border-[#e6e4de] divide-y divide-[#f0efeb]">
                  {filteredUsers.map((user) => {
                    const isCreator = project.createdBy === user.id;
                    const isSysAdmin = user.role.toUpperCase() === "ADMIN";
                    const currentRole: "none" | "participant" | "manager" =
                      managerIds.includes(user.id)
                        ? "manager"
                        : participantIds.includes(user.id)
                          ? "participant"
                          : "none";

                    return (
                      <div
                        key={user.id}
                        className="flex flex-col justify-between gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[#fcfbf8] sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6ebd5] text-[11px] font-semibold text-[#6d4d13]">
                            {getInitials(user.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-[13px] font-medium text-[#111111]">
                                {user.name}
                              </span>
                              {isCreator && (
                                <span className="rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2 py-0.5 text-[10.5px] font-medium text-[#855f1b]">
                                  {isEn ? "Creator" : "Người tạo"}
                                </span>
                              )}
                              {isSysAdmin && (
                                <span className="rounded-full border border-[#e6ce9e] bg-[#f6ebd5] px-2 py-0.5 text-[10.5px] font-medium text-[#6d4d13]">
                                  Admin
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[12px] text-[#6b6b6b]">
                              {user.email || `ID #${user.id}`}
                            </p>
                          </div>
                        </div>

                        <div
                          className="inline-flex shrink-0 items-center rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-0.5"
                          role="group"
                          aria-label={`${isEn ? "Role for" : "Quyền của"} ${user.name}`}
                        >
                          {(
                            [
                              ["none", isEn ? "None" : "Không"],
                              ["participant", isEn ? "Member" : "Thành viên"],
                              ["manager", isEn ? "Manager" : "Quản lý"],
                            ] as const
                          ).map(([value, label]) => {
                            const active = currentRole === value;
                            return (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  setUserAssignment(user.id, value)
                                }
                                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                                  active
                                    ? value === "manager"
                                      ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                                      : value === "participant"
                                        ? "border border-[#dce4f3] bg-white text-[#1d4c85]"
                                        : "border border-[#d4d1c9] bg-white text-[#111111]"
                                    : "border border-transparent text-[#5f6368] hover:text-[#111111]"
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0efeb] pt-4">
                <span className="text-[12px] text-[#6b6b6b]">
                  {permissionsDirty
                    ? isEn
                      ? "You have unsaved permission changes."
                      : "Bạn có thay đổi phân quyền chưa lưu."
                    : isEn
                      ? "Permissions are up to date."
                      : "Phân quyền đã được đồng bộ."}
                </span>

                <Button
                  type="button"
                  disabled={!permissionsDirty || savingPermissions}
                  onClick={handleSavePermissions}
                  className="h-9 gap-1.5 bg-[var(--action)] px-4 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>
                    {savingPermissions
                      ? isEn
                        ? "Saving..."
                        : "Đang lưu..."
                      : isEn
                        ? "Save Permissions"
                        : "Lưu phân quyền"}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Card 1B: Member Functional Roles (P0.4 Financial RBAC) */}
      <section
        aria-labelledby="project-member-roles-heading"
        className="rounded-xl border border-[#e6e4de] bg-white"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-[#f0efeb] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]"
              aria-hidden="true"
            >
              <UserCog size={18} />
            </span>
            <div>
              <h2
                id="project-member-roles-heading"
                className="text-[14.5px] font-semibold text-[#111111]"
              >
                {isEn
                  ? "Financial Functional Roles (PM / QS / Accountant / Site Engineer)"
                  : "Vai trò chức năng tài chính (PM / QS / Kế toán / Kỹ sư hiện trường)"}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#5f6368]">
                {isEn
                  ? "Control granular access to contract value, P&L, BOQ quotations, expenses, and material postings per project member."
                  : "Phân tách quyền xem giá hợp đồng, P&L, chỉnh sửa BOQ, ghi nhận chi phí và ghi sổ vật tư theo đúng vị trí nghiệp vụ."}
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-0.5 text-[11.5px] font-medium text-[#855f1b]">
            {isEn ? "Your functional role: " : "Vai trò của bạn: "}
            {finPerms.projectRole}
          </span>
        </div>

        <div className="space-y-4 p-5">
          {memberIdsForFunctionalRoles.length === 0 ? (
            <p className="text-[12.5px] text-[#6b6b6b]">
              {isEn
                ? "Assign project managers or participants above before configuring functional roles."
                : "Hãy gán Quản lý hoặc Thành viên tham gia ở mục trên trước khi thiết lập vai trò chức năng."}
            </p>
          ) : (
            <div className="divide-y divide-[#f0efeb] rounded-lg border border-[#e6e4de]">
              {memberIdsForFunctionalRoles.map((uid) => {
                const user = userMap.get(uid);
                const isMgrOrCreator =
                  project.createdBy === uid ||
                  (project.managerIds ?? []).includes(uid);
                const defaultRole: ProjectFunctionalRole = isMgrOrCreator
                  ? "PM"
                  : "SITE_ENGINEER";
                const assignedRole =
                  memberRolesDraft[String(uid)] ?? defaultRole;
                return (
                  <div
                    key={uid}
                    className="flex flex-col justify-between gap-2.5 px-3.5 py-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#eff4fb] text-[11px] font-semibold text-[#1d4c85]">
                        {getInitials(user?.name || `U${uid}`)}
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-[#111111]">
                          {user?.name || `User #${uid}`}
                        </span>
                        <span className="block truncate text-[11.5px] text-[#6b6b6b]">
                          {user?.email || `ID #${uid}`} ·{" "}
                          {isMgrOrCreator
                            ? isEn
                              ? "Manager"
                              : "Quản lý"
                            : isEn
                              ? "Member"
                              : "Thành viên"}
                        </span>
                      </div>
                    </div>

                    {finPerms.canManageMemberRoles ? (
                      <div className="w-full sm:w-[220px]">
                        <Select
                          value={assignedRole}
                          onValueChange={(val) => {
                            if (!val) return;
                            setMemberRolesDraft((prev) => ({
                              ...prev,
                              [String(uid)]: val as ProjectFunctionalRole,
                            }));
                          }}
                        >
                          <SelectTrigger
                            aria-label={`${isEn ? "Functional role for" : "Vai trò chức năng của"} ${user?.name || `#${uid}`}`}
                            className="h-8.5 w-full bg-white text-[12px]"
                          >
                            <SelectValue>
                              {getFunctionalRoleLabel(assignedRole, isEn)}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {PROJECT_FUNCTIONAL_ROLES.map((r) => (
                              <SelectItem key={r} value={r}>
                                {getFunctionalRoleLabel(r, isEn)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <span className="inline-flex shrink-0 rounded-full border border-[#e6e4de] bg-[#f8f7f4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#36333c]">
                        {getFunctionalRoleLabel(assignedRole, isEn)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {finPerms.canManageMemberRoles &&
            memberIdsForFunctionalRoles.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0efeb] pt-4">
                <span className="text-[12px] text-[#6b6b6b]">
                  {memberRolesDirty
                    ? isEn
                      ? "You have unsaved functional role changes."
                      : "Bạn có thay đổi vai trò chức năng chưa lưu."
                    : isEn
                      ? "Functional roles are synced."
                      : "Vai trò chức năng đã được đồng bộ."}
                </span>
                <Button
                  type="button"
                  disabled={!memberRolesDirty || savingMemberRoles}
                  onClick={() => void handleSaveMemberRoles()}
                  className="h-9 gap-1.5 bg-[var(--action)] px-4 text-xs font-semibold text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
                >
                  <Save size={14} aria-hidden="true" />
                  <span>
                    {savingMemberRoles
                      ? isEn
                        ? "Saving..."
                        : "Đang lưu..."
                      : isEn
                        ? "Save Functional Roles"
                        : "Lưu vai trò chức năng"}
                  </span>
                </Button>
              </div>
            )}
        </div>
      </section>

      {/* Card 2: Estimation & Project Cost Configuration */}
      <ProjectCostConfigCard
        key={`cost-cfg-${project.id}`}
        projectId={project.id}
        projectCode={project.projectCode}
        canManage={canManage}
        canEditCostConfig={finPerms.canEditCostConfig}
        isEn={isEn}
        initialCostConfig={costConfig}
        onConfigUpdated={() => onProjectUpdated?.()}
      />

      {/* Card 3: Project Task Display Settings */}
      <section
        aria-labelledby="project-task-settings-heading"
        className="rounded-xl border border-[#e6e4de] bg-white"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-[#f0efeb] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span
              className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]"
              aria-hidden="true"
            >
              <Settings2 size={18} />
            </span>
            <div>
              <h2
                id="project-task-settings-heading"
                className="text-[14.5px] font-semibold text-[#111111]"
              >
                {isEn
                  ? "Project Task Display Settings"
                  : "Tùy chỉnh hiển thị Công việc"}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#5f6368]">
                {isEn
                  ? "Customize columns, visible statuses, default view, and task creation presets specifically for this project."
                  : "Tùy biến cột hiển thị, lọc trạng thái, chế độ xem và giá trị mặc định riêng cho tab Công việc của dự án này."}
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-[#e6e4de] bg-[#faf8f4] px-2.5 py-0.5 text-[11.5px] font-medium text-[#5f6368] tabular-nums">
            {project.projectCode}
          </span>
        </div>

        <div className="space-y-6 p-5">
          {/* Row 1: View mode & Sort order */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[#111111]">
                {isEn ? "Default view" : "Chế độ xem mặc định"}
              </span>
              <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-1">
                {(
                  [
                    ["list", isEn ? "List" : "Danh sách"],
                    ["table", isEn ? "Table" : "Bảng"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setTaskSettings((prev) => ({ ...prev, defaultView: val }))
                    }
                    className={`rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                      taskSettings.defaultView === val
                        ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                        : "border border-transparent text-[#5f6368] hover:text-[#111111]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="proj-task-sort"
                className="mb-1.5 block text-[13px] font-medium text-[#111111]"
              >
                {isEn ? "Default sort order" : "Thứ tự sắp xếp mặc định"}
              </label>
              <Select
                value={taskSettings.sortBy}
                onValueChange={(val) => {
                  if (!val) return;
                  setTaskSettings((prev) => ({
                    ...prev,
                    sortBy: val as ProjectTaskSortBy,
                  }));
                }}
              >
                <SelectTrigger
                  id="proj-task-sort"
                  className="w-full bg-white text-[13px]"
                >
                  <SelectValue>
                    {sortOptions.find((o) => o.value === taskSettings.sortBy)
                      ?.label ?? taskSettings.sortBy}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {sortOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: Visible Columns */}
          <div className="border-t border-[#f0efeb] pt-5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-semibold text-[#111111]">
                  {isEn ? "Visible columns & fields" : "Cột và thông tin hiển thị"}
                </h3>
                <p className="text-[12px] text-[#6b6b6b]">
                  {isEn
                    ? "Toggle which fields are shown in the project task table and list cards."
                    : "Bật/tắt các trường thông tin hiển thị trong bảng và thẻ công việc."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {columnOptions.map((col) => {
                const enabled = taskSettings.visibleColumns[col.key];
                return (
                  <button
                    key={col.key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => handleToggleColumn(col.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                      enabled
                        ? "border-[#e6ce9e] bg-[#fcf9f2] text-[#6d4d13]"
                        : "border-[#e6e4de] bg-white text-[#6b6b6b] hover:border-[#d4d1c9] hover:text-[#111111]"
                    }`}
                  >
                    <span
                      className={`inline-flex size-4 items-center justify-center rounded border ${
                        enabled
                          ? "border-[#b88d3e] bg-[#deb975] text-[#1a1409]"
                          : "border-[#d4d1c9] bg-white"
                      }`}
                      aria-hidden="true"
                    >
                      {enabled && <Check size={11} strokeWidth={2.75} />}
                    </span>
                    <span>{col.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Visible Statuses */}
          <div className="border-t border-[#f0efeb] pt-5">
            <div className="mb-2.5">
              <h3 className="text-[13.5px] font-semibold text-[#111111]">
                {isEn
                  ? "Visible task statuses"
                  : "Trạng thái công việc hiển thị"}
              </h3>
              <p className="text-[12px] text-[#6b6b6b]">
                {isEn
                  ? "Hide statuses you do not want to see in this project (for example, turn off Done to focus on active work)."
                  : "Ẩn hoặc hiện từng trạng thái trong tab Công việc (ví dụ: tắt Hoàn thành để tập trung vào việc đang mở)."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {statusOptions.map((st) => {
                const enabled = taskSettings.visibleStatuses[st.key];
                return (
                  <button
                    key={st.key}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => handleToggleStatus(st.key)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                      enabled
                        ? "border-[#e6ce9e] bg-[#fcf9f2] text-[#111111]"
                        : "border-[#e6e4de] bg-[#f8f7f4] text-[#8c8991] line-through hover:text-[#111111]"
                    }`}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: enabled ? st.dot : "#c4c1b8",
                      }}
                      aria-hidden="true"
                    />
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 4: New task defaults */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#f0efeb] pt-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="proj-task-default-prio"
                className="mb-1.5 block text-[13px] font-medium text-[#111111]"
              >
                {isEn ? "Default priority" : "Mức ưu tiên mặc định khi tạo mới"}
              </label>
              <Select
                value={taskSettings.defaultPriority}
                onValueChange={(val) => {
                  if (!val) return;
                  setTaskSettings((prev) => ({
                    ...prev,
                    defaultPriority: val as ProjectTaskDefaultPriority,
                  }));
                }}
              >
                <SelectTrigger
                  id="proj-task-default-prio"
                  className="w-full bg-white text-[13px]"
                >
                  <SelectValue>
                    {priorityOptions.find(
                      (o) => o.value === taskSettings.defaultPriority,
                    )?.label ?? taskSettings.defaultPriority}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {priorityOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label
                htmlFor="proj-task-default-type"
                className="mb-1.5 block text-[13px] font-medium text-[#111111]"
              >
                {isEn ? "Default task type" : "Loại công việc mặc định"}
              </label>
              <Select
                value={taskSettings.defaultType}
                onValueChange={(val) => {
                  if (!val) return;
                  setTaskSettings((prev) => ({
                    ...prev,
                    defaultType: val as ProjectTaskDefaultType,
                  }));
                }}
              >
                <SelectTrigger
                  id="proj-task-default-type"
                  className="w-full bg-white text-[13px]"
                >
                  <SelectValue>
                    {typeOptions.find(
                      (o) => o.value === taskSettings.defaultType,
                    )?.label ?? taskSettings.defaultType}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 5: Toggles */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#f0efeb] pt-5 sm:grid-cols-2">
            <SwitchRow
              id="proj-task-show-subtasks"
              label={isEn ? "Show subtasks" : "Hiển thị công việc con (Subtasks)"}
              hint={
                isEn
                  ? "Include subtask items beneath parent tasks in the list and table."
                  : "Hiển thị các đầu việc con trực thuộc công việc chính."
              }
              checked={taskSettings.showSubtasks}
              onChange={(next) =>
                setTaskSettings((prev) => ({ ...prev, showSubtasks: next }))
              }
            />
            <SwitchRow
              id="proj-task-show-quick-add"
              label={isEn ? "Show quick-add bar" : "Hiển thị thanh thêm nhanh"}
              hint={
                isEn
                  ? "Show an inline input bar at the top of the Tasks tab to add tasks in one step."
                  : "Hiển thị ô nhập nhanh ngay đầu tab Công việc để tạo nhanh bằng phím Enter."
              }
              checked={taskSettings.showQuickAdd}
              onChange={(next) =>
                setTaskSettings((prev) => ({ ...prev, showQuickAdd: next }))
              }
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0efeb] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleResetTaskSettings}
              className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
            >
              <RotateCcw size={14} />
              <span>{isEn ? "Reset to defaults" : "Khôi phục mặc định"}</span>
            </Button>

            <Button
              type="button"
              disabled={!taskSettingsDirty}
              onClick={handleSaveTaskSettings}
              className="h-9 gap-1.5 bg-[var(--action)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
            >
              <Save size={14} />
              <span>{isEn ? "Save Settings" : "Lưu cài đặt"}</span>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
