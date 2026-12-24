import { type FormEvent, useState } from "react";
import {
  AlignLeft,
  Building2,
  CalendarDays,
  ClipboardList,
  ClipboardPlus,
  Flag,
  FolderKanban,
  Plus,
  UserCheck,
} from "lucide-react";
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
} from "@/features/Project/Detail/ProjectTasksTab";
import { loadAppSettings } from "@/features/Settings/settingsService";
import { getInitials } from "@/features/UserManagement/UserManagementService";
import {
  ASSIGNEE_OPTIONS,
  CATEGORY_OPTIONS,
  getAvatarTone,
  getPriorityDotColor,
  loadAllAvailableTasks,
  PRIORITY_OPTIONS,
  PROJECT_LIST_OPTIONS,
  updateProjectTaskStorage,
  type TaskWithProject,
} from "./detailTaskData";
import "./detailTask.css";

interface ProjectChoice {
  id: number;
  name: string;
  code: string;
}

interface CreateTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectOptions?: ProjectChoice[];
  fallbackTasks?: TaskWithProject[];
  onCreated?: (task: TaskWithProject) => void;
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function CreateTaskDialog({
  open,
  onOpenChange,
  projectOptions = PROJECT_LIST_OPTIONS,
  fallbackTasks,
  onCreated,
}: CreateTaskDialogProps) {
  const effectiveProjectOptions =
    projectOptions.length > 0 ? projectOptions : PROJECT_LIST_OPTIONS;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<number>(
    effectiveProjectOptions[0]?.id ?? PROJECT_LIST_OPTIONS[0].id,
  );
  const [category, setCategory] = useState<TaskCategory>(
    () => loadAppSettings().tasks.defaultCategory,
  );
  const [priority, setPriority] = useState<TaskPriority>(
    () => loadAppSettings().tasks.defaultPriority,
  );
  const [assignee, setAssignee] = useState<string>(ASSIGNEE_OPTIONS[0]);
  const [dueDate, setDueDate] = useState<string>(() => getTodayIsoDate());
  const selectedProjectId = effectiveProjectOptions.some(
    (p) => p.id === projectId,
  )
    ? projectId
    : (effectiveProjectOptions[0]?.id ?? PROJECT_LIST_OPTIONS[0].id);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error("Vui lòng nhập tên công việc");
      return;
    }

    const projectMeta =
      effectiveProjectOptions.find((p) => p.id === selectedProjectId) ??
      effectiveProjectOptions[0];
    const codePrefix = projectMeta.code.split("-")[0] || "CV";
    const pool = fallbackTasks ?? loadAllAvailableTasks();
    const seedFallback =
      pool.find((item) => item.projectId === projectMeta.id && !item.parentTaskId) ??
      pool[0];

    let created: ProjectTask | null = null;
    updateProjectTaskStorage(projectMeta.id, seedFallback, (existing) => {
      const nextCodeIdx =
        existing.reduce((max, item) => {
          const match = item.code.match(/-T(\d+)$/);
          return match ? Math.max(max, Number(match[1])) : max;
        }, 0) + 1;
      const nextId =
        existing.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const codeNum = String(nextCodeIdx).padStart(2, "0"); // taste-skill-ignore: task code SKU
      created = {
        id: nextId,
        code: `${codePrefix}-T${codeNum}`,
        title: trimmedTitle,
        description: description.trim(),
        category,
        status: "Cần làm",
        priority,
        assignee,
        dueDate: dueDate || getTodayIsoDate(),
        progress: 0,
      };
      return [created, ...existing];
    });

    if (created) {
      const createdWithProject: TaskWithProject = {
        ...(created as ProjectTask),
        projectId: projectMeta.id,
        projectCode: projectMeta.code,
        projectName: projectMeta.name,
      };
      setTitle("");
      setDescription("");
      onOpenChange(false);
      toast.success(`Đã tạo công việc ${createdWithProject.code}`);
      onCreated?.(createdWithProject);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px]">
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

        <form onSubmit={handleSubmit} className="flex flex-col">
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
                value={title}
                onChange={(e) => setTitle(e.target.value)}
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
                  value={String(selectedProjectId)}
                  onValueChange={(v) => {
                    if (v) setProjectId(Number(v));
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
                          {effectiveProjectOptions.find(
                            (p) => p.id === selectedProjectId,
                          )?.name ?? effectiveProjectOptions[0].name}
                        </span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {effectiveProjectOptions.map((p) => (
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
                  value={assignee}
                  onValueChange={(v) => {
                    if (v) setAssignee(v);
                  }}
                >
                  <SelectTrigger className="w-full bg-white text-[13px]">
                    <SelectValue>
                      {(() => {
                        const tone = getAvatarTone(assignee);
                        return (
                          <span className="inline-flex items-center gap-2 truncate">
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
                              style={{
                                backgroundColor: tone.bg,
                                color: tone.fg,
                              }}
                            >
                              {getInitials(assignee)}
                            </span>
                            <span className="truncate">{assignee}</span>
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
                  value={category}
                  onValueChange={(v) => {
                    if (v) setCategory(v as TaskCategory);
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
                  value={priority}
                  onValueChange={(v) => {
                    if (v) setPriority(v as TaskPriority);
                  }}
                >
                  <SelectTrigger className="w-full bg-white text-[13px]">
                    <SelectValue>
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span
                          className="td-dot"
                          style={{
                            backgroundColor: getPriorityDotColor(priority),
                          }}
                        />
                        {priority}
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
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-9 border-[#d4d1c9] bg-white td-num"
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
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Yêu cầu kỹ thuật, bản vẽ áp dụng hoặc ghi chú..."
                className="w-full rounded-md border border-[#d4d1c9] bg-white px-3 py-2.5 text-sm text-[#111111] placeholder:text-[#6b6b6b] focus:border-[#b88d3e] focus:outline-none"
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              className="gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
            >
              <Plus size={15} />
              <span>Tạo công việc</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default CreateTaskDialog;
