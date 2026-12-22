import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  computeMaterialStatus,
  loadMaterials,
  type MaterialItem,
} from "@/features/Materials/materialsService";
import {
  loadNotifications,
  NOTIFICATION_CHANGE_EVENT,
  type AppNotification,
} from "@/features/Notifications/notificationService";
import type { TaskStatus } from "@/features/Project/Detail/ProjectTasksTab";
import {
  getProjectError,
  getProjects,
  type ProjectItem,
} from "@/features/Project/projectService";
import {
  deriveProgressForStatus,
  loadAllAvailableTasks,
  PROJECT_LIST_OPTIONS,
  updateProjectTaskStorage,
  type TaskWithProject,
} from "@/features/Task/detailTaskData";
import {
  fetchEmployees,
  loadEmployeesFromStorage,
  type EmployeeItem,
} from "@/features/UserManagement/UserManagementService";

export type DashboardTimeWindow = "all" | "today" | "week";

export interface DashboardProjectOption {
  id: number;
  code: string;
  name: string;
}

export interface DashboardKpis {
  averageProgress: number | null;
  activeProjectsCount: number | null;
  totalProjectsCount: number | null;
  totalBudget: number | null;
  scopedProjectsCount: number | null;
  urgentAlertsCount: number;
  materialAlertsCount: number;
  pendingReviewTasksCount: number;
  openTasksCount: number;
  completedTasksCount: number;
  activePersonnelCount: number;
  totalPersonnelCount: number;
  attendancePct: number;
  expectedProjectPersonnel: number | null;
}

export interface DashboardDataResult {
  projects: ProjectItem[];
  scopedProjects: ProjectItem[];
  projectsTotal: number;
  projectsLoading: boolean;
  projectsError: string | null;
  allTasks: TaskWithProject[];
  scopedTasks: TaskWithProject[];
  alerts: AppNotification[];
  lowMaterials: MaterialItem[];
  employees: EmployeeItem[];
  projectOptions: DashboardProjectOption[];
  kpis: DashboardKpis;
  lastUpdated: Date;
  isRefreshing: boolean;
  refresh: () => void;
  handleTaskCreated: (created: TaskWithProject) => void;
  handleUpdateTaskStatus: (task: TaskWithProject, nextStatus: TaskStatus) => void;
}

export function formatCompactVnd(amount: number, lang: string): string {
  if (amount <= 0) return "0 ₫";
  if (amount >= 1_000_000_000) {
    const billions = amount / 1_000_000_000;
    const formatted = new Intl.NumberFormat(lang === "en" ? "en-US" : "vi-VN", {
      maximumFractionDigits: 1,
    }).format(billions);
    return lang === "en" ? `${formatted}B ₫` : `${formatted} tỷ ₫`;
  }
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const formatted = new Intl.NumberFormat(lang === "en" ? "en-US" : "vi-VN", {
      maximumFractionDigits: 1,
    }).format(millions);
    return lang === "en" ? `${formatted}M ₫` : `${formatted} tr ₫`;
  }
  return `${new Intl.NumberFormat(lang === "en" ? "en-US" : "vi-VN").format(Math.round(amount))} ₫`;
}

export function getTodayIsoDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return getTodayIsoDate(dt);
}

function matchesTimeWindow(
  task: TaskWithProject,
  timeWindow: DashboardTimeWindow,
  todayIso: string,
  weekEndIso: string,
): boolean {
  if (timeWindow === "all") return true;
  if (task.status === "Hoàn thành") return false;
  if (!task.dueDate) return false;
  if (timeWindow === "today") {
    return task.dueDate <= todayIso;
  }
  return task.dueDate <= weekEndIso;
}

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase("vi");
}

function isActiveProjectStatus(status: string): boolean {
  const norm = normalizeText(status);
  return (
    norm.includes("đang thi công") ||
    norm.includes("đang nghiệm thu") ||
    norm.includes("in progress") ||
    norm.includes("active")
  );
}

