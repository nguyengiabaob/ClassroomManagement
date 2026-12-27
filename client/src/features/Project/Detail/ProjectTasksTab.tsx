import {
  type FormEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flag,
  Layers,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  getAvatarTone,
  getPriorityDotColor,
  getStatusDotColor,
} from "@/features/Task/detailTaskData";
import {
  BACKEND_TASK_PRIORITIES,
  BACKEND_TASK_STATUSES,
  BACKEND_TASK_TYPES,
  backendPriorityLabel,
  backendPriorityToUi,
  backendStatusToUi,
  backendTypeToLabel,
  createTask,
  deleteTask,
  getTaskError,
  getTasks,
  prioritySortRank,
  statusSortRank,
  statusToDefaultProgress,
  uiStatusToBackend,
  updateTask,
  type BackendTaskItem,
  type BackendTaskPriority,
  type BackendTaskStatus,
  type BackendTaskType,
} from "@/features/Task/taskService";
import { TaskStatusDialog } from "@/features/Task/TaskStatusDialog";
import {
  fetchProjectUsers,
  type ProjectItem,
  type ProjectUserOption,
} from "../projectService";
import type { ProjectMilestoneItem } from "../projectOverviewService";
import {
  loadProjectTaskSettings,
  PROJECT_TASK_SETTINGS_EVENT,
  type ProjectTaskDisplaySettings,
} from "./projectTaskSettings";

// Exported for existing callers across Dashboard, Settings, and Task detail pages
export type TaskStatus =
  | "Cần làm"
  | "Đang thực hiện"
  | "Chờ nghiệm thu"
  | "Hoàn thành";

export type TaskPriority = "Cao" | "Trung bình" | "Thấp";

export type TaskCategory =
  | "Kết cấu"
  | "Hệ thống M&E"
  | "Hoàn thiện"
  | "An toàn HSE"
  | "Pháp lý & Hồ sơ";

export interface ProjectTask {
  id: number;
  parentTaskId?: number;
  code: string;
  title: string;
  description: string;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: string;
  dueDate: string;
  progress: number;
}

interface ProjectTasksTabProps {
  project: ProjectItem;
  milestones?: ProjectMilestoneItem[];
  selectedMilestoneId?: number | null;
  onMilestoneFilterChange?: (milestoneId: number | null) => void;
  onTasksChanged?: () => void;
  onOpenSettings?: () => void;
}

