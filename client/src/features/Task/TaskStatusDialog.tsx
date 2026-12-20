import { type FormEvent, useEffect, useState } from "react";
import { Check, RefreshCw } from "lucide-react";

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
import type {
  ProjectTask,
  TaskStatus,
} from "@/features/Project/Detail/ProjectTasksTab";
import {
  deriveProgressForStatus,
  getStatusDotColor,
  STATUS_OPTIONS,
} from "./detailTaskData";

interface TaskStatusDialogProps {
  task: Pick<ProjectTask, "id" | "code" | "title" | "status" | "progress"> | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (nextStatus: TaskStatus) => void;
}

const STATUS_DESCRIPTIONS: Record<TaskStatus, string> = {
  "Cần làm": "Chưa triển khai hoặc đang chờ bàn giao mặt bằng",
  "Đang thực hiện": "Đang triển khai thi công hoặc kiểm tra hiện trường",
  "Chờ nghiệm thu": "Đã hoàn tất phần việc, chờ kỹ sư QA/QC xác nhận",
  "Hoàn thành": "Đã nghiệm thu đạt chuẩn và chốt tiến độ 100%",
};

export function TaskStatusDialog({
  task,
  onOpenChange,
  onConfirm,
}: TaskStatusDialogProps) {
  const [selectedStatus, setSelectedStatus] = useState<TaskStatus>("Cần làm");

  useEffect(() => {
    if (task) {
      setSelectedStatus(task.status);
    }
  }, [task]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task) return;
    onConfirm(selectedStatus);
    onOpenChange(false);
  };

  const hasChanged = Boolean(task && selectedStatus !== task.status);

  return (
    <Dialog open={Boolean(task)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#eadcc0] bg-[#f7efe0] text-[#6d4d13]"
              aria-hidden="true"
            >
              <RefreshCw size={17} strokeWidth={1.85} />
            </span>
            <div className="min-w-0">
              <DialogTitle>Cập nhật trạng thái</DialogTitle>
              <DialogDescription className="truncate">
                {task ? `${task.code} · ${task.title}` : ""}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col">
          <DialogBody className="flex flex-col gap-2">
            <div
              role="radiogroup"
              aria-label="Chọn trạng thái công việc"
              className="flex flex-col gap-2"
            >
              {STATUS_OPTIONS.map((statusOption) => {
                const isSelected = selectedStatus === statusOption;
                const isCurrent = task?.status === statusOption;
                const nextProgress = task
                  ? deriveProgressForStatus(statusOption, task.progress)
                  : 0;

                return (
                  <button
                    key={statusOption}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelectedStatus(statusOption)}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? "border-[#b88d3e] bg-[#fcf8ef]"
                        : "border-[#e6e4de] bg-white hover:border-[#d4d1c9] hover:bg-[#f8f7f4]"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: getStatusDotColor(statusOption),
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12.5px] font-medium text-[#111111]">
                            {statusOption}
                          </span>
                          {isCurrent && (
                            <span className="rounded-full bg-[#f1eff6] px-2 py-0.5 text-[11px] font-medium text-[#5c5963]">
                              Hiện tại
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-[#6b6b6b]">
                          {STATUS_DESCRIPTIONS[statusOption]}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 pt-0.5">
                      <span className="text-[11.5px] font-medium text-[#6b6b6b] tabular-nums">
                        {nextProgress}%
                      </span>
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? "border-[#b88d3e] bg-[#deb975] text-[#1a1409]"
                            : "border-[#d4d1c9] bg-white"
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check size={12} strokeWidth={2.75} />}
                      </span>
                    </div>
                  </button>
                );
              })}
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
              disabled={!hasChanged}
              className="gap-1.5 bg-[var(--action)] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
            >
              Cập nhật trạng thái
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
