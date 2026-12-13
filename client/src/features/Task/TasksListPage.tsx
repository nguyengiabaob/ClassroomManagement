import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleDashed,
  ClipboardCheck,
  ClipboardList,
  ClipboardPlus,
  Clock3,
  Flag,
  FolderKanban,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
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
  formatDateVi,
  getAvatarTone,
  getPriorityDotColor,
  getStatusDotColor,
  getStatusPillClass,
  loadAllAvailableTasks,
  PRIORITY_OPTIONS,
  PROJECT_LIST_OPTIONS,
  STATUS_OPTIONS,
  updateProjectTaskStorage,
  type TaskWithProject,
} from "./detailTaskData";
import "./detailTask.css";

type StatusTab = "Tất cả" | TaskStatus;

const STATUS_TABS: StatusTab[] = ["Tất cả", ...STATUS_OPTIONS];

function getStatusTabVisual(tab: StatusTab) {
  switch (tab) {
    case "Cần làm":
      return {
        toneClass: "is-todo",
        icon: <CircleDashed size={14} strokeWidth={2} color="#64748b" />,
      };
    case "Đang thực hiện":
      return {
        toneClass: "is-progress",
        icon: <Clock3 size={14} strokeWidth={2} color="#b88d3e" />,
      };
    case "Chờ nghiệm thu":
      return {
        toneClass: "is-review",
        icon: <ClipboardCheck size={14} strokeWidth={2} color="#d97706" />,
      };
    case "Hoàn thành":
      return {
        toneClass: "is-done",
        icon: <CheckCircle2 size={14} strokeWidth={2} color="#247b50" />,
      };
    default:
      return {
        toneClass: "is-all",
        icon: <Layers size={14} strokeWidth={2} color="#6d4d13" />,
      };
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

  // Create Task Dialog State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createDesc, setCreateDesc] = useState("");
  const [createProjectId, setCreateProjectId] = useState<number>(1);
  const [createCategory, setCreateCategory] = useState<TaskCategory>("Kết cấu");
  const [createPriority, setCreatePriority] =
    useState<TaskPriority>("Trung bình");
  const [createAssignee, setCreateAssignee] = useState<string>(
    ASSIGNEE_OPTIONS[0],
  );
  const [createDueDate, setCreateDueDate] = useState("2026-11-10");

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

  const handleCreateTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = createTitle.trim();
    if (!title) {
      toast.error("Vui lòng nhập tên công việc");
      return;
    }

    const projectMeta =
      projectChoices.find((p) => p.id === createProjectId) ??
      PROJECT_LIST_OPTIONS[0];
    const codePrefix = projectMeta.code.split("-")[0] || "CV";

    let created: ProjectTask | null = null;
    updateProjectTaskStorage(
      projectMeta.id,
      topLevelTasks[0] ?? allTasks[0],
      (existing) => {
        const nextCodeIdx =
          existing.reduce((max, item) => {
            const match = item.code.match(/-T(\d+)$/);
            return match ? Math.max(max, Number(match[1])) : max;
          }, 0) + 1;
        const nextId = existing.reduce((max, item) => Math.max(max, item.id), 0) + 1;
        const codeNum = String(nextCodeIdx).padStart(2, "0"); // taste-skill-ignore: task code SKU
        created = {
          id: nextId,
          code: `${codePrefix}-T${codeNum}`,
          title,
          description: createDesc.trim(),
          category: createCategory,
          status: "Cần làm",
          priority: createPriority,
          assignee: createAssignee,
          dueDate: createDueDate || "2026-11-10",
          progress: 0,
        };
        return [created, ...existing];
      },
    );

    if (created) {
      setAllTasks(loadAllAvailableTasks());
      setCreateTitle("");
      setCreateDesc("");
      setIsCreateOpen(false);
      toast.success(`Đã tạo công việc ${(created as ProjectTask).code}`);
    }
  };

  return (
    <section className="td-sheet" aria-label="Danh sách công việc">
      {/* Header */}
      <header className="td-header-wrap">
        <div className="td-hero-row">
          <div className="td-hero-copy">
            <h1 className="td-title">Danh sách công việc</h1>
            <p className="td-desc">
              Theo dõi tiến độ, kiểm tra QA/QC và mở chi tiết từng hạng mục trên
              công trường.
            </p>
          </div>

          <div className="td-hero-cta">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="td-primary-btn"
            >
              <Plus size={15} />
              <span>Tạo công việc</span>
            </button>
          </div>
        </div>
      </header>

      {/* Body inside sheet */}
      <div className="td-main">
        {/* Interactive Status Summary Strip */}
        <div
          className="tl-status-strip"
          role="tablist"
          aria-label="Lọc theo trạng thái"
        >
          {STATUS_TABS.map((tab) => {
            const count = statusCounts[tab];
            const total = topLevelTasks.length;
            const share = total > 0 ? Math.round((count / total) * 100) : 0;
            const visual = getStatusTabVisual(tab);
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                className={`tl-status-tab ${visual.toneClass} ${active ? "is-active" : ""}`}
                onClick={() => setStatusTab(tab)}
              >
                <span className="tl-status-head">
                  <span aria-hidden="true">{visual.icon}</span>
                  <span>{tab}</span>
                </span>
                <span className="tl-status-num-row td-num">
                  <span className="tl-status-num">{count}</span>
                  <span className="tl-status-share">
                    {tab === "Tất cả"
                      ? "tổng hạng mục"
                      : total > 0
                        ? `${share}%`
                        : "—"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filters Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[290px]">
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="td-num mr-1 text-[13px] text-[#6b6b6b]">
              {filteredTasks.length} hạng mục
            </span>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#6d4d13] hover:bg-[#f6ebd5]"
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
                            style={{ backgroundColor: getPriorityDotColor(p) }}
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

        {/* Empty State */}
        {filteredTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#e6e4de] px-4 py-10 text-center">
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
            {/* Desktop Table */}
            <div className="td-table-wrap hidden md:block">
              <table className="td-table">
                <thead>
                  <tr>
                    <th>Hạng mục công việc</th>
                    <th>Phụ trách</th>
                    <th>Ưu tiên</th>
                    <th className="is-num">Tiến độ</th>
                    <th className="is-num">Hạn bàn giao</th>
                    <th>Trạng thái</th>
                    <th className="text-right">
                      <span className="sr-only">Chi tiết</span>
                    </th>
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
                          <div className="flex items-baseline gap-2">
                            <span className="td-num shrink-0 text-xs font-medium text-[#6b6b6b]">
                              {task.code}
                            </span>
                            <Link
                              to={`/tasks/${task.code}`}
                              state={buildTaskNavState(task)}
                              className="tl-link"
                            >
                              {task.title}
                            </Link>
                          </div>
                          <div className="sub mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#6b6b6b]">
                            <span>{task.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{task.category}</span>
                            {subSummary && subSummary.total > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="td-num">
                                  {subSummary.done}/{subSummary.total} việc con
                                </span>
                              </>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap">
                          <span className="inline-flex items-center gap-2 text-[13px] text-[#353736]">
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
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

                        <td className="whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[13px] text-[#353736]">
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
                        </td>

                        <td className="is-num whitespace-nowrap">
                          <span className="inline-flex items-center justify-end gap-2">
                            <span className="tl-mini-track" aria-hidden="true">
                              <span
                                className={isDone ? "is-done" : ""}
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
                                ? "font-medium text-[#831c1e]"
                                : "text-[#5f6368]"
                            }
                          >
                            {formatDateVi(task.dueDate)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap">
                          <span
                            className={`td-pill ${getStatusPillClass(task.status)}`}
                          >
                            <span
                              className="td-dot"
                              style={{
                                backgroundColor: getStatusDotColor(task.status),
                              }}
                            />
                            {task.status}
                          </span>
                        </td>

                        <td className="text-right">
                          <Link
                            to={`/tasks/${task.code}`}
                            state={buildTaskNavState(task)}
                            className="td-icon-open"
                            aria-label={`Xem chi tiết ${task.code}`}
                            title="Mở chi tiết"
                          >
                            <ArrowUpRight size={15} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <div className="td-rows md:hidden">
              {filteredTasks.map((task) => {
                const subSummary = subtaskSummaryMap.get(
                  `${task.projectId}:${task.id}`,
                );
                return (
                  <Link
                    key={`${task.projectId}:${task.id}`}
                    to={`/tasks/${task.code}`}
                    state={buildTaskNavState(task)}
                    className="td-row block no-underline"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs text-[#6b6b6b] td-num">
                          <span className="font-medium">{task.code}</span>
                          <span>·</span>
                          <span className="truncate">{task.projectName}</span>
                        </div>
                        <div className="mt-0.5 text-sm font-medium text-[#111111]">
                          {task.title}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5f6368] td-num">
                          <span>{task.assignee}</span>
                          <span>·</span>
                          <span>{task.progress}%</span>
                          <span>·</span>
                          <span>Hạn {formatDateVi(task.dueDate)}</span>
                          {subSummary && subSummary.total > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                {subSummary.done}/{subSummary.total} việc con
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <span
                        className={`td-pill shrink-0 ${getStatusPillClass(task.status)}`}
                      >
                        <span
                          className="td-dot"
                          style={{
                            backgroundColor: getStatusDotColor(task.status),
                          }}
                        />
                        {task.status}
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
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-[700px] sm:max-w-[700px]">
          <DialogHeader>
            <div className="td-dialog-head-row">
              <span className="td-dialog-icon-badge" aria-hidden="true">
                <ClipboardPlus size={19} strokeWidth={1.75} />
              </span>
              <div>
                <DialogTitle>Tạo công việc mới</DialogTitle>
                <DialogDescription>
                  Thêm hạng mục thi công hoặc nghiệm thu vào dự án để theo dõi
                  tiến độ và QA/QC.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="flex flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div>
                <label htmlFor="create-task-title" className="td-field-label">
                  <ClipboardList size={14} aria-hidden="true" />
                  <span>
                    Tên công việc <span className="text-red-600">*</span>
                  </span>
                </label>
                <Input
                  id="create-task-title"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder="Ví dụ: Nghiệm thu thép dầm sàn tầng 6 Block A"
                  className="h-10 border-[#d4d1c9] bg-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="td-field-label">
                    <Building2 size={14} aria-hidden="true" />
                    <span>Dự án áp dụng</span>
                  </label>
                  <Select
                    value={String(createProjectId)}
                    onValueChange={(v) => {
                      if (v) setCreateProjectId(Number(v));
                    }}
                  >
                    <SelectTrigger className="w-full bg-white text-[13px]">
                      <SelectValue>
                        <span className="inline-flex items-center gap-2 truncate">
                          <Building2
                            size={14}
                            className="shrink-0 text-[#6d4d13]"
                          />
                          <span className="truncate">
                            {projectChoices.find((p) => p.id === createProjectId)
                              ?.name ?? PROJECT_LIST_OPTIONS[0].name}
                          </span>
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {projectChoices.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          <Building2
                            size={14}
                            className="shrink-0 text-[#6b6b6b]"
                          />
                          <span className="truncate">{p.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="td-field-label">
                    <UserCheck size={14} aria-hidden="true" />
                    <span>Kỹ sư phụ trách</span>
                  </label>
                  <Select
                    value={createAssignee}
                    onValueChange={(v) => {
                      if (v) setCreateAssignee(v);
                    }}
                  >
                    <SelectTrigger className="w-full bg-white text-[13px]">
                      <SelectValue>
                        {(() => {
                          const tone = getAvatarTone(createAssignee);
                          return (
                            <span className="inline-flex items-center gap-2 truncate">
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                                style={{
                                  backgroundColor: tone.bg,
                                  color: tone.fg,
                                }}
                              >
                                {getInitials(createAssignee)}
                              </span>
                              <span className="truncate">{createAssignee}</span>
                            </span>
                          );
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {ASSIGNEE_OPTIONS.map((person) => {
                        const tone = getAvatarTone(person);
                        return (
                          <SelectItem key={person} value={person}>
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                              style={{
                                backgroundColor: tone.bg,
                                color: tone.fg,
                              }}
                            >
                              {getInitials(person)}
                            </span>
                            <span className="truncate">{person}</span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="td-field-label">
                    <FolderKanban size={14} aria-hidden="true" />
                    <span>Phân loại</span>
                  </label>
                  <Select
                    value={createCategory}
                    onValueChange={(v) => {
                      if (v) setCreateCategory(v as TaskCategory);
                    }}
                  >
                    <SelectTrigger className="w-full bg-white text-[13px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="td-field-label">
                    <Flag size={14} aria-hidden="true" />
                    <span>Mức ưu tiên</span>
                  </label>
                  <Select
                    value={createPriority}
                    onValueChange={(v) => {
                      if (v) setCreatePriority(v as TaskPriority);
                    }}
                  >
                    <SelectTrigger className="w-full bg-white text-[13px]">
                      <SelectValue>
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <span
                            className="td-dot"
                            style={{
                              backgroundColor:
                                getPriorityDotColor(createPriority),
                            }}
                          />
                          {createPriority}
                        </span>
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_OPTIONS.map((p) => (
                        <SelectItem key={p} value={p}>
                          <span
                            className="td-dot"
                            style={{ backgroundColor: getPriorityDotColor(p) }}
                          />
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label htmlFor="create-task-due" className="td-field-label">
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>Hạn bàn giao</span>
                  </label>
                  <Input
                    id="create-task-due"
                    type="date"
                    value={createDueDate}
                    onChange={(e) => setCreateDueDate(e.target.value)}
                    className="h-9.5 border-[#d4d1c9] bg-white td-num"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="create-task-desc" className="td-field-label">
                  <AlignLeft size={14} aria-hidden="true" />
                  <span>Mô tả phạm vi công việc</span>
                </label>
                <textarea
                  id="create-task-desc"
                  rows={3}
                  value={createDesc}
                  onChange={(e) => setCreateDesc(e.target.value)}
                  placeholder="Yêu cầu kỹ thuật, bản vẽ áp dụng hoặc ghi chú..."
                  className="w-full rounded-md border border-[#d4d1c9] bg-white px-3 py-2.5 text-sm text-[#111111] placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:outline-none"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="gap-1.5 bg-[#deb975] font-semibold text-[#1a1409] hover:bg-[#cfa65a]"
              >
                <Plus size={15} />
                <span>Tạo công việc</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default TasksListPage;