function getInitials(name: string): string {
  const clean = name.replace(/^(KS\.|KTS\.|TS\.)\s*/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDueDate(dateStr: string, isEn: boolean): string {
  if (!dateStr) return isEn ? "No due date" : "Chưa đặt hạn";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function getStatusClass(status: BackendTaskStatus): string {
  switch (status) {
    case "DONE":
      return "is-done";
    case "IN_PROGRESS":
      return "is-progress";
    case "IN_REVIEW":
      return "is-review";
    case "TODO":
    default:
      return "is-todo";
  }
}

function getPriorityClass(priority: BackendTaskPriority): string {
  switch (priority) {
    case "HIGHEST":
    case "HIGH":
      return "is-high";
    case "MEDIUM":
      return "is-medium";
    case "LOW":
    case "LOWEST":
    default:
      return "is-low";
  }
}

function getPriorityDot(priority: BackendTaskPriority): string {
  if (priority === "HIGHEST") return "#b91c1c";
  if (priority === "LOWEST") return "#94a3b8";
  return getPriorityDotColor(backendPriorityToUi(priority));
}

function toLegacyNavTask(
  task: BackendTaskItem,
  assigneeName: string,
): ProjectTask {
  return {
    id: task.id,
    parentTaskId: task.parentTaskId ?? undefined,
    code: task.key,
    title: task.summary,
    description: task.description,
    category: "Kết cấu",
    status: backendStatusToUi(task.status),
    priority: backendPriorityToUi(task.priority),
    assignee: assigneeName,
    dueDate: task.dueDate,
    progress: statusToDefaultProgress(task.status),
  };
}

export default function ProjectTasksTab({
  project,
  milestones = [],
  selectedMilestoneId = null,
  onMilestoneFilterChange,
  onTasksChanged,
  onOpenSettings,
}: ProjectTasksTabProps) {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  // Per-project display settings
  const [settings, setSettings] = useState<ProjectTaskDisplaySettings>(() =>
    loadProjectTaskSettings(project.id),
  );
  const [taskView, setTaskView] = useState<"list" | "table">(
    () => loadProjectTaskSettings(project.id).defaultView,
  );

  // Real backend tasks & users
  const [tasks, setTasks] = useState<BackendTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [users, setUsers] = useState<ProjectUserOption[]>([]);

  // Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | BackendTaskStatus>(
    "ALL",
  );

  // Quick-add state
  const [quickSummary, setQuickSummary] = useState("");
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Create / Edit dialog state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<BackendTaskItem | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);

  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [taskType, setTaskType] = useState<BackendTaskType>("TASK");
  const [status, setStatus] = useState<BackendTaskStatus>("TODO");
  const [priority, setPriority] = useState<BackendTaskPriority>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState<string>("unassigned");
  const [parentTaskId, setParentTaskId] = useState<string>("none");
  const [milestoneId, setMilestoneId] = useState<string>("none");
  const [dueDate, setDueDate] = useState("");
  const [storyPoints, setStoryPoints] = useState("");

  // Quick status & delete dialogs
  const [statusTargetTask, setStatusTargetTask] =
    useState<BackendTaskItem | null>(null);
  const [deletingTask, setDeletingTask] = useState<BackendTaskItem | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);

  // Sync settings when ProjectSettingsTab saves
  useEffect(() => {
    const handleSettingsEvent = (event: Event) => {
      const custom = event as CustomEvent<{
        projectId?: number;
        settings?: ProjectTaskDisplaySettings;
      }>;
      if (custom.detail?.projectId && custom.detail.projectId !== project.id) {
        return;
      }
      const next = custom.detail?.settings ?? loadProjectTaskSettings(project.id);
      setSettings(next);
      setTaskView(next.defaultView);
      if (statusFilter !== "ALL" && !next.visibleStatuses[statusFilter]) {
        setStatusFilter("ALL");
      }
    };

    window.addEventListener(PROJECT_TASK_SETTINGS_EVENT, handleSettingsEvent);
    return () => {
      window.removeEventListener(
        PROJECT_TASK_SETTINGS_EVENT,
        handleSettingsEvent,
      );
    };
  }, [project.id, statusFilter]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setLoadError("");
    setReloadTick((n) => n + 1);
  }, []);

  // Fetch tasks from real backend
  useEffect(() => {
    const controller = new AbortController();

    getTasks(
      {
        projectId: project.id,
        milestoneId: selectedMilestoneId ?? undefined,
        pageSize: 200,
      },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setTasks(res.data);
          setLoadError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(getTaskError(error, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [project.id, selectedMilestoneId, reloadTick, isEn]);

  // Fetch assignable users from backend
  useEffect(() => {
    const controller = new AbortController();
    fetchProjectUsers(undefined, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setUsers(list);
        }
      })
      .catch(() => {
        // Assignee dropdown degrades gracefully to Unassigned if /api/project/users is unavailable
      });
    return () => controller.abort();
  }, [project.id]);

  const userMap = useMemo(() => {
    const map = new Map<number, ProjectUserOption>();
    for (const u of users) {
      map.set(u.id, u);
    }
    return map;
  }, [users]);

  const milestoneMap = useMemo(() => {
    const map = new Map<number, ProjectMilestoneItem>();
    for (const m of milestones) {
      map.set(m.id, m);
    }
    return map;
  }, [milestones]);

  const activeMilestone = selectedMilestoneId
    ? milestoneMap.get(selectedMilestoneId) ?? null
    : null;

  const resolveAssigneeName = useCallback(
    (task: BackendTaskItem): string => {
      if (!task.assigneeId) return isEn ? "Unassigned" : "Chưa phân công";
      return userMap.get(task.assigneeId)?.name ?? `User #${task.assigneeId}`;
    },
    [userMap, isEn],
  );

  const visibleStatusList = useMemo(
    () => BACKEND_TASK_STATUSES.filter((st) => settings.visibleStatuses[st]),
    [settings.visibleStatuses],
  );

  const hiddenStatusCount =
    BACKEND_TASK_STATUSES.length - visibleStatusList.length;

  // Base set of tasks respecting milestone filter, showSubtasks and visibleStatuses
  const baseTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (selectedMilestoneId && task.milestoneId !== selectedMilestoneId) {
        return false;
      }
      if (!settings.visibleStatuses[task.status]) return false;
      if (
        !settings.showSubtasks &&
        (task.type === "SUBTASK" || Boolean(task.parentTaskId))
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedMilestoneId, settings.visibleStatuses, settings.showSubtasks]);

  const counts = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "DONE").length;
    const inProgress = tasks.filter(
      (t) => t.status === "IN_PROGRESS" || t.status === "IN_REVIEW",
    ).length;
    const highPriority = tasks.filter(
      (t) =>
        (t.priority === "HIGH" || t.priority === "HIGHEST") &&
        t.status !== "DONE",
    ).length;
    const avgProgress =
      total > 0
        ? Math.round(
            tasks.reduce(
              (sum, t) => sum + statusToDefaultProgress(t.status),
              0,
            ) / total,
          )
        : 0;

    return { total, completed, inProgress, highPriority, avgProgress };
  }, [tasks]);

  const sortedAndFilteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");

    const filtered = baseTasks.filter((task) => {
      if (statusFilter !== "ALL" && task.status !== statusFilter) return false;
      if (!q) return true;
      const assigneeName = resolveAssigneeName(task);
      const hay = `${task.key} ${task.summary} ${task.description} ${assigneeName} ${backendTypeToLabel(task.type, isEn)} ${task.type}`
        .toLocaleLowerCase("vi");
      return hay.includes(q);
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (settings.sortBy) {
        case "priority": {
          const diff =
            prioritySortRank(a.priority) - prioritySortRank(b.priority);
          return diff !== 0 ? diff : b.id - a.id;
        }
        case "dueDate": {
          if (a.dueDate && b.dueDate) {
            const cmp = a.dueDate.localeCompare(b.dueDate);
            if (cmp !== 0) return cmp;
          } else if (a.dueDate) {
            return -1;
          } else if (b.dueDate) {
            return 1;
          }
          return b.id - a.id;
        }
        case "status": {
          const diff = statusSortRank(a.status) - statusSortRank(b.status);
          return diff !== 0 ? diff : b.id - a.id;
        }
        case "newest":
        default: {
          if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
            return b.createdAt.localeCompare(a.createdAt);
          }
          return b.id - a.id;
        }
      }
    });

    return sorted;
  }, [baseTasks, searchQuery, statusFilter, settings.sortBy, resolveAssigneeName, isEn]);

  const treeRows = useMemo(() => {
    if (!settings.showSubtasks) {
      return sortedAndFilteredTasks.map((task) => ({ task, depth: 0 }));
    }

    const visibleIds = new Set(sortedAndFilteredTasks.map((t) => t.id));
    for (const task of sortedAndFilteredTasks) {
      let parent = baseTasks.find((item) => item.id === task.parentTaskId);
      while (parent && !visibleIds.has(parent.id)) {
        visibleIds.add(parent.id);
        parent = baseTasks.find((item) => item.id === parent?.parentTaskId);
      }
    }

    const byId = new Map<number, BackendTaskItem>();
    for (const t of sortedAndFilteredTasks) byId.set(t.id, t);
    for (const t of baseTasks) {
      if (visibleIds.has(t.id) && !byId.has(t.id)) {
        byId.set(t.id, t);
      }
    }
    const orderedPool = Array.from(byId.values());

    const rows: Array<{ task: BackendTaskItem; depth: number }> = [];
    const visited = new Set<number>();

    const append = (task: BackendTaskItem, depth: number) => {
      if (!visibleIds.has(task.id) || visited.has(task.id)) return;
      visited.add(task.id);
      rows.push({ task, depth });
      orderedPool
        .filter((child) => child.parentTaskId === task.id)
        .forEach((child) => append(child, depth + 1));
    };

    orderedPool
      .filter((t) => !t.parentTaskId || !visibleIds.has(t.parentTaskId))
      .forEach((t) => append(t, 0));
    orderedPool.forEach((t) => append(t, 0));

    return rows;
  }, [sortedAndFilteredTasks, baseTasks, settings.showSubtasks]);

  const parentCandidates = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.id !== editingTask?.id &&
          t.type !== "SUBTASK" &&
          !t.parentTaskId,
      ),
    [tasks, editingTask?.id],
  );

  const openCreateModal = () => {
    setEditingTask(null);
    setSummary("");
    setDescription("");
    setTaskType(settings.defaultType);
    setStatus("TODO");
    setPriority(settings.defaultPriority);
    setAssigneeId("unassigned");
    setParentTaskId("none");
    setMilestoneId(selectedMilestoneId ? String(selectedMilestoneId) : "none");
    setDueDate("");
    setStoryPoints("");
    setIsFormOpen(true);
  };

  const openEditModal = (task: BackendTaskItem) => {
    setEditingTask(task);
    setSummary(task.summary);
    setDescription(task.description);
    setTaskType(task.type);
    setStatus(task.status);
    setPriority(task.priority);
    setAssigneeId(task.assigneeId ? String(task.assigneeId) : "unassigned");
    setParentTaskId(task.parentTaskId ? String(task.parentTaskId) : "none");
    setMilestoneId(task.milestoneId ? String(task.milestoneId) : "none");
    setDueDate(task.dueDate);
    setStoryPoints(
      task.storyPoints !== null && task.storyPoints !== undefined
        ? String(task.storyPoints)
        : "",
    );
    setIsFormOpen(true);
  };

  const handleQuickAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = quickSummary.trim();
    if (!trimmed || isQuickAdding) return;

    setIsQuickAdding(true);
    try {
      await createTask({
        projectId: project.id,
        summary: trimmed,
        type: settings.defaultType,
        priority: settings.defaultPriority,
        status: "TODO",
        milestoneId: selectedMilestoneId ?? undefined,
      });
      setQuickSummary("");
      toast.success(
        isEn ? `Created "${trimmed}"` : `Đã thêm công việc "${trimmed}"`,
      );
      triggerReload();
      onTasksChanged?.();
    } catch (error) {
      toast.error(getTaskError(error, isEn));
    } finally {
      setIsQuickAdding(false);
    }
  };

  const handleSaveTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedSummary = summary.trim();
    if (!trimmedSummary) {
      toast.error(
        isEn ? "Please enter a task summary." : "Vui lòng nhập tên công việc.",
      );
      return;
    }

    const parsedAssignee =
      assigneeId !== "unassigned" && Number.isInteger(Number(assigneeId))
        ? Number(assigneeId)
        : null;
    const parsedParent =
      parentTaskId !== "none" && Number.isInteger(Number(parentTaskId))
        ? Number(parentTaskId)
        : null;
    const parsedMilestone =
      milestoneId !== "none" && Number.isInteger(Number(milestoneId))
        ? Number(milestoneId)
        : null;
    const parsedPoints =
      storyPoints.trim() === ""
        ? null
        : Number.isFinite(Number(storyPoints)) && Number(storyPoints) >= 0
          ? Number(storyPoints)
          : null;

    setIsSavingTask(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, {
          summary: trimmedSummary,
          description: description.trim(),
          type: taskType,
          status,
          priority,
          assigneeId: parsedAssignee,
          parentTaskId: parsedParent,
          milestoneId: parsedMilestone,
          dueDate: dueDate || null,
          storyPoints: parsedPoints,
        });
        toast.success(
          isEn
            ? `Updated "${trimmedSummary}"`
            : `Đã cập nhật công việc "${trimmedSummary}"`,
        );
      } else {
        await createTask({
          projectId: project.id,
          summary: trimmedSummary,
          description: description.trim() || undefined,
          type: taskType,
          status,
          priority,
          assigneeId: parsedAssignee,
          parentTaskId: parsedParent,
          milestoneId: parsedMilestone,
          dueDate: dueDate || null,
          storyPoints: parsedPoints,
        });
        toast.success(
          isEn
            ? `Created "${trimmedSummary}"`
            : `Đã tạo công việc "${trimmedSummary}"`,
        );
      }

      setIsFormOpen(false);
      setEditingTask(null);
      triggerReload();
      onTasksChanged?.();
    } catch (error) {
      toast.error(getTaskError(error, isEn));
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleQuickStatusUpdate = async (nextUiStatus: TaskStatus) => {
    if (!statusTargetTask) return;
    const target = statusTargetTask;
    const nextBackendStatus = uiStatusToBackend(nextUiStatus);
    setStatusTargetTask(null);

    try {
      const updated = await updateTask(target.id, {
        status: nextBackendStatus,
      });
      setTasks((prev) =>
        prev.map((item) => (item.id === target.id ? updated : item)),
      );
      toast.success(
        isEn
          ? `Moved ${target.key} to "${nextUiStatus}"`
          : `Đã chuyển ${target.key} sang "${nextUiStatus}"`,
      );
      onTasksChanged?.();
    } catch (error) {
      toast.error(getTaskError(error, isEn));
    }
  };

  const handleQuickPriorityChange = async (
    task: BackendTaskItem,
    nextPriority: BackendTaskPriority,
  ) => {
    if (task.priority === nextPriority) return;
    try {
      const updated = await updateTask(task.id, { priority: nextPriority });
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? updated : item)),
      );
      toast.success(
        isEn
          ? `Updated ${task.key} priority to ${backendPriorityLabel(nextPriority, true)}`
          : `Đã đổi ưu tiên ${task.key} sang ${backendPriorityLabel(nextPriority, false)}`,
      );
      onTasksChanged?.();
    } catch (error) {
      toast.error(getTaskError(error, isEn));
    }
  };

  const confirmDeleteTask = async () => {
    if (!deletingTask || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteTask(deletingTask.id);
      setTasks((prev) => prev.filter((item) => item.id !== deletingTask.id));
      toast.success(
        isEn
          ? `Deleted "${deletingTask.summary}"`
          : `Đã xóa công việc "${deletingTask.summary}"`,
      );
      setDeletingTask(null);
      onTasksChanged?.();
    } catch (error) {
      toast.error(getTaskError(error, isEn));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRowClick = (e: MouseEvent<HTMLElement>, task: BackendTaskItem) => {
    if ((e.target as HTMLElement).closest("a, button, select")) return;
    navigate(`/tasks/${task.key}`, {
      state: { task: toLegacyNavTask(task, resolveAssigneeName(task)), project },
    });
  };

  const renderStatusBadge = (task: BackendTaskItem) => {
    const uiStatus = backendStatusToUi(task.status);
    return (
      <button
        type="button"
        className={`project-task-status ${getStatusClass(task.status)}`}
        onClick={(e) => {
          e.stopPropagation();
          setStatusTargetTask(task);
        }}
        title={isEn ? "Click to update status" : "Nhấn để cập nhật trạng thái"}
        aria-label={`${isEn ? "Update status" : "Cập nhật trạng thái"} ${task.key}: ${uiStatus}`}
      >
        <span
          className="project-task-status-dot"
          style={{ backgroundColor: getStatusDotColor(uiStatus) }}
          aria-hidden="true"
        />
        {uiStatus}
      </button>
    );
  };

  const renderPriorityTag = (taskPriority: BackendTaskPriority) => (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: "6px",
          height: "6px",
          borderRadius: "999px",
          backgroundColor: getPriorityDot(taskPriority),
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      {backendPriorityLabel(taskPriority, isEn)}
    </span>
  );

  const renderActions = (task: BackendTaskItem) => (
    <div
      className="project-task-table-actions"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="project-task-icon-btn"
        onClick={() => openEditModal(task)}
        aria-label={`${isEn ? "Edit" : "Chỉnh sửa"} ${task.summary}`}
        title={isEn ? "Edit task" : "Chỉnh sửa công việc"}
      >
        <Pencil size={15} />
      </button>
      <button
        type="button"
        className="project-task-icon-btn is-danger"
        onClick={() => setDeletingTask(task)}
        aria-label={`${isEn ? "Delete" : "Xóa"} ${task.summary}`}
        title={isEn ? "Delete task" : "Xóa công việc"}
      >
        <Trash2 size={15} />
      </button>
    </div>
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const cols = settings.visibleColumns;

  return (
    <div className="project-tasks-wrapper">
      {/* KPI Summary Strip */}
      <div className="project-tasks-kpis">
        <div className="project-tasks-kpi-card">
          <div className="project-tasks-kpi-copy">
            <span>
              {isEn ? "Total Project Tasks" : "Tổng hạng mục công việc"}
            </span>
            <strong>
              {counts.completed} / {counts.total}
            </strong>
            <small>
              {isEn
                ? `Average completion ${counts.avgProgress}%`
                : `Hoàn thành trung bình ${counts.avgProgress}%`}
            </small>
          </div>
          <div className="project-tasks-kpi-icon is-teal">
            <ClipboardList size={21} />
          </div>
        </div>

        <div className="project-tasks-kpi-card">
          <div className="project-tasks-kpi-copy">
            <span>
              {isEn ? "In Progress & Review" : "Đang triển khai & Nghiệm thu"}
            </span>
            <strong>{counts.inProgress}</strong>
            <small>
              {isEn
                ? "Active items currently tracked"
                : "Hạng mục đang chạy trong dự án"}
            </small>
          </div>
          <div className="project-tasks-kpi-icon is-amber">
            <Clock size={21} />
          </div>
        </div>

        <div className="project-tasks-kpi-card">
          <div className="project-tasks-kpi-copy">
            <span>
              {isEn ? "High Priority Open" : "Ưu tiên cao cần xử lý"}
            </span>
            <strong>{counts.highPriority}</strong>
            <small>
              {isEn
                ? "High & Highest priority tasks"
                : "Hạng mục mức Cao & Rất cao chưa xong"}
            </small>
          </div>
          <div className="project-tasks-kpi-icon is-terracotta">
            <AlertTriangle size={21} />
          </div>
        </div>
      </div>

      {/* Inline Quick-Add Bar (controlled by project settings) */}
      {settings.showQuickAdd && (
        <form
          onSubmit={handleQuickAdd}
          className="flex flex-col gap-2 rounded-xl border border-[#e6ce9e] bg-[#fcf9f2] p-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Sparkles
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#855f1b]"
              aria-hidden="true"
            />
            <Input
              value={quickSummary}
              onChange={(e) => setQuickSummary(e.target.value)}
              disabled={isQuickAdding}
              placeholder={
                isEn
                  ? `Quick add ${backendTypeToLabel(settings.defaultType, true)} (${backendPriorityLabel(settings.defaultPriority, true)} priority)...`
                  : `Thêm nhanh ${backendTypeToLabel(settings.defaultType, false)} (ưu tiên ${backendPriorityLabel(settings.defaultPriority, false)})...`
              }
              aria-label={isEn ? "Quick add task" : "Thêm nhanh công việc"}
              className="h-9 border-[#e6ce9e] bg-white pl-9 text-[12.5px]"
            />
          </div>
          <Button
            type="submit"
            disabled={!quickSummary.trim() || isQuickAdding}
            className="h-9 shrink-0 gap-1.5 bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] disabled:opacity-50"
          >
            <Plus size={15} />
            <span>
              {isQuickAdding
                ? isEn
                  ? "Adding..."
                  : "Đang thêm..."
                : isEn
                  ? "Quick Add"
                  : "Thêm nhanh"}
            </span>
          </Button>
        </form>
      )}

      {/* Filter & Action Toolbar */}
      <div className="project-tasks-toolbar">
        <div className="project-tasks-toolbar-top">
          <label className="project-tasks-search">
            <Search size={16} />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={
                isEn
                  ? "Search by key, summary, type, assignee..."
                  : "Tìm mã, tên công việc, loại, người phụ trách..."
              }
              aria-label={isEn ? "Search tasks" : "Tìm kiếm công việc"}
            />
          </label>

          <div className="project-tasks-toolbar-actions">
            <div
              className="project-tasks-view-toggle"
              role="group"
              aria-label={
                isEn ? "Task view mode" : "Kiểu hiển thị công việc"
              }
            >
              <button
                type="button"
                className={taskView === "list" ? "is-active" : ""}
                aria-pressed={taskView === "list"}
                onClick={() => setTaskView("list")}
              >
                <List size={15} /> {isEn ? "List" : "Danh sách"}
              </button>
              <button
                type="button"
                className={taskView === "table" ? "is-active" : ""}
                aria-pressed={taskView === "table"}
                onClick={() => setTaskView("table")}
              >
                <Table2 size={15} /> {isEn ? "Table" : "Bảng"}
              </button>
            </div>

            {onOpenSettings && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenSettings}
                className="h-[38px] gap-1.5 rounded-[10px] border-[#d4d1c9] bg-white px-3 text-xs font-medium text-[#131416] hover:border-[#b88d3e] hover:bg-[#fcf9f2] hover:text-[#855f1b]"
                title={
                  isEn
                    ? "Customize columns, statuses & permissions"
                    : "Tùy chỉnh cột, trạng thái & phân quyền dự án"
                }
              >
                <SlidersHorizontal size={15} />
                <span>{isEn ? "Customize" : "Tùy chỉnh"}</span>
              </Button>
            )}

            <button
              type="button"
              className="project-tasks-add-btn"
              onClick={openCreateModal}
            >
              <Plus size={17} /> {isEn ? "Add Task" : "Thêm công việc"}
            </button>
          </div>
        </div>

        <div className="project-tasks-toolbar-bottom">
          <div
            className="project-tasks-filter-pills"
            role="group"
            aria-label={isEn ? "Filter by status" : "Lọc theo trạng thái"}
          >
            <button
              type="button"
              className={`project-tasks-pill-btn ${
                statusFilter === "ALL" ? "is-active" : ""
              }`}
              onClick={() => setStatusFilter("ALL")}
            >
              <span>{isEn ? "All" : "Tất cả"}</span>
              <span className="project-tasks-pill-count">
                {baseTasks.length}
              </span>
            </button>

            {visibleStatusList.map((st) => {
              const count = baseTasks.filter((t) => t.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  className={`project-tasks-pill-btn ${
                    statusFilter === st ? "is-active" : ""
                  }`}
                  onClick={() => setStatusFilter(st)}
                >
                  <span>{backendStatusToUi(st)}</span>
                  <span className="project-tasks-pill-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="project-tasks-toolbar-meta">
            <span>
              {isEn ? "Showing " : "Hiển thị "}
              <strong>{sortedAndFilteredTasks.length}</strong> / {tasks.length}
            </span>
            {hiddenStatusCount > 0 && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2 py-0.5 text-[11.5px] font-medium text-[#855f1b] hover:bg-[#f6ebd5]"
              >
                {isEn
                  ? `${hiddenStatusCount} status hidden`
                  : `Đang ẩn ${hiddenStatusCount} trạng thái`}
              </button>
            )}
            {!settings.showSubtasks && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-full border border-[#e6e4de] bg-[#f8f7f4] px-2 py-0.5 text-[11.5px] font-medium text-[#5f6368] hover:text-[#111111]"
              >
                {isEn ? "Subtasks hidden" : "Đang ẩn việc con"}
              </button>
            )}
            {(searchQuery.trim() !== "" ||
              statusFilter !== "ALL" ||
              selectedMilestoneId !== null) && (
              <button
                type="button"
                className="project-tasks-clear-btn"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  onMilestoneFilterChange?.(null);
                }}
              >
                {isEn ? "Clear filters" : "Xóa bộ lọc"}
              </button>
            )}
          </div>
        </div>

        {/* Milestone Filter Bar */}
        {(milestones.length > 0 || activeMilestone) && onMilestoneFilterChange && (
          <div className="project-tasks-milestone-bar">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#36333c]">
                <Flag size={13} className="text-[#2563eb]" aria-hidden="true" />
                <span>{isEn ? "Milestone:" : "Mốc thi công:"}</span>
              </span>
              <Select
                value={selectedMilestoneId ? String(selectedMilestoneId) : "ALL"}
                onValueChange={(val) => {
                  if (!val || val === "ALL") {
                    onMilestoneFilterChange(null);
                  } else {
                    onMilestoneFilterChange(Number(val));
                  }
                }}
              >
                <SelectTrigger className="h-8 w-[240px] bg-white text-xs">
                  <SelectValue>
                    {activeMilestone
                      ? `${activeMilestone.code} · ${activeMilestone.title}`
                      : isEn
                        ? "All milestones"
                        : "Tất cả mốc thi công"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">
                    {isEn ? "All milestones" : "Tất cả mốc thi công"}
                  </SelectItem>
                  {milestones.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.code} · {m.title} ({m.doneTasks}/{m.totalTasks})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {activeMilestone && (
                <button
                  type="button"
                  onClick={() => onMilestoneFilterChange(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1 text-[11.5px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe]"
                >
                  <span>
                    {activeMilestone.code}: {activeMilestone.title}
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Loading / Error / Empty / Data Views */}
      {loading ? (
        <div
          role="status"
          className="rounded-xl border border-[#e6e4de] bg-white p-6 text-center text-[12.5px] text-[#5f6368]"
        >
          {isEn
            ? "Loading project tasks from server..."
            : "Đang tải danh sách công việc từ máy chủ..."}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-xl border border-[#f5c2be] bg-[#ffedea] p-5 text-[#831c1e] sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div>
              <strong className="block text-[13px] font-semibold">
                {isEn
                  ? "Failed to load project tasks"
                  : "Không thể tải danh sách công việc"}
              </strong>
              <p className="mt-0.5 text-[12px]">{loadError}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={triggerReload}
            className="h-9 shrink-0 gap-1.5 border-[#e8a7a1] bg-white text-xs font-medium text-[#831c1e] hover:bg-[#fff6f5]"
          >
            <RefreshCw size={14} />
            <span>{isEn ? "Retry" : "Thử lại"}</span>
          </Button>
        </div>
      ) : sortedAndFilteredTasks.length === 0 ? (
        <div className="project-tasks-empty">
          <CheckCircle2 size={34} className="mx-auto text-[#855f1b]" />
          <h3>
            {tasks.length === 0
              ? isEn
                ? "No tasks in this project yet"
                : "Chưa có công việc nào trong dự án"
              : isEn
                ? "No tasks match your current filters"
                : "Không tìm thấy hạng mục công việc phù hợp"}
          </h3>
          <p>
            {tasks.length === 0
              ? isEn
                ? "Create your first task to start tracking progress in this project."
                : "Khởi tạo hạng mục công việc đầu tiên để bắt đầu theo dõi tiến độ dự án."
              : isEn
                ? "Try clearing filters or review hidden statuses in Project Settings."
                : "Hãy thử xóa bộ lọc hoặc kiểm tra các trạng thái đang ẩn trong Phân quyền & Cài đặt."}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              onClick={openCreateModal}
              className="bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
            >
              <Plus size={17} />
              {isEn ? "Create Task" : "Tạo công việc mới"}
            </Button>
            {hiddenStatusCount > 0 && onOpenSettings && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenSettings}
                className="border-[#d4d1c9] bg-white text-[#131416]"
              >
                <SlidersHorizontal size={15} />
                {isEn ? "Check display settings" : "Mở tùy chỉnh hiển thị"}
              </Button>
            )}
          </div>
        </div>
      ) : taskView === "list" ? (
        <div className="project-tasks-list">
          {sortedAndFilteredTasks.map((task) => {
            const isCompleted = task.status === "DONE";
            const assigneeName = resolveAssigneeName(task);
            const progressPct = statusToDefaultProgress(task.status);
            const isOverdue =
              !isCompleted && Boolean(task.dueDate) && task.dueDate < todayIso;

            return (
              <article
                key={task.id}
                className={`project-task-card ${
                  isCompleted ? "is-completed" : ""
                }`}
              >
                <div className="project-task-main">
                  <div className="project-task-header">
                    {cols.key && (
                      <span className="project-task-code">{task.key}</span>
                    )}
                    {cols.type && (
                      <span className="project-task-category">
                        {backendTypeToLabel(task.type, isEn)}
                      </span>
                    )}
                    {cols.priority && (
                      <span
                        className={`project-task-priority ${getPriorityClass(
                          task.priority,
                        )}`}
                      >
                        {isEn ? "Priority: " : "Ưu tiên: "}
                        {backendPriorityLabel(task.priority, isEn)}
                      </span>
                    )}
                    {cols.status && renderStatusBadge(task)}
                    {cols.storyPoints && task.storyPoints !== null && (
                      <span className="rounded-full border border-[#e6e4de] bg-[#faf8f4] px-2 py-0.5 text-[11px] font-medium text-[#5f6368] tabular-nums">
                        {task.storyPoints} pts
                      </span>
                    )}
                    {task.milestoneId && milestoneMap.get(task.milestoneId) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#1d4ed8] tabular-nums">
                        <Flag size={10.5} aria-hidden="true" />
                        {milestoneMap.get(task.milestoneId)?.code}
                      </span>
                    )}
                  </div>

                  <h3 className="project-task-title">
                    <Link
                      to={`/tasks/${task.key}`}
                      state={{
                        task: toLegacyNavTask(task, assigneeName),
                        project,
                      }}
                      className="hover:text-[#855f1b] hover:underline"
                    >
                      {task.summary}
                    </Link>
                  </h3>

                  {task.description && (
                    <p className="project-task-desc">{task.description}</p>
                  )}

                  <div className="project-task-meta">
                    {cols.assignee && (
                      <span className="project-task-meta-item">
                        <span className="project-task-avatar">
                          {getInitials(assigneeName)}
                        </span>
                        <strong>{assigneeName}</strong>
                      </span>
                    )}

                    {cols.dueDate && (
                      <span
                        className="project-task-meta-item"
                        style={{
                          color: isOverdue ? "#b91c1c" : undefined,
                          fontWeight: isOverdue ? 600 : undefined,
                        }}
                      >
                        <CalendarDays size={14} />
                        {isEn ? "Due: " : "Hạn: "}
                        {formatDueDate(task.dueDate, isEn)}
                      </span>
                    )}

                    <div className="project-task-progress-wrap">
                      <div className="project-task-progress-bar">
                        <span style={{ width: `${progressPct}%` }} />
                      </div>
                      <strong>{progressPct}%</strong>
                    </div>
                  </div>
                </div>

                <div className="project-task-actions">
                  <button
                    type="button"
                    className="project-task-icon-btn"
                    onClick={() => openEditModal(task)}
                    aria-label={`${isEn ? "Edit" : "Chỉnh sửa"} ${task.summary}`}
                    title={isEn ? "Edit task" : "Chỉnh sửa công việc"}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="project-task-icon-btn is-danger"
                    onClick={() => setDeletingTask(task)}
                    aria-label={`${isEn ? "Delete" : "Xóa"} ${task.summary}`}
                    title={isEn ? "Delete task" : "Xóa công việc"}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <>
          <div className="project-tasks-table-wrap">
            <table className="project-tasks-table">
              <thead>
                <tr>
                  <th scope="col">
                    {isEn ? "Task Summary" : "Hạng mục công việc"}
                  </th>
                  {cols.type && (
                    <th scope="col">{isEn ? "Type" : "Loại"}</th>
                  )}
                  {cols.priority && (
                    <th scope="col">{isEn ? "Priority" : "Ưu tiên"}</th>
                  )}
                  {cols.assignee && (
                    <th scope="col">{isEn ? "Assignee" : "Phụ trách"}</th>
                  )}
                  {cols.storyPoints && (
                    <th scope="col" className="is-num">
                      Points
                    </th>
                  )}
                  {cols.dueDate && (
                    <th scope="col" className="is-num">
                      {isEn ? "Due" : "Hạn"}
                    </th>
                  )}
                  {cols.status && (
                    <th scope="col" className="is-num">
                      {isEn ? "Status" : "Trạng thái"}
                    </th>
                  )}
                  <th scope="col" className="is-num">
                    <span className="sr-only">
                      {isEn ? "Actions" : "Thao tác"}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {treeRows.map(({ task, depth }) => {
                  const assigneeName = resolveAssigneeName(task);
                  const tone = getAvatarTone(assigneeName);
                  const isDone = task.status === "DONE";
                  const isOverdue =
                    !isDone && Boolean(task.dueDate) && task.dueDate < todayIso;

                  return (
                    <tr
                      key={task.id}
                      className={task.parentTaskId ? "is-subtask" : ""}
                      onClick={(e) => handleRowClick(e, task)}
                    >
                      <td>
                        <div
                          className="project-task-tree-cell"
                          style={{ paddingLeft: `${depth * 20}px` }}
                        >
                          {depth > 0 && (
                            <span
                              className="project-task-tree-branch"
                              aria-hidden="true"
                            >
                              ↳
                            </span>
                          )}
                          <span className="project-task-tree-copy">
                            <Link
                              to={`/tasks/${task.key}`}
                              state={{
                                task: toLegacyNavTask(task, assigneeName),
                                project,
                              }}
                            >
                              {task.summary}
                            </Link>
                            {cols.key && (
                              <span className="project-task-tree-meta">
                                <span className="project-task-tree-code">
                                  {task.key}
                                </span>
                                {task.parentTaskId && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {isEn ? "Subtask" : "Công việc con"}
                                    </span>
                                  </>
                                )}
                                {task.milestoneId &&
                                  milestoneMap.get(task.milestoneId) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-[#1d4ed8]">
                                        {milestoneMap.get(task.milestoneId)?.code}
                                      </span>
                                    </>
                                  )}
                              </span>
                            )}
                          </span>
                        </div>
                      </td>

                      {cols.type && (
                        <td className="whitespace-nowrap text-[12.5px]">
                          <span className="project-task-category">
                            {backendTypeToLabel(task.type, isEn)}
                          </span>
                        </td>
                      )}

                      {cols.priority && (
                        <td
                          className="whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            value={task.priority}
                            onChange={(e) =>
                              void handleQuickPriorityChange(
                                task,
                                e.target.value as BackendTaskPriority,
                              )
                            }
                            aria-label={`${isEn ? "Priority for" : "Ưu tiên của"} ${task.key}`}
                            className="h-7 rounded-md border border-[#e6e4de] bg-white px-2 text-[12px] font-medium text-[#353736] hover:border-[#b88d3e] focus:border-[#b88d3e] focus:outline-none"
                          >
                            {BACKEND_TASK_PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {backendPriorityLabel(p, isEn)}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}

                      {cols.assignee && (
                        <td>
                          <span className="project-task-table-assignee">
                            <span
                              style={{
                                width: "24px",
                                height: "24px",
                                borderRadius: "999px",
                                display: "inline-grid",
                                placeItems: "center",
                                fontSize: "10px",
                                fontWeight: 600,
                                flexShrink: 0,
                                backgroundColor: tone.bg,
                                color: tone.fg,
                              }}
                              aria-hidden="true"
                            >
                              {getInitials(assigneeName)}
                            </span>
                            <span>{assigneeName}</span>
                          </span>
                        </td>
                      )}

                      {cols.storyPoints && (
                        <td className="is-num tabular-nums text-[12.5px] text-[#5f6368]">
                          {task.storyPoints !== null ? task.storyPoints : "—"}
                        </td>
                      )}

                      {cols.dueDate && (
                        <td
                          className="is-num"
                          style={{
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                            color: isOverdue ? "#831c1e" : "#5f6368",
                            fontWeight: isOverdue ? 550 : 400,
                          }}
                        >
                          {formatDueDate(task.dueDate, isEn)}
                        </td>
                      )}

                      {cols.status && (
                        <td className="is-num">{renderStatusBadge(task)}</td>
                      )}

                      <td className="is-num">{renderActions(task)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="project-tasks-tree-mobile">
            {treeRows.map(({ task, depth }) => {
              const assigneeName = resolveAssigneeName(task);
              const isOverdue =
                task.status !== "DONE" &&
                Boolean(task.dueDate) &&
                task.dueDate < todayIso;

              return (
                <div
                  key={task.id}
                  className={`project-task-tree-mob-row${task.parentTaskId ? " is-subtask" : ""}`}
                  style={{ paddingLeft: `${16 + Math.min(depth, 3) * 14}px` }}
                  onClick={(e) => handleRowClick(e, task)}
                >
                  <div className="project-task-tree-mob-top">
                    <span className="project-task-tree-meta">
                      {depth > 0 && (
                        <span
                          className="project-task-tree-branch"
                          aria-hidden="true"
                        >
                          ↳
                        </span>
                      )}
                      {cols.key && (
                        <span className="project-task-tree-code">
                          {task.key}
                        </span>
                      )}
                      {cols.type && (
                        <span>{backendTypeToLabel(task.type, isEn)}</span>
                      )}
                    </span>
                    {cols.status && renderStatusBadge(task)}
                  </div>

                  <Link
                    to={`/tasks/${task.key}`}
                    state={{
                      task: toLegacyNavTask(task, assigneeName),
                      project,
                    }}
                    style={{
                      fontSize: "14px",
                      fontWeight: 550,
                      color: "#111111",
                      textDecoration: "none",
                      lineHeight: 1.4,
                    }}
                  >
                    {task.summary}
                  </Link>

                  <div className="project-task-tree-mob-foot">
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: "8px 12px",
                      }}
                    >
                      {cols.assignee && <span>{assigneeName}</span>}
                      {cols.priority && renderPriorityTag(task.priority)}
                      {cols.storyPoints && task.storyPoints !== null && (
                        <span className="tabular-nums">
                          {task.storyPoints} pts
                        </span>
                      )}
                      {cols.dueDate && (
                        <span
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            color: isOverdue ? "#831c1e" : undefined,
                            fontWeight: isOverdue ? 550 : 400,
                          }}
                        >
                          {formatDueDate(task.dueDate, isEn)}
                        </span>
                      )}
                    </div>
                    {renderActions(task)}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Create / Edit Task Dialog */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !isSavingTask) {
            setIsFormOpen(false);
            setEditingTask(null);
          }
        }}
      >
        <DialogContent className="task-modal max-w-[640px]">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>
                {editingTask
                  ? isEn
                    ? "Edit Task"
                    : "Cập nhật công việc"
                  : isEn
                    ? "Create New Task"
                    : "Khởi tạo công việc mới"}
              </DialogTitle>
              <span className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-1.5 py-0.5 text-[12px] font-medium tabular-nums text-[#5d5f60]">
                {editingTask ? editingTask.key : project.projectCode}
              </span>
            </div>
            <DialogDescription>
              {project.name} ·{" "}
              {isEn
                ? "Changes are saved directly to the project task backend."
                : "Dữ liệu được lưu trực tiếp lên máy chủ công việc của dự án."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveTask}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="task-modal__form">
              <fieldset
                disabled={isSavingTask}
                className="m-0 grid gap-4 border-0 p-0"
              >
                {/* Summary */}
                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <label htmlFor="task-summary" className="task-modal__label">
                      {isEn ? "Task Summary" : "Tên hạng mục công việc"}
                    </label>
                    <span className="task-modal__hint">
                      {isEn ? "Required" : "Bắt buộc"}
                    </span>
                  </div>
                  <div className="task-modal__input-box">
                    <ClipboardList size={15} aria-hidden="true" />
                    <Input
                      id="task-summary"
                      value={summary}
                      onChange={(event) => setSummary(event.target.value)}
                      maxLength={200}
                      placeholder={
                        isEn
                          ? "e.g., Inspect foundation rebar for Block A"
                          : "VD: Nghiệm thu cốt thép dầm sàn tầng 5"
                      }
                      required
                    />
                  </div>
                </div>

                {/* Type Chips */}
                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <span className="task-modal__label">
                      {isEn ? "Task Type" : "Loại công việc"}
                    </span>
                  </div>
                  <div
                    className="task-modal__chips"
                    role="radiogroup"
                    aria-label={isEn ? "Task type" : "Loại công việc"}
                  >
                    {BACKEND_TASK_TYPES.map((typeOpt) => {
                      const selected = taskType === typeOpt;
                      return (
                        <button
                          key={typeOpt}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`task-modal__chip ${
                            selected ? "is-selected" : ""
                          }`}
                          onClick={() => setTaskType(typeOpt)}
                        >
                          <Layers size={13} aria-hidden="true" />
                          {backendTypeToLabel(typeOpt, isEn)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Status & Priority */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="task-modal__field">
                    <label htmlFor="task-status" className="task-modal__label">
                      {isEn ? "Status" : "Trạng thái"}
                    </label>
                    <Select
                      value={status}
                      onValueChange={(val) =>
                        val && setStatus(val as BackendTaskStatus)
                      }
                    >
                      <SelectTrigger
                        id="task-status"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>{backendStatusToUi(status)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {BACKEND_TASK_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {backendStatusToUi(st)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="task-modal__field">
                    <label
                      htmlFor="task-priority"
                      className="task-modal__label"
                    >
                      {isEn ? "Priority" : "Mức độ ưu tiên"}
                    </label>
                    <Select
                      value={priority}
                      onValueChange={(val) =>
                        val && setPriority(val as BackendTaskPriority)
                      }
                    >
                      <SelectTrigger
                        id="task-priority"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>
                          {backendPriorityLabel(priority, isEn)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {BACKEND_TASK_PRIORITIES.map((p) => (
                          <SelectItem key={p} value={p}>
                            {backendPriorityLabel(p, isEn)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Assignee & Parent Task */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="task-modal__field">
                    <label
                      htmlFor="task-assignee-select"
                      className="task-modal__label flex items-center gap-1.5"
                    >
                      <UserCheck size={13} aria-hidden="true" />
                      <span>{isEn ? "Assignee" : "Người phụ trách"}</span>
                    </label>
                    <Select
                      value={assigneeId}
                      onValueChange={(val) => val && setAssigneeId(val)}
                    >
                      <SelectTrigger
                        id="task-assignee-select"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>
                          {assigneeId === "unassigned"
                            ? isEn
                              ? "Unassigned"
                              : "Chưa phân công"
                            : userMap.get(Number(assigneeId))?.name ??
                              `User #${assigneeId}`}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">
                          {isEn ? "Unassigned" : "Chưa phân công"}
                        </SelectItem>
                        {users.map((u) => (
                          <SelectItem key={u.id} value={String(u.id)}>
                            {u.name}
                            {u.email ? ` (${u.email})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="task-modal__field">
                    <label
                      htmlFor="task-parent-select"
                      className="task-modal__label"
                    >
                      {isEn ? "Parent Task (optional)" : "Công việc cha (tùy chọn)"}
                    </label>
                    <Select
                      value={parentTaskId}
                      onValueChange={(val) => val && setParentTaskId(val)}
                    >
                      <SelectTrigger
                        id="task-parent-select"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>
                          {parentTaskId === "none"
                            ? isEn
                              ? "None (top-level)"
                              : "Không có (công việc chính)"
                            : (() => {
                                const parent = tasks.find(
                                  (t) => String(t.id) === parentTaskId,
                                );
                                return parent
                                  ? `${parent.key} · ${parent.summary}`
                                  : `#${parentTaskId}`;
                              })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          {isEn
                            ? "None (top-level)"
                            : "Không có (công việc chính)"}
                        </SelectItem>
                        {parentCandidates.map((p) => (
                          <SelectItem key={p.id} value={String(p.id)}>
                            {p.key} · {p.summary}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Milestone linkage */}
                {milestones.length > 0 && (
                  <div className="task-modal__field">
                    <label
                      htmlFor="task-milestone-select"
                      className="task-modal__label flex items-center gap-1.5"
                    >
                      <Flag size={13} aria-hidden="true" />
                      <span>
                        {isEn
                          ? "Construction Milestone (optional)"
                          : "Mốc thi công (tùy chọn)"}
                      </span>
                    </label>
                    <Select
                      value={milestoneId}
                      onValueChange={(val) => val && setMilestoneId(val)}
                    >
                      <SelectTrigger
                        id="task-milestone-select"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>
                          {milestoneId === "none"
                            ? isEn
                              ? "Not linked to a milestone"
                              : "Không gắn mốc thi công"
                            : (() => {
                                const m = milestoneMap.get(Number(milestoneId));
                                return m
                                  ? `${m.code} · ${m.title}`
                                  : `#${milestoneId}`;
                              })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          {isEn
                            ? "Not linked to a milestone"
                            : "Không gắn mốc thi công"}
                        </SelectItem>
                        {milestones.map((m) => (
                          <SelectItem key={m.id} value={String(m.id)}>
                            {m.code} · {m.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Due Date & Story Points */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="task-modal__field">
                    <label htmlFor="task-due-date" className="task-modal__label">
                      {isEn ? "Due Date" : "Hạn hoàn thành"}
                    </label>
                    <div className="task-modal__input-box">
                      <CalendarDays size={15} aria-hidden="true" />
                      <Input
                        id="task-due-date"
                        type="date"
                        value={dueDate}
                        onChange={(event) => setDueDate(event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="task-modal__field">
                    <label
                      htmlFor="task-story-points"
                      className="task-modal__label"
                    >
                      Story points
                    </label>
                    <Input
                      id="task-story-points"
                      type="number"
                      min={0}
                      max={100}
                      value={storyPoints}
                      onChange={(event) => setStoryPoints(event.target.value)}
                      placeholder="VD: 3, 5, 8..."
                      className="h-9 border-[#cdced1] bg-white text-[13.5px] tabular-nums"
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <label htmlFor="task-desc" className="task-modal__label">
                      {isEn ? "Description" : "Mô tả chi tiết"}
                    </label>
                    <span className="task-modal__hint">
                      {description.length}/1000
                    </span>
                  </div>
                  <Textarea
                    id="task-desc"
                    rows={3}
                    maxLength={1000}
                    className="task-modal__textarea"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={
                      isEn
                        ? "Add acceptance criteria, drawing references, or notes..."
                        : "Ghi chú chi tiết tiêu chuẩn nghiệm thu, bản vẽ tham chiếu..."
                    }
                  />
                </div>
              </fieldset>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSavingTask}
                className="task-modal__cancel-btn"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingTask(null);
                }}
              >
                {isEn ? "Cancel" : "Hủy bỏ"}
              </Button>
              <Button
                type="submit"
                disabled={isSavingTask}
                className="task-modal__submit-btn"
              >
                {isSavingTask
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : editingTask
                    ? isEn
                      ? "Save Changes"
                      : "Lưu cập nhật"
                    : isEn
                      ? "Create Task"
                      : "Khởi tạo công việc"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingTask)}
        onOpenChange={(open) => !open && !isDeleting && setDeletingTask(null)}
      >
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Confirm Delete Task" : "Xác nhận xóa công việc"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "This action cannot be undone."
                : "Hành động này không thể hoàn tác."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              {isEn
                ? "Are you sure you want to delete "
                : "Bạn có chắc chắn muốn xóa hạng mục "}
              <strong className="font-semibold text-[#131416]">
                {deletingTask?.summary}
              </strong>{" "}
              ({deletingTask?.key})?
            </p>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeletingTask(null)}
              className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="button"
              disabled={isDeleting}
              onClick={confirmDeleteTask}
              className="h-9 rounded-[6px] bg-[#c4242a] px-4 text-[13.5px] font-medium text-white hover:bg-[#a61d22]"
            >
              {isDeleting
                ? isEn
                  ? "Deleting..."
                  : "Đang xóa..."
                : isEn
                  ? "Delete Task"
                  : "Xóa công việc"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TaskStatusDialog
        task={
          statusTargetTask
            ? {
                id: statusTargetTask.id,
                code: statusTargetTask.key,
                title: statusTargetTask.summary,
                status: backendStatusToUi(statusTargetTask.status),
                progress: statusToDefaultProgress(statusTargetTask.status),
              }
            : null
        }
        onOpenChange={(open) => !open && setStatusTargetTask(null)}
        onConfirm={(nextStatus) => {
          void handleQuickStatusUpdate(nextStatus);
        }}
      />
    </div>
  );
}