export function useDashboardData({
  projectScope,
  timeWindow,
  searchQuery,
}: {
  projectScope: string;
  timeWindow: DashboardTimeWindow;
  searchQuery: string;
}): DashboardDataResult {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [projectsTotal, setProjectsTotal] = useState(0);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [allTasks, setAllTasks] = useState<TaskWithProject[]>(() =>
    loadAllAvailableTasks(),
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadNotifications(),
  );
  const [materials, setMaterials] = useState<MaterialItem[]>(() =>
    loadMaterials(),
  );
  const [employees, setEmployees] = useState<EmployeeItem[]>(() =>
    loadEmployeesFromStorage(),
  );
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());

  const syncLocalStores = useCallback(() => {
    setAllTasks(loadAllAvailableTasks());
    setNotifications(loadNotifications());
    setMaterials(loadMaterials());
    setEmployees(loadEmployeesFromStorage());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadRemote = async () => {
      try {
        const list = await getProjects(controller.signal);
        if (!active || controller.signal.aborted) return;
        setProjects(list.data);
        setProjectsTotal(list.total ?? list.data.length);
        setProjectsError(null);
      } catch (error: unknown) {
        if (!active || controller.signal.aborted) return;
        setProjects([]);
        setProjectsTotal(0);
        setProjectsError(getProjectError(error));
      } finally {
        if (active && !controller.signal.aborted) {
          setProjectsLoading(false);
          setIsRefreshing(false);
          setLastUpdated(new Date());
        }
      }
    };

    void loadRemote();

    // Reconcile optional employee sync without blocking or failing the dashboard
    void fetchEmployees()
      .then((synced) => {
        if (active) setEmployees(synced);
      })
      .catch(() => {
        // Local storage employees already loaded
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadTick]);

  useEffect(() => {
    const handleSync = () => {
      syncLocalStores();
      setLastUpdated(new Date());
    };
    window.addEventListener(NOTIFICATION_CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(NOTIFICATION_CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [syncLocalStores]);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setProjectsLoading(true);
    setProjectsError(null);
    syncLocalStores();
    setReloadTick((tick) => tick + 1);
  }, [syncLocalStores]);

  const handleTaskCreated = useCallback(() => {
    syncLocalStores();
    setLastUpdated(new Date());
  }, [syncLocalStores]);

  const handleUpdateTaskStatus = useCallback(
    (task: TaskWithProject, nextStatus: TaskStatus) => {
      const nextProgress = deriveProgressForStatus(nextStatus, task.progress);
      const updated = updateProjectTaskStorage(task.projectId, task, (items) =>
        items.map((item) =>
          item.id === task.id || item.code === task.code
            ? { ...item, status: nextStatus, progress: nextProgress }
            : item,
        ),
      );
      if (updated) {
        syncLocalStores();
        setLastUpdated(new Date());
        toast.success(`${task.code} -> ${nextStatus}`);
      }
    },
    [syncLocalStores],
  );

  // Build unified project options from live API projects, falling back to local task projects when API fails
  const projectOptions = useMemo<DashboardProjectOption[]>(() => {
    if (projects.length > 0) {
      return projects.map((p) => ({
        id: p.id,
        code: p.projectCode,
        name: p.name,
      }));
    }
    const byCode = new Map<string, DashboardProjectOption>();
    for (const p of PROJECT_LIST_OPTIONS) {
      byCode.set(p.code, { id: p.id, code: p.code, name: p.name });
    }
    for (const t of allTasks) {
      if (!byCode.has(t.projectCode)) {
        byCode.set(t.projectCode, {
          id: t.projectId,
          code: t.projectCode,
          name: t.projectName,
        });
      }
    }
    return Array.from(byCode.values());
  }, [projects, allTasks]);

  const query = normalizeText(searchQuery);
  const todayIso = getTodayIsoDate();
  const weekEndIso = addDaysIso(todayIso, 7);

  const scopedProjects = useMemo(() => {
    return projects.filter((project) => {
      if (projectScope !== "all" && project.projectCode !== projectScope) {
        return false;
      }
      if (query) {
        const hay = normalizeText(
          `${project.name} ${project.projectCode} ${project.location} ${project.status}`,
        );
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [projects, projectScope, query]);

  const enrichedTasks = useMemo(() => {
    if (projects.length === 0) return allTasks;
    const byId = new Map(projects.map((p) => [p.id, p]));
    return allTasks.map((task) => {
      const liveProj = byId.get(task.projectId);
      if (!liveProj) return task;
      return {
        ...task,
        projectCode: liveProj.projectCode,
        projectName: liveProj.name,
      };
    });
  }, [allTasks, projects]);

  const topLevelTasks = useMemo(
    () => enrichedTasks.filter((task) => !task.parentTaskId),
    [enrichedTasks],
  );

  const scopedTasks = useMemo(() => {
    return topLevelTasks
      .filter((task) => {
        if (projectScope !== "all" && task.projectCode !== projectScope) {
          return false;
        }
        if (!matchesTimeWindow(task, timeWindow, todayIso, weekEndIso)) {
          return false;
        }
        if (query) {
          const hay = normalizeText(
            `${task.code} ${task.title} ${task.assignee} ${task.projectName} ${task.category} ${task.status}`,
          );
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aDone = a.status === "Hoàn thành" ? 1 : 0;
        const bDone = b.status === "Hoàn thành" ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (a.dueDate || "9999-99-99").localeCompare(
          b.dueDate || "9999-99-99",
        );
      });
  }, [topLevelTasks, projectScope, timeWindow, todayIso, weekEndIso, query]);

  const lowMaterials = useMemo(() => {
    return materials.filter((mat) => {
      if (projectScope !== "all" && mat.projectCode !== projectScope) {
        return false;
      }
      const status = computeMaterialStatus(mat);
      return status === "Chờ giao" || status === "Sắp hết";
    });
  }, [materials, projectScope]);

  const alerts = useMemo(() => {
    return notifications.filter((item) => {
      if (item.severity !== "urgent" && item.severity !== "warning") {
        return false;
      }
      if (
        projectScope !== "all" &&
        item.projectCode &&
        item.projectCode !== projectScope
      ) {
        return false;
      }
      if (query) {
        const hay = normalizeText(
          `${item.title} ${item.detail} ${item.projectCode ?? ""}`,
        );
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [notifications, projectScope, query]);

  const kpis = useMemo<DashboardKpis>(() => {
    const projectsUnavailable = Boolean(projectsError);

    let averageProgress: number | null = null;
    let activeProjectsCount: number | null = null;
    let totalProjectsCount: number | null = null;
    let totalBudget: number | null = null;
    let scopedProjectsCount: number | null = null;
    let expectedProjectPersonnel: number | null = null;

    if (!projectsUnavailable && !projectsLoading) {
      scopedProjectsCount = scopedProjects.length;
      totalProjectsCount =
        projectScope === "all" && !query ? projectsTotal : scopedProjects.length;
      activeProjectsCount = scopedProjects.filter((p) =>
        isActiveProjectStatus(p.status),
      ).length;
      totalBudget = scopedProjects.reduce((sum, p) => sum + p.budget, 0);
      expectedProjectPersonnel = scopedProjects.reduce(
        (sum, p) => sum + p.expectedPersonnel,
        0,
      );
      averageProgress =
        scopedProjects.length > 0
          ? Math.round(
              scopedProjects.reduce((sum, p) => sum + p.progress, 0) /
                scopedProjects.length,
            )
          : 0;

      console.assert(
        averageProgress >= 0 && averageProgress <= 100,
        "Dashboard average progress must stay in [0, 100]",
      );
      console.assert(
        activeProjectsCount <= scopedProjects.length,
        "Active projects count cannot exceed scoped projects",
      );
    }

    const completedTasksCount = scopedTasks.filter(
      (t) => t.status === "Hoàn thành",
    ).length;
    const openTasksCount = scopedTasks.length - completedTasksCount;
    const pendingReviewTasksCount = scopedTasks.filter(
      (t) => t.status === "Chờ nghiệm thu",
    ).length;

    const scopedEmployees =
      projectScope === "all"
        ? employees
        : employees.filter((emp) => {
            const matchOpt = projectOptions.find((p) => p.code === projectScope);
            if (!matchOpt) return true;
            const shortName = normalizeText(matchOpt.name.split("·")[0] || matchOpt.name);
            return normalizeText(emp.projectAssignment).includes(shortName);
          });

    const totalPersonnelCount = scopedEmployees.length;
    const activePersonnelCount = scopedEmployees.filter(
      (e) => e.status === "Đang làm việc" || e.status === "Đi công tác",
    ).length;
    const attendancePct =
      totalPersonnelCount > 0
        ? Math.round((activePersonnelCount / totalPersonnelCount) * 100)
        : 0;

    console.assert(
      openTasksCount + completedTasksCount === scopedTasks.length,
      "Open + completed tasks must equal scoped tasks total",
    );
    console.assert(
      activePersonnelCount <= totalPersonnelCount,
      "Active personnel cannot exceed total personnel",
    );

    return {
      averageProgress,
      activeProjectsCount,
      totalProjectsCount,
      totalBudget,
      scopedProjectsCount,
      urgentAlertsCount: alerts.length,
      materialAlertsCount: lowMaterials.length,
      pendingReviewTasksCount,
      openTasksCount,
      completedTasksCount,
      activePersonnelCount,
      totalPersonnelCount,
      attendancePct,
      expectedProjectPersonnel,
    };
  }, [
    projectsError,
    projectsLoading,
    scopedProjects,
    projectScope,
    query,
    projectsTotal,
    scopedTasks,
    employees,
    projectOptions,
    alerts.length,
    lowMaterials.length,
  ]);

  return {
    projects,
    scopedProjects,
    projectsTotal,
    projectsLoading,
    projectsError,
    allTasks: enrichedTasks,
    scopedTasks,
    alerts,
    lowMaterials,
    employees,
    projectOptions,
    kpis,
    lastUpdated,
    isRefreshing,
    refresh,
    handleTaskCreated,
    handleUpdateTaskStatus,
  };
}
