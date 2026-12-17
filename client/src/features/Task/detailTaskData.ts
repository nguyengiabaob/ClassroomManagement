import type {
  ProjectTask,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "@/features/Project/Detail/ProjectTasksTab";
import { loadAppSettings } from "@/features/Settings/settingsService";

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
  title?: string;
  fileName: string;
  version: string;
  category?: string;
  size: string;
  updatedAt: string;
  dataUrl?: string;
}

export interface TaskPhotoEvidence {
  id: number;
  title: string;
  caption: string;
  imageUrl: string;
}

export interface TaskExtraState {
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

export interface TaskWithProject extends ProjectTask {
  projectId: number;
  projectName: string;
  projectCode: string;
}

export interface TaskCrewMember {
  id: number;
  code: string;
  fullName: string;
  role: string;
  shift: string;
}

export const DEFAULT_TASKS: TaskWithProject[] = [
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

export const DEFAULT_SUBTASKS: TaskWithProject[] = [
  {
    id: 101,
    projectId: 1,
    projectCode: "HZ-2026",
    projectName: "Chung cư Horizon Tower · Quận 2",
    parentTaskId: 1,
    code: "HZ-T01.1",
    title: "Kiểm tra cao độ đáy móng & tim cọc khoan nhồi Block A",
    description: "",
    category: "Kết cấu",
    status: "Hoàn thành",
    priority: "Cao",
    assignee: "KS. Vũ Hoàng Long",
    dueDate: "2026-10-25",
    progress: 100,
  },
  {
    id: 102,
    projectId: 1,
    projectCode: "HZ-2026",
    projectName: "Chung cư Horizon Tower · Quận 2",
    parentTaskId: 1,
    code: "HZ-T01.2",
    title: "Buộc thép đai tăng cường D16 quanh cổ cột trục B4",
    description: "",
    category: "Kết cấu",
    status: "Đang thực hiện",
    priority: "Cao",
    assignee: "Tổ trưởng Đặng Quốc Khánh",
    dueDate: "2026-10-28",
    progress: 55,
  },
  {
    id: 103,
    projectId: 1,
    projectCode: "HZ-2026",
    projectName: "Chung cư Horizon Tower · Quận 2",
    parentTaskId: 2,
    code: "HZ-T02.1",
    title: "Thử áp lực tuyến ống cấp nước đứng 10 bar trong 60 phút",
    description: "",
    category: "Hệ thống M&E",
    status: "Chờ nghiệm thu",
    priority: "Cao",
    assignee: "KS. Lê Minh Hiếu",
    dueDate: "2026-11-03",
    progress: 80,
  },
];

export const STATUS_OPTIONS: TaskStatus[] = [
  "Cần làm",
  "Đang thực hiện",
  "Chờ nghiệm thu",
  "Hoàn thành",
];

export const PRIORITY_OPTIONS: TaskPriority[] = ["Cao", "Trung bình", "Thấp"];

export const CATEGORY_OPTIONS: TaskCategory[] = [
  "Kết cấu",
  "Hệ thống M&E",
  "Hoàn thiện",
  "An toàn HSE",
  "Pháp lý & Hồ sơ",
];

export const ASSIGNEE_OPTIONS = [
  "KS. Nguyễn Văn Nam",
  "KS. Lê Minh Hiếu",
  "KS. Trần Đình Tú",
  "KTS. Phạm Thu Hà",
  "Tổ trưởng Đặng Quốc Khánh",
  "KS. Vũ Hoàng Long",
];

export const TASK_CREW_ROSTER: TaskCrewMember[] = [
  { id: 1, code: "CF-NV04", fullName: "Đặng Quốc Khánh", role: "Tổ trưởng cốt thép", shift: "Ca ngày" },
  { id: 2, code: "CF-NV06", fullName: "KS. Vũ Hoàng Long", role: "Trắc đạc & QA/QC", shift: "Ca ngày" },
  { id: 3, code: "CF-NV02", fullName: "KS. Lê Minh Hiếu", role: "Phối hợp M&E", shift: "Ca ngày" },
  { id: 4, code: "CF-NV03", fullName: "KS. Trần Đình Tú", role: "Giám sát HSE", shift: "Ca ngày" },
  { id: 5, code: "CF-NV05", fullName: "KTS. Phạm Thu Hà", role: "Hồ sơ Shopdrawing", shift: "Ca ngày" },
  { id: 6, code: "CF-CN08", fullName: "Nguyễn Hữu Phước", role: "Hàn & Lắp dựng", shift: "Ca ngày" },
];

const AVATAR_TONES = [
  { bg: "#f6ebd5", fg: "#6d4d13" },
  { bg: "#e8f0fb", fg: "#1b4478" },
  { bg: "#ecfdf5", fg: "#065f46" },
  { bg: "#eef2e6", fg: "#33541c" },
  { bg: "#fcebe9", fg: "#7f2326" },
  { bg: "#eef0f3", fg: "#38414a" },
];

export function getAvatarTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 997;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function getExtraStorageKey(taskCode: string) {
  return `cm_task_detail_v2_${taskCode.toUpperCase()}`;
}

export function buildDefaultExtra(task: ProjectTask): TaskExtraState {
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
    equipmentUsed: isME ? "Bơm thử áp 16 Bar" : "Máy toàn đạc Leica TS07",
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
        title: "Bản vẽ shopdrawing thép & định vị đài móng",
        fileName: `Shopdrawing-${task.code}-Rev03.pdf`,
        version: "Rev.03",
        category: "Bản vẽ kỹ thuật",
        size: "4.8 MB",
        updatedAt: "22/10/2026",
      },
      {
        id: 2,
        title: "Biên bản kiểm tra & nghiệm thu nội bộ",
        fileName: `Bien-ban-nghiem-thu-${task.code}.docx`,
        version: "QA/QC",
        category: "Biên bản",
        size: "640 KB",
        updatedAt: "25/10/2026",
      },
      {
        id: 3,
        title: "Chứng chỉ xuất xưởng & thí nghiệm vật liệu (CO/CQ)",
        fileName: "Chung-chi-CO-CQ-Dot3.pdf",
        version: "CO/CQ",
        category: "Hồ sơ vật tư",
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

export function loadExtraState(task: ProjectTask): TaskExtraState {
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

export function saveExtraState(taskCode: string, state: TaskExtraState) {
  try {
    localStorage.setItem(getExtraStorageKey(taskCode), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadProjectSubtasks(projectId: number, parentTaskId: number): ProjectTask[] {
  try {
    const key = `cm_project_tasks_v1_${projectId}`;
    const raw = localStorage.getItem(key);
    if (!raw) {
      const seededTasks = DEFAULT_TASKS.filter((t) => t.projectId === projectId);
      const seededSubs = DEFAULT_SUBTASKS.filter((s) => s.projectId === projectId);
      const combined = [...seededTasks, ...seededSubs];
      if (combined.length > 0) {
        localStorage.setItem(key, JSON.stringify(combined));
      }
      return seededSubs.filter((task) => task.parentTaskId === parentTaskId);
    }
    const parsed = JSON.parse(raw) as ProjectTask[];
    return Array.isArray(parsed)
      ? parsed.filter((task) => task.parentTaskId === parentTaskId)
      : [];
  } catch {
    return [];
  }
}

export function updateProjectTaskStorage(
  projectId: number,
  fallbackTask: ProjectTask,
  updater: (tasks: ProjectTask[]) => ProjectTask[],
): boolean {
  try {
    const key = `cm_project_tasks_v1_${projectId}`;
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as ProjectTask[]) : [fallbackTask];
    if (!Array.isArray(parsed)) return false;
    localStorage.setItem(key, JSON.stringify(updater(parsed)));
    return true;
  } catch {
    return false;
  }
}

export const PROJECT_LIST_OPTIONS: Array<{
  id: number;
  name: string;
  code: string;
}> = [
  { id: 1, name: "Chung cư Horizon Tower · Quận 2", code: "HZ-2026" },
  { id: 2, name: "TTTM Green Plaza · Quận 1", code: "GP-2026" },
];

const DEFAULT_PROJECT_META: Record<number, { name: string; code: string }> = {
  1: { name: "Chung cư Horizon Tower · Quận 2", code: "HZ-2026" },
  2: { name: "TTTM Green Plaza · Quận 1", code: "GP-2026" },
};

export function ensureDefaultTaskStorage() {
  try {
    for (const proj of PROJECT_LIST_OPTIONS) {
      const key = `cm_project_tasks_v1_${proj.id}`;
      if (!localStorage.getItem(key)) {
        const seeded = [...DEFAULT_TASKS, ...DEFAULT_SUBTASKS].filter(
          (item) => item.projectId === proj.id,
        );
        if (seeded.length > 0) {
          localStorage.setItem(key, JSON.stringify(seeded));
        }
      }
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function findTaskInProjectStorage(
  projectId: number,
  taskId?: number,
  taskCode?: string,
): ProjectTask | null {
  try {
    const raw = localStorage.getItem(`cm_project_tasks_v1_${projectId}`);
    const parsed = raw ? (JSON.parse(raw) as ProjectTask[]) : null;
    if (Array.isArray(parsed)) {
      const found = parsed.find(
        (item) =>
          (taskId !== undefined && item.id === taskId) ||
          (taskCode && item.code.toLowerCase() === taskCode.toLowerCase()),
      );
      if (found) return found;
    }
  } catch {
    // Ignore storage read errors
  }

  const defaults = [...DEFAULT_TASKS, ...DEFAULT_SUBTASKS].filter(
    (item) => item.projectId === projectId,
  );
  return (
    defaults.find(
      (item) =>
        (taskId !== undefined && item.id === taskId) ||
        (taskCode && item.code.toLowerCase() === taskCode.toLowerCase()),
    ) ?? null
  );
}

export function findParentTask(
  projectId: number,
  parentTaskId?: number,
): ProjectTask | null {
  if (!parentTaskId) return null;
  return findTaskInProjectStorage(projectId, parentTaskId);
}

export function loadAllAvailableTasks(): TaskWithProject[] {
  ensureDefaultTaskStorage();
  const collected: TaskWithProject[] = [];

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("cm_project_tasks_v1_")) continue;
      const pid = Number(key.replace("cm_project_tasks_v1_", "")) || 1;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const fallbackMeta = DEFAULT_PROJECT_META[pid];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && "code" in item) {
            const t = item as ProjectTask;
            collected.push({
              ...t,
              projectId: pid,
              projectCode: fallbackMeta?.code ?? (t.code.split("-")[0] || `PRJ-${pid}`),
              projectName: fallbackMeta?.name ?? `Dự án #${pid}`,
            });
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const list =
    collected.length > 0 ? collected : [...DEFAULT_TASKS, ...DEFAULT_SUBTASKS];
  return list.sort((a, b) => a.projectId - b.projectId || a.id - b.id);
}

export function formatDateVi(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatShortDateVi(dateStr: string): string {
  if (!dateStr) return "—";
  const parts = dateStr.split("-");
  if (parts.length < 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export function formatShortName(fullName: string): string {
  const clean = fullName.replace(/^(KS\.|KTS\.|TS\.|Tổ trưởng)\s*/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return clean || fullName;
  return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
}

export function deriveStatusFromProgress(nextProgress: number): TaskStatus {
  if (nextProgress === 100) return "Hoàn thành";
  if (nextProgress === 0) return "Cần làm";
  if (nextProgress >= 75) return "Chờ nghiệm thu";
  return "Đang thực hiện";
}

export function deriveProgressForStatus(
  nextStatus: TaskStatus,
  currentProgress: number,
): number {
  if (!loadAppSettings().tasks.autoSyncProgressWithStatus) {
    return currentProgress;
  }
  switch (nextStatus) {
    case "Hoàn thành":
      return 100;
    case "Cần làm":
      return 0;
    case "Chờ nghiệm thu":
      return currentProgress >= 75 && currentProgress < 100
        ? currentProgress
        : 85;
    case "Đang thực hiện":
      return currentProgress === 0 || currentProgress === 100
        ? 45
        : currentProgress;
  }
}

export function getStatusDotColor(status: TaskStatus): string {
  switch (status) {
    case "Hoàn thành":
      return "#059669";
    case "Đang thực hiện":
      return "#b88d3e";
    case "Chờ nghiệm thu":
      return "#d97706";
    default:
      return "#64748b";
  }
}

export function getStatusPillClass(status: TaskStatus): string {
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

export function getPriorityPillClass(priority: TaskPriority): string {
  switch (priority) {
    case "Cao":
      return "is-high";
    case "Trung bình":
      return "is-medium";
    default:
      return "is-low";
  }
}

export function getPriorityDotColor(priority: TaskPriority): string {
  switch (priority) {
    case "Cao":
      return "#dc2626";
    case "Trung bình":
      return "#d97706";
    default:
      return "#64748b";
  }
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().split(".");
  if (parts.length < 2) return "FILE";
  const ext = parts[parts.length - 1]?.toUpperCase() || "FILE";
  return ext.slice(0, 5);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("File read failed"));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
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
}
