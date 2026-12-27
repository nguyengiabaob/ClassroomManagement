import { type FormEvent, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createProjectMilestone,
  deleteProjectMilestone,
  formatDateRange,
  getMilestoneStatusMeta,
  getOverviewError,
  initDefaultMilestones,
  MILESTONE_STATUSES,
  sortMilestones,
  updateProjectMilestone,
  type MilestoneProgressMode,
  type MilestoneStatus,
  type ProjectMilestoneItem,
} from "../projectOverviewService";

interface ProjectMilestonesSectionProps {
  projectId: number;
  projectProgress: number;
  progressSource: "MILESTONES" | "MANUAL";
  milestones: ProjectMilestoneItem[];
  canManage: boolean;
  isEn: boolean;
  onChanged: () => void;
  onSelectMilestoneTasks: (milestoneId: number) => void;
}

export default function ProjectMilestonesSection({
  projectId,
  projectProgress,
  progressSource,
  milestones,
  canManage,
  isEn,
  onChanged,
  onSelectMilestoneTasks,
}: ProjectMilestonesSectionProps) {
  const sortedMilestones = useMemo(
    () => sortMilestones(milestones),
    [milestones],
  );
  const totalWeight = useMemo(
    () => sortedMilestones.reduce((sum, item) => sum + item.weight, 0),
    [sortedMilestones],
  );

  const [isInitializing, setIsInitializing] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectMilestoneItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleting, setDeleting] = useState<ProjectMilestoneItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form state
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [weight, setWeight] = useState("25");
  const [sortOrder, setSortOrder] = useState("1");
  const [plannedStartDate, setPlannedStartDate] = useState("");
  const [plannedEndDate, setPlannedEndDate] = useState("");
  const [progressMode, setProgressMode] =
    useState<MilestoneProgressMode>("AUTO_FROM_TASKS");
  const [manualProgress, setManualProgress] = useState("0");
  const [status, setStatus] = useState<MilestoneStatus>("UPCOMING");

  const openCreateModal = () => {
    const nextOrder =
      sortedMilestones.reduce((max, m) => Math.max(max, m.sortOrder), 0) + 1;
    const remainingWeight = Math.max(0, Math.round(100 - totalWeight));
    setEditing(null);
    setCode(`M${String(nextOrder).padStart(2, "0")}`);
    setTitle("");
    setDescription("");
    setWeight(String(remainingWeight > 0 ? remainingWeight : 25));
    setSortOrder(String(nextOrder));
    setPlannedStartDate("");
    setPlannedEndDate("");
    setProgressMode("AUTO_FROM_TASKS");
    setManualProgress("0");
    setStatus("UPCOMING");
    setIsFormOpen(true);
  };

  const openEditModal = (milestone: ProjectMilestoneItem) => {
    setEditing(milestone);
    setCode(milestone.code);
    setTitle(milestone.title);
    setDescription(milestone.description ?? "");
    setWeight(String(milestone.weight));
    setSortOrder(String(milestone.sortOrder));
    setPlannedStartDate(milestone.plannedStartDate ?? "");
    setPlannedEndDate(milestone.plannedEndDate ?? "");
    setProgressMode(milestone.progressMode);
    setManualProgress(String(milestone.manualProgress));
    setStatus(milestone.status);
    setIsFormOpen(true);
  };

  const handleInitDefaults = async () => {
    if (isInitializing) return;
    setIsInitializing(true);
    try {
      await initDefaultMilestones(projectId);
      toast.success(
        isEn
          ? "Initialized 4 standard construction milestones"
          : "Đã khởi tạo 4 mốc thi công chuẩn",
      );
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error(
        isEn ? "Please enter a milestone title." : "Vui lòng nhập tên mốc thi công.",
      );
      return;
    }

    const parsedWeight = Number(weight);
    if (!Number.isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
      toast.error(
        isEn
          ? "Weight must be between 0 and 100."
          : "Tỷ trọng phải nằm trong khoảng 0 đến 100%.",
      );
      return;
    }

    const parsedOrder = Number(sortOrder);
    const parsedManual = Math.max(
      0,
      Math.min(100, Math.round(Number(manualProgress) || 0)),
    );

    const payload = {
      code: code.trim().toUpperCase() || undefined,
      title: trimmedTitle,
      description: description.trim() || null,
      weight: parsedWeight,
      sortOrder: Number.isFinite(parsedOrder) ? Math.trunc(parsedOrder) : 0,
      plannedStartDate: plannedStartDate || null,
      plannedEndDate: plannedEndDate || null,
      progressMode,
      manualProgress: parsedManual,
      status,
    };

    setIsSaving(true);
    try {
      if (editing) {
        await updateProjectMilestone(editing.id, payload);
        toast.success(
          isEn
            ? `Updated milestone "${trimmedTitle}"`
            : `Đã cập nhật mốc "${trimmedTitle}"`,
        );
      } else {
        await createProjectMilestone(projectId, payload);
        toast.success(
          isEn
            ? `Created milestone "${trimmedTitle}"`
            : `Đã thêm mốc "${trimmedTitle}"`,
        );
      }
      setIsFormOpen(false);
      setEditing(null);
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteProjectMilestone(deleting.id);
      toast.success(
        isEn
          ? `Deleted milestone "${deleting.title}"`
          : `Đã xóa mốc "${deleting.title}"`,
      );
      setDeleting(null);
      onChanged();
    } catch (error) {
      toast.error(getOverviewError(error, isEn));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <article className="project-overview-card is-blue-accent">
      <div className="project-overview-section-header is-blue">
        <div className="project-overview-section-title-group">
          <h3>
            <Layers size={17} aria-hidden="true" />
            <span>
              {isEn
                ? "Roadmap & Construction Milestones"
                : "Lộ trình & Mốc thi công chính"}
            </span>
          </h3>
          {sortedMilestones.length > 0 && (
            <span className="project-overview-section-sub tabular-nums">
              {sortedMilestones.length}{" "}
              {isEn ? "milestones" : "mốc"} ·{" "}
              {isEn ? "Weight sum" : "Tổng tỷ trọng"}:{" "}
              <strong
                className={
                  Math.round(totalWeight) !== 100
                    ? "text-[#b45309] dark:text-[#fbbf24]"
                    : undefined
                }
              >
                {Math.round(totalWeight)}%
              </strong>
              {" · "}
              {progressSource === "MILESTONES"
                ? isEn
                  ? `${projectProgress}% auto-rolled up`
                  : `${projectProgress}% tự động`
                : isEn
                  ? `${projectProgress}% manual`
                  : `${projectProgress}% thủ công`}
            </span>
          )}
        </div>

        <div className="project-overview-header-actions">
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreateModal}
              className="h-8 gap-1.5 border-[#bfdbfe] bg-[#eff6ff] px-2.5 text-[11.5px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd] dark:hover:bg-[#1b2d4a]"
            >
              <Plus size={13} aria-hidden="true" />
              <span>{isEn ? "Add milestone" : "Thêm mốc"}</span>
            </Button>
          )}
        </div>
      </div>

      {sortedMilestones.length === 0 ? (
        <div className="project-overview-empty">
          <div className="project-overview-empty-icon is-blue" aria-hidden="true">
            <Layers size={20} />
          </div>
          <h4>
            {isEn
              ? "No construction milestones configured yet"
              : "Chưa có mốc thi công nào được thiết lập"}
          </h4>
          <p>
            {isEn
              ? "Add project-specific milestones with weights and target dates to track real progress and link tasks."
              : "Thiết lập các mốc thi công theo giai đoạn, tỷ trọng và hạn dự kiến để theo dõi tiến độ thực tế gắn với công việc."}
          </p>
          {canManage && (
            <div className="project-overview-empty-actions">
              <Button
                type="button"
                size="sm"
                disabled={isInitializing}
                onClick={handleInitDefaults}
                className="h-8.5 gap-1.5 bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {isInitializing
                    ? isEn
                      ? "Initializing..."
                      : "Đang khởi tạo..."
                    : isEn
                      ? "Initialize 4 standard milestones"
                      : "Khởi tạo 4 mốc thi công chuẩn"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isInitializing}
                onClick={openCreateModal}
                className="h-8.5 gap-1.5 text-xs font-semibold"
              >
                <Plus size={14} aria-hidden="true" />
                <span>
                  {isEn ? "Add first milestone" : "Thêm mốc đầu tiên"}
                </span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="project-overview-milestones">
          {sortedMilestones.map((milestone) => {
            const meta = getMilestoneStatusMeta(
              milestone.derivedStatus,
              milestone.isOverdue,
              isEn,
            );
            const dateLabel = formatDateRange(
              milestone.plannedStartDate,
              milestone.plannedEndDate,
              isEn,
            );

            return (
              <div
                key={milestone.id}
                className={`project-milestone-item is-${meta.tone} is-clickable`}
                onClick={() => onSelectMilestoneTasks(milestone.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectMilestoneTasks(milestone.id);
                  }
                }}
                aria-label={`${milestone.code} ${milestone.title}`}
              >
                <div className={`project-milestone-icon is-${meta.tone}`}>
                  {meta.tone === "done" ? (
                    <CheckCircle2 size={17} aria-hidden="true" />
                  ) : meta.tone === "delayed" ? (
                    <AlertTriangle size={16} aria-hidden="true" />
                  ) : (
                    <span className="tabular-nums text-[11px]">
                      {milestone.code}
                    </span>
                  )}
                </div>

                <div className="project-milestone-body">
                  <div className="project-milestone-row">
                    <div className="project-milestone-title-wrap">
                      <span className="project-milestone-code tabular-nums">
                        {milestone.code}
                      </span>
                      <strong>{milestone.title}</strong>
                      <span
                        className="project-milestone-weight tabular-nums"
                        title={isEn ? "Milestone weight" : "Tỷ trọng mốc"}
                      >
                        {milestone.weight}%
                      </span>
                    </div>

                    <div className="project-milestone-row-right">
                      <span
                        className={`project-milestone-tag is-${meta.tone}`}
                      >
                        {meta.label} · {milestone.computedProgress}%
                      </span>
                      {milestone.isOverdue &&
                        milestone.derivedStatus !== "COMPLETED" && (
                          <span className="project-milestone-overdue-pill">
                            {isEn ? "Overdue" : "Quá hạn"}
                          </span>
                        )}
                    </div>
                  </div>

                  {milestone.description && <p>{milestone.description}</p>}

                  <div className="project-milestone-meta">
                    <span
                      className={
                        milestone.isOverdue &&
                        milestone.derivedStatus !== "COMPLETED"
                          ? "is-overdue"
                          : undefined
                      }
                    >
                      <CalendarDays size={12.5} aria-hidden="true" />
                      <span className="tabular-nums">{dateLabel}</span>
                    </span>
                    <span>
                      <ListChecks size={12.5} aria-hidden="true" />
                      <span className="tabular-nums">
                        {milestone.doneTasks}/{milestone.totalTasks}{" "}
                        {isEn ? "tasks" : "công việc"}
                      </span>
                    </span>
                    <span className="project-milestone-mode-chip">
                      {milestone.progressMode === "MANUAL"
                        ? isEn
                          ? "Manual"
                          : "Thủ công"
                        : isEn
                          ? "Auto from tasks"
                          : "Theo công việc"}
                    </span>
                  </div>

                  <div
                    className="project-milestone-bar"
                    role="progressbar"
                    aria-label={`${milestone.title}: ${milestone.computedProgress}%`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={milestone.computedProgress}
                  >
                    <span
                      className={`is-${meta.tone}`}
                      style={{ width: `${milestone.computedProgress}%` }}
                    />
                  </div>

                  <div
                    className="project-milestone-actions"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="project-milestone-tasks-btn"
                      onClick={() => onSelectMilestoneTasks(milestone.id)}
                    >
                      <span>{isEn ? "View tasks" : "Xem công việc"}</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>

                    {canManage && (
                      <div className="project-milestone-manage-btns">
                        <button
                          type="button"
                          className="project-inline-icon-btn"
                          onClick={() => openEditModal(milestone)}
                          aria-label={`${isEn ? "Edit" : "Sửa"} ${milestone.title}`}
                          title={isEn ? "Edit milestone" : "Chỉnh sửa mốc"}
                        >
                          <Pencil size={13.5} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="project-inline-icon-btn is-danger"
                          onClick={() => setDeleting(milestone)}
                          aria-label={`${isEn ? "Delete" : "Xóa"} ${milestone.title}`}
                          title={isEn ? "Delete milestone" : "Xóa mốc"}
                        >
                          <Trash2 size={13.5} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Milestone Dialog */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setIsFormOpen(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-[580px]">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isEn
                  ? "Edit Construction Milestone"
                  : "Chỉnh sửa mốc thi công"
                : isEn
                  ? "Add Construction Milestone"
                  : "Thêm mốc thi công mới"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Configure phase schedule, weight, and whether progress rolls up automatically from linked tasks."
                : "Thiết lập lịch dự kiến, tỷ trọng và chế độ tính tiến độ theo công việc hoặc thủ công."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody>
              <fieldset
                disabled={isSaving}
                className="m-0 grid gap-3.5 border-0 p-0"
              >
                <div className="grid gap-3.5 sm:grid-cols-4">
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-code">
                      {isEn ? "Code" : "Mã mốc"}
                    </Label>
                    <Input
                      id="ms-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="M01"
                      maxLength={20}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="grid gap-1.5 sm:col-span-3">
                    <Label htmlFor="ms-title">
                      {isEn ? "Milestone title" : "Tên mốc thi công"}
                    </Label>
                    <Input
                      id="ms-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={
                        isEn
                          ? "e.g., Foundation & Underground Works"
                          : "VD: Thi công móng & Hạng mục ngầm"
                      }
                      maxLength={160}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="ms-desc">
                    {isEn ? "Description" : "Mô tả hạng mục"}
                  </Label>
                  <Textarea
                    id="ms-desc"
                    rows={2}
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      isEn
                        ? "Deliverables, technical scope, or acceptance gates..."
                        : "Phạm vi công việc, đầu mục nghiệm thu chính..."
                    }
                  />
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-weight">
                      {isEn ? "Weight (%)" : "Tỷ trọng (%)"}
                    </Label>
                    <Input
                      id="ms-weight"
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="tabular-nums"
                      required
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-order">
                      {isEn ? "Order" : "Thứ tự"}
                    </Label>
                    <Input
                      id="ms-order"
                      type="number"
                      min={0}
                      max={999}
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-status">
                      {isEn ? "Status" : "Trạng thái"}
                    </Label>
                    <Select
                      value={status}
                      onValueChange={(val) =>
                        val && setStatus(val as MilestoneStatus)
                      }
                    >
                      <SelectTrigger id="ms-status" className="w-full">
                        <SelectValue>
                          {getMilestoneStatusMeta(status, false, isEn).label}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {MILESTONE_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {getMilestoneStatusMeta(st, false, isEn).label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-start">
                      {isEn ? "Planned start" : "Ngày bắt đầu dự kiến"}
                    </Label>
                    <Input
                      id="ms-start"
                      type="date"
                      value={plannedStartDate}
                      onChange={(e) => setPlannedStartDate(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-end">
                      {isEn ? "Planned end" : "Ngày kết thúc dự kiến"}
                    </Label>
                    <Input
                      id="ms-end"
                      type="date"
                      value={plannedEndDate}
                      onChange={(e) => setPlannedEndDate(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-mode">
                      {isEn ? "Progress calculation" : "Chế độ tính tiến độ"}
                    </Label>
                    <Select
                      value={progressMode}
                      onValueChange={(val) =>
                        val && setProgressMode(val as MilestoneProgressMode)
                      }
                    >
                      <SelectTrigger id="ms-mode" className="w-full">
                        <SelectValue>
                          {progressMode === "AUTO_FROM_TASKS"
                            ? isEn
                              ? "Auto from tasks"
                              : "Tự động theo công việc"
                            : isEn
                              ? "Manual progress"
                              : "Nhập thủ công"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AUTO_FROM_TASKS">
                          {isEn ? "Auto from tasks" : "Tự động theo công việc"}
                        </SelectItem>
                        <SelectItem value="MANUAL">
                          {isEn ? "Manual progress" : "Nhập thủ công"}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="ms-manual">
                      {isEn ? "Manual progress (%)" : "Tiến độ thủ công (%)"}
                    </Label>
                    <Input
                      id="ms-manual"
                      type="number"
                      min={0}
                      max={100}
                      value={manualProgress}
                      onChange={(e) => setManualProgress(e.target.value)}
                      disabled={progressMode !== "MANUAL"}
                      className="tabular-nums"
                    />
                  </div>
                </div>
              </fieldset>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => {
                  setIsFormOpen(false);
                  setEditing(null);
                }}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
              >
                {isSaving
                  ? isEn
                    ? "Saving..."
                    : "Đang lưu..."
                  : editing
                    ? isEn
                      ? "Save changes"
                      : "Lưu thay đổi"
                    : isEn
                      ? "Create milestone"
                      : "Tạo mốc"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Milestone Dialog */}
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && !isDeleting && setDeleting(null)}
      >
        <DialogContent className="max-w-[430px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Delete milestone?" : "Xác nhận xóa mốc thi công"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Linked tasks will remain in the project but will be unlinked from this milestone."
                : "Các công việc đang gắn với mốc này sẽ được giữ lại và gỡ liên kết mốc."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-[13.5px] leading-relaxed">
              {isEn ? "Delete milestone " : "Bạn có chắc chắn muốn xóa mốc "}
              <strong>
                {deleting?.code} · {deleting?.title}
              </strong>
              ?
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleting(null)}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="bg-[#c4242a] text-white hover:bg-[#a61d22]"
            >
              {isDeleting
                ? isEn
                  ? "Deleting..."
                  : "Đang xóa..."
                : isEn
                  ? "Delete"
                  : "Xóa mốc"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
