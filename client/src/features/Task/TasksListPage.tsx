import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Eye,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import type {
  TaskCategory,
  TaskStatus,
} from "@/features/Project/Detail/ProjectTasksTab";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import {
  CATEGORY_OPTIONS,
  deriveProgressForStatus,
  formatDateVi,
  getAvatarTone,
  getPriorityDotColor,
  getStatusPillClass,
  loadAllAvailableTasks,
  PRIORITY_OPTIONS,
  PROJECT_LIST_OPTIONS,
  STATUS_OPTIONS,
  updateProjectTaskStorage,
  type TaskWithProject,
} from "./detailTaskData";
import { CreateTaskDialog } from "./CreateTaskDialog";
import { TaskStatusDialog } from "./TaskStatusDialog";
import "./detailTask.css";

type StatusTab = "Tất cả" | TaskStatus;

const STATUS_TABS: StatusTab[] = ["Tất cả", ...STATUS_OPTIONS];

function getStatusTabMeta(tab: StatusTab) {
  switch (tab) {
    case "Cần làm":
      return { tone: "todo", icon: Circle, dot: "#475569", trackClass: "is-todo" };
    case "Đang thực hiện":
      return { tone: "progress", icon: Clock, dot: "#2563eb", trackClass: "is-progress" };
    case "Chờ nghiệm thu":
      return { tone: "review", icon: Eye, dot: "#d97706", trackClass: "is-review" };
    case "Hoàn thành":
      return { tone: "done", icon: CheckCircle2, dot: "#059669", trackClass: "is-done" };
    default:
      return { tone: "all", icon: Layers, dot: "#b88d3e", trackClass: "is-progress" };
  }
}

function getCategoryPillClass(category: TaskCategory): string {
  switch (category) {
    case "Kết cấu":
      return "is-cat-structure";
    case "Hệ thống M&E":
      return "is-cat-me";
    case "Hoàn thiện":
      return "is-cat-finishing";
    case "An toàn HSE":
      return "is-cat-hse";
    case "Pháp lý & Hồ sơ":
      return "is-cat-legal";
  }
}

