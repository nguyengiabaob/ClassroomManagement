import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import "./detailTask.css";

export interface ChecklistStep {
  id: number;
  title: string;
  standardRef: string;
  inspector: string;
  completed: boolean;
  completedAt?: string;
}

export interface TaskMaterialRow {
  id: number;
  code: string;
  name: string;
  unit: string;
  plannedQty: number;
  issuedQty: number;
  ready: boolean;
}

export interface TaskFieldLog {
  id: number;
  author: string;
  role: string;
  timestamp: string;
  content: string;
}

export interface TaskAttachment {
  id: number;
  fileName: string;
  version: string;
  size: string;
  updatedAt: string;
}

export interface TaskPhotoEvidence {
  id: number;
  title: string;
  caption: string;
  imageUrl: string;
}

interface TaskExtraState {
  locationZone: string;
  standardCode: string;
  supervisorUnit: string;
  equipmentUsed: string;
  crewSize: number;
  shiftHours: string;
  heroImage: string;
  checklist: ChecklistStep[];
  materials: TaskMaterialRow[];
  logs: TaskFieldLog[];
  attachments: TaskAttachment[];
  photos: TaskPhotoEvidence[];
}

export interface DetailTaskProps {
  task?: ProjectTask;
  projectId?: number;
  projectName?: string;
  projectCode?: string;
  onBack?: () => void;
  onTaskUpdated?: (updated: ProjectTask) => void;
}

type DetailTabId = "work" | "resources" | "photos" | "logs";

const DEFAULT_TASKS: Array<
  ProjectTask & { projectId: number; projectName: string; projectCode: string }
> = [
  {
    id: 1,
    projectId: 1,
    projectCode: "HZ-2026",
    projectName: "Chung cư Horizon Tower · Quận 2",
    code: "HZ-T01",
    title: "Kiểm định tĩnh tải & Nghiệm thu cốt thép đài móng Block A",
    description:
      "Kiểm tra khoảng cách đai thép, chiều dày lớp bê tông bảo vệ 50mm, mối nối chồng cốt thép D28 và lập biên bản nghiệm thu nội bộ trước khi đổ bê tông đài móng M350.",
    category: "Kết cấu",
    status: "Đang thực hiện",
    priority: "Cao",
    assignee: "KS. Nguyễn Văn Nam",
    dueDate: "2026-10-28",
    progress: 75,
  },
  {
    id: 2,
    projectId: 1,
    projectCode: "HZ-2026",
    projectName: "Chung cư Horizon Tower · Quận 2",
    code: "HZ-T02",
    title: "Lắp đặt ống chờ cấp thoát nước & Trục điện M&E tầng điển hình",
    description:
      "Định vị sleeve xuyên dầm sàn theo bản vẽ shopdrawing đã duyệt, thử áp lực đường ống trục đứng PPR PN16 ở mức 10 bar trong 60 phút.",
    category: "Hệ thống M&E",
    status: "Chờ nghiệm thu",
    priority: "Cao",
    assignee: "KS. Lê Minh Hiếu",
    dueDate: "2026-11-05",
    progress: 85,
  },
  {
    id: 3,
    projectId: 2,
    projectCode: "GP-2026",
    projectName: "TTTM Green Plaza · Quận 1",
    code: "GP-T03",
    title: "Kiểm tra an toàn giàn giáo & Lưới bao che mặt ngoài",
    description:
      "Rà soát toàn bộ neo giằng giáo ngoài, hành lang an toàn và biển cảnh báo khu vực cẩu tháp hoạt động từ tầng 5 đến tầng 12.",
    category: "An toàn HSE",
    status: "Đang thực hiện",
    priority: "Trung bình",
    assignee: "KS. Trần Đình Tú",
    dueDate: "2026-11-02",
    progress: 50,
  },
  {
    id: 4,
    projectId: 2,
    projectCode: "GP-2026",
    projectName: "TTTM Green Plaza · Quận 1",
    code: "GP-T04",
    title: "Trình duyệt mẫu vật liệu ốp lát & Sơn hoàn thiện sảnh chính",
    description:
      "Tổng hợp bảng mẫu vật liệu (spec sheet), chứng chỉ xuất xứ CO/CQ trình Chủ đầu tư và Tư vấn giám sát phê duyệt.",
    category: "Pháp lý & Hồ sơ",
    status: "Cần làm",
    priority: "Thấp",
    assignee: "KTS. Phạm Thu Hà",
    dueDate: "2026-11-12",
    progress: 25,
  },
];

const STATUS_OPTIONS: TaskStatus[] = [
  "Cần làm",
  "Đang thực hiện",
  "Chờ nghiệm thu",
  "Hoàn thành",
];

const PRIORITY_OPTIONS: TaskPriority[] = ["Cao", "Trung bình", "Thấp"];
const CATEGORY_OPTIONS: TaskCategory[] = [
  "Kết cấu",
  "Hệ thống M&E",
  "Hoàn thiện",
  "An toàn HSE",
  "Pháp lý & Hồ sơ",
];
const PROGRESS_STEPS = [0, 25, 50, 75, 100];

const ASSIGNEE_OPTIONS = [
  "KS. Nguyễn Văn Nam",
  "KS. Lê Minh Hiếu",
  "KS. Trần Đình Tú",
  "KTS. Phạm Thu Hà",
  "Tổ trưởng Đặng Quốc Khánh",
  "KS. Vũ Hoàng Long",
];

const AVATAR_TONES = [
  { bg: "#e5f3f1", fg: "#0e544d" },
  { bg: "#e8f0fb", fg: "#1b4478" },
  { bg: "#fdf3e1", fg: "#7a4a06" },
  { bg: "#eef2e6", fg: "#33541c" },
  { bg: "#fcebe9", fg: "#7f2326" },
  { bg: "#eef0f3", fg: "#38414a" },
];

function getAvatarTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 997;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

interface TaskCrewMember {
  id: number;
  code: string;
  fullName: string;
  role: string;
  shift: string;
}

const TASK_CREW_ROSTER: TaskCrewMember[] = [
  {
    id: 1,
    code: "CF-NV04",
    fullName: "Đặng Quốc Khánh",
    role: "Tổ trưởng cốt thép",
    shift: "Ca ngày",
  },
  {
    id: 2,
    code: "CF-NV06",
    fullName: "KS. Vũ Hoàng Long",
    role: "Trắc đạc & QA/QC",
    shift: "Ca ngày",
  },
  {
    id: 3,
    code: "CF-NV02",
    fullName: "KS. Lê Minh Hiếu",
    role: "Phối hợp M&E",
    shift: "Ca ngày",
  },
  {
    id: 4,
    code: "CF-NV03",
    fullName: "KS. Trần Đình Tú",
    role: "Giám sát HSE",
    shift: "Ca ngày",
  },
  {
    id: 5,
    code: "CF-NV05",
    fullName: "KTS. Phạm Thu Hà",
    role: "Hồ sơ Shopdrawing",
    shift: "Ca ngày",
  },
  {
    id: 6,
    code: "CF-CN08",
    fullName: "Nguyễn Hữu Phước",
    role: "Hàn & Lắp dựng",
    shift: "Ca ngày",
  },
];

function getExtraStorageKey(taskCode: string) {
  return `cm_task_detail_v2_${taskCode.toUpperCase()}`;
}

