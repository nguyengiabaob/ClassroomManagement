import { type FormEvent, useRef, useState } from "react";
import { Banknote, Building2, Hash, Image, MapPin, Users } from "lucide-react";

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

export type ProjectStatus = "Đang thi công" | "Lập kế hoạch" | "Hoàn thành";

export type NewProjectValues = {
  id: string;
  name: string;
  location: string;
  status: string;
  progress: number;
  budget: number;
  teamSize: number;
  image?: string;
};

type AddProjectModalProps = {
  open: boolean;
  existingIds: string[];
  onCancel: () => void;
  onCreate: (values: NewProjectValues) => void | Promise<boolean | void>;
  initialValues?: NewProjectValues;
  mode?: "create" | "edit";
};

function AddProjectForm({
  existingIds,
  onCancel,
  onCreate,
  initialValues,
  mode = "create",
}: Omit<AddProjectModalProps, "open">) {
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState(initialValues?.status ?? "Lập kế hoạch");
  const [idError, setIdError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleClose = () => {
    if (isSubmitting) return;
    onCancel();
  };

  const submitProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const data = new FormData(event.currentTarget);
    const id = String(data.get("id") ?? "")
      .trim()
      .toUpperCase();

    if (existingIds.includes(id) && id !== initialValues?.id) {
      setIdError("Mã dự án đã tồn tại");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    try {
      const result = await onCreate({
        id,
        name: String(data.get("name") ?? "").trim(),
        location: String(data.get("location") ?? "").trim(),
        status,
        progress: Number(data.get("progress")),
        budget: Number(data.get("budget")),
        teamSize: Number(data.get("teamSize")),
        image: String(data.get("image") ?? "").trim() || undefined,
      });
      if (result === false) return;
      formRef.current?.reset();
      setStatus(initialValues?.status ?? "Lập kế hoạch");
      setIdError("");
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Không thể lưu dự án. Vui lòng thử lại.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={submitProject}
    >
      <DialogBody className="add-project-dialog__body">
        <fieldset
          disabled={isSubmitting}
          className="m-0 grid min-w-0 gap-4 border-0 p-0"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="project-name" className="text-[13px] font-medium text-[#131416]">
                Tên dự án
              </Label>
              <div className="add-project-dialog__input">
                <Building2 size={15} aria-hidden="true" />
                <Input
                  id="project-name"
                  name="name"
                  defaultValue={initialValues?.name}
                  maxLength={80}
                  placeholder="VD: Central Park Residence"
                  required
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="project-id" className="text-[13px] font-medium text-[#131416]">
                Mã dự án
              </Label>
              <div
                className={`add-project-dialog__input ${idError ? "is-error" : ""}`}
              >
                <Hash size={15} aria-hidden="true" />
                <Input
                  id="project-id"
                  name="id"
                  defaultValue={initialValues?.id}
                  pattern="[A-Za-z0-9-]+"
                  placeholder="BF-2026-001"
                  className="tabular-nums"
                  aria-invalid={Boolean(idError)}
                  onInput={(event) => {
                    event.currentTarget.value =
                      event.currentTarget.value.toUpperCase();
                    setIdError("");
                  }}
                  required
                />
              </div>
              {idError && (
                <p role="alert" className="text-[12px] font-medium text-[#c4242a]">
                  {idError}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="project-location" className="text-[13px] font-medium text-[#131416]">
              Địa điểm công trình
            </Label>
            <div className="add-project-dialog__input">
              <MapPin size={15} aria-hidden="true" />
              <Input
                id="project-location"
                name="location"
                defaultValue={initialValues?.location}
                maxLength={120}
                placeholder="Quận / Thành phố / Tỉnh"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label className="text-[13px] font-medium text-[#131416]">
                Trạng thái
              </Label>
              <Select
                value={status}
                disabled={isSubmitting}
                onValueChange={(value) => value && setStatus(value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            status === "Hoàn thành"
                              ? "#1e7b4f"
                              : status === "Đang thi công"
                                ? "#deb975"
                                : "#855f1b",
                        }}
                      />
                      <span>{status}</span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {!["Lập kế hoạch", "Đang thi công", "Hoàn thành"].includes(status) && (
                    <SelectItem value={status}>{status}</SelectItem>
                  )}
                  <SelectItem value="Lập kế hoạch">
                    <span className="size-2 shrink-0 rounded-full bg-[#855f1b]" />
                    <span>Lập kế hoạch</span>
                  </SelectItem>
                  <SelectItem value="Đang thi công">
                    <span className="size-2 shrink-0 rounded-full bg-[#deb975]" />
                    <span>Đang thi công</span>
                  </SelectItem>
                  <SelectItem value="Hoàn thành">
                    <span className="size-2 shrink-0 rounded-full bg-[#1e7b4f]" />
                    <span>Hoàn thành</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="project-progress" className="text-[13px] font-medium text-[#131416]">
                Tiến độ hiện tại
              </Label>
              <div className="add-project-dialog__number">
                <Input
                  id="project-progress"
                  name="progress"
                  type="number"
                  min={0}
                  max={100}
                  className="tabular-nums"
                  defaultValue={initialValues?.progress ?? 0}
                  required
                />
                <span className="tabular-nums">%</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="project-budget" className="text-[13px] font-medium text-[#131416]">
                Ngân sách dự kiến
              </Label>
              <div className="add-project-dialog__input add-project-dialog__number">
                <Banknote size={15} aria-hidden="true" />
                <Input
                  id="project-budget"
                  name="budget"
                  defaultValue={initialValues?.budget}
                  type="number"
                  min={0}
                  placeholder="0"
                  className="tabular-nums"
                  required
                />
                <span>VNĐ</span>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="project-team" className="text-[13px] font-medium text-[#131416]">
                Nhân lực dự kiến
              </Label>
              <div className="add-project-dialog__input add-project-dialog__number">
                <Users size={15} aria-hidden="true" />
                <Input
                  id="project-team"
                  name="teamSize"
                  type="number"
                  min={0}
                  className="tabular-nums"
                  defaultValue={initialValues?.teamSize ?? 1}
                  required
                />
                <span>người</span>
              </div>
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="project-image" className="text-[13px] font-medium text-[#131416]">
              Ảnh công trình <span className="font-normal text-[#5d5f60]">(không bắt buộc)</span>
            </Label>
            <div className="add-project-dialog__input">
              <Image size={15} aria-hidden="true" />
              <Input
                id="project-image"
                name="image"
                defaultValue={initialValues?.image}
                type="url"
                placeholder="https://cdn.constructfriendly.vn/sites/horizon-tower.jpg"
              />
            </div>
          </div>

          {submitError && (
            <p
              role="alert"
              className="rounded-[6px] border border-[#f5c2be] bg-[#ffedea] px-3 py-2 text-[13px] text-[#831c1e]"
            >
              {submitError}
            </p>
          )}
        </fieldset>
      </DialogBody>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={handleClose}
          disabled={isSubmitting}
          className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
        >
          {isSubmitting
            ? "Đang lưu..."
            : mode === "edit"
              ? "Lưu thay đổi"
              : "Tạo dự án"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function AddProjectModal({
  open,
  existingIds,
  onCancel,
  onCreate,
  initialValues,
  mode = "create",
}: AddProjectModalProps) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onCancel()}>
      <DialogContent className="add-project-dialog max-w-[640px]">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {mode === "edit" ? "Chỉnh sửa dự án" : "Khởi tạo dự án mới"}
            </DialogTitle>
            {mode === "edit" && initialValues?.id && (
              <span className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-1.5 py-0.5 text-[12px] font-medium tabular-nums text-[#5d5f60]">
                {initialValues.id}
              </span>
            )}
          </div>
          <DialogDescription>
            Nhập thông tin cơ bản về địa điểm, ngân sách và nhân lực dự kiến.
          </DialogDescription>
        </DialogHeader>

        <AddProjectForm
          key={`${initialValues?.id ?? "new"}-${mode}-${open}`}
          existingIds={existingIds}
          onCancel={onCancel}
          onCreate={onCreate}
          initialValues={initialValues}
          mode={mode}
        />
      </DialogContent>
    </Dialog>
  );
}
