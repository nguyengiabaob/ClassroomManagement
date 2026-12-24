export interface ProjectTaskVisibleColumns {
  key: boolean;
  type: boolean;
  status: boolean;
  priority: boolean;
  assignee: boolean;
  dueDate: boolean;
  storyPoints: boolean;
}

export interface ProjectTaskVisibleStatuses {
  TODO: boolean;
  IN_PROGRESS: boolean;
  IN_REVIEW: boolean;
  DONE: boolean;
}

export type ProjectTaskDefaultPriority = "LOW" | "MEDIUM" | "HIGH";
export type ProjectTaskDefaultType = "TASK" | "STORY" | "BUG" | "EPIC";
export type ProjectTaskSortBy = "newest" | "priority" | "dueDate" | "status";

export interface ProjectTaskDisplaySettings {
  defaultView: "list" | "table";
  visibleColumns: ProjectTaskVisibleColumns;
  visibleStatuses: ProjectTaskVisibleStatuses;
  defaultPriority: ProjectTaskDefaultPriority;
  defaultType: ProjectTaskDefaultType;
  showSubtasks: boolean;
  showQuickAdd: boolean;
  sortBy: ProjectTaskSortBy;
}

export const PROJECT_TASK_SETTINGS_EVENT = "cm-project-task-settings-changed";
const GLOBAL_SETTINGS_STORAGE_KEY = "cm_app_settings_v1";

export const BASE_PROJECT_TASK_SETTINGS: ProjectTaskDisplaySettings = {
  defaultView: "list",
  visibleColumns: {
    key: true,
    type: true,
    status: true,
    priority: true,
    assignee: true,
    dueDate: true,
    storyPoints: true,
  },
  visibleStatuses: {
    TODO: true,
    IN_PROGRESS: true,
    IN_REVIEW: true,
    DONE: true,
  },
  defaultPriority: "MEDIUM",
  defaultType: "TASK",
  showSubtasks: true,
  showQuickAdd: true,
  sortBy: "newest",
};

export function getProjectTaskSettingsStorageKey(projectId: number): string {
  return `cm_project_task_settings_v1_${projectId}`;
}

function mapGlobalPriority(value: unknown): ProjectTaskDefaultPriority {
  if (typeof value !== "string") return BASE_PROJECT_TASK_SETTINGS.defaultPriority;
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  if (upper === "HIGH" || trimmed === "Cao") return "HIGH";
  if (upper === "LOW" || trimmed === "Thấp") return "LOW";
  return "MEDIUM";
}

function readGlobalTaskDefaults(
  storage?: Pick<Storage, "getItem"> | null,
): Pick<ProjectTaskDisplaySettings, "defaultView" | "defaultPriority"> {
  const store =
    storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  if (!store) {
    return {
      defaultView: BASE_PROJECT_TASK_SETTINGS.defaultView,
      defaultPriority: BASE_PROJECT_TASK_SETTINGS.defaultPriority,
    };
  }

  try {
    const raw = store.getItem(GLOBAL_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        defaultView: BASE_PROJECT_TASK_SETTINGS.defaultView,
        defaultPriority: BASE_PROJECT_TASK_SETTINGS.defaultPriority,
      };
    }
    const parsed = JSON.parse(raw) as {
      tasks?: { defaultTabView?: unknown; defaultPriority?: unknown };
    };
    const defaultView =
      parsed?.tasks?.defaultTabView === "table" ||
      parsed?.tasks?.defaultTabView === "list"
        ? parsed.tasks.defaultTabView
        : BASE_PROJECT_TASK_SETTINGS.defaultView;
    const defaultPriority = mapGlobalPriority(parsed?.tasks?.defaultPriority);
    return { defaultView, defaultPriority };
  } catch {
    return {
      defaultView: BASE_PROJECT_TASK_SETTINGS.defaultView,
      defaultPriority: BASE_PROJECT_TASK_SETTINGS.defaultPriority,
    };
  }
}

export function getDefaultProjectTaskSettings(
  storage?: Pick<Storage, "getItem"> | null,
): ProjectTaskDisplaySettings {
  const globalDefaults = readGlobalTaskDefaults(storage);
  return {
    defaultView: globalDefaults.defaultView,
    visibleColumns: { ...BASE_PROJECT_TASK_SETTINGS.visibleColumns },
    visibleStatuses: { ...BASE_PROJECT_TASK_SETTINGS.visibleStatuses },
    defaultPriority: globalDefaults.defaultPriority,
    defaultType: BASE_PROJECT_TASK_SETTINGS.defaultType,
    showSubtasks: BASE_PROJECT_TASK_SETTINGS.showSubtasks,
    showQuickAdd: BASE_PROJECT_TASK_SETTINGS.showQuickAdd,
    sortBy: BASE_PROJECT_TASK_SETTINGS.sortBy,
  };
}