function buildDefaultExtra(task: ProjectTask): TaskExtraState {
  const isME = task.category === "Hệ thống M&E";
  const isHSE = task.category === "An toàn HSE";

  return {
    locationZone: isME
      ? "Trục M&E · Tầng 6–12 (+21.40m)"
      : isHSE
        ? "Mặt đứng trục A–F · Giàn giáo ngoài"
        : "Block A · Trục 1–8 / A–D (-3.20m)",
    standardCode: isME
      ? "TCVN 4519:1988"
      : isHSE
        ? "QCVN 18:2021/BXD"
        : "TCVN 4453:1995",
    supervisorUnit: "TVGS IBST & QA/QC Nội bộ",
    equipmentUsed: isME
      ? "Bơm thử áp 16 Bar"
      : "Máy toàn đạc Leica TS07",
    crewSize: isME ? 12 : isHSE ? 8 : 16,
    shiftHours: "07:00 – 17:30",
    heroImage:
      "https://images.unsplash.com/photo-1541888946425-d09bb18086f6?auto=format&fit=crop&w=1200&q=85",
    checklist: [
      {
        id: 1,
        title: "Đối chiếu tim cốt, kích thước hình học theo Shopdrawing",
        standardRef: "Sai số ±5mm",
        inspector: "KS. Vũ Hoàng Long",
        completed: true,
        completedAt: "24/10 · 08:30",
      },
      {
        id: 2,
        title: "Kiểm tra đường kính và khoảng cách cốt thép / vật tư",
        standardRef: "Chứng chỉ CO/CQ đợt 3",
        inspector: task.assignee,
        completed: true,
        completedAt: "24/10 · 11:15",
      },
      {
        id: 3,
        title: "Lắp con kê bảo vệ 50mm & vệ sinh mặt bằng",
        standardRef: "Không đọng nước đáy móng",
        inspector: "Đặng Quốc Khánh",
        completed: task.progress >= 50,
        completedAt: task.progress >= 50 ? "25/10 · 15:40" : undefined,
      },
      {
        id: 4,
        title: "Ký biên bản nghiệm thu nội bộ với Tư vấn giám sát",
        standardRef: "BBNT-04/HZ",
        inspector: "KS. Nguyễn Văn Nam",
        completed: task.progress >= 100 || task.status === "Hoàn thành",
        completedAt:
          task.progress >= 100 || task.status === "Hoàn thành"
            ? "26/10 · 16:20"
            : undefined,
      },
    ],
    materials: [
      {
        id: 1,
        code: "VT-THEP-D28",
        name: "Thép thanh vằn CB400-V D28 (Hòa Phát)",
        unit: "Tấn",
        plannedQty: 14.5,
        issuedQty: 14.5,
        ready: true,
      },
      {
        id: 2,
        code: "VT-BT-M350",
        name: "Bê tông thương phẩm M350 độ sụt 12±2cm",
        unit: "m³",
        plannedQty: 120,
        issuedQty: 96,
        ready: false,
      },
      {
        id: 3,
        code: "TB-MAY-TOANDAC",
        name: "Máy toàn đạc điện tử Leica TS07",
        unit: "Bộ",
        plannedQty: 2,
        issuedQty: 2,
        ready: true,
      },
    ],
    logs: [
      {
        id: 1,
        author: task.assignee,
        role: "Kỹ sư chủ trì",
        timestamp: "Hôm nay, 09:20",
        content:
          "Hoàn tất lắp dựng cốt thép lớp dưới và lớp trên. Đã bổ sung thép gia cường cổ cột trục B4 theo yêu cầu TVGS.",
      },
      {
        id: 2,
        author: "KS. Vũ Hoàng Long",
        role: "QA/QC & Trắc đạc",
        timestamp: "Hôm qua, 16:45",
        content:
          "Đã bắn mực cao độ và kiểm tra cốp pha biên. Sai số thực tế +2mm đạt chuẩn TCVN 4453:1995.",
      },
    ],
    attachments: [
      {
        id: 1,
        fileName: `Shopdrawing-${task.code}-Rev03.pdf`,
        version: "Rev.03",
        size: "4.8 MB",
        updatedAt: "22/10/2026",
      },
      {
        id: 2,
        fileName: `Bien-ban-nghiem-thu-${task.code}.docx`,
        version: "QA/QC",
        size: "640 KB",
        updatedAt: "25/10/2026",
      },
      {
        id: 3,
        fileName: "Chung-chi-CO-CQ-Dot3.pdf",
        version: "Vật liệu",
        size: "2.1 MB",
        updatedAt: "20/10/2026",
      },
    ],
    photos: [
      {
        id: 1,
        title: "Lồng thép đài móng trục A1–A4",
        caption: "24/10 · Đạt @150",
        imageUrl:
          "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80",
      },
      {
        id: 2,
        title: "Kiểm tra máy toàn đạc trục B4",
        caption: "25/10 · Sai số ±2mm",
        imageUrl:
          "https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=600&q=80",
      },
      {
        id: 3,
        title: "Nghiệm thu cốp pha & an toàn",
        caption: "26/10 · Sẵn sàng đổ bê tông",
        imageUrl:
          "https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=600&q=80",
      },
    ],
  };
}

