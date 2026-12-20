import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlignLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Download,
  Eye,
  FilePenLine,
  FileText,
  Flag,
  FolderKanban,
  ImagePlus,
  ListPlus,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
  UserCheck,
  X,
  ZoomIn,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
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
import type {
  ProjectTask,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "@/features/Project/Detail/ProjectTasksTab";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import {
  ASSIGNEE_OPTIONS,
  CATEGORY_OPTIONS,
  compressImageFile,
  DEFAULT_TASKS,
  deriveProgressForStatus,
  deriveStatusFromProgress,
  findParentTask,
  findTaskInProjectStorage,
  formatDateVi,
  formatFileSize,
  formatShortDateVi,
  formatShortName,
  getAvatarTone,
  getFileExtension,
  getPriorityDotColor,
  getStatusDotColor,
  getStatusPillClass,
  loadAllAvailableTasks,
  loadExtraState,
  loadProjectSubtasks,
  PRIORITY_OPTIONS,
  saveExtraState,
  STATUS_OPTIONS,
  TASK_CREW_ROSTER,
  updateProjectTaskStorage,
  type ChecklistStep,
  type TaskAttachment,
  type TaskExtraState,
  type TaskFieldLog,
  type TaskMaterialRow,
  type TaskPhotoEvidence,
} from "./detailTaskData";
import { TaskStatusDialog } from "./TaskStatusDialog";
import "./detailTask.css";

export type {
  ChecklistStep,
  TaskAttachment,
  TaskFieldLog,
  TaskMaterialRow,
  TaskPhotoEvidence,
};

export interface DetailTaskProps {
  task?: ProjectTask;
  projectId?: number;
  projectName?: string;
  projectCode?: string;
  onBack?: () => void;
  onTaskUpdated?: (updated: ProjectTask) => void;
}

type DetailTabId = "work" | "resources" | "photos" | "logs";

const EXTENSION_COLORS: Record<string, { badge: string; stroke: string; corner: string }> = {
  PDF: { badge: "#c4242a", stroke: "#e5c7c8", corner: "#fdf2f2" },
  DOC: { badge: "#2f70bb", stroke: "#c7d8ee", corner: "#f3f7fc" },
  DOCX: { badge: "#2f70bb", stroke: "#c7d8ee", corner: "#f3f7fc" },
  XLS: { badge: "#247b50", stroke: "#c4e2d3", corner: "#f2faf6" },
  XLSX: { badge: "#247b50", stroke: "#c4e2d3", corner: "#f2faf6" },
  CSV: { badge: "#247b50", stroke: "#c4e2d3", corner: "#f2faf6" },
  DWG: { badge: "#855f1b", stroke: "#e6ce9e", corner: "#fcf9f2" },
  DXF: { badge: "#855f1b", stroke: "#e6ce9e", corner: "#fcf9f2" },
  PNG: { badge: "#5f6368", stroke: "#d4d1c9", corner: "#f4f3ef" },
  JPG: { badge: "#5f6368", stroke: "#d4d1c9", corner: "#f4f3ef" },
  JPEG: { badge: "#5f6368", stroke: "#d4d1c9", corner: "#f4f3ef" },
  WEBP: { badge: "#5f6368", stroke: "#d4d1c9", corner: "#f4f3ef" },
};

/** Classic folded-corner document icon displaying the file's real extension label. */
function ExtensionFileIcon({ ext }: { ext: string }) {
  const label = (ext || "FILE").slice(0, 4).toUpperCase();
  const tone = EXTENSION_COLORS[label] ?? {
    badge: "#4b4e52",
    stroke: "#d4d1c9",
    corner: "#f4f3ef",
  };

  return (
    <svg
      viewBox="0 0 36 40"
      className="td-doc-svg"
      aria-hidden="true"
    >
      <path
        d="M7 2.5h15.5l8 8V35a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 35V5A2.5 2.5 0 0 1 7 2.5Z"
        fill="#ffffff"
        stroke={tone.stroke}
        strokeWidth="1.25"
      />
      <path
        d="M22.5 2.5V8a2.5 2.5 0 0 0 2.5 2.5h5.5Z"
        fill={tone.corner}
        stroke={tone.stroke}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {label === "XLS" || label === "XLSX" || label === "CSV" ? (
        <g stroke="#d4d8dd" strokeWidth="1.1">
          <rect x="9.5" y="10.5" width="11" height="7" rx="1" fill="none" />
          <line x1="15" y1="10.5" x2="15" y2="17.5" />
          <line x1="9.5" y1="14" x2="20.5" y2="14" />
        </g>
      ) : label === "DWG" || label === "DXF" ? (
        <g stroke="#d9c69e" strokeWidth="1.2" fill="none">
          <path d="M10 17.5v-6.5h6.5" />
          <circle cx="17.5" cy="15.5" r="2.2" />
        </g>
      ) : label === "PNG" || label === "JPG" || label === "JPEG" || label === "WEBP" ? (
        <g stroke="#c7ccd1" strokeWidth="1.2" fill="none">
          <circle cx="12" cy="12" r="1.4" fill="#c7ccd1" stroke="none" />
          <path d="M9.5 17.5l3.5-3.5 2.5 2 2-2.2 3 3.7" strokeLinejoin="round" />
        </g>
      ) : (
        <g stroke="#dcd9d0" strokeWidth="1.3" strokeLinecap="round">
          <line x1="9.5" y1="11.5" x2="17" y2="11.5" />
          <line x1="9.5" y1="15.5" x2="21.5" y2="15.5" />
        </g>
      )}
      <rect x="2" y="21.5" width="25" height="12.5" rx="3" fill={tone.badge} />
      <text
        x="14.5"
        y="30.3"
        textAnchor="middle"
        fill="#ffffff"
        fontSize={label.length >= 4 ? "7" : "8"}
        fontWeight="700"
        fontFamily="Inter, system-ui, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
}

interface FieldSelectProps<T extends string> {
  value: T;
  options: readonly T[];
  onChange: (val: T) => void;
  dotColor?: (val: T) => string;
  showAvatar?: boolean;
  size?: "xs" | "sm" | "default";
  className?: string;
  ariaLabel?: string;
}

/** Shared Base UI select field with optional semantic status dot or member avatar. */
function FieldSelect<T extends string>({
  value,
  options,
  onChange,
  dotColor,
  showAvatar = false,
  size = "default",
  className = "w-full bg-white text-[13px]",
  ariaLabel,
}: FieldSelectProps<T>) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
    >
      <SelectTrigger size={size} aria-label={ariaLabel} className={className}>
        <SelectValue>
          {dotColor ? (
            <span className="inline-flex items-center gap-1.5 truncate">
              <span
                className="td-dot"
                style={{ backgroundColor: dotColor(value) }}
              />
              {value}
            </span>
          ) : showAvatar ? (
            (() => {
              const tone = getAvatarTone(value);
              return (
                <span className="inline-flex items-center gap-2 truncate">
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                    style={{ backgroundColor: tone.bg, color: tone.fg }}
                  >
                    {getInitials(value)}
                  </span>
                  <span className="truncate">{value}</span>
                </span>
              );
            })()
          ) : (
            <span className="truncate">{value}</span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((item) => {
          const tone = showAvatar ? getAvatarTone(item) : null;
          return (
            <SelectItem key={item} value={item}>
              {dotColor && (
                <span
                  className="td-dot"
                  style={{ backgroundColor: dotColor(item) }}
                />
              )}
              {tone && (
                <span
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                  style={{ backgroundColor: tone.bg, color: tone.fg }}
                >
                  {getInitials(item)}
                </span>
              )}
              <span className="truncate">{item}</span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export function DetailTask({
  task: propTask,
  projectId: propProjectId,
  projectName: propProjectName,
  projectCode: propProjectCode,
  onBack,
  onTaskUpdated,
}: DetailTaskProps) {
  const params = useParams<{ taskId?: string; projectId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const routeState = (location.state ?? {}) as {
    task?: ProjectTask;
    project?: { id: number; name: string; projectCode: string };
    parentTask?: ProjectTask;
  };

  const resolveInitial = () => {
    const allTasks = loadAllAvailableTasks();

    if (propTask) {
      return {
        task: propTask,
        projectId: propProjectId ?? 1,
        projectName: propProjectName ?? "Chung cư Horizon Tower · Quận 2",
        projectCode: propProjectCode ?? propTask.code.split("-")[0] ?? "HZ-2026",
      };
    }

    if (routeState.task) {
      const pid = routeState.project?.id ?? Number(params.projectId || 1);
      const fresh =
        findTaskInProjectStorage(pid, routeState.task.id, routeState.task.code) ??
        routeState.task;
      return {
        task: fresh,
        projectId: pid,
        projectName:
          routeState.project?.name ?? "Chung cư Horizon Tower · Quận 2",
        projectCode:
          routeState.project?.projectCode ??
          fresh.code.split("-")[0] ??
          "HZ-2026",
      };
    }

    if (params.taskId) {
      const matched = allTasks.find(
        (t) =>
          String(t.id) === params.taskId ||
          t.code.toLowerCase() === params.taskId?.toLowerCase(),
      );
      if (matched) {
        return {
          task: matched,
          projectId: matched.projectId,
          projectName: matched.projectName,
          projectCode: matched.projectCode,
        };
      }
    }

    const first =
      allTasks.find((t) => !t.parentTaskId) ?? allTasks[0] ?? DEFAULT_TASKS[0];
    return {
      task: first,
      projectId: first.projectId,
      projectName: first.projectName,
      projectCode: first.projectCode,
    };
  };

  const initialResolved = resolveInitial();

  const resolvedKey = `${initialResolved.projectId}:${initialResolved.task.code}`;
  const [syncedKey, setSyncedKey] = useState(resolvedKey);
  const [currentTask, setCurrentTask] = useState<ProjectTask>(
    initialResolved.task,
  );
  const [activeProjectId, setActiveProjectId] = useState<number>(
    initialResolved.projectId,
  );
  const [activeProjectName, setActiveProjectName] = useState<string>(
    initialResolved.projectName,
  );
  const [activeProjectCode, setActiveProjectCode] = useState<string>(
    initialResolved.projectCode,
  );
  const [extra, setExtra] = useState<TaskExtraState>(() =>
    loadExtraState(initialResolved.task),
  );
  const [subtasks, setSubtasks] = useState<ProjectTask[]>(() =>
    loadProjectSubtasks(initialResolved.projectId, initialResolved.task.id),
  );

  const [activeTab, setActiveTab] = useState<DetailTabId>("work");
  const [subtaskFilter, setSubtaskFilter] = useState<"all" | "open" | "done">(
    "all",
  );
  const [hideDoneSteps, setHideDoneSteps] = useState(false);
  const [showCrewList, setShowCrewList] = useState(false);
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [newStepTitle, setNewStepTitle] = useState("");
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newComment, setNewComment] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<TaskAttachment | null>(null);

  // Sync local task state during render when route or props change without effect cascades.
  if (syncedKey !== resolvedKey) {
    setSyncedKey(resolvedKey);
    setCurrentTask(initialResolved.task);
    setActiveProjectId(initialResolved.projectId);
    setActiveProjectName(initialResolved.projectName);
    setActiveProjectCode(initialResolved.projectCode);
    setExtra(loadExtraState(initialResolved.task));
    setSubtasks(
      loadProjectSubtasks(initialResolved.projectId, initialResolved.task.id),
    );
    setActiveTab("work");
    setSubtaskFilter("all");
    setHideDoneSteps(false);
    setIsEditingDate(false);
    setNewStepTitle("");
    setNewSubtaskTitle("");
    setNewComment("");
    setPreviewIndex(null);
    setPreviewAttachment(null);
  }
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const [statusDialogTarget, setStatusDialogTarget] = useState<{
    kind: "main" | "subtask";
    task: ProjectTask;
  } | null>(null);
  const [isSubtaskOpen, setIsSubtaskOpen] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskPriority, setSubtaskPriority] =
    useState<TaskPriority>("Trung bình");
  const [subtaskAssignee, setSubtaskAssignee] = useState("");
  const [subtaskDueDate, setSubtaskDueDate] = useState("");
  const [subtaskDesc, setSubtaskDesc] = useState("");

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState<TaskCategory>("Kết cấu");
  const [editPriority, setEditPriority] = useState<TaskPriority>("Cao");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editLocationZone, setEditLocationZone] = useState("");

  useEffect(() => {
    if (previewIndex === null) return;
    const total = extra.photos.length;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPreviewIndex(null);
      } else if (event.key === "ArrowLeft" && total > 1) {
        event.preventDefault();
        setPreviewIndex((prev) =>
          prev === null ? 0 : (prev - 1 + total) % total,
        );
      } else if (event.key === "ArrowRight" && total > 1) {
        event.preventDefault();
        setPreviewIndex((prev) => (prev === null ? 0 : (prev + 1) % total));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewIndex, extra.photos.length]);

  const persistTaskChange = (updated: ProjectTask) => {
    setCurrentTask(updated);
    onTaskUpdated?.(updated);
    updateProjectTaskStorage(activeProjectId, currentTask, (list) =>
      list.map((item) =>
        item.id === updated.id || item.code === updated.code ? updated : item,
      ),
    );
  };

  const persistExtraChange = (nextExtra: TaskExtraState) => {
    setExtra(nextExtra);
    saveExtraState(currentTask.code, nextExtra);
  };

  const metrics = useMemo(() => {
    const totalSteps = extra.checklist.length;
    const doneSteps = extra.checklist.filter((s) => s.completed).length;
    const doneSubtasks = subtasks.filter(
      (s) => s.status === "Hoàn thành",
    ).length;

    const today = new Date("2026-10-27T00:00:00");
    const due = currentTask.dueDate
      ? new Date(`${currentTask.dueDate}T00:00:00`)
      : today;
    const diffDays = Math.ceil(
      (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
    );

    return { totalSteps, doneSteps, doneSubtasks, diffDays };
  }, [extra.checklist, subtasks, currentTask.dueDate]);

  const handleProgressUpdate = (nextProgress: number) => {
    persistTaskChange({
      ...currentTask,
      progress: nextProgress,
      status: deriveStatusFromProgress(nextProgress),
    });
  };

  const handleToggleCompleteMain = () => {
    const isDone = currentTask.status === "Hoàn thành";
    persistTaskChange({
      ...currentTask,
      status: isDone ? "Đang thực hiện" : "Hoàn thành",
      progress: isDone ? 75 : 100,
    });
    toast.success(
      isDone
        ? `Đã mở lại hạng mục ${currentTask.code}`
        : `Đã nghiệm thu hoàn thành ${currentTask.code}`,
    );
  };

  const openAddSubtaskModal = () => {
    setSubtaskTitle(newSubtaskTitle.trim());
    setSubtaskPriority("Trung bình");
    setSubtaskAssignee(currentTask.assignee);
    setSubtaskDueDate(currentTask.dueDate);
    setSubtaskDesc("");
    setIsSubtaskOpen(true);
  };

  const persistNewSubtask = (fields: {
    title: string;
    priority: TaskPriority;
    assignee: string;
    dueDate: string;
    description: string;
  }) => {
    let createdSubtask: ProjectTask | null = null;
    const saved = updateProjectTaskStorage(
      activeProjectId,
      currentTask,
      (tasks) => {
        const siblings = tasks.filter(
          (task) => task.parentTaskId === currentTask.id,
        );
        const nextId =
          tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
        createdSubtask = {
          ...currentTask,
          id: nextId,
          parentTaskId: currentTask.id,
          code: `${currentTask.code}.${siblings.length + 1}`,
          title: fields.title,
          description: fields.description,
          status: "Cần làm",
          priority: fields.priority,
          assignee: fields.assignee || currentTask.assignee,
          dueDate: fields.dueDate || currentTask.dueDate,
          progress: 0,
        };
        return [...tasks, createdSubtask];
      },
    );

    if (!saved || !createdSubtask) {
      toast.error("Không thể lưu công việc con, vui lòng thử lại");
      return null;
    }

    const nextSubtask = createdSubtask as ProjectTask;
    setSubtasks((prev) => [...prev, nextSubtask]);
    toast.success(`Đã thêm công việc con ${nextSubtask.code}`);
    return nextSubtask;
  };

  const handleQuickAddSubtask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newSubtaskTitle.trim();
    if (!title) return;
    const created = persistNewSubtask({
      title,
      priority: "Trung bình",
      assignee: currentTask.assignee,
      dueDate: currentTask.dueDate,
      description: "",
    });
    if (created) {
      setNewSubtaskTitle("");
    }
  };

  const handleCreateSubtask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = subtaskTitle.trim();
    if (!title) {
      toast.error("Vui lòng nhập tên công việc con");
      return;
    }
    const created = persistNewSubtask({
      title,
      priority: subtaskPriority,
      assignee: subtaskAssignee.trim() || currentTask.assignee,
      dueDate: subtaskDueDate || currentTask.dueDate,
      description: subtaskDesc.trim(),
    });
    if (created) {
      setSubtaskTitle("");
      setNewSubtaskTitle("");
      setSubtaskDesc("");
      setIsSubtaskOpen(false);
    }
  };

  const handleUpdateSubtaskStatus = (
    subtask: ProjectTask,
    nextStatus: TaskStatus,
  ) => {
    const nextProgress = deriveProgressForStatus(nextStatus, subtask.progress);
    const updated: ProjectTask = {
      ...subtask,
      status: nextStatus,
      progress: nextProgress,
    };
    updateProjectTaskStorage(activeProjectId, currentTask, (list) =>
      list.map((item) => (item.id === updated.id ? updated : item)),
    );
    setSubtasks((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleConfirmStatusDialog = (nextStatus: TaskStatus) => {
    if (!statusDialogTarget) return;
    if (statusDialogTarget.kind === "main") {
      persistTaskChange({
        ...currentTask,
        status: nextStatus,
        progress: deriveProgressForStatus(nextStatus, currentTask.progress),
      });
    } else {
      handleUpdateSubtaskStatus(statusDialogTarget.task, nextStatus);
    }
    toast.success(
      `Đã chuyển ${statusDialogTarget.task.code} sang "${nextStatus}"`,
    );
    setStatusDialogTarget(null);
  };

  const handleDeleteSubtask = (subtaskId: number, code: string) => {
    updateProjectTaskStorage(activeProjectId, currentTask, (list) =>
      list.filter((item) => item.id !== subtaskId),
    );
    setSubtasks((prev) => prev.filter((item) => item.id !== subtaskId));
    toast.success(`Đã xóa công việc con ${code}`);
  };

  const handleToggleChecklistStep = (stepId: number) => {
    const nextChecklist = extra.checklist.map((step) =>
      step.id === stepId
        ? {
            ...step,
            completed: !step.completed,
            completedAt: !step.completed ? "27/10 · 09:45" : undefined,
          }
        : step,
    );
    persistExtraChange({ ...extra, checklist: nextChecklist });

    if (nextChecklist.length > 0) {
      const doneCount = nextChecklist.filter((s) => s.completed).length;
      const computedProgress = Math.round(
        (doneCount / nextChecklist.length) * 100,
      );
      persistTaskChange({
        ...currentTask,
        progress: computedProgress,
        status: deriveStatusFromProgress(computedProgress),
      });
    }
  };

  const handleAddChecklistStep = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newStepTitle.trim();
    if (!trimmed) return;
    const nextId =
      extra.checklist.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    persistExtraChange({
      ...extra,
      checklist: [
        ...extra.checklist,
        {
          id: nextId,
          title: trimmed,
          standardRef: "Bổ sung tại hiện trường",
          inspector: currentTask.assignee,
          completed: false,
        },
      ],
    });
    setNewStepTitle("");
    toast.success("Đã thêm bước kiểm tra");
  };

  const handleDeleteChecklistStep = (stepId: number) => {
    persistExtraChange({
      ...extra,
      checklist: extra.checklist.filter((s) => s.id !== stepId),
    });
    toast.success("Đã xóa mục kiểm tra");
  };

  const handleToggleMaterialReady = (matId: number) => {
    persistExtraChange({
      ...extra,
      materials: extra.materials.map((m) =>
        m.id === matId
          ? {
              ...m,
              ready: !m.ready,
              issuedQty: !m.ready
                ? m.plannedQty
                : Math.round(m.plannedQty * 0.65),
            }
          : m,
      ),
    });
    toast.success("Đã cập nhật trạng thái vật tư");
  };

  const handleAddFieldLog = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newComment.trim();
    if (!trimmed) return;
    const nextId = extra.logs.reduce((max, l) => Math.max(max, l.id), 0) + 1;
    persistExtraChange({
      ...extra,
      logs: [
        {
          id: nextId,
          author: currentTask.assignee,
          role: "Kỹ sư chủ trì",
          timestamp: "Vừa xong",
          content: trimmed,
        },
        ...extra.logs,
      ],
    });
    setNewComment("");
    toast.success("Đã ghi nhật ký");
  };

  const openEditTaskModal = () => {
    setEditTitle(currentTask.title);
    setEditDesc(currentTask.description);
    setEditCategory(currentTask.category);
    setEditPriority(currentTask.priority);
    setEditAssignee(currentTask.assignee);
    setEditDueDate(currentTask.dueDate);
    setEditLocationZone(extra.locationZone);
    setIsEditOpen(true);
  };

  const handleSaveTaskModal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editTitle.trim()) {
      toast.error("Vui lòng nhập tên hạng mục công việc");
      return;
    }

    persistTaskChange({
      ...currentTask,
      title: editTitle.trim(),
      description: editDesc.trim(),
      category: editCategory,
      priority: editPriority,
      assignee: editAssignee.trim() || currentTask.assignee,
      dueDate: editDueDate || currentTask.dueDate,
    });
    persistExtraChange({
      ...extra,
      locationZone: editLocationZone.trim() || extra.locationZone,
    });
    setIsEditOpen(false);
    toast.success("Đã lưu thay đổi");
  };

  const handleUploadPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/"),
    );
    event.target.value = "";

    if (files.length === 0) {
      toast.error("Vui lòng chọn tệp hình ảnh hợp lệ");
      return;
    }

    try {
      const dataUrls = await Promise.all(files.map(compressImageFile));
      const now = new Date();
      const stamp = `${now.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
      })} · ${now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`;

      let nextId = extra.photos.reduce((max, p) => Math.max(max, p.id), 0) + 1;
      const uploadedItems: TaskPhotoEvidence[] = files.map((file, idx) => {
        const item: TaskPhotoEvidence = {
          id: nextId,
          title:
            file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ") ||
            `Ảnh hiện trường #${nextId}`,
          caption: stamp,
          imageUrl: dataUrls[idx],
        };
        nextId += 1;
        return item;
      });

      persistExtraChange({
        ...extra,
        photos: [...uploadedItems, ...extra.photos],
      });
      toast.success(`Đã tải lên ${uploadedItems.length} ảnh`);
    } catch {
      toast.error("Không thể tải ảnh lên");
    }
  };

  const handleDeletePhoto = (photoId: number) => {
    const nextPhotos = extra.photos.filter((p) => p.id !== photoId);
    persistExtraChange({ ...extra, photos: nextPhotos });
    if (previewIndex !== null) {
      if (nextPhotos.length === 0) setPreviewIndex(null);
      else if (previewIndex >= nextPhotos.length) {
        setPreviewIndex(nextPhotos.length - 1);
      }
    }
    toast.success("Đã xóa ảnh");
  };

  const handleUploadAttachments = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    event.target.value = "";

    const now = new Date();
    const todayVi = now.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

    let nextId =
      extra.attachments.reduce((max, item) => Math.max(max, item.id), 0) + 1;

    const added: TaskAttachment[] = await Promise.all(
      files.map(async (file) => {
        const ext = getFileExtension(file.name);
        const cleanTitle =
          file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ").trim() ||
          file.name;
        const id = nextId;
        nextId += 1;

        let dataUrl: string | undefined;
        if (file.size <= 2 * 1024 * 1024) {
          dataUrl = await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(file);
          });
        }

        return {
          id,
          title: cleanTitle,
          fileName: file.name,
          version: ext === "PDF" || ext === "DWG" ? "Bản vẽ" : "Tài liệu",
          category: ext === "PDF" || ext === "DWG" ? "Hồ sơ kỹ thuật" : "Biên bản",
          size: formatFileSize(file.size),
          updatedAt: todayVi,
          dataUrl,
        };
      }),
    );

    persistExtraChange({
      ...extra,
      attachments: [...added, ...extra.attachments],
    });
    toast.success(`Đã đính kèm ${added.length} tài liệu`);
  };

  const handleDownloadAttachment = (file: TaskAttachment) => {
    if (file.dataUrl) {
      const a = document.createElement("a");
      a.href = file.dataUrl;
      a.download = file.fileName;
      a.click();
      return;
    }
    toast.success(`Đang tải xuống ${file.fileName}`);
  };

  const handleDeleteAttachment = (fileId: number, label: string) => {
    persistExtraChange({
      ...extra,
      attachments: extra.attachments.filter((item) => item.id !== fileId),
    });
    if (previewAttachment?.id === fileId) {
      setPreviewAttachment(null);
    }
    toast.success(`Đã gỡ ${label}`);
  };

  const crewMembers = useMemo(
    () =>
      TASK_CREW_ROSTER.filter(
        (m) => m.fullName.toLowerCase() !== currentTask.assignee.toLowerCase(),
      ),
    [currentTask.assignee],
  );

  const filteredSubtasks = useMemo(() => {
    if (subtaskFilter === "done") {
      return subtasks.filter((s) => s.status === "Hoàn thành");
    }
    if (subtaskFilter === "open") {
      return subtasks.filter((s) => s.status !== "Hoàn thành");
    }
    return subtasks;
  }, [subtasks, subtaskFilter]);

  const visibleSteps = useMemo(
    () =>
      hideDoneSteps
        ? extra.checklist.filter((s) => !s.completed)
        : extra.checklist,
    [extra.checklist, hideDoneSteps],
  );

  const isDoneMain = currentTask.status === "Hoàn thành";
  const isOverdue = !isDoneMain && metrics.diffDays < 0;
  const isDueSoon = !isDoneMain && metrics.diffDays >= 0 && metrics.diffDays <= 2;

  const dueSummaryLabel = isDoneMain
    ? "Đã nghiệm thu"
    : metrics.diffDays < 0
      ? `Quá hạn ${Math.abs(metrics.diffDays)} ngày`
      : metrics.diffDays === 0
        ? "Hôm nay"
        : `Còn ${metrics.diffDays} ngày`;

  const dueToneClass = isOverdue
    ? "is-danger"
    : isDueSoon
      ? "is-warn"
      : isDoneMain
        ? "is-done"
        : "";

  const activePreviewPhoto =
    previewIndex !== null ? (extra.photos[previewIndex] ?? null) : null;

  const checklistPercent =
    metrics.totalSteps > 0
      ? Math.round((metrics.doneSteps / metrics.totalSteps) * 100)
      : 0;

  const subtaskPercent =
    subtasks.length > 0
      ? Math.round((metrics.doneSubtasks / subtasks.length) * 100)
      : 0;

  const parentTask = useMemo(() => {
    if (!currentTask.parentTaskId) return null;
    return (
      findParentTask(activeProjectId, currentTask.parentTaskId) ??
      routeState.parentTask ??
      null
    );
  }, [activeProjectId, currentTask.parentTaskId, routeState.parentTask]);

  const tabs: Array<{ id: DetailTabId; label: string; count: number }> = [
    {
      id: "work",
      label: "Công việc",
      count: metrics.totalSteps + subtasks.length,
    },
    {
      id: "resources",
      label: "Vật tư & Hồ sơ",
      count: extra.materials.length + extra.attachments.length,
    },
    {
      id: "photos",
      label: "Ảnh hiện trường",
      count: extra.photos.length,
    },
    {
      id: "logs",
      label: "Nhật ký",
      count: extra.logs.length,
    },
  ];

  const specRows: Array<{ label: string; value: string; num?: boolean }> = [
    { label: "Phân loại", value: currentTask.category },
    { label: "Vị trí", value: extra.locationZone },
    { label: "Tiêu chuẩn", value: extra.standardCode, num: true },
    { label: "Giám sát", value: extra.supervisorUnit },
    { label: "Thiết bị", value: extra.equipmentUsed },
    {
      label: "Nhân lực",
      value: `${extra.crewSize} người · ${extra.shiftHours}`,
      num: true,
    },
  ];

  return (
    <section
      className="td-sheet"
      aria-label={`Chi tiết công việc ${currentTask.code}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUploadPhotos}
        className="hidden"
        aria-label="Tải ảnh hiện trường"
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.dwg,.dxf,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
        multiple
        onChange={handleUploadAttachments}
        className="hidden"
        aria-label="Đính kèm bản vẽ hoặc biên bản"
      />

      {/* 1. Clean Top Header */}
      <header className="td-header-wrap">
        <div className="td-top-bar">
          <div className="td-breadcrumbs">
            <button
              type="button"
              onClick={() => (onBack ? onBack() : navigate(-1))}
              className="inline-flex h-7 items-center gap-1 rounded px-1.5 text-[13px] font-medium text-[#5f6368] hover:bg-[#f4f3ef] hover:text-[#111111]"
            >
              <ArrowLeft size={14} />
              <span>Quay lại</span>
            </button>
            <span aria-hidden="true">/</span>
            <Link to="/tasks" className="td-crumb-link">
              Công việc
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              to={`/projects/${activeProjectId}`}
              state={{
                id: activeProjectId,
                name: activeProjectName,
                projectCode: activeProjectCode,
              }}
              className="td-crumb-link"
            >
              {activeProjectName}
            </Link>
            <span aria-hidden="true">/</span>
            {parentTask && (
              <>
                <Link
                  to={`/tasks/${parentTask.code}`}
                  state={{
                    task: parentTask,
                    project: {
                      id: activeProjectId,
                      name: activeProjectName,
                      projectCode: activeProjectCode,
                    },
                  }}
                  className="td-crumb-link"
                >
                  {parentTask.code}
                </Link>
                <span aria-hidden="true">/</span>
              </>
            )}
            <span className="td-num font-medium text-[#111111]">
              {currentTask.code}
            </span>
          </div>
        </div>

        <div className="td-hero-row">
          <div className="td-hero-copy">
            <h1 className="td-title">{currentTask.title}</h1>
            {(currentTask.description || parentTask) && (
              <p className="td-desc">
                {currentTask.description ||
                  `Công việc con trực thuộc hạng mục ${parentTask?.code} · ${parentTask?.title}.`}
              </p>
            )}
          </div>

          <div className="td-hero-cta">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openEditTaskModal}
              className="h-[34px] gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#111111] hover:bg-[#f8f7f4]"
            >
              <Pencil size={13} />
              <span>Chỉnh sửa</span>
            </Button>

            <button
              type="button"
              onClick={handleToggleCompleteMain}
              className={`td-primary-btn ${isDoneMain ? "is-done" : ""}`}
            >
              <CheckCircle2 size={14} />
              <span>{isDoneMain ? "Đã nghiệm thu" : "Hoàn thành"}</span>
            </button>
          </div>
        </div>

        {/* Status & Deadline Signal */}
        <div className="td-signal-bar td-num">
          <button
            type="button"
            onClick={() =>
              setStatusDialogTarget({ kind: "main", task: currentTask })
            }
            className={`td-pill td-pill-interactive ${getStatusPillClass(currentTask.status)}`}
            title="Nhấn để cập nhật trạng thái"
            aria-label={`Cập nhật trạng thái ${currentTask.code}: ${currentTask.status}`}
          >
            <span
              className="td-dot"
              style={{
                backgroundColor: getStatusDotColor(currentTask.status),
              }}
            />
            {currentTask.status}
          </button>

          <span className={`td-due-tag ${dueToneClass}`}>
            <CalendarDays size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>Hạn {formatDateVi(currentTask.dueDate)}</span>
            <span aria-hidden="true">·</span>
            <span>{dueSummaryLabel}</span>
          </span>

          <span className="td-signal-note">
            {metrics.doneSteps}/{metrics.totalSteps} tiêu chuẩn QA/QC đạt
          </span>
        </div>
      </header>

      {/* 2. Workspace Split */}
      <div className="td-workspace">
        <div className="td-main">
          <nav className="td-tabs" aria-label="Phân mục công việc">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`td-tab ${activeTab === tab.id ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="td-tab-count td-num">{tab.count}</span>
              </button>
            ))}
          </nav>

          {/* TAB 1: WORK */}
          {activeTab === "work" && (
            <div>
              <section className="td-section" aria-label="Công việc con">
                <div className="td-sec-head has-seam">
                  <div className="flex items-baseline gap-2">
                    <h2 className="td-sec-title">Công việc con</h2>
                    {subtasks.length > 0 && (
                      <span className="td-sec-count td-num">
                        {metrics.doneSubtasks}/{subtasks.length} hoàn thành
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {subtasks.length > 0 && (
                      <div
                        className="td-seg"
                        role="group"
                        aria-label="Lọc việc con"
                      >
                        {(
                          [
                            ["all", "Tất cả"],
                            ["open", "Đang làm"],
                            ["done", "Xong"],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={subtaskFilter === id ? "is-active" : ""}
                            onClick={() => setSubtaskFilter(id)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      onClick={openAddSubtaskModal}
                      className="h-7 gap-1 bg-[var(--action)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
                    >
                      <Plus size={13} />
                      <span>Tạo chi tiết</span>
                    </Button>
                  </div>

                  {subtasks.length > 0 && (
                    <div className="td-sec-seam">
                      <span
                        className={subtaskPercent === 100 ? "is-done" : ""}
                        style={{ width: `${subtaskPercent}%` }}
                      />
                    </div>
                  )}
                </div>

                {subtasks.length === 0 ? (
                  <p className="py-2.5 text-[13px] text-[#6b6b6b]">
                    Chưa có đầu việc nhỏ cho hạng mục này — gõ nhanh bên dưới hoặc dùng nút “Tạo chi tiết”.
                  </p>
                ) : filteredSubtasks.length === 0 ? (
                  <div className="flex items-center justify-between py-3 text-[13px] text-[#6b6b6b]">
                    <span>Không có công việc con nào phù hợp bộ lọc hiện tại.</span>
                    <button
                      type="button"
                      onClick={() => setSubtaskFilter("all")}
                      className="font-medium text-[#111111] hover:underline"
                    >
                      Xem tất cả
                    </button>
                  </div>
                ) : (
                  <div className="td-rows">
                    {filteredSubtasks.map((sub) => {
                      const subDone = sub.status === "Hoàn thành";
                      const subTone = getAvatarTone(sub.assignee);
                      const isSubOverdue =
                        !subDone && sub.dueDate && sub.dueDate < "2026-10-27";
                      return (
                        <div
                          key={sub.id}
                          className={`td-sub-row group ${subDone ? "is-done" : ""}`}
                        >
                          <div className="td-sub-main">
                            <Link
                              to={`/tasks/${sub.code}`}
                              state={{
                                task: sub,
                                project: {
                                  id: activeProjectId,
                                  name: activeProjectName,
                                  projectCode: activeProjectCode,
                                },
                                parentTask: currentTask,
                              }}
                              className="td-sub-link"
                            >
                              <span className="td-sub-code td-num">
                                {sub.code}
                              </span>
                              <span className="td-sub-title" title={sub.title}>
                                {sub.title}
                              </span>
                            </Link>
                          </div>

                          <div className="td-sub-meta">
                            {sub.priority === "Cao" && !subDone && (
                              <span
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#831c1e]"
                                title="Mức ưu tiên cao"
                              >
                                <span
                                  className="td-dot"
                                  style={{ backgroundColor: "#c4242a" }}
                                />
                                Cao
                              </span>
                            )}

                            <span
                              className="inline-flex items-center gap-1.5 text-xs text-[#5f6368]"
                              title={sub.assignee}
                            >
                              <span
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                                style={{
                                  backgroundColor: subTone.bg,
                                  color: subTone.fg,
                                }}
                              >
                                {getInitials(sub.assignee)}
                              </span>
                              <span className="hidden sm:inline">
                                {formatShortName(sub.assignee)}
                              </span>
                            </span>

                            <span
                              className={`td-num text-xs ${
                                isSubOverdue
                                  ? "font-medium text-[#831c1e]"
                                  : "text-[#6b6b6b]"
                              }`}
                            >
                              {formatShortDateVi(sub.dueDate)}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setStatusDialogTarget({
                                  kind: "subtask",
                                  task: sub,
                                })
                              }
                              className={`td-pill td-pill-interactive ${getStatusPillClass(sub.status)}`}
                              title="Nhấn để cập nhật trạng thái"
                              aria-label={`Cập nhật trạng thái ${sub.code}: ${sub.status}`}
                            >
                              <span
                                className="td-dot"
                                style={{
                                  backgroundColor: getStatusDotColor(
                                    sub.status,
                                  ),
                                }}
                                aria-hidden="true"
                              />
                              {sub.status}
                            </button>

                            <Link
                              to={`/tasks/${sub.code}`}
                              state={{
                                task: sub,
                                project: {
                                  id: activeProjectId,
                                  name: activeProjectName,
                                  projectCode: activeProjectCode,
                                },
                                parentTask: currentTask,
                              }}
                              className="td-icon-open opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                              aria-label={`Xem chi tiết ${sub.code}`}
                              title="Xem chi tiết"
                            >
                              <ArrowUpRight size={14} />
                            </Link>

                            <button
                              type="button"
                              className="td-icon-del opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                              onClick={() =>
                                handleDeleteSubtask(sub.id, sub.code)
                              }
                              aria-label={`Xóa công việc con ${sub.code}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={handleQuickAddSubtask}
                  className="td-inline-add"
                >
                  <Input
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    placeholder="Thêm nhanh công việc con (nhấn Enter)..."
                    className="h-9 flex-1 border-[#d4d1c9] bg-white text-[13.5px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!newSubtaskTitle.trim()}
                    className="h-9 bg-[var(--action)] px-4 font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
                  >
                    Thêm nhanh
                  </Button>
                </form>
              </section>

              <section className="td-section" aria-label="Checklist QA/QC">
                <div className="td-sec-head has-seam">
                  <div className="flex items-baseline gap-2">
                    <h2 className="td-sec-title">Checklist kiểm tra QA/QC</h2>
                    <span className="td-sec-count td-num">
                      {metrics.doneSteps}/{metrics.totalSteps}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHideDoneSteps((prev) => !prev)}
                    className="text-xs font-medium text-[#5f6368] hover:text-[#111111] hover:underline"
                  >
                    {hideDoneSteps ? "Hiện tất cả" : "Ẩn mục đã xong"}
                  </button>

                  <div className="td-sec-seam">
                    <span
                      className={checklistPercent === 100 ? "is-done" : ""}
                      style={{ width: `${checklistPercent}%` }}
                    />
                  </div>
                </div>

                {visibleSteps.length === 0 ? (
                  <div className="mt-3 rounded-lg border border-dashed border-[#e6e4de] px-4 py-6 text-center text-[13px] text-[#6b6b6b]">
                    Không còn mục kiểm tra nào chưa hoàn thành.
                  </div>
                ) : (
                  <div className="td-rows">
                    {visibleSteps.map((step) => (
                      <div
                        key={step.id}
                        className={`td-row group ${step.completed ? "is-done" : ""}`}
                      >
                        <div className="td-row-left">
                          <button
                            type="button"
                            className={`td-check ${step.completed ? "is-checked" : ""}`}
                            onClick={() => handleToggleChecklistStep(step.id)}
                            aria-label={`Chuyển trạng thái bước ${step.title}`}
                          >
                            {step.completed && (
                              <Check size={12} strokeWidth={2.5} />
                            )}
                          </button>
                          <div className="td-row-body">
                            <div className="td-row-title">{step.title}</div>
                            <div className="td-row-meta">
                              <span>{step.standardRef}</span>
                              <span>·</span>
                              <span>Giám sát: {step.inspector}</span>
                              {step.completedAt && (
                                <>
                                  <span>·</span>
                                  <span className="td-num text-[#247b50]">
                                    Xong {step.completedAt}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="td-icon-del"
                          onClick={() => handleDeleteChecklistStep(step.id)}
                          aria-label={`Xóa bước ${step.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleAddChecklistStep}
                  className="td-inline-add"
                >
                  <Input
                    value={newStepTitle}
                    onChange={(e) => setNewStepTitle(e.target.value)}
                    placeholder="Thêm tiêu chí kiểm tra hiện trường..."
                    className="h-9 flex-1 border-[#d4d1c9] bg-white text-[13.5px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!newStepTitle.trim()}
                    className="h-9 bg-[var(--action)] px-4 font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
                  >
                    Thêm bước
                  </Button>
                </form>
              </section>
            </div>
          )}

          {/* TAB 2: MATERIALS & FILES */}
          {activeTab === "resources" && (
            <div>
              <section className="td-section" aria-label="Định mức vật tư">
                <div className="td-sec-head">
                  <div className="flex items-baseline gap-2">
                    <h2 className="td-sec-title">Định mức vật tư & Thiết bị</h2>
                    <span className="td-sec-count td-num">
                      {extra.materials.filter((m) => m.ready).length}/
                      {extra.materials.length} sẵn sàng
                    </span>
                  </div>
                </div>

                <div className="td-table-wrap">
                  <table className="td-table">
                    <thead>
                      <tr>
                        <th>Vật tư / Mã định mức</th>
                        <th className="is-num">Thực xuất / Kế hoạch</th>
                        <th className="text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extra.materials.map((mat) => (
                        <tr key={mat.id}>
                          <td>
                            <div className="font-medium text-[#111111]">
                              {mat.name}
                            </div>
                            <div className="td-num text-xs text-[#6b6b6b]">
                              {mat.code}
                            </div>
                          </td>
                          <td className="td-num is-num whitespace-nowrap text-[#5f6368]">
                            <span className="font-medium text-[#111111]">
                              {mat.issuedQty}
                            </span>{" "}
                            / {mat.plannedQty} {mat.unit}
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleMaterialReady(mat.id)}
                              className={`td-ready-btn ${mat.ready ? "is-ready" : ""}`}
                            >
                              <span
                                className="td-dot"
                                style={{
                                  backgroundColor: mat.ready
                                    ? "#247b50"
                                    : "#d97706",
                                }}
                              />
                              {mat.ready ? "Đã đủ" : "Cần bổ sung"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="td-section" aria-label="Bản vẽ và biên bản">
                <div className="td-sec-head has-seam">
                  <div className="flex items-baseline gap-2">
                    <h2 className="td-sec-title">Bản vẽ & Biên bản</h2>
                    <span className="td-sec-count td-num">
                      {extra.attachments.length} tài liệu
                    </span>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => docInputRef.current?.click()}
                    className="h-7 gap-1.5 border-[#d4d1c9] bg-white px-2.5 text-xs font-medium text-[#111111] hover:bg-[#f8f7f4]"
                  >
                    <Upload size={13} />
                    <span>Đính kèm tài liệu</span>
                  </Button>
                </div>

                {extra.attachments.length === 0 ? (
                  <p className="py-3 text-[13px] text-[#6b6b6b]">
                    Chưa có bản vẽ hoặc biên bản nào được đính kèm.{" "}
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="font-medium text-[#111111] hover:underline"
                    >
                      Tải tài liệu lên
                    </button>
                  </p>
                ) : (
                  <div className="td-doc-list pt-3">
                    {extra.attachments.map((file) => {
                      const ext = getFileExtension(file.fileName);
                      const docTitle = file.title || file.fileName;
                      return (
                        <div key={file.id} className="td-doc-card group">
                          <div className="td-doc-main">
                            <ExtensionFileIcon ext={ext} />

                            <div className="td-doc-body">
                              <div className="td-doc-top">
                                <span className="td-doc-title">{docTitle}</span>
                                <span className="td-doc-rev td-num">
                                  {file.version}
                                </span>
                              </div>
                              <div className="td-doc-sub td-num">
                                <span>{file.fileName}</span>
                                <span aria-hidden="true">·</span>
                                <span>{file.size}</span>
                                <span aria-hidden="true">·</span>
                                <span>Cập nhật {file.updatedAt}</span>
                              </div>
                            </div>
                          </div>

                          <div className="td-doc-actions">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewAttachment(file)}
                              className="h-7.5 gap-1 border-[#e6e4de] bg-white px-2.5 text-xs font-medium text-[#5f6368] hover:text-[#111111]"
                            >
                              <Eye size={13} />
                              <span>Xem</span>
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDownloadAttachment(file)}
                              className="h-7.5 gap-1 border-[#d4d1c9] bg-white px-2.5 text-xs font-medium text-[#111111] hover:bg-[#f8f7f4]"
                            >
                              <Download size={13} />
                              <span>Tải về</span>
                            </Button>

                            <button
                              type="button"
                              className="td-icon-del opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                              onClick={() =>
                                handleDeleteAttachment(file.id, docTitle)
                              }
                              aria-label={`Gỡ tài liệu ${docTitle}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: PHOTOS */}
          {activeTab === "photos" && (
            <section className="td-section" aria-label="Ảnh hiện trường">
              <div className="td-sec-head">
                <div className="flex items-baseline gap-2">
                  <h2 className="td-sec-title">Ảnh hiện trường</h2>
                  <span className="td-sec-count td-num">
                    {extra.photos.length} ảnh
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 gap-1.5 border-[#d4d1c9] bg-white px-3 text-xs font-medium text-[#111111] hover:bg-[#f8f7f4]"
                >
                  <ImagePlus size={14} />
                  <span>Tải ảnh lên</span>
                </Button>
              </div>

              {extra.photos.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#e6e4de] px-4 py-8 text-center text-[13px] text-[#6b6b6b]">
                  Chưa có ảnh hiện trường nào được tải lên.
                </div>
              ) : (
                <div className="td-photo-grid">
                  {extra.photos.map((photo, idx) => (
                    <div key={photo.id} className="td-photo-card">
                      <button
                        type="button"
                        className="td-photo-thumb"
                        onClick={() => setPreviewIndex(idx)}
                        aria-label={`Phóng to ${photo.title}`}
                      >
                        <img src={photo.imageUrl} alt={photo.title} />
                        <span className="td-photo-zoom" aria-hidden="true">
                          <ZoomIn size={14} />
                        </span>
                      </button>
                      <div className="td-photo-meta">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[#111111]">
                            {photo.title}
                          </div>
                          <div className="truncate text-xs text-[#6b6b6b]">
                            {photo.caption}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="td-icon-del"
                          onClick={() => handleDeletePhoto(photo.id)}
                          aria-label={`Xóa ảnh ${photo.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 4: FIELD LOGS */}
          {activeTab === "logs" && (
            <section className="td-section" aria-label="Nhật ký thi công">
              <div className="td-sec-head">
                <div className="flex items-baseline gap-2">
                  <h2 className="td-sec-title">Nhật ký thi công</h2>
                  <span className="td-sec-count td-num">
                    {extra.logs.length} ghi chú
                  </span>
                </div>
              </div>

              <form
                onSubmit={handleAddFieldLog}
                className="td-inline-add mt-0 mb-4"
              >
                <Input
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Ghi nhận tiến độ, vướng mắc kỹ thuật hoặc yêu cầu vật tư..."
                  className="h-9 flex-1 border-[#d4d1c9] bg-white text-[13.5px]"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!newComment.trim()}
                  className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-4 font-medium text-[#111111] hover:bg-[#f8f7f4] disabled:opacity-50"
                >
                  <Send size={13} />
                  <span>Ghi nhật ký</span>
                </Button>
              </form>

              <div className="td-rows">
                {extra.logs.map((log) => {
                  const tone = getAvatarTone(log.author);
                  return (
                    <div key={log.id} className="td-row items-start">
                      <div className="td-row-left">
                        <span
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                          style={{ backgroundColor: tone.bg, color: tone.fg }}
                        >
                          {getInitials(log.author)}
                        </span>
                        <div className="td-row-body">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-[13.5px] font-medium text-[#111111]">
                              {log.author}
                            </span>
                            <span className="text-xs text-[#6b6b6b]">
                              {log.role}
                            </span>
                            <span className="text-xs text-[#9ca3af]">·</span>
                            <span className="text-xs text-[#6b6b6b]">
                              {log.timestamp}
                            </span>
                          </div>
                          <p className="mt-1 text-[13.5px] leading-relaxed text-[#374151]">
                            {log.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* 3. Right Key-Value Properties Rail */}
        <aside className="td-aside" aria-label="Thuộc tính công việc">
          <div>
            <h2 className="td-aside-title">Thuộc tính</h2>
            <div className="td-kv-list">
              <div className="td-kv-row">
                <span className="td-kv-label">Trạng thái</span>
                <FieldSelect
                  value={currentTask.status}
                  options={STATUS_OPTIONS}
                  dotColor={getStatusDotColor}
                  size="xs"
                  className="w-full bg-white data-[size=xs]:h-[22px] data-[size=xs]:px-2 data-[size=xs]:text-[10px] data-[size=xs]:[&_svg]:size-3"
                  onChange={(next) =>
                    persistTaskChange({
                      ...currentTask,
                      status: next,
                      progress: deriveProgressForStatus(
                        next,
                        currentTask.progress,
                      ),
                    })
                  }
                />
              </div>

              <div className="td-kv-row">
                <span className="td-kv-label">Ưu tiên</span>
                <FieldSelect
                  value={currentTask.priority}
                  options={PRIORITY_OPTIONS}
                  dotColor={getPriorityDotColor}
                  size="xs"
                  onChange={(priority) =>
                    persistTaskChange({ ...currentTask, priority })
                  }
                />
              </div>

              <div className="td-kv-row">
                <span className="td-kv-label">Phụ trách</span>
                <FieldSelect
                  value={currentTask.assignee}
                  options={ASSIGNEE_OPTIONS}
                  showAvatar
                  size="xs"
                  onChange={(assignee) =>
                    persistTaskChange({ ...currentTask, assignee })
                  }
                />
              </div>

              <div className="td-kv-row">
                <span className="td-kv-label">Hạn chốt</span>
                {isEditingDate ? (
                  <Input
                    type="date"
                    autoFocus
                    value={currentTask.dueDate}
                    onBlur={() => setIsEditingDate(false)}
                    onChange={(e) => {
                      persistTaskChange({
                        ...currentTask,
                        dueDate: e.target.value,
                      });
                    }}
                    className="h-[30px] border-[#d4d1c9] bg-white px-2 text-xs td-num"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingDate(true)}
                    className="td-date-trigger td-num"
                    aria-label="Đổi hạn bàn giao"
                  >
                    <span>{formatDateVi(currentTask.dueDate)}</span>
                    <CalendarDays size={13} className="text-[#6b6b6b]" />
                  </button>
                )}
              </div>

              <div className="pt-1">
                <div className="mb-1 flex items-center justify-between text-[12.5px]">
                  <label htmlFor="td-progress-slider" className="text-[#6b6b6b]">
                    Tiến độ thi công
                  </label>
                  <span className="td-num font-semibold text-[#111111]">
                    {currentTask.progress}%
                  </span>
                </div>
                <div className="td-slider-wrap">
                  <input
                    id="td-progress-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={currentTask.progress}
                    onChange={(e) =>
                      handleProgressUpdate(Number(e.target.value))
                    }
                    className="td-slider-input"
                    aria-label="Kéo để điều chỉnh tiến độ thi công"
                  />
                  <div className="td-slider-track">
                    <span
                      className={`td-slider-fill ${isDoneMain ? "is-done" : ""}`}
                      style={{ width: `${currentTask.progress}%` }}
                    />
                  </div>
                  <span
                    className={`td-slider-thumb ${isDoneMain ? "is-done" : ""}`}
                    style={{
                      left: `clamp(0px, calc(${currentTask.progress}% - 7px), calc(100% - 14px))`,
                    }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#eceae4] pt-4">
            <h2 className="td-aside-title">Thông số hiện trường</h2>
            <dl className="td-spec-list">
              {parentTask && (
                <div className="td-spec-row">
                  <dt>Hạng mục cha</dt>
                  <dd>
                    <Link
                      to={`/tasks/${parentTask.code}`}
                      state={{
                        task: parentTask,
                        project: {
                          id: activeProjectId,
                          name: activeProjectName,
                          projectCode: activeProjectCode,
                        },
                      }}
                      className="td-num text-[#6d4d13] hover:underline"
                    >
                      {parentTask.code}
                    </Link>
                  </dd>
                </div>
              )}
              {specRows.map((row) => (
                <div key={row.label} className="td-spec-row">
                  <dt>{row.label}</dt>
                  <dd className={row.num ? "td-num" : undefined}>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="border-t border-[#eceae4] pt-4">
            <button
              type="button"
              onClick={() => setShowCrewList((prev) => !prev)}
              className="flex w-full items-center justify-between text-[12.5px] font-medium text-[#5f6368] hover:text-[#111111]"
            >
              <span>Tổ đội phối hợp ({crewMembers.length})</span>
              {showCrewList ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showCrewList && (
              <div className="mt-2.5 flex flex-col gap-1.5">
                {crewMembers.map((member) => {
                  const tone = getAvatarTone(member.fullName);
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-2 rounded-md border border-[#efede8] bg-white px-2.5 py-1.5"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                        style={{ backgroundColor: tone.bg, color: tone.fg }}
                      >
                        {getInitials(member.fullName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-[#111111]">
                          {member.fullName}
                        </div>
                        <div className="truncate text-[11px] text-[#6b6b6b]">
                          {member.role}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(`cm_task_detail_v2_${currentTask.code}`);
              setExtra(loadExtraState(currentTask));
              toast.success("Đã khôi phục dữ liệu mẫu cho hạng mục");
            }}
            className="mt-auto inline-flex items-center gap-1.5 self-start text-xs text-[#6b6b6b] hover:text-[#111111]"
          >
            <RotateCcw size={12} />
            <span>Khôi phục dữ liệu mẫu</span>
          </button>
        </aside>
      </div>

      {/* Add Subtask Modal */}
      <Dialog open={isSubtaskOpen} onOpenChange={setIsSubtaskOpen}>
        <DialogContent className="max-w-[640px] sm:max-w-[640px]">
          <DialogHeader>
            <div className="td-dialog-head-row">
              <span className="td-dialog-icon-badge" aria-hidden="true">
                <ListPlus size={19} strokeWidth={1.75} />
              </span>
              <div>
                <DialogTitle>Thêm công việc con</DialogTitle>
                <DialogDescription>
                  Thuộc hạng mục {currentTask.code} · {currentTask.title}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleCreateSubtask} className="flex flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div>
                <label htmlFor="subtask-title" className="td-field-label">
                  <ClipboardList size={14} aria-hidden="true" />
                  <span>
                    Tên công việc con <span className="text-red-600">*</span>
                  </span>
                </label>
                <Input
                  id="subtask-title"
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  placeholder="Ví dụ: Vệ sinh cốp pha đáy móng trước khi đổ bê tông"
                  className="h-10 border-[#d4d1c9] bg-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="td-field-label">
                    <Flag size={14} aria-hidden="true" />
                    <span>Mức ưu tiên</span>
                  </label>
                  <FieldSelect
                    value={subtaskPriority}
                    options={PRIORITY_OPTIONS}
                    dotColor={getPriorityDotColor}
                    onChange={(val) => setSubtaskPriority(val)}
                  />
                </div>

                <div>
                  <label className="td-field-label">
                    <UserCheck size={14} aria-hidden="true" />
                    <span>Phụ trách</span>
                  </label>
                  <FieldSelect
                    value={subtaskAssignee}
                    options={ASSIGNEE_OPTIONS}
                    showAvatar
                    onChange={setSubtaskAssignee}
                  />
                </div>

                <div>
                  <label htmlFor="subtask-due" className="td-field-label">
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>Hạn hoàn thành</span>
                  </label>
                  <Input
                    id="subtask-due"
                    type="date"
                    value={subtaskDueDate}
                    onChange={(e) => setSubtaskDueDate(e.target.value)}
                    className="h-9.5 border-[#d4d1c9] bg-white td-num"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="subtask-desc" className="td-field-label">
                  <AlignLeft size={14} aria-hidden="true" />
                  <span>Ghi chú kỹ thuật</span>
                </label>
                <textarea
                  id="subtask-desc"
                  rows={3}
                  value={subtaskDesc}
                  onChange={(e) => setSubtaskDesc(e.target.value)}
                  placeholder="Yêu cầu kỹ thuật, bản vẽ hoặc điểm cần lưu ý..."
                  className="w-full rounded-md border border-[#d4d1c9] bg-white px-3 py-2.5 text-sm text-[#111111] placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:outline-none"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsSubtaskOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="gap-1.5 bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                <Plus size={15} />
                <span>Lưu việc con</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Main Task Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-[700px] sm:max-w-[700px]">
          <DialogHeader>
            <div className="td-dialog-head-row">
              <span className="td-dialog-icon-badge" aria-hidden="true">
                <FilePenLine size={19} strokeWidth={1.75} />
              </span>
              <div>
                <DialogTitle>Chỉnh sửa hạng mục {currentTask.code}</DialogTitle>
                <DialogDescription>
                  Cập nhật thông tin hạng mục, người phụ trách và vị trí thi
                  công.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleSaveTaskModal} className="flex flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div>
                <label htmlFor="edit-title" className="td-field-label">
                  <ClipboardList size={14} aria-hidden="true" />
                  <span>
                    Tên hạng mục <span className="text-red-600">*</span>
                  </span>
                </label>
                <Input
                  id="edit-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-10 border-[#d4d1c9] bg-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="td-field-label">
                    <FolderKanban size={14} aria-hidden="true" />
                    <span>Phân loại</span>
                  </label>
                  <FieldSelect
                    value={editCategory}
                    options={CATEGORY_OPTIONS}
                    onChange={(val) => setEditCategory(val)}
                  />
                </div>

                <div>
                  <label className="td-field-label">
                    <Flag size={14} aria-hidden="true" />
                    <span>Mức ưu tiên</span>
                  </label>
                  <FieldSelect
                    value={editPriority}
                    options={PRIORITY_OPTIONS}
                    dotColor={getPriorityDotColor}
                    onChange={(val) => setEditPriority(val)}
                  />
                </div>

                <div>
                  <label htmlFor="edit-due" className="td-field-label">
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>Hạn bàn giao</span>
                  </label>
                  <Input
                    id="edit-due"
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="h-9.5 border-[#d4d1c9] bg-white td-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="td-field-label">
                    <UserCheck size={14} aria-hidden="true" />
                    <span>Kỹ sư phụ trách</span>
                  </label>
                  <FieldSelect
                    value={editAssignee}
                    options={ASSIGNEE_OPTIONS}
                    showAvatar
                    onChange={setEditAssignee}
                  />
                </div>

                <div>
                  <label htmlFor="edit-zone" className="td-field-label">
                    <MapPin size={14} aria-hidden="true" />
                    <span>Vị trí thi công</span>
                  </label>
                  <Input
                    id="edit-zone"
                    value={editLocationZone}
                    onChange={(e) => setEditLocationZone(e.target.value)}
                    className="h-9.5 border-[#d4d1c9] bg-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-desc" className="td-field-label">
                  <AlignLeft size={14} aria-hidden="true" />
                  <span>Mô tả phạm vi công việc</span>
                </label>
                <textarea
                  id="edit-desc"
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-md border border-[#d4d1c9] bg-white px-3 py-2.5 text-sm text-[#111111] focus:border-[#b88d3e] focus:outline-none"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="gap-1.5 bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                <Save size={14} />
                <span>Lưu thay đổi</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Document Preview Dialog */}
      <Dialog
        open={previewAttachment !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
        }}
      >
        <DialogContent className="max-w-[600px] sm:max-w-[600px]">
          {previewAttachment && (
            <>
              <DialogHeader>
                <div className="td-dialog-head-row">
                  <span className="td-dialog-icon-badge" aria-hidden="true">
                    <FileText size={19} strokeWidth={1.75} />
                  </span>
                  <div>
                    <DialogTitle>
                      {previewAttachment.title || previewAttachment.fileName}
                    </DialogTitle>
                    <DialogDescription>
                      Thuộc hạng mục {currentTask.code} ·{" "}
                      {previewAttachment.fileName}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e6e4de] bg-[#faf9f6] p-3 text-[13px]">
                  <div>
                    <div className="text-xs text-[#6b6b6b]">Phiên bản / Loại</div>
                    <div className="font-medium text-[#111111]">
                      {previewAttachment.version}
                      {previewAttachment.category
                        ? ` · ${previewAttachment.category}`
                        : ""}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#6b6b6b]">Dung lượng & Ngày</div>
                    <div className="td-num font-medium text-[#111111]">
                      {previewAttachment.size} · {previewAttachment.updatedAt}
                    </div>
                  </div>
                </div>

                {previewAttachment.dataUrl &&
                previewAttachment.dataUrl.startsWith("data:image/") ? (
                  <img
                    src={previewAttachment.dataUrl}
                    alt={previewAttachment.title || previewAttachment.fileName}
                    className="max-h-[320px] w-full rounded-lg border border-[#e6e4de] object-contain"
                  />
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border border-[#e6e4de] bg-white p-4 text-[13px] text-[#5f6368]">
                    <FileText
                      size={18}
                      strokeWidth={1.6}
                      className="shrink-0 text-[#6b6b6b]"
                    />
                    <span>
                      Tài liệu lưu trữ nội bộ cho hồ sơ thi công {currentTask.code}. Nhấn &ldquo;Tải xuống&rdquo; để lưu bản đầy đủ về máy.
                    </span>
                  </div>
                )}
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewAttachment(null)}
                >
                  Đóng
                </Button>
                <Button
                  type="button"
                  onClick={() => handleDownloadAttachment(previewAttachment)}
                  className="gap-1.5 bg-[#deb975] font-semibold text-[#1a1409] hover:bg-[#cfa65a]"
                >
                  <Download size={14} />
                  <span>Tải xuống</span>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dark Photo Lightbox */}
      {activePreviewPhoto && previewIndex !== null && (
        <div
          className="td-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={activePreviewPhoto.title}
          onClick={() => setPreviewIndex(null)}
        >
          <div
            className="td-lightbox-shell"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="td-lightbox-bar">
              <div className="flex min-w-0 items-center gap-3">
                <span className="td-num rounded bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-200">
                  {previewIndex + 1} / {extra.photos.length}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-white">
                    {activePreviewPhoto.title}
                  </div>
                  <div className="truncate text-xs text-zinc-400">
                    {activePreviewPhoto.caption}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                  aria-label="Tải thêm ảnh"
                >
                  <ImagePlus size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(activePreviewPhoto.id)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 text-red-400 hover:bg-red-950"
                  aria-label="Xóa ảnh"
                >
                  <Trash2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewIndex(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                  aria-label="Đóng"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            <div className="td-lightbox-stage">
              <button
                type="button"
                className="td-lightbox-nav is-prev"
                onClick={() =>
                  setPreviewIndex((prev) =>
                    prev === null
                      ? 0
                      : (prev - 1 + extra.photos.length) % extra.photos.length,
                  )
                }
                disabled={extra.photos.length <= 1}
                aria-label="Ảnh trước"
              >
                <ChevronLeft size={18} />
              </button>

              <img
                src={activePreviewPhoto.imageUrl}
                alt={activePreviewPhoto.title}
              />

              <button
                type="button"
                className="td-lightbox-nav is-next"
                onClick={() =>
                  setPreviewIndex((prev) =>
                    prev === null ? 0 : (prev + 1) % extra.photos.length,
                  )
                }
                disabled={extra.photos.length <= 1}
                aria-label="Ảnh sau"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <footer className="td-lightbox-strip">
              {extra.photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  className={`td-lightbox-thumb ${idx === previewIndex ? "is-active" : ""}`}
                  onClick={() => setPreviewIndex(idx)}
                  aria-label={photo.title}
                >
                  <img src={photo.imageUrl} alt={photo.title} />
                </button>
              ))}
            </footer>
          </div>
        </div>
      )}

      <TaskStatusDialog
        task={statusDialogTarget?.task ?? null}
        onOpenChange={(open) => !open && setStatusDialogTarget(null)}
        onConfirm={handleConfirmStatusDialog}
      />
    </section>
  );
}

export default DetailTask;