export function mergeProjectTaskSettings(
  raw?: Partial<ProjectTaskDisplaySettings> | null,
  fallback?: ProjectTaskDisplaySettings,
): ProjectTaskDisplaySettings {
  const base = fallback ?? getDefaultProjectTaskSettings();
  if (!raw || typeof raw !== "object") {
    return {
      ...base,
      visibleColumns: { ...base.visibleColumns },
      visibleStatuses: { ...base.visibleStatuses },
    };
  }

  const cols = raw.visibleColumns;
  const statuses = raw.visibleStatuses;

  const defaultView =
    raw.defaultView === "table" || raw.defaultView === "list"
      ? raw.defaultView
      : base.defaultView;

  const defaultPriority =
    raw.defaultPriority === "LOW" ||
    raw.defaultPriority === "MEDIUM" ||
    raw.defaultPriority === "HIGH"
      ? raw.defaultPriority
      : base.defaultPriority;

  const defaultType =
    raw.defaultType === "TASK" ||
    raw.defaultType === "STORY" ||
    raw.defaultType === "BUG" ||
    raw.defaultType === "EPIC"
      ? raw.defaultType
      : base.defaultType;

  const sortBy =
    raw.sortBy === "newest" ||
    raw.sortBy === "priority" ||
    raw.sortBy === "dueDate" ||
    raw.sortBy === "status"
      ? raw.sortBy
      : base.sortBy;

  return {
    defaultView,
    visibleColumns: {
      key:
        typeof cols?.key === "boolean" ? cols.key : base.visibleColumns.key,
      type:
        typeof cols?.type === "boolean" ? cols.type : base.visibleColumns.type,
      status:
        typeof cols?.status === "boolean"
          ? cols.status
          : base.visibleColumns.status,
      priority:
        typeof cols?.priority === "boolean"
          ? cols.priority
          : base.visibleColumns.priority,
      assignee:
        typeof cols?.assignee === "boolean"
          ? cols.assignee
          : base.visibleColumns.assignee,
      dueDate:
        typeof cols?.dueDate === "boolean"
          ? cols.dueDate
          : base.visibleColumns.dueDate,
      storyPoints:
        typeof cols?.storyPoints === "boolean"
          ? cols.storyPoints
          : base.visibleColumns.storyPoints,
    },
    visibleStatuses: {
      TODO:
        typeof statuses?.TODO === "boolean"
          ? statuses.TODO
          : base.visibleStatuses.TODO,
      IN_PROGRESS:
        typeof statuses?.IN_PROGRESS === "boolean"
          ? statuses.IN_PROGRESS
          : base.visibleStatuses.IN_PROGRESS,
      IN_REVIEW:
        typeof statuses?.IN_REVIEW === "boolean"
          ? statuses.IN_REVIEW
          : base.visibleStatuses.IN_REVIEW,
      DONE:
        typeof statuses?.DONE === "boolean"
          ? statuses.DONE
          : base.visibleStatuses.DONE,
    },
    defaultPriority,
    defaultType,
    showSubtasks:
      typeof raw.showSubtasks === "boolean"
        ? raw.showSubtasks
        : base.showSubtasks,
    showQuickAdd:
      typeof raw.showQuickAdd === "boolean"
        ? raw.showQuickAdd
        : base.showQuickAdd,
    sortBy,
  };
}

function dispatchSettingsChanged(
  projectId: number,
  settings: ProjectTaskDisplaySettings,
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(PROJECT_TASK_SETTINGS_EVENT, {
      detail: { projectId, settings },
    }),
  );
}

export function loadProjectTaskSettings(
  projectId: number,
  storage?: Pick<Storage, "getItem"> | null,
): ProjectTaskDisplaySettings {
  const store =
    storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  const defaults = getDefaultProjectTaskSettings(store);
  if (!store) return defaults;

  try {
    const raw = store.getItem(getProjectTaskSettingsStorageKey(projectId));
    if (!raw) return defaults;
    return mergeProjectTaskSettings(
      JSON.parse(raw) as Partial<ProjectTaskDisplaySettings>,
      defaults,
    );
  } catch {
    return defaults;
  }
}

export function saveProjectTaskSettings(
  projectId: number,
  settings: Partial<ProjectTaskDisplaySettings>,
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
): ProjectTaskDisplaySettings {
  const store =
    storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  const normalized = mergeProjectTaskSettings(
    settings,
    getDefaultProjectTaskSettings(store),
  );

  if (store) {
    try {
      store.setItem(
        getProjectTaskSettingsStorageKey(projectId),
        JSON.stringify(normalized),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  dispatchSettingsChanged(projectId, normalized);
  return normalized;
}

export function resetToDefaults(
  projectId: number,
  storage?: Pick<Storage, "getItem" | "removeItem"> | null,
): ProjectTaskDisplaySettings {
  const store =
    storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  if (store) {
    try {
      store.removeItem(getProjectTaskSettingsStorageKey(projectId));
    } catch {
      // Ignore storage errors
    }
  }

  const defaults = getDefaultProjectTaskSettings(store);
  dispatchSettingsChanged(projectId, defaults);
  return defaults;
}