function loadExtraState(task: ProjectTask): TaskExtraState {
  try {
    const raw = localStorage.getItem(getExtraStorageKey(task.code));
    if (raw) {
      const parsed = JSON.parse(raw) as TaskExtraState;
      if (parsed && Array.isArray(parsed.checklist)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seeded state
  }
  const seeded = buildDefaultExtra(task);
  saveExtraState(task.code, seeded);
  return seeded;
}

function saveExtraState(taskCode: string, state: TaskExtraState) {
  try {
    localStorage.setItem(getExtraStorageKey(taskCode), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function loadAllAvailableTasks(): Array<
  ProjectTask & { projectId: number; projectName: string; projectCode: string }
> {
  const collected: Array<
    ProjectTask & {
      projectId: number;
      projectName: string;
      projectCode: string;
    }
  > = [];

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("cm_project_tasks_v1_")) continue;
      const pid = Number(key.replace("cm_project_tasks_v1_", "")) || 1;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && "code" in item) {
            const t = item as ProjectTask;
            collected.push({
              ...t,
              projectId: pid,
              projectCode: t.code.split("-")[0] || `PRJ-${pid}`,
              projectName: `Dự án #${pid}`,
            });
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return collected.length > 0 ? collected : DEFAULT_TASKS;
}

function formatDateVi(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function getStatusPillClass(status: TaskStatus): string {
  switch (status) {
    case "Hoàn thành":
      return "is-done";
    case "Đang thực hiện":
      return "is-progress";
    case "Chờ nghiệm thu":
      return "is-review";
    default:
      return "is-todo";
  }
}

function getPriorityPillClass(priority: TaskPriority): string {
  switch (priority) {
    case "Cao":
      return "is-high";
    case "Trung bình":
      return "is-medium";
    default:
      return "is-low";
  }
}

function getSheetStatusClass(status: TaskStatus): string {
  switch (status) {
    case "Hoàn thành":
      return "is-status-done";
    case "Đang thực hiện":
      return "is-status-progress";
    case "Chờ nghiệm thu":
      return "is-status-review";
    default:
      return "is-status-todo";
  }
}

function getDotColor(toneClass?: string): string {
  switch (toneClass) {
    case "is-done":
      return "var(--td-done-dot)";
    case "is-progress":
      return "var(--td-prog-dot)";
    case "is-review":
    case "is-medium":
      return "var(--td-warn-dot)";
    case "is-high":
      return "var(--td-danger-dot)";
    default:
      return "var(--td-todo-dot)";
  }
}

function StyledSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  triggerToneClass = "",
  getOptionTone,
  ariaLabel,
}: {
  id?: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
  triggerToneClass?: string;
  getOptionTone?: (opt: T) => string;
  ariaLabel?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        className={`td-dd-trigger ${triggerToneClass}`}
      >
        <SelectValue>
          <span className="flex items-center gap-2 truncate">
            {getOptionTone && (
              <span
                className="td-dot"
                style={{ background: getDotColor(getOptionTone(value)) }}
              />
            )}
            <span className="truncate">{value}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        sideOffset={6}
        className="td-dd-menu"
      >
        {options.map((opt) => (
          <SelectItem key={opt} value={opt} className="td-dd-item">
            <span className="flex items-center gap-2">
              {getOptionTone && (
                <span
                  className="td-dot"
                  style={{ background: getDotColor(getOptionTone(opt)) }}
                />
              )}
              <span>{opt}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AssigneeSelect({
  id,
  value,
  options,
  onChange,
}: {
  id?: string;
  value: string;
  options: string[];
  onChange: (next: string) => void;
}) {
  const tone = getAvatarTone(value);
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger id={id} className="td-dd-trigger">
        <SelectValue>
          <span className="flex items-center gap-2 truncate">
            <span
              className="td-dd-avatar"
              style={{ background: tone.bg, color: tone.fg }}
            >
              {getInitials(value)}
            </span>
            <span className="truncate">{value}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        sideOffset={6}
        className="td-dd-menu"
      >
        {options.map((person) => {
          const pTone = getAvatarTone(person);
          return (
            <SelectItem key={person} value={person} className="td-dd-item">
              <span className="flex items-center gap-2">
                <span
                  className="td-dd-avatar"
                  style={{ background: pTone.bg, color: pTone.fg }}
                >
                  {getInitials(person)}
                </span>
                <span>{person}</span>
              </span>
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
  };

  const allTasks = useMemo(() => loadAllAvailableTasks(), []);

  const initialResolved = useMemo(() => {
    if (propTask) {
      return {
        task: propTask,
        projectId: propProjectId ?? 1,
        projectName: propProjectName ?? "Chung cư Horizon Tower · Quận 2",
        projectCode: propProjectCode ?? propTask.code.split("-")[0] ?? "HZ-2026",
      };
    }

    if (routeState.task) {
      return {
        task: routeState.task,
        projectId: routeState.project?.id ?? Number(params.projectId || 1),
        projectName:
          routeState.project?.name ?? "Chung cư Horizon Tower · Quận 2",
        projectCode:
          routeState.project?.projectCode ??
          routeState.task.code.split("-")[0] ??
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

    const first = allTasks[0] ?? DEFAULT_TASKS[0];
    return {
      task: first,
      projectId: first.projectId,
      projectName: first.projectName,
      projectCode: first.projectCode,
    };
  }, [
    propTask,
    propProjectId,
    propProjectName,
    propProjectCode,
    routeState.task,
    routeState.project,
    params.taskId,
    params.projectId,
    allTasks,
  ]);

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

  const [activeTab, setActiveTab] = useState<DetailTabId>("work");
  const [subtaskFilter, setSubtaskFilter] = useState<"all" | "open" | "done">(
    "all",
  );
  const [hideDoneSteps, setHideDoneSteps] = useState(false);
  const [showCrewList, setShowCrewList] = useState(false);

  const [extra, setExtra] = useState<TaskExtraState>(() =>
    loadExtraState(initialResolved.task),
  );
  const [newStepTitle, setNewStepTitle] = useState("");
  const [newComment, setNewComment] = useState("");

  // Photo gallery & upload state
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Subtask Modal state
  const [isSubtaskOpen, setIsSubtaskOpen] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskPriority, setSubtaskPriority] =
    useState<TaskPriority>("Trung bình");
  const [subtaskAssignee, setSubtaskAssignee] = useState("");
  const [subtaskDueDate, setSubtaskDueDate] = useState("");
  const [subtaskDesc, setSubtaskDesc] = useState("");
  const [subtasks, setSubtasks] = useState<ProjectTask[]>([]);

  // Edit Modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState<TaskCategory>("Kết cấu");
  const [editPriority, setEditPriority] = useState<TaskPriority>("Cao");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editLocationZone, setEditLocationZone] = useState("");

  useEffect(() => {
    setCurrentTask(initialResolved.task);
    setActiveProjectId(initialResolved.projectId);
    setActiveProjectName(initialResolved.projectName);
    setActiveProjectCode(initialResolved.projectCode);
    setExtra(loadExtraState(initialResolved.task));
  }, [initialResolved]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`cm_project_tasks_v1_${activeProjectId}`);
      const tasks = raw ? (JSON.parse(raw) as ProjectTask[]) : [];
      setSubtasks(
        Array.isArray(tasks)
          ? tasks.filter((task) => task.parentTaskId === currentTask.id)
          : [],
      );
    } catch {
      setSubtasks([]);
    }
  }, [activeProjectId, currentTask.id]);

  useEffect(() => {
    if (previewIndex === null) return;
    const total = extra.photos.length;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPreviewIndex(null);
      } else if (event.key === "ArrowLeft" && total > 1) {
        setPreviewIndex((prev) =>
          prev === null ? 0 : (prev - 1 + total) % total,
        );
      } else if (event.key === "ArrowRight" && total > 1) {
        setPreviewIndex((prev) => (prev === null ? 0 : (prev + 1) % total));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewIndex, extra.photos.length]);

  const openAddSubtaskModal = () => {
    setSubtaskTitle("");
    setSubtaskPriority("Trung bình");
    setSubtaskAssignee(currentTask.assignee);
    setSubtaskDueDate(currentTask.dueDate);
    setSubtaskDesc("");
    setIsSubtaskOpen(true);
  };

  const handleCreateSubtask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = subtaskTitle.trim();
    if (!title) {
      toast.error("Vui lòng nhập tên công việc con");
      return;
    }

    try {
      const key = `cm_project_tasks_v1_${activeProjectId}`;
      const raw = localStorage.getItem(key);
      const tasks = raw ? (JSON.parse(raw) as ProjectTask[]) : [currentTask];
      if (!Array.isArray(tasks)) throw new Error("Invalid task list");
      const siblings = tasks.filter(
        (task) => task.parentTaskId === currentTask.id,
      );
      const nextId =
        tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
      const subtask: ProjectTask = {
        ...currentTask,
        id: nextId,
        parentTaskId: currentTask.id,
        code: `${currentTask.code}.${siblings.length + 1}`,
        title,
        description: subtaskDesc.trim(),
        status: "Cần làm",
        priority: subtaskPriority,
        assignee: subtaskAssignee.trim() || currentTask.assignee,
        dueDate: subtaskDueDate || currentTask.dueDate,
        progress: 0,
      };
      localStorage.setItem(key, JSON.stringify([...tasks, subtask]));
      setSubtasks((current) => [...current, subtask]);
      setSubtaskTitle("");
      setSubtaskDesc("");
      setIsSubtaskOpen(false);
      toast.success(`Đã lưu công việc con ${subtask.code}`);
    } catch {
      toast.error("Không thể lưu công việc con, vui lòng thử lại");
    }
  };

  const handleToggleSubtaskDone = (subtask: ProjectTask) => {
    const isDone = subtask.status === "Hoàn thành";
    const updatedSubtask: ProjectTask = {
      ...subtask,
      status: isDone ? "Cần làm" : "Hoàn thành",
      progress: isDone ? 0 : 100,
    };

    try {
      const key = `cm_project_tasks_v1_${activeProjectId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list = JSON.parse(raw) as ProjectTask[];
        if (Array.isArray(list)) {
          localStorage.setItem(
            key,
            JSON.stringify(
              list.map((item) =>
                item.id === updatedSubtask.id ? updatedSubtask : item,
              ),
            ),
          );
        }
      }
      setSubtasks((prev) =>
        prev.map((item) =>
          item.id === updatedSubtask.id ? updatedSubtask : item,
        ),
      );
    } catch {
      toast.error("Không thể cập nhật trạng thái công việc con");
    }
  };

  const handleDeleteSubtask = (subtaskId: number, code: string) => {
    try {
      const key = `cm_project_tasks_v1_${activeProjectId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list = JSON.parse(raw) as ProjectTask[];
        if (Array.isArray(list)) {
          localStorage.setItem(
            key,
            JSON.stringify(list.filter((item) => item.id !== subtaskId)),
          );
        }
      }
      setSubtasks((prev) => prev.filter((item) => item.id !== subtaskId));
      toast.success(`Đã xóa công việc con ${code}`);
    } catch {
      toast.error("Không thể xóa công việc con");
    }
  };

  const persistTaskChange = (updated: ProjectTask) => {
    setCurrentTask(updated);
    onTaskUpdated?.(updated);

    try {
      const key = `cm_project_tasks_v1_${activeProjectId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list = JSON.parse(raw) as ProjectTask[];
        if (Array.isArray(list)) {
          const next = list.map((item) =>
            item.id === updated.id || item.code === updated.code
              ? updated
              : item,
          );
          localStorage.setItem(key, JSON.stringify(next));
        }
      }
    } catch {
      // Ignore storage errors
    }
  };

  const persistExtraChange = (nextExtra: TaskExtraState) => {
    setExtra(nextExtra);
    saveExtraState(currentTask.code, nextExtra);
  };

  const metrics = useMemo(() => {
    const totalSteps = extra.checklist.length;
    const doneSteps = extra.checklist.filter((s) => s.completed).length;
    const openSteps = totalSteps - doneSteps;

    console.assert(
      doneSteps + openSteps === totalSteps,
      "Checklist completed + open steps must equal total steps",
    );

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

  const handleSelectTaskFromSwitcher = (code: string) => {
    const found = allTasks.find((t) => t.code === code);
    if (!found) return;
    setCurrentTask(found);
    setActiveProjectId(found.projectId);
    setActiveProjectName(found.projectName);
    setActiveProjectCode(found.projectCode);
    setExtra(loadExtraState(found));
    setSubtaskFilter("all");
    setHideDoneSteps(false);
  };

  const handleProgressStepClick = (nextProgress: number) => {
    const nextStatus: TaskStatus =
      nextProgress === 100
        ? "Hoàn thành"
        : nextProgress === 0
          ? "Cần làm"
          : nextProgress >= 80
            ? "Chờ nghiệm thu"
            : "Đang thực hiện";

    persistTaskChange({
      ...currentTask,
      progress: nextProgress,
      status: nextStatus,
    });
    toast.success(`Đã cập nhật tiến độ: ${nextProgress}%`);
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

  const handleToggleChecklistStep = (stepId: number) => {
    const nowStamp = "27/10 · 09:45";
    const nextChecklist = extra.checklist.map((step) =>
      step.id === stepId
        ? {
            ...step,
            completed: !step.completed,
            completedAt: !step.completed ? nowStamp : undefined,
          }
        : step,
    );

    persistExtraChange({ ...extra, checklist: nextChecklist });

    const doneCount = nextChecklist.filter((s) => s.completed).length;
    const computedProgress =
      nextChecklist.length > 0
        ? Math.round((doneCount / nextChecklist.length) * 100)
        : currentTask.progress;
    const computedStatus: TaskStatus =
      computedProgress === 100
        ? "Hoàn thành"
        : computedProgress === 0
          ? "Cần làm"
          : computedProgress >= 75
            ? "Chờ nghiệm thu"
            : "Đang thực hiện";

    persistTaskChange({
      ...currentTask,
      progress: computedProgress,
      status: computedStatus,
    });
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
              issuedQty: !m.ready ? m.plannedQty : Math.round(m.plannedQty * 0.65),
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

  const compressImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("File read failed"));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || "");
        const img = new Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(
            1,
            maxDim / Math.max(img.width || 1, img.height || 1),
          );
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });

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
      const stamp = `${now.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} · ${now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;

      let nextId =
        extra.photos.reduce((max, p) => Math.max(max, p.id), 0) + 1;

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
      else if (previewIndex >= nextPhotos.length)
        setPreviewIndex(nextPhotos.length - 1);
    }
    toast.success("Đã xóa ảnh");
  };

  useEffect(() => {
    if (previewIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPreviewIndex((prev) =>
          prev === null || extra.photos.length === 0
            ? prev
            : (prev - 1 + extra.photos.length) % extra.photos.length,
        );
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setPreviewIndex((prev) =>
          prev === null || extra.photos.length === 0
            ? prev
            : (prev + 1) % extra.photos.length,
        );
      } else if (event.key === "Escape") {
        event.preventDefault();
        setPreviewIndex(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewIndex, extra.photos.length]);

  const activePreviewPhoto =
    previewIndex !== null ? (extra.photos[previewIndex] ?? null) : null;

  const crewMembers = useMemo(
    () =>
      TASK_CREW_ROSTER.filter(
        (m) => m.fullName.toLowerCase() !== currentTask.assignee.toLowerCase(),
      ),
    [currentTask.assignee],
  );

  const isDoneMain = currentTask.status === "Hoàn thành";
  const isOverdue = !isDoneMain && metrics.diffDays < 0;
  const isDueSoon = !isDoneMain && metrics.diffDays >= 0 && metrics.diffDays <= 2;
  const statusClass = getStatusPillClass(currentTask.status);
  const priorityClass = getPriorityPillClass(currentTask.priority);
  const progressTone =
    currentTask.progress >= 100
      ? "is-done"
      : currentTask.progress >= 50
        ? "is-mid"
        : currentTask.progress > 0
          ? "is-low"
          : "is-zero";

  return (
    <section
      className={`td-sheet ${getSheetStatusClass(currentTask.status)}`}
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

      {/* 1. Slim Single-Line Top Bar */}
      <header className="td-topbar">
        <div className="td-crumbs">
          <button
            type="button"
            className="td-back-btn"
            onClick={() => (onBack ? onBack() : navigate(-1))}
          >
            <ArrowLeft size={14} />
            Quay lại
          </button>
          <span className="td-crumb-sep">/</span>
          <Link to={`/projects/${activeProjectId}`} className="td-crumb-link">
            {activeProjectName}
          </Link>
          <span className="td-crumb-sep">/</span>
          <span className="td-code-chip td-mono">{currentTask.code}</span>
        </div>

        <div className="td-top-actions">
          <Select
            value={currentTask.code}
            onValueChange={(code) => {
              if (code) handleSelectTaskFromSwitcher(code);
            }}
          >
            <SelectTrigger
              aria-label="Chuyển nhanh hạng mục"
              className="td-dd-switcher"
            >
              <SelectValue>
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="td-dot"
                    style={{ background: getDotColor(statusClass) }}
                  />
                  <span className="td-mono font-semibold text-[#855f1b]">
                    {currentTask.code}
                  </span>
                  <span className="truncate text-[#434f59]">
                    {currentTask.title}
                  </span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="end"
              alignItemWithTrigger={false}
              sideOffset={6}
              className="td-dd-menu min-w-[320px] max-w-[420px]"
            >
              {allTasks.map((t) => (
                <SelectItem key={t.code} value={t.code} className="td-dd-item">
                  <span className="flex w-full min-w-0 items-center gap-2">
                    <span
                      className="td-dot shrink-0"
                      style={{
                        background: getDotColor(getStatusPillClass(t.status)),
                      }}
                    />
                    <span className="td-mono shrink-0 text-[11.5px] font-semibold text-[#855f1b]">
                      {t.code}
                    </span>
                    <span className="truncate">{t.title}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <button
            type="button"
            className="td-btn td-btn-secondary"
            onClick={openEditTaskModal}
          >
            <Pencil size={13} />
            Chỉnh sửa
          </button>

          <button
            type="button"
            className={`td-btn ${isDoneMain ? "td-btn-reopen" : "td-btn-primary"}`}
            onClick={handleToggleCompleteMain}
          >
            <CheckCircle2 size={14} />
            {isDoneMain ? "Mở lại" : "Hoàn thành"}
          </button>
        </div>
      </header>

      {/* 2. Calm Split Workspace: Document Left + Properties Sidebar Right */}
      <div className="td-workspace">
        <div className="td-main">
          <h1 className="td-h1">{currentTask.title}</h1>

          <div className="td-status-strip">
            <span className={`td-pill ${statusClass}`}>
              <span className="td-dot" />
              {currentTask.status}
            </span>
            <span className={`td-pill ${priorityClass}`}>
              <span className="td-dot" />
              Ưu tiên {currentTask.priority}
            </span>
            <span className="td-pill is-cat">{currentTask.category}</span>
          </div>

          <p className="td-desc">
            {currentTask.description || "Chưa có mô tả chi tiết cho hạng mục này."}
          </p>

          {/* Underline Tabs */}
          <nav className="td-tabs" aria-label="Nội dung chi tiết">
            <button
              type="button"
              className={`td-tab ${activeTab === "work" ? "is-active" : ""}`}
              onClick={() => setActiveTab("work")}
            >
              Công việc
              <span className="td-tab-badge td-num">
                {subtasks.length + extra.checklist.length}
              </span>
            </button>

            <button
              type="button"
              className={`td-tab ${activeTab === "resources" ? "is-active" : ""}`}
              onClick={() => setActiveTab("resources")}
            >
              Vật tư & Hồ sơ
              <span className="td-tab-badge td-num">
                {extra.materials.length + extra.attachments.length}
              </span>
            </button>

            <button
              type="button"
              className={`td-tab ${activeTab === "photos" ? "is-active" : ""}`}
              onClick={() => setActiveTab("photos")}
            >
              Ảnh hiện trường
              <span className="td-tab-badge td-num">{extra.photos.length}</span>
            </button>

            <button
              type="button"
              className={`td-tab ${activeTab === "logs" ? "is-active" : ""}`}
              onClick={() => setActiveTab("logs")}
            >
              Nhật ký
              <span className="td-tab-badge td-num">{extra.logs.length}</span>
            </button>
          </nav>

          {/* Tab Panel Content */}
          <div className="td-tab-panel">
            {activeTab === "work" && (() => {
              const subtaskPct =
                subtasks.length > 0
                  ? Math.round((metrics.doneSubtasks / subtasks.length) * 100)
                  : 0;
              const checklistPct =
                metrics.totalSteps > 0
                  ? Math.round((metrics.doneSteps / metrics.totalSteps) * 100)
                  : 0;
              const filteredSubtasks = subtasks.filter((s) => {
                if (subtaskFilter === "done") return s.status === "Hoàn thành";
                if (subtaskFilter === "open") return s.status !== "Hoàn thành";
                return true;
              });
              const indexedChecklist = extra.checklist.map((step, i) => ({
                step,
                order: i + 1,
              }));
              const visibleChecklist = hideDoneSteps
                ? indexedChecklist.filter(({ step }) => !step.completed)
                : indexedChecklist;

              return (
                <>
                  {/* 1. Framed Subtasks Panel */}
                  <section
                    className="td-work-panel"
                    aria-labelledby="td-subtasks-heading"
                  >
                    <header className="td-work-head">
                      <div className="td-work-title-group">
                        <h2 id="td-subtasks-heading" className="td-work-title">
                          Công việc con
                        </h2>
                        <span
                          className={`td-count-tag td-num ${
                            subtasks.length > 0 &&
                            metrics.doneSubtasks === subtasks.length
                              ? "is-complete"
                              : ""
                          }`}
                        >
                          {metrics.doneSubtasks}/{subtasks.length}
                        </span>
                      </div>

                      <div className="td-work-head-actions">
                        {subtasks.length > 0 && (
                          <div
                            className="td-filter-mini"
                            role="group"
                            aria-label="Lọc công việc con"
                          >
                            {(
                              [
                                ["all", "Tất cả"],
                                ["open", "Đang mở"],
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

                        <button
                          type="button"
                          className="td-btn td-btn-soft"
                          onClick={openAddSubtaskModal}
                        >
                          <Plus size={14} />
                          Thêm công việc con
                        </button>
                      </div>

                      {subtasks.length > 0 && subtaskPct > 0 && (
                        <span
                          className={`td-work-seam ${
                            subtaskPct === 100 ? "is-complete" : ""
                          }`}
                          style={{ width: `${subtaskPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                    </header>

                    {subtasks.length === 0 ? (
                      <div className="td-work-empty">
                        <div className="td-work-empty-inner">
                          <span>
                            Chưa có đầu việc nhỏ thuộc hạng mục{" "}
                            <strong className="td-mono">{currentTask.code}</strong>.
                          </span>
                          <button
                            type="button"
                            className="td-btn td-btn-soft"
                            onClick={openAddSubtaskModal}
                          >
                            <Plus size={13} />
                            Tạo việc đầu tiên
                          </button>
                        </div>
                      </div>
                    ) : filteredSubtasks.length === 0 ? (
                      <div className="td-work-empty">
                        <div className="td-work-empty-inner">
                          <span>Không có công việc con nào trong mục lọc này.</span>
                          <button
                            type="button"
                            className="td-btn td-btn-ghost"
                            onClick={() => setSubtaskFilter("all")}
                          >
                            Xem tất cả
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="td-work-rows">
                        {filteredSubtasks.map((subtask) => {
                          const done = subtask.status === "Hoàn thành";
                          const aTone = getAvatarTone(subtask.assignee);
                          const pClass = getPriorityPillClass(subtask.priority);
                          const isLate =
                            !done &&
                            subtask.dueDate &&
                            new Date(`${subtask.dueDate}T00:00:00`) <
                              new Date("2026-10-27T00:00:00");

                          return (
                            <div
                              key={subtask.id}
                              className={`td-work-row ${done ? "is-completed" : ""}`}
                            >
                              <div className="td-row-left">
                                <button
                                  type="button"
                                  className={`td-check ${done ? "is-done" : ""}`}
                                  onClick={() => handleToggleSubtaskDone(subtask)}
                                  aria-label={
                                    done
                                      ? `Mở lại ${subtask.title}`
                                      : `Hoàn thành ${subtask.title}`
                                  }
                                >
                                  {done && <Check size={12} strokeWidth={3} />}
                                </button>

                                <div className="td-row-text">
                                  <Link
                                    to={`/tasks/${subtask.code}`}
                                    state={{
                                      task: subtask,
                                      project: {
                                        id: activeProjectId,
                                        name: activeProjectName,
                                        projectCode: activeProjectCode,
                                      },
                                    }}
                                    className={`td-row-title is-link ${
                                      done ? "is-done" : ""
                                    }`}
                                  >
                                    {subtask.title}
                                  </Link>
                                  <div className="td-row-sub">
                                    <span className="td-mono td-row-code">
                                      {subtask.code}
                                    </span>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className="td-dot"
                                        style={{ background: getDotColor(pClass) }}
                                      />
                                      <span>{subtask.priority}</span>
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="td-meta-right">
                                <span
                                  className="hidden items-center gap-1.5 text-[12px] text-[#5d6974] sm:inline-flex"
                                  title={subtask.assignee}
                                >
                                  <span
                                    className="td-dd-avatar"
                                    style={{
                                      background: aTone.bg,
                                      color: aTone.fg,
                                    }}
                                  >
                                    {getInitials(subtask.assignee)}
                                  </span>
                                  <span className="max-w-[130px] truncate">
                                    {subtask.assignee}
                                  </span>
                                </span>

                                {subtask.dueDate && (
                                  <span
                                    className={`td-subtask-due td-num ${
                                      isLate ? "is-late" : ""
                                    }`}
                                  >
                                    {formatDateVi(subtask.dueDate)}
                                  </span>
                                )}

                                <span
                                  className={`td-pill ${getStatusPillClass(
                                    subtask.status,
                                  )}`}
                                >
                                  <span className="td-dot" />
                                  {subtask.status}
                                </span>

                                <button
                                  type="button"
                                  className="td-icon-btn is-danger"
                                  onClick={() =>
                                    handleDeleteSubtask(subtask.id, subtask.code)
                                  }
                                  aria-label={`Xóa ${subtask.title}`}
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

                  {/* 2. Framed QA/QC Checklist Ledger Panel */}
                  <section
                    className="td-work-panel"
                    aria-labelledby="td-checklist-heading"
                  >
                    <header className="td-work-head">
                      <div className="td-work-title-group">
                        <h2 id="td-checklist-heading" className="td-work-title">
                          Checklist nghiệm thu kỹ thuật
                        </h2>
                        <span
                          className={`td-count-tag td-num ${
                            metrics.totalSteps > 0 &&
                            metrics.doneSteps === metrics.totalSteps
                              ? "is-complete"
                              : ""
                          }`}
                        >
                          {metrics.doneSteps}/{metrics.totalSteps} đạt
                        </span>
                      </div>

                      <div className="td-work-head-actions">
                        {metrics.doneSteps > 0 && (
                          <button
                            type="button"
                            className="td-btn td-btn-ghost"
                            onClick={() => setHideDoneSteps((prev) => !prev)}
                          >
                            {hideDoneSteps
                              ? `Hiện tất cả (${metrics.totalSteps})`
                              : `Ẩn bước đã đạt (${metrics.doneSteps})`}
                          </button>
                        )}
                      </div>

                      {metrics.totalSteps > 0 && checklistPct > 0 && (
                        <span
                          className={`td-work-seam ${
                            checklistPct === 100 ? "is-complete" : ""
                          }`}
                          style={{ width: `${checklistPct}%` }}
                          aria-hidden="true"
                        />
                      )}
                    </header>

                    {extra.checklist.length === 0 ? (
                      <div className="td-work-empty">
                        <div className="td-work-empty-inner">
                          <span>Chưa có bước kiểm tra nghiệm thu nào.</span>
                        </div>
                      </div>
                    ) : visibleChecklist.length === 0 ? (
                      <div className="td-work-empty">
                        <div className="td-work-empty-inner">
                          <span>
                            Tất cả {metrics.totalSteps} bước nghiệm thu đã đạt yêu cầu.
                          </span>
                          <button
                            type="button"
                            className="td-btn td-btn-ghost"
                            onClick={() => setHideDoneSteps(false)}
                          >
                            Hiện lại tất cả
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="td-work-rows">
                        {visibleChecklist.map(({ step, order }) => (
                          <div
                            key={step.id}
                            className={`td-work-row ${
                              step.completed ? "is-completed" : ""
                            }`}
                          >
                            <div className="td-row-left">
                              <button
                                type="button"
                                className={`td-step-num td-num ${
                                  step.completed ? "is-done" : ""
                                }`}
                                onClick={() => handleToggleChecklistStep(step.id)}
                                aria-label={
                                  step.completed
                                    ? `Bỏ đánh dấu ${step.title}`
                                    : `Đánh dấu đạt ${step.title}`
                                }
                              >
                                {step.completed ? (
                                  <Check size={12} strokeWidth={3} />
                                ) : (
                                  order
                                )}
                              </button>
                              <div className="td-row-text">
                                <span
                                  className={`td-row-title ${
                                    step.completed ? "is-done" : ""
                                  }`}
                                >
                                  {step.title}
                                </span>
                                <div className="td-row-sub">
                                  <span>{step.inspector}</span>
                                  {step.standardRef && (
                                    <>
                                      <span>·</span>
                                      <span>{step.standardRef}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="td-meta-right">
                              {step.completed ? (
                                <span className="td-step-stamp td-num">
                                  Đạt · {step.completedAt || "Hôm nay"}
                                </span>
                              ) : (
                                <span className="td-step-pending">Chờ kiểm</span>
                              )}

                              <button
                                type="button"
                                className="td-icon-btn is-danger"
                                onClick={() => handleDeleteChecklistStep(step.id)}
                                aria-label={`Xóa ${step.title}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={handleAddChecklistStep}
                      className="td-work-footer"
                    >
                      <input
                        type="text"
                        className="td-input"
                        value={newStepTitle}
                        onChange={(e) => setNewStepTitle(e.target.value)}
                        placeholder="Thêm bước kiểm tra nghiệm thu mới (VD: Kiểm tra độ sụt bê tông)..."
                        aria-label="Thêm bước kiểm tra mới"
                      />
                      <button
                        type="submit"
                        className="td-btn td-btn-secondary td-btn-md"
                        disabled={!newStepTitle.trim()}
                      >
                        <Plus size={14} />
                        Thêm bước
                      </button>
                    </form>
                  </section>
                </>
              );
            })()}

            {activeTab === "resources" && (
              <>
                <div>
                  <div className="td-group-head">
                    <h2 className="td-group-title">
                      Vật tư & Thiết bị
                      <span
                        className={`td-count-tag td-num ${
                          extra.materials.length > 0 &&
                          extra.materials.every((m) => m.ready)
                            ? "is-complete"
                            : ""
                        }`}
                      >
                        {extra.materials.filter((m) => m.ready).length}/
                        {extra.materials.length} sẵn sàng
                      </span>
                    </h2>
                  </div>

                  <div className="td-table-wrap">
                    <table className="td-table">
                      <thead>
                        <tr>
                          <th>Hạng mục</th>
                          <th className="is-num">Thực xuất</th>
                          <th className="is-num">Định mức</th>
                          <th className="is-num">Tỷ lệ</th>
                          <th className="is-num">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extra.materials.map((mat) => {
                          const ratio =
                            mat.plannedQty > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (mat.issuedQty / mat.plannedQty) * 100,
                                  ),
                                )
                              : 0;
                          return (
                            <tr key={mat.id}>
                              <td>
                                <span className="td-row-title">{mat.name}</span>
                                <span className="td-row-sub td-mono">
                                  {mat.code}
                                </span>
                              </td>
                              <td className="is-num td-num">
                                {new Intl.NumberFormat("vi-VN").format(
                                  mat.issuedQty,
                                )}{" "}
                                <span style={{ color: "var(--td-muted)" }}>
                                  {mat.unit}
                                </span>
                              </td>
                              <td className="is-num td-num">
                                {new Intl.NumberFormat("vi-VN").format(
                                  mat.plannedQty,
                                )}{" "}
                                <span style={{ color: "var(--td-muted)" }}>
                                  {mat.unit}
                                </span>
                              </td>
                              <td className="is-num td-num">
                                <span className="td-bar-inline">
                                  <span className="td-bar-track">
                                    <span
                                      className={`td-bar-fill ${
                                        mat.ready ? "" : "is-partial"
                                      }`}
                                      style={{ width: `${ratio}%` }}
                                    />
                                  </span>
                                  <span>{ratio}%</span>
                                </span>
                              </td>
                              <td className="is-num">
                                <button
                                  type="button"
                                  onClick={() => handleToggleMaterialReady(mat.id)}
                                  className={`td-pill cursor-pointer ${
                                    mat.ready ? "is-done" : "is-review"
                                  }`}
                                >
                                  <span className="td-dot" />
                                  {mat.ready ? "Đủ" : "Chờ bổ sung"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="td-group-head">
                    <h2 className="td-group-title">
                      Bản vẽ & Hồ sơ
                      <span className="td-count-tag td-num">
                        {extra.attachments.length}
                      </span>
                    </h2>
                  </div>

                  <div className="td-rows">
                    {extra.attachments.map((doc) => (
                      <div key={doc.id} className="td-row">
                        <div className="td-row-left">
                          <FileText
                            size={16}
                            style={{
                              color: "var(--td-muted)",
                              marginTop: 2,
                              flexShrink: 0,
                            }}
                          />
                          <div className="td-row-text">
                            <span className="td-row-title">{doc.fileName}</span>
                            <span className="td-row-sub td-num">
                              {doc.version} · {doc.size} · {doc.updatedAt}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="td-btn td-btn-secondary"
                          onClick={() =>
                            toast.success(`Đang tải xuống "${doc.fileName}"`)
                          }
                        >
                          <Download size={13} />
                          Tải
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === "photos" && (
              <div>
                <div className="td-group-head">
                  <h2 className="td-group-title">
                    Ảnh hiện trường
                    <span className="td-count-tag td-num">
                      {extra.photos.length}
                    </span>
                  </h2>
                  <button
                    type="button"
                    className="td-btn td-btn-soft"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={14} />
                    Tải ảnh lên
                  </button>
                </div>

                <div className="td-photo-grid">
                  {extra.photos.map((photo, index) => (
                    <div
                      key={photo.id}
                      className="td-photo-card"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPreviewIndex(index)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPreviewIndex(index);
                        }
                      }}
                    >
                      <div className="td-photo-thumb">
                        <img src={photo.imageUrl} alt={photo.title} />
                        <div className="td-photo-overlay">
                          <span className="td-photo-badge">
                            <ZoomIn size={11} />
                            Xem
                          </span>
                          <button
                            type="button"
                            className="td-photo-del"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePhoto(photo.id);
                            }}
                            aria-label={`Xóa ảnh ${photo.title}`}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                      <div className="td-photo-cap">
                        <strong>{photo.title}</strong>
                        <span>{photo.caption}</span>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    className="td-photo-drop"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={18} />
                    <span>Thêm ảnh</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === "logs" && (
              <div>
                <form
                  onSubmit={handleAddFieldLog}
                  className="td-inline-add"
                  style={{ marginTop: 0, marginBottom: 14 }}
                >
                  <input
                    type="text"
                    className="td-input"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Ghi nhận kết quả kiểm tra hoặc ý kiến giám sát..."
                    aria-label="Nội dung nhật ký"
                  />
                  <button
                    type="submit"
                    className="td-btn td-btn-primary td-btn-md"
                    disabled={!newComment.trim()}
                  >
                    <Send size={13} />
                    Gửi
                  </button>
                </form>

                <div>
                  {extra.logs.map((log) => {
                    const tone = getAvatarTone(log.author);
                    return (
                      <div key={log.id} className="td-log-row">
                        <span
                          className="td-avatar"
                          style={{ background: tone.bg, color: tone.fg }}
                        >
                          {getInitials(log.author)}
                        </span>
                        <div className="td-log-content">
                          <div className="td-log-head">
                            <span className="td-log-author-wrap">
                              <strong>{log.author}</strong>
                              <span className="td-log-role">{log.role}</span>
                            </span>
                            <span className="td-log-time">{log.timestamp}</span>
                          </div>
                          <p>{log.content}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3. Slim Right Properties Sidebar (Color-guided controls) */}
        <aside className="td-sidebar" aria-label="Thuộc tính công việc">
          <div className="td-prop-group">
            <div className="td-prop">
              <label htmlFor="td-prop-status" className="td-prop-label">
                Trạng thái
              </label>
              <StyledSelect
                id="td-prop-status"
                value={currentTask.status}
                options={STATUS_OPTIONS}
                triggerToneClass={statusClass}
                getOptionTone={getStatusPillClass}
                onChange={(nextStatus) => {
                  const nextProg =
                    nextStatus === "Hoàn thành"
                      ? 100
                      : nextStatus === "Cần làm"
                        ? 0
                        : currentTask.progress === 0 ||
                            currentTask.progress === 100
                          ? 60
                          : currentTask.progress;
                  persistTaskChange({
                    ...currentTask,
                    status: nextStatus,
                    progress: nextProg,
                  });
                  toast.success(`Đã chuyển sang "${nextStatus}"`);
                }}
              />
            </div>

            <div className="td-prop">
              <div className="td-prop-label">
                <span>Tiến độ</span>
                <span className={`td-progress-badge td-num ${progressTone}`}>
                  {currentTask.progress}%
                </span>
              </div>
              <div className="td-progress-track">
                <span
                  className={`td-progress-fill ${
                    currentTask.progress >= 100
                      ? "is-done"
                      : currentTask.progress > 0 && currentTask.progress < 50
                        ? "is-low"
                        : ""
                  }`}
                  style={{ width: `${currentTask.progress}%` }}
                />
              </div>
              <div className="td-steps-mini">
                {PROGRESS_STEPS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    className={`td-step-mini td-num ${
                      currentTask.progress === step ? "is-active" : ""
                    }`}
                    onClick={() => handleProgressStepClick(step)}
                  >
                    {step}%
                  </button>
                ))}
              </div>
            </div>

            <div className="td-prop">
              <label htmlFor="td-prop-priority" className="td-prop-label">
                Ưu tiên
              </label>
              <StyledSelect
                id="td-prop-priority"
                value={currentTask.priority}
                options={PRIORITY_OPTIONS}
                triggerToneClass={priorityClass}
                getOptionTone={getPriorityPillClass}
                onChange={(nextPriority) => {
                  persistTaskChange({
                    ...currentTask,
                    priority: nextPriority,
                  });
                  toast.success(`Đã đổi ưu tiên sang "${nextPriority}"`);
                }}
              />
            </div>

            <div className="td-prop">
              <label htmlFor="td-prop-assignee" className="td-prop-label">
                Phụ trách
              </label>
              <AssigneeSelect
                id="td-prop-assignee"
                value={currentTask.assignee}
                options={Array.from(
                  new Set([currentTask.assignee, ...ASSIGNEE_OPTIONS]),
                )}
                onChange={(nextAssignee) => {
                  persistTaskChange({
                    ...currentTask,
                    assignee: nextAssignee,
                  });
                  toast.success(`Đã phân công cho "${nextAssignee}"`);
                }}
              />
            </div>

            <div className="td-prop">
              <label htmlFor="td-prop-due" className="td-prop-label">
                Hạn bàn giao
              </label>
              <input
                id="td-prop-due"
                type="date"
                className="td-date td-num"
                value={currentTask.dueDate}
                onChange={(e) => {
                  persistTaskChange({ ...currentTask, dueDate: e.target.value });
                  toast.success("Đã cập nhật hạn bàn giao");
                }}
              />
              <span
                className={`td-due-pill td-num ${
                  isDoneMain
                    ? "is-done"
                    : isOverdue
                      ? "is-overdue"
                      : isDueSoon
                        ? "is-soon"
                        : "is-ok"
                }`}
              >
                {isDoneMain
                  ? "Đã nghiệm thu đúng hạn"
                  : isOverdue
                    ? `Trễ ${Math.abs(metrics.diffDays)} ngày`
                    : `Còn ${metrics.diffDays} ngày`}
              </span>
            </div>
          </div>

          <div className="td-prop-divider" />

          {/* Concise Read-Only Technical Info */}
          <div className="td-prop-group">
            <div className="td-prop">
              <span className="td-prop-label">Phân loại</span>
              <span className="td-prop-val">{currentTask.category}</span>
            </div>

            <div className="td-prop">
              <span className="td-prop-label">Vị trí</span>
              <span className="td-prop-val">{extra.locationZone}</span>
            </div>

            <div className="td-prop">
              <span className="td-prop-label">Tiêu chuẩn</span>
              <span className="td-prop-val">{extra.standardCode}</span>
            </div>

            <div className="td-prop">
              <span className="td-prop-label">Tổ đội ({crewMembers.length + 1})</span>
              <button
                type="button"
                className="td-crew-toggle"
                onClick={() => setShowCrewList((prev) => !prev)}
              >
                <span className="td-avatar-stack">
                  {[currentTask.assignee, ...crewMembers.slice(0, 3).map((m) => m.fullName)].map(
                    (name) => {
                      const tone = getAvatarTone(name);
                      return (
                        <span
                          key={name}
                          className="td-avatar"
                          style={{ background: tone.bg, color: tone.fg }}
                          title={name}
                        >
                          {getInitials(name)}
                        </span>
                      );
                    },
                  )}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#68707a]">
                  {showCrewList ? "Thu gọn" : "Xem danh sách"}
                  {showCrewList ? (
                    <ChevronUp size={13} />
                  ) : (
                    <ChevronDown size={13} />
                  )}
                </span>
              </button>

              {showCrewList && (
                <div className="td-crew-drawer">
                  {crewMembers.map((member) => {
                    const tone = getAvatarTone(member.fullName);
                    return (
                      <div key={member.id} className="td-crew-item">
                        <span
                          className="td-avatar"
                          style={{ background: tone.bg, color: tone.fg }}
                        >
                          {getInitials(member.fullName)}
                        </span>
                        <div>
                          <strong>{member.fullName}</strong>
                          <span>
                            {member.role} · <code className="td-mono">{member.code}</code>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="td-prop-divider" />

          <button
            type="button"
            className="td-btn td-btn-ghost self-start"
            onClick={() => {
              persistExtraChange(buildDefaultExtra(currentTask));
              toast.success("Đã khôi phục dữ liệu mẫu");
            }}
          >
            <RotateCcw size={13} />
            Khôi phục dữ liệu mẫu
          </button>
        </aside>
      </div>

      {/* Add Subtask Modal — High-Contrast Teal Save & Cancel Buttons */}
      <Dialog open={isSubtaskOpen} onOpenChange={setIsSubtaskOpen}>
        <DialogContent className="max-w-[500px]">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>Thêm công việc con</DialogTitle>
              <code className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[12px] font-medium text-[#855f1b]">
                {currentTask.code}
              </code>
            </div>
            <DialogDescription>
              Thuộc hạng mục {currentTask.title}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleCreateSubtask}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="flex flex-col gap-4">
              <div className="td-field-group">
                <label htmlFor="td-subtask-title" className="td-field-label">
                  Tên công việc con <span className="text-[#c4242a]">*</span>
                </label>
                <input
                  id="td-subtask-title"
                  autoFocus
                  required
                  maxLength={160}
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  className="td-input w-full"
                  placeholder="VD: Kiểm tra lớp bê tông bảo vệ trục A1–A4"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="td-field-group">
                  <label
                    htmlFor="td-subtask-priority"
                    className="td-field-label"
                  >
                    Ưu tiên
                  </label>
                  <StyledSelect
                    id="td-subtask-priority"
                    value={subtaskPriority}
                    options={PRIORITY_OPTIONS}
                    getOptionTone={getPriorityPillClass}
                    onChange={(v) => setSubtaskPriority(v)}
                  />
                </div>

                <div className="td-field-group">
                  <label htmlFor="td-subtask-due" className="td-field-label">
                    Hạn hoàn thành
                  </label>
                  <input
                    id="td-subtask-due"
                    type="date"
                    className="td-date td-num"
                    value={subtaskDueDate}
                    onChange={(e) => setSubtaskDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="td-field-group">
                <label htmlFor="td-subtask-assignee" className="td-field-label">
                  Người phụ trách
                </label>
                <AssigneeSelect
                  id="td-subtask-assignee"
                  value={subtaskAssignee}
                  options={Array.from(
                    new Set([currentTask.assignee, ...ASSIGNEE_OPTIONS]),
                  )}
                  onChange={setSubtaskAssignee}
                />
              </div>

              <div className="td-field-group">
                <label htmlFor="td-subtask-desc" className="td-field-label">
                  Ghi chú <span className="font-normal text-[#5d5f60]">(tùy chọn)</span>
                </label>
                <textarea
                  id="td-subtask-desc"
                  rows={2}
                  value={subtaskDesc}
                  onChange={(e) => setSubtaskDesc(e.target.value)}
                  placeholder="Mô tả ngắn yêu cầu kỹ thuật..."
                  className="w-full rounded-[6px] border border-[#cdced1] bg-white p-2.5 text-[14px] text-[#131416] outline-none placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:ring-2 focus:ring-[#b88d3e]/20"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="td-btn td-btn-secondary td-btn-dialog"
                onClick={() => setIsSubtaskOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!subtaskTitle.trim()}
                className="td-btn td-btn-primary td-btn-dialog"
              >
                <Save size={14} />
                Lưu công việc con
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Task Modal */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>Chỉnh sửa hạng mục</DialogTitle>
              <code className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[12px] font-medium text-[#855f1b]">
                {currentTask.code}
              </code>
            </div>
            <DialogDescription>
              Cập nhật thông tin công việc và vị trí thi công.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSaveTaskModal}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="flex flex-col gap-4">
              <div className="td-field-group">
                <label htmlFor="td-edit-title" className="td-field-label">
                  Tên hạng mục <span className="text-[#c4242a]">*</span>
                </label>
                <input
                  id="td-edit-title"
                  className="td-input w-full"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="td-field-group">
                  <label htmlFor="td-edit-category" className="td-field-label">
                    Phân loại
                  </label>
                  <StyledSelect
                    id="td-edit-category"
                    value={editCategory}
                    options={CATEGORY_OPTIONS}
                    onChange={(v) => setEditCategory(v)}
                  />
                </div>

                <div className="td-field-group">
                  <label htmlFor="td-edit-priority" className="td-field-label">
                    Ưu tiên
                  </label>
                  <StyledSelect
                    id="td-edit-priority"
                    value={editPriority}
                    options={PRIORITY_OPTIONS}
                    getOptionTone={getPriorityPillClass}
                    onChange={(v) => setEditPriority(v)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="td-field-group">
                  <label htmlFor="td-edit-assignee" className="td-field-label">
                    Phụ trách
                  </label>
                  <AssigneeSelect
                    id="td-edit-assignee"
                    value={editAssignee}
                    options={Array.from(
                      new Set([editAssignee, ...ASSIGNEE_OPTIONS]),
                    )}
                    onChange={setEditAssignee}
                  />
                </div>

                <div className="td-field-group">
                  <label htmlFor="td-edit-duedate" className="td-field-label">
                    Hạn bàn giao
                  </label>
                  <input
                    id="td-edit-duedate"
                    type="date"
                    className="td-date td-num"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="td-field-group">
                <label htmlFor="td-edit-zone" className="td-field-label">
                  Vị trí thi công
                </label>
                <input
                  id="td-edit-zone"
                  className="td-input w-full"
                  value={editLocationZone}
                  onChange={(e) => setEditLocationZone(e.target.value)}
                />
              </div>

              <div className="td-field-group">
                <label htmlFor="td-edit-desc" className="td-field-label">
                  Mô tả chi tiết
                </label>
                <textarea
                  id="td-edit-desc"
                  rows={3}
                  className="w-full rounded-[6px] border border-[#cdced1] bg-white p-2.5 text-[14px] text-[#131416] outline-none placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:ring-2 focus:ring-[#b88d3e]/20"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="td-btn td-btn-secondary td-btn-dialog"
                onClick={() => setIsEditOpen(false)}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!editTitle.trim()}
                className="td-btn td-btn-primary td-btn-dialog"
              >
                <Save size={14} />
                Lưu thay đổi
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Site Photo Gallery Lightbox Modal */}
      {activePreviewPhoto && previewIndex !== null && (
        <div
          className="td-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Trình xem ảnh hiện trường"
          onClick={() => setPreviewIndex(null)}
        >
          <div
            className="td-lightbox-shell"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="td-lightbox-top">
              <div className="td-lightbox-meta">
                <span className="td-lightbox-counter td-num">
                  {previewIndex + 1} / {extra.photos.length}
                </span>
                <div className="td-lightbox-titles">
                  <strong>{activePreviewPhoto.title}</strong>
                  <span>{activePreviewPhoto.caption}</span>
                </div>
              </div>

              <div className="td-lightbox-actions">
                <button
                  type="button"
                  className="td-lightbox-icon-btn"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Tải thêm ảnh"
                >
                  <ImagePlus size={15} />
                </button>
                <button
                  type="button"
                  className="td-lightbox-icon-btn is-danger"
                  onClick={() => handleDeletePhoto(activePreviewPhoto.id)}
                  aria-label="Xóa ảnh"
                >
                  <Trash2 size={15} />
                </button>
                <button
                  type="button"
                  className="td-lightbox-icon-btn"
                  onClick={() => setPreviewIndex(null)}
                  aria-label="Đóng"
                >
                  <X size={17} />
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
                <ChevronLeft size={20} />
              </button>

              <figure className="td-lightbox-figure">
                <img
                  src={activePreviewPhoto.imageUrl}
                  alt={activePreviewPhoto.title}
                />
              </figure>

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
                <ChevronRight size={20} />
              </button>
            </div>

            <footer className="td-lightbox-strip">
              {extra.photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  className={`td-lightbox-thumb ${
                    idx === previewIndex ? "is-active" : ""
                  }`}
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
    </section>
  );
}

export default DetailTask;
