import type { MaterialCategory } from "@/features/Materials/materialsService";
import type {
  TaskCategory,
  TaskPriority,
} from "@/features/Project/Detail/ProjectTasksTab";

export type SettingsSectionId =
  | "language"
  | "materials"
  | "tasks"
  | "files"
  | "mcp";

export interface MaterialsSettings {
  lowStockThresholdPct: number;
  defaultView: "table" | "cards";
  defaultCategory: MaterialCategory;
  defaultUnit: string;
  requireCocqByDefault: boolean;
}

export interface TasksSettings {
  defaultTabView: "list" | "table";
  defaultPriority: TaskPriority;
  defaultCategory: TaskCategory;
  autoSyncProgressWithStatus: boolean;
}

export interface FilesSettings {
  defaultView: "list" | "grid";
  maxUploadSizeMb: number;
  imageThumbnailPreview: boolean;
  allowedExtensions: string;
}

export interface AppSettings {
  materials: MaterialsSettings;
  tasks: TasksSettings;
  files: FilesSettings;
}

const STORAGE_KEY = "cm_app_settings_v1";

export const DEFAULT_APP_SETTINGS: AppSettings = {
  materials: {
    lowStockThresholdPct: 50,
    defaultView: "table",
    defaultCategory: "Cốt thép & Kết cấu",
    defaultUnit: "Tấn",
    requireCocqByDefault: true,
  },
  tasks: {
    defaultTabView: "list",
    defaultPriority: "Trung bình",
    defaultCategory: "Kết cấu",
    autoSyncProgressWithStatus: true,
  },
  files: {
    defaultView: "list",
    maxUploadSizeMb: 25,
    imageThumbnailPreview: true,
    allowedExtensions: ".pdf, .dwg, .dxf, .rvt, .png, .jpg, .jpeg, .xlsx, .docx",
  },
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeAppSettings(raw?: Partial<AppSettings> | null): AppSettings {
  const mat = raw?.materials;
  const task = raw?.tasks;
  const file = raw?.files;

  const normalized: AppSettings = {
    materials: {
      lowStockThresholdPct: clampNumber(
        mat?.lowStockThresholdPct,
        5,
        95,
        DEFAULT_APP_SETTINGS.materials.lowStockThresholdPct,
      ),
      defaultView:
        mat?.defaultView === "cards" || mat?.defaultView === "table"
          ? mat.defaultView
          : DEFAULT_APP_SETTINGS.materials.defaultView,
      defaultCategory:
        mat?.defaultCategory || DEFAULT_APP_SETTINGS.materials.defaultCategory,
      defaultUnit:
        typeof mat?.defaultUnit === "string" && mat.defaultUnit.trim()
          ? mat.defaultUnit.trim()
          : DEFAULT_APP_SETTINGS.materials.defaultUnit,
      requireCocqByDefault:
        typeof mat?.requireCocqByDefault === "boolean"
          ? mat.requireCocqByDefault
          : DEFAULT_APP_SETTINGS.materials.requireCocqByDefault,
    },
    tasks: {
      defaultTabView:
        task?.defaultTabView === "table" || task?.defaultTabView === "list"
          ? task.defaultTabView
          : DEFAULT_APP_SETTINGS.tasks.defaultTabView,
      defaultPriority:
        task?.defaultPriority || DEFAULT_APP_SETTINGS.tasks.defaultPriority,
      defaultCategory:
        task?.defaultCategory || DEFAULT_APP_SETTINGS.tasks.defaultCategory,
      autoSyncProgressWithStatus:
        typeof task?.autoSyncProgressWithStatus === "boolean"
          ? task.autoSyncProgressWithStatus
          : DEFAULT_APP_SETTINGS.tasks.autoSyncProgressWithStatus,
    },
    files: {
      defaultView:
        file?.defaultView === "grid" || file?.defaultView === "list"
          ? file.defaultView
          : DEFAULT_APP_SETTINGS.files.defaultView,
      maxUploadSizeMb: clampNumber(
        file?.maxUploadSizeMb,
        1,
        500,
        DEFAULT_APP_SETTINGS.files.maxUploadSizeMb,
      ),
      imageThumbnailPreview:
        typeof file?.imageThumbnailPreview === "boolean"
          ? file.imageThumbnailPreview
          : DEFAULT_APP_SETTINGS.files.imageThumbnailPreview,
      allowedExtensions:
        typeof file?.allowedExtensions === "string" &&
        file.allowedExtensions.trim()
          ? file.allowedExtensions.trim()
          : DEFAULT_APP_SETTINGS.files.allowedExtensions,
    },
  };

  console.assert(
    normalized.materials.lowStockThresholdPct >= 5 &&
      normalized.materials.lowStockThresholdPct <= 95,
    "Materials threshold must stay between 5 and 95",
  );
  return normalized;
}

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    return normalizeAppSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(next: AppSettings): AppSettings {
  const normalized = normalizeAppSettings(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function parseAllowedExtensions(raw: string): string[] {
  return raw
    .split(/[,\s;]+/)
    .map((ext) => ext.trim().toLowerCase())
    .filter(Boolean)
    .map((ext) => (ext.startsWith(".") ? ext : `.${ext}`));
}