export function TasksListPage() {
  const navigate = useNavigate();

  const [allTasks, setAllTasks] = useState<TaskWithProject[]>(() =>
    loadAllAvailableTasks(),
  );
  const [statusTab, setStatusTab] = useState<StatusTab>("Tất cả");
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isFilterOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        filterContainerRef.current &&
        !filterContainerRef.current.contains(event.target as Node)
      ) {
        setIsFilterOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsFilterOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFilterOpen]);

  // Create Task & Status Dialog State
  const [statusTargetTask, setStatusTargetTask] =
    useState<TaskWithProject | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { topLevelTasks, subtaskSummaryMap } = useMemo(() => {
    const topLevel: TaskWithProject[] = [];
    const subMap = new Map<string, { total: number; done: number }>();

    for (const item of allTasks) {
      if (item.parentTaskId) {
        const key = `${item.projectId}:${item.parentTaskId}`;
        const prev = subMap.get(key) ?? { total: 0, done: 0 };
        subMap.set(key, {
          total: prev.total + 1,
          done: prev.done + (item.status === "Hoàn thành" ? 1 : 0),
        });
      } else {
        topLevel.push(item);
      }
    }
    return { topLevelTasks: topLevel, subtaskSummaryMap: subMap };
  }, [allTasks]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusTab, number> = {
      "Tất cả": topLevelTasks.length,
      "Cần làm": 0,
      "Đang thực hiện": 0,
      "Chờ nghiệm thu": 0,
      "Hoàn thành": 0,
    };
    for (const t of topLevelTasks) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
    }
    console.assert(
      counts["Cần làm"] +
        counts["Đang thực hiện"] +
        counts["Chờ nghiệm thu"] +
        counts["Hoàn thành"] ===
        counts["Tất cả"],
      "Task status counts must sum to total tasks",
    );
    return counts;
  }, [topLevelTasks]);

  const projectChoices = useMemo(() => {
    const map = new Map<number, { id: number; name: string; code: string }>();
    for (const p of PROJECT_LIST_OPTIONS) map.set(p.id, p);
    for (const t of topLevelTasks) {
      if (!map.has(t.projectId)) {
        map.set(t.projectId, {
          id: t.projectId,
          name: t.projectName,
          code: t.projectCode,
        });
      }
    }
    return Array.from(map.values());
  }, [topLevelTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topLevelTasks.filter((t) => {
      if (statusTab !== "Tất cả" && t.status !== statusTab) return false;
      if (projectFilter !== "all" && String(t.projectId) !== projectFilter) {
        return false;
      }
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (categoryFilter !== "all" && t.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${t.code} ${t.title} ${t.assignee} ${t.projectName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    topLevelTasks,
    statusTab,
    projectFilter,
    priorityFilter,
    categoryFilter,
    searchQuery,
  ]);

  const activeFilterCount =
    (projectFilter !== "all" ? 1 : 0) +
    (priorityFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0);

  const resetAllFilters = () => {
    setProjectFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
  };

  const buildTaskNavState = (task: TaskWithProject) => ({
    task,
    project: {
      id: task.projectId,
      name: task.projectName,
      projectCode: task.projectCode,
    },
  });

  const handleOpenTask = (task: TaskWithProject) => {
    navigate(`/tasks/${task.code}`, { state: buildTaskNavState(task) });
  };

  const handleQuickStatusUpdate = (nextStatus: TaskStatus) => {
    if (!statusTargetTask) return;
    const nextProgress = deriveProgressForStatus(
      nextStatus,
      statusTargetTask.progress,
    );
    const updatedTask: TaskWithProject = {
      ...statusTargetTask,
      status: nextStatus,
      progress: nextProgress,
    };

    updateProjectTaskStorage(
      statusTargetTask.projectId,
      statusTargetTask,
      (list) =>
        list.map((item) =>
          item.id === statusTargetTask.id
            ? { ...item, status: nextStatus, progress: nextProgress }
            : item,
        ),
    );
    setAllTasks((prev) =>
      prev.map((item) =>
        item.projectId === updatedTask.projectId && item.id === updatedTask.id
          ? updatedTask
          : item,
      ),
    );
    toast.success(`Đã chuyển ${updatedTask.code} sang "${nextStatus}"`);
    setStatusTargetTask(null);
  };

  const renderStatusPill = (task: TaskWithProject, extraClass = "") => (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setStatusTargetTask(task);
      }}
      className={`td-pill td-pill-interactive ${extraClass} ${getStatusPillClass(task.status)}`.trim()}
      title="Nhấn để cập nhật trạng thái"
      aria-label={`Cập nhật trạng thái ${task.code}: ${task.status}`}
    >
      <span
        className="td-dot"
        style={{ backgroundColor: getStatusTabMeta(task.status).dot }}
        aria-hidden="true"
      />
      {task.status}
    </button>
  );

  return (
    <section className="td-sheet tl-sheet" aria-label="Danh sách công việc">
      {/* Header */}
      <header className="td-header-wrap">
        <div className="td-hero-row">
          <div className="td-hero-copy tl-title-row">
            <span className="tl-title-mark" aria-hidden="true">
              <ClipboardCheck size={18} />
            </span>
            <div className="min-w-0">
              <h1 className="td-title">Danh sách công việc</h1>
              <p className="td-desc">
                Theo dõi tiến độ, kiểm tra QA/QC và mở chi tiết từng hạng mục
                trên công trường.
              </p>
            </div>
          </div>

          <div className="td-hero-cta">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="td-primary-btn td-action-btn"
            >
              <Plus size={15} />
              <span>Tạo công việc</span>
            </button>
          </div>
        </div>
      </header>

      {/* Body inside sheet */}
      <div className="td-main">
        {/* Color-Coded Status Tabs Strip */}
        <div
          className="tl-status-tabs"
          role="tablist"
          aria-label="Lọc theo trạng thái"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab;
            const meta = getStatusTabMeta(tab);
            const TabIcon = meta.icon;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                data-tone={meta.tone}
                aria-selected={active}
                className={`tl-status-tab ${active ? "is-active" : ""}`}
                onClick={() => setStatusTab(tab)}
              >
                <span className="tl-status-tab-head">
                  <span className="tl-status-tab-label">{tab}</span>
                  <span className="tl-status-tab-icon" aria-hidden="true">
                    <TabIcon size={13} />
                  </span>
                </span>
                <span className="tl-status-tab-count td-num">
                  {statusCounts[tab]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filters Toolbar */}
        <div className="tl-toolbar">
          <div className="tl-search-wrap">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6b6b6b]"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã, tên công việc, phụ trách..."
              className="h-9 border-[#d4d1c9] bg-white pl-9 text-[13.5px]"
              aria-label="Tìm kiếm công việc"
            />
          </div>

          <div className="tl-toolbar-right">
            <span className="td-num text-[13px] whitespace-nowrap text-[#6b6b6b]">
              {filteredTasks.length} hạng mục
            </span>

            <div className="flex items-center gap-2">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap text-[#6d4d13] hover:bg-[#f6ebd5]"
                >
                  <X size={13} />
                  <span>Xóa lọc</span>
                </button>
              )}

              <div className="relative" ref={filterContainerRef}>
                <button
                  type="button"
                  onClick={() => setIsFilterOpen((prev) => !prev)}
                  aria-expanded={isFilterOpen}
                  aria-haspopup="dialog"
                  className={`tl-filter-btn ${
                    isFilterOpen || activeFilterCount > 0 ? "is-active" : ""
                  }`}
                >
                  <SlidersHorizontal size={14} />
                  <span>Bộ lọc</span>
                  {activeFilterCount > 0 && (
                    <span className="tl-filter-count td-num">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {isFilterOpen && (
                  <div
                    className="tl-filter-popover"
                    data-ui
                    role="dialog"
                    aria-label="Bộ lọc công việc"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[13px] font-semibold text-[#111111]">
                        Bộ lọc hạng mục
                      </span>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="text-xs font-medium text-[#6d4d13] hover:underline"
                        >
                          Đặt lại
                        </button>
                      )}
                    </div>

                    <div className="tl-filter-group">
                      <span className="tl-filter-group-label">Dự án</span>
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => setProjectFilter("all")}
                          className={`tl-filter-chip w-full justify-between ${
                            projectFilter === "all" ? "is-selected" : ""
                          }`}
                        >
                          <span>Tất cả dự án</span>
                          {projectFilter === "all" && <Check size={13} />}
                        </button>
                        {projectChoices.map((proj) => {
                          const selected = projectFilter === String(proj.id);
                          return (
                            <button
                              key={proj.id}
                              type="button"
                              onClick={() => setProjectFilter(String(proj.id))}
                              className={`tl-filter-chip w-full justify-between ${
                                selected ? "is-selected" : ""
                              }`}
                            >
                              <span className="truncate">{proj.name}</span>
                              {selected && (
                                <Check size={13} className="shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="tl-filter-group">
                      <span className="tl-filter-group-label">Mức ưu tiên</span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPriorityFilter("all")}
                          className={`tl-filter-chip ${
                            priorityFilter === "all" ? "is-selected" : ""
                          }`}
                        >
                          Mọi mức
                        </button>
                        {PRIORITY_OPTIONS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPriorityFilter(p)}
                            className={`tl-filter-chip ${
                              priorityFilter === p ? "is-selected" : ""
                            }`}
                          >
                            <span
                              className="td-dot"
                              style={{
                                backgroundColor: getPriorityDotColor(p),
                              }}
                            />
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="tl-filter-group">
                      <span className="tl-filter-group-label">Phân loại</span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCategoryFilter("all")}
                          className={`tl-filter-chip ${
                            categoryFilter === "all" ? "is-selected" : ""
                          }`}
                        >
                          Tất cả
                        </button>
                        {CATEGORY_OPTIONS.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setCategoryFilter(cat)}
                            className={`tl-filter-chip ${
                              categoryFilter === cat ? "is-selected" : ""
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredTasks.length === 0 ? (
          <div className="td-empty-wrap flex flex-col items-center justify-center rounded-lg border border-dashed border-[#e6e4de] px-4 py-10 text-center">
            <p className="text-sm font-medium text-[#111111]">
              Không tìm thấy công việc phù hợp bộ lọc.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusTab("Tất cả");
                resetAllFilters();
                setSearchQuery("");
              }}
              className="mt-2 text-[13px] font-medium text-[#6d4d13] hover:underline"
            >
              Xóa bộ lọc để xem toàn bộ
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table (5 spacious columns; full-width title above clean metadata) */}
            <div className="td-table-wrap tl-desktop-table">
              <table className="td-table">
                <thead>
                  <tr>
                    <th>Hạng mục công việc</th>
                    <th>Phụ trách</th>
                    <th className="is-num">Tiến độ</th>
                    <th className="is-num">Hạn</th>
                    <th className="is-num">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((task) => {
                    const tone = getAvatarTone(task.assignee);
                    const subSummary = subtaskSummaryMap.get(
                      `${task.projectId}:${task.id}`,
                    );
                    const isDone = task.status === "Hoàn thành";
                    const isOverdue =
                      !isDone && task.dueDate && task.dueDate < "2026-10-27";

                    return (
                      <tr
                        key={`${task.projectId}:${task.id}`}
                        className="tl-row cursor-pointer"
                        onClick={(event) => {
                          if (
                            event.target instanceof HTMLElement &&
                            event.target.closest("a, button")
                          ) {
                            return;
                          }
                          handleOpenTask(task);
                        }}
                      >
                        <td>
                          <Link
                            to={`/tasks/${task.code}`}
                            state={buildTaskNavState(task)}
                            className="tl-link block leading-snug"
                          >
                            {task.title}
                          </Link>
                          <div className="td-num mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#6b6b6b]">
                            <span className="font-medium text-[#6d4d13]">
                              {task.code}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{task.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`tl-cat-pill ${getCategoryPillClass(task.category)}`}
                            >
                              {task.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="td-dot"
                                style={{
                                  backgroundColor: getPriorityDotColor(
                                    task.priority,
                                  ),
                                }}
                              />
                              {task.priority}
                            </span>
                            {subSummary && subSummary.total > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {subSummary.done}/{subSummary.total} việc con
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap">
                          <span className="inline-flex items-center gap-2 text-[13px] text-[#353736]">
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                              style={{
                                backgroundColor: tone.bg,
                                color: tone.fg,
                              }}
                            >
                              {getInitials(task.assignee)}
                            </span>
                            <span>{task.assignee}</span>
                          </span>
                        </td>

                        <td className="is-num whitespace-nowrap">
                          <span className="inline-flex items-center justify-end gap-2">
                            <span className="tl-mini-track" aria-hidden="true">
                              <span
                                className={getStatusTabMeta(task.status).trackClass}
                                style={{ width: `${task.progress}%` }}
                              />
                            </span>
                            <span className="td-num w-9 text-right text-[13px] font-medium text-[#111111]">
                              {task.progress}%
                            </span>
                          </span>
                        </td>

                        <td className="is-num td-num whitespace-nowrap">
                          <span
                            className={
                              isOverdue
                                ? "tl-overdue-badge"
                                : "text-[#5f6368]"
                            }
                          >
                            {formatDateVi(task.dueDate)}
                          </span>
                        </td>

                        <td
                          className="is-num whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderStatusPill(task)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Compact 3-Line Rows (< 1120px — clean full-width titles, zero clutter) */}
            <div className="tl-compact-list">
              {filteredTasks.map((task) => {
                const subSummary = subtaskSummaryMap.get(
                  `${task.projectId}:${task.id}`,
                );
                const isDone = task.status === "Hoàn thành";
                const isOverdue =
                  !isDone && task.dueDate && task.dueDate < "2026-10-27";

                return (
                  <Link
                    key={`${task.projectId}:${task.id}`}
                    to={`/tasks/${task.code}`}
                    state={buildTaskNavState(task)}
                    className="tl-card-row"
                  >
                    <div className="tl-card-top td-num">
                      <div className="tl-card-meta-left">
                        <span className="tl-card-code">{task.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{task.projectName}</span>
                      </div>
                      {renderStatusPill(task, "shrink-0")}
                    </div>

                    <div className="tl-card-title">{task.title}</div>

                    <div className="tl-card-foot td-num">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate">{task.assignee}</span>
                        <span aria-hidden="true" className="text-[#c5c1b8]">
                          ·
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <span
                            className="td-dot"
                            style={{
                              backgroundColor: getPriorityDotColor(
                                task.priority,
                              ),
                            }}
                          />
                          {task.priority}
                        </span>
                        {subSummary && subSummary.total > 0 && (
                          <>
                            <span aria-hidden="true" className="text-[#c5c1b8]">
                              ·
                            </span>
                            <span className="shrink-0 text-xs text-[#6b6b6b]">
                              {subSummary.done}/{subSummary.total} việc con
                            </span>
                          </>
                        )}
                      </div>

                      <span className="tl-card-stats">
                        <span className="font-medium text-[#111111]">
                          {task.progress}%
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isOverdue
                              ? "tl-overdue-badge"
                              : "text-[#5f6368]"
                          }
                        >
                          {formatDateVi(task.dueDate)}
                        </span>
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Create Task Dialog */}
      <CreateTaskDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        projectOptions={projectChoices}
        fallbackTasks={allTasks}
        onCreated={() => setAllTasks(loadAllAvailableTasks())}
      />

      <TaskStatusDialog
        task={statusTargetTask}
        onOpenChange={(open) => !open && setStatusTargetTask(null)}
        onConfirm={handleQuickStatusUpdate}
      />
    </section>
  );
}

export default TasksListPage;
