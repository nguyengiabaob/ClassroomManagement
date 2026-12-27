import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building2,
  CalendarDays,
  Factory,
  Hash,
  Home,
  Image,
  MapPin,
  Receipt,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";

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
import {
  fetchProjectUsers,
  type ProjectUserOption,
} from "./projectService";
import {
  computeTargetMargin,
  PROJECT_PROFILE_PRESETS,
  type ProjectProfileCode,
} from "./projectQuotationHelpers";

export type ProjectStatus = "Đang thi công" | "Lập kế hoạch" | "Hoàn thành";

type ProjectModalTone = {
  accent: string;
  bg: string;
  border: string;
  ink: string;
  track: string;
};

function getModalStatusTone(status: string): ProjectModalTone {
  const s = status.toLowerCase();
  if (s.includes("hoàn thành") || s.includes("complete")) {
    return {
      accent: "#059669",
      bg: "#ecfdf5",
      border: "#a7f3d0",
      ink: "#047857",
      track: "#d1fae5",
    };
  }
  if (s.includes("đang thi công") || s.includes("progress")) {
    return {
      accent: "#2563eb",
      bg: "#eff6ff",
      border: "#bfdbfe",
      ink: "#1d4ed8",
      track: "#dbeafe",
    };
  }
  return {
    accent: "#d97706",
    bg: "#fffbeb",
    border: "#fde68a",
    ink: "#b45309",
    track: "#fef3c7",
  };
}

const formatShortVnd = (amount: number) =>
  amount > 0
    ? `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} VNĐ`
    : "Chưa nhập";

export type NewProjectValues = {
  id: string;
  name: string;
  location: string;
  status: string;
  progress: number;
  budget: number;
  contractValue?: number | null;
  currency?: string;
  profileCode?: ProjectProfileCode;
  teamSize: number;
  startDate?: string;
  plannedEndDate?: string;
  image?: string;
  managerIds?: number[];
  participantIds?: number[];
};

const PROFILE_ICONS: Record<ProjectProfileCode, typeof Home> = {
  TOWNHOUSE_TURNKEY: Home,
  CIVIL_INDUSTRIAL: Factory,
  ME_INTERIOR: Wrench,
  CUSTOM: SlidersHorizontal,
};

type AddProjectModalProps = {
  open: boolean;
  existingIds: string[];
  onCancel: () => void;
  onCreate: (values: NewProjectValues) => void | Promise<boolean | void>;
  initialValues?: NewProjectValues;
  mode?: "create" | "edit";
};

type AddProjectFormProps = Omit<AddProjectModalProps, "open"> & {
  status: string;
  onStatusChange: (nextStatus: string) => void;
  onCodeChange: (nextCode: string) => void;
};

function AddProjectForm({
  existingIds,
  onCancel,
  onCreate,
  initialValues,
  mode = "create",
  status,
  onStatusChange,
  onCodeChange,
}: AddProjectFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [progressValue, setProgressValue] = useState<number>(
    initialValues?.progress ?? 0,
  );
  const [budgetValue, setBudgetValue] = useState<number>(
    initialValues?.budget ?? 0,
  );
  const [contractValueInput, setContractValueInput] = useState<string>(
    initialValues?.contractValue != null ? String(initialValues.contractValue) : "",
  );
  const [profileCode, setProfileCode] = useState<ProjectProfileCode>(
    initialValues?.profileCode ?? "TOWNHOUSE_TURNKEY",
  );
  const [idError, setIdError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const parsedContractValue = useMemo(() => {
    const trimmed = contractValueInput.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }, [contractValueInput]);

  const marginPreview = useMemo(
    () => computeTargetMargin(parsedContractValue, budgetValue),
    [parsedContractValue, budgetValue],
  );

  const statusTone = getModalStatusTone(status);
  const clampedProgress = Math.max(0, Math.min(100, Number(progressValue) || 0));

  const [availableUsers, setAvailableUsers] = useState<ProjectUserOption[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [managerIds, setManagerIds] = useState<number[]>(
    () => initialValues?.managerIds ?? [],
  );
  const [participantIds, setParticipantIds] = useState<number[]>(() =>
    (initialValues?.participantIds ?? []).filter(
      (id) => !(initialValues?.managerIds ?? []).includes(id),
    ),
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchProjectUsers(undefined, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setAvailableUsers(list);
        }
      })
      .catch(() => {
        // Optional picker: if /api/project/users is unavailable, form still submits cleanly
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setUsersLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLocaleLowerCase("vi");
    if (!q) return availableUsers;
    return availableUsers.filter((u) =>
      `${u.name} ${u.email}`.toLocaleLowerCase("vi").includes(q),
    );
  }, [availableUsers, userSearch]);

  const setMemberRole = (
    userId: number,
    nextRole: "none" | "participant" | "manager",
  ) => {
    if (nextRole === "manager") {
      setManagerIds((prev) =>
        prev.includes(userId) ? prev : [...prev, userId],
      );
      setParticipantIds((prev) => prev.filter((id) => id !== userId));
      return;
    }
    if (nextRole === "participant") {
      setParticipantIds((prev) =>
        prev.includes(userId) ? prev : [...prev, userId],
      );
      setManagerIds((prev) => prev.filter((id) => id !== userId));
      return;
    }
    setManagerIds((prev) => prev.filter((id) => id !== userId));
    setParticipantIds((prev) => prev.filter((id) => id !== userId));
  };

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
        contractValue: parsedContractValue,
        currency: initialValues?.currency ?? "VND",
        ...(mode === "create" ? { profileCode } : {}),
        teamSize: Number(data.get("teamSize")),
        startDate: String(data.get("startDate") ?? "").trim(),
        plannedEndDate: String(data.get("plannedEndDate") ?? "").trim(),
        image: String(data.get("image") ?? "").trim() || undefined,
        managerIds,
        participantIds,
      });
      if (result === false) return;
      formRef.current?.reset();
      onStatusChange(initialValues?.status ?? "Lập kế hoạch");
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
          {/* Section 1: Identity (Gold) */}
          <div className="add-project-dialog__section is-gold">
            <div className="add-project-dialog__section-head">
              <Building2 size={15} aria-hidden="true" />
              <span>Thông tin định danh</span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="project-name" className="text-[12.5px] font-semibold text-[#1e1c22]">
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
                <Label htmlFor="project-id" className="text-[12.5px] font-semibold text-[#1e1c22]">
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
                      const next = event.currentTarget.value.toUpperCase();
                      event.currentTarget.value = next;
                      onCodeChange(next);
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
              <Label htmlFor="project-location" className="text-[12.5px] font-semibold text-[#1e1c22]">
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
          </div>

          {/* Section 1.5: Preset Cost Profile (create mode) */}
          {mode === "create" && (
            <div className="add-project-dialog__section is-gold">
              <div className="add-project-dialog__section-head">
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>Hồ sơ dự án &amp; chi phí (Preset Profile)</span>
              </div>

              <div
                className="grid gap-2.5 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Hồ sơ dự án và chi phí"
              >
                {PROJECT_PROFILE_PRESETS.map((preset) => {
                  const Icon = PROFILE_ICONS[preset.code];
                  const selected = profileCode === preset.code;
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setProfileCode(preset.code)}
                      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? "border-[#b88d3e] bg-[#fdf8ec] text-[#1e1c22]"
                          : "border-[#e6e3ea] bg-white text-[#36333c] hover:border-[#d4d1c9] hover:bg-[#faf8f4]"
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border ${
                          selected
                            ? "border-[#ead4a8] bg-[#f6ebd5] text-[#855f1b]"
                            : "border-[#e6e3ea] bg-[#f8fafc] text-[#64748b]"
                        }`}
                        aria-hidden="true"
                      >
                        <Icon size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12.5px] font-semibold leading-snug text-[#1e1c22]">
                          {preset.labelVi}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#64748b]">
                          {preset.summaryVi}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 2: Progress & Budget (Blue) */}
          <div className="add-project-dialog__section is-blue">
            <div className="add-project-dialog__section-head">
              <TrendingUp size={15} aria-hidden="true" />
              <span>Tiến độ & Ngân sách</span>
              <span className="ml-auto rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d4ed8] tabular-nums">
                {formatShortVnd(budgetValue)}
              </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label className="text-[12.5px] font-semibold text-[#1e1c22]">
                  Trạng thái
                </Label>
                <Select
                  value={status}
                  disabled={isSubmitting}
                  onValueChange={(value) => value && onStatusChange(value)}
                >
                  <SelectTrigger className="h-[38px] w-full border-[#cdced1] bg-white">
                    <SelectValue>
                      <span className="flex items-center gap-2">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: statusTone.accent }}
                        />
                        <span className="font-medium text-[#1e1c22]">{status}</span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {!["Lập kế hoạch", "Đang thi công", "Hoàn thành"].includes(status) && (
                      <SelectItem value={status}>{status}</SelectItem>
                    )}
                    <SelectItem value="Lập kế hoạch">
                      <span className="size-2 shrink-0 rounded-full bg-[#d97706]" />
                      <span>Lập kế hoạch</span>
                    </SelectItem>
                    <SelectItem value="Đang thi công">
                      <span className="size-2 shrink-0 rounded-full bg-[#2563eb]" />
                      <span>Đang thi công</span>
                    </SelectItem>
                    <SelectItem value="Hoàn thành">
                      <span className="size-2 shrink-0 rounded-full bg-[#059669]" />
                      <span>Hoàn thành</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="project-progress" className="text-[12.5px] font-semibold text-[#1e1c22]">
                    Tiến độ hiện tại
                  </Label>
                  <span
                    className="text-[11.5px] font-bold tabular-nums"
                    style={{ color: statusTone.ink }}
                  >
                    {clampedProgress}%
                  </span>
                </div>
                <div className="add-project-dialog__number">
                  <Input
                    id="project-progress"
                    name="progress"
                    type="number"
                    min={0}
                    max={100}
                    className="tabular-nums"
                    value={progressValue}
                    onChange={(event) => setProgressValue(Number(event.target.value))}
                    required
                  />
                  <span className="tabular-nums">%</span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: statusTone.track }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{
                      width: `${clampedProgress}%`,
                      backgroundColor: statusTone.accent,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="project-contract-value" className="text-[12.5px] font-semibold text-[#1e1c22]">
                  Giá trị hợp đồng / Giá bán{" "}
                  <span className="font-normal text-[#64748b]">(tùy chọn)</span>
                </Label>
                <div className="add-project-dialog__input add-project-dialog__number">
                  <Receipt size={15} aria-hidden="true" />
                  <Input
                    id="project-contract-value"
                    name="contractValue"
                    value={contractValueInput}
                    onChange={(event) => setContractValueInput(event.target.value)}
                    type="number"
                    min={0}
                    placeholder="Chưa nhập"
                    className="tabular-nums"
                  />
                  <span>VNĐ</span>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="project-budget" className="text-[12.5px] font-semibold text-[#1e1c22]">
                  Ngân sách dự toán nội bộ
                </Label>
                <div className="add-project-dialog__input add-project-dialog__number">
                  <Banknote size={15} aria-hidden="true" />
                  <Input
                    id="project-budget"
                    name="budget"
                    value={budgetValue}
                    onChange={(event) => setBudgetValue(Number(event.target.value))}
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
                <Label htmlFor="project-team" className="text-[12.5px] font-semibold text-[#1e1c22]">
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

            {marginPreview.targetMargin !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d8e6df] bg-[#eef7f2] px-3 py-2 text-[12px]">
                <span className="font-medium text-[#1f6a45]">
                  Lãi gộp mục tiêu dự kiến (Giá bán − Ngân sách nội bộ)
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    marginPreview.targetMargin < 0
                      ? "text-[#be123c]"
                      : "text-[#047857]"
                  }`}
                >
                  {marginPreview.targetMargin >= 0 ? "+" : ""}
                  {new Intl.NumberFormat("vi-VN").format(marginPreview.targetMargin)}{" "}
                  VNĐ ({marginPreview.targetMarginPct}%)
                </span>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="project-start-date" className="text-[12.5px] font-semibold text-[#1e1c22]">
                  Ngày khởi công <span className="font-normal text-[#64748b]">(tùy chọn)</span>
                </Label>
                <div className="add-project-dialog__input">
                  <CalendarDays size={15} aria-hidden="true" />
                  <Input
                    id="project-start-date"
                    name="startDate"
                    type="date"
                    defaultValue={initialValues?.startDate ?? ""}
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="project-planned-end-date" className="text-[12.5px] font-semibold text-[#1e1c22]">
                  Dự kiến bàn giao <span className="font-normal text-[#64748b]">(tùy chọn)</span>
                </Label>
                <div className="add-project-dialog__input">
                  <CalendarDays size={15} aria-hidden="true" />
                  <Input
                    id="project-planned-end-date"
                    name="plannedEndDate"
                    type="date"
                    defaultValue={initialValues?.plannedEndDate ?? ""}
                    className="tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Image & Permissions (Emerald) */}
          <div className="add-project-dialog__section is-emerald">
            <div className="add-project-dialog__section-head">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>Hình ảnh & Phân quyền</span>
              <div className="ml-auto flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                <span className="rounded-full border border-[#ead4a8] bg-[#f6ebd5] px-2 py-0.5 text-[#855f1b]">
                  {managerIds.length} Quản lý
                </span>
                <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[#1d4ed8]">
                  {participantIds.length} Thành viên
                </span>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="project-image" className="text-[12.5px] font-semibold text-[#1e1c22]">
                Ảnh công trình <span className="font-normal text-[#64748b]">(không bắt buộc)</span>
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

            <div className="grid gap-2">
              {usersLoading ? (
                <p className="text-[12px] text-[#64748b]">
                  Đang tải danh sách tài khoản...
                </p>
              ) : availableUsers.length === 0 ? (
                <p className="rounded-md border border-[#d1fae5] bg-white px-3 py-2 text-[12px] text-[#475569]">
                  Bạn có thể phân quyền quản lý và thành viên sau trong tab Phân quyền & Cài đặt.
                </p>
              ) : (
                <>
                  <div className="add-project-dialog__input">
                    <Search size={14} aria-hidden="true" />
                    <Input
                      type="search"
                      value={userSearch}
                      onChange={(event) => setUserSearch(event.target.value)}
                      placeholder="Tìm nhanh theo tên hoặc email..."
                      aria-label="Tìm thành viên phân quyền"
                    />
                  </div>

                  <div className="max-h-[168px] overflow-y-auto rounded-lg border border-[#d1fae5] bg-white divide-y divide-[#ecfdf5]">
                    {filteredUsers.length === 0 ? (
                      <p className="px-3 py-2.5 text-[12px] text-[#64748b]">
                        Không tìm thấy tài khoản khớp từ khóa.
                      </p>
                    ) : (
                      filteredUsers.map((user) => {
                        const assigned: "none" | "participant" | "manager" =
                          managerIds.includes(user.id)
                            ? "manager"
                            : participantIds.includes(user.id)
                              ? "participant"
                              : "none";

                        return (
                          <div
                            key={user.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-[#f6fefb]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-semibold text-[#1e1c22]">
                                {user.name}
                              </p>
                              {user.email && (
                                <p className="truncate text-[11px] text-[#64748b]">
                                  {user.email}
                                </p>
                              )}
                            </div>
                            <div className="inline-flex shrink-0 items-center rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-0.5">
                              {(
                                [
                                  ["none", "Không"],
                                  ["participant", "Thành viên"],
                                  ["manager", "Quản lý"],
                                ] as const
                              ).map(([roleKey, roleLabel]) => {
                                const active = assigned === roleKey;
                                return (
                                  <button
                                    key={roleKey}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setMemberRole(user.id, roleKey)}
                                    className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                      active
                                        ? roleKey === "manager"
                                          ? "bg-[#f6ebd5] text-[#855f1b]"
                                          : roleKey === "participant"
                                            ? "bg-[#dbeafe] text-[#1d4ed8]"
                                            : "bg-white text-[#1e1c22]"
                                        : "text-[#64748b] hover:text-[#1e1c22]"
                                    }`}
                                  >
                                    {roleLabel}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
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

      <DialogFooter className="border-t border-[#ece9f0] bg-[#fbfbfd]">
        <Button
          type="button"
          variant="outline"
          onClick={handleClose}
          disabled={isSubmitting}
          className="h-9 rounded-[8px] border-[#d4d1d9] bg-white px-4 text-xs font-semibold text-[#36333c] hover:bg-[#f4f6f8]"
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-9 rounded-[8px] bg-[var(--action)] px-4 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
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

function AddProjectModalContent({
  open,
  existingIds,
  onCancel,
  onCreate,
  initialValues,
  mode = "create",
}: AddProjectModalProps) {
  const [liveStatus, setLiveStatus] = useState(
    initialValues?.status ?? "Lập kế hoạch",
  );
  const [liveCode, setLiveCode] = useState(initialValues?.id ?? "");

  const statusTone = getModalStatusTone(liveStatus);

  return (
    <DialogContent
      className="add-project-dialog max-w-[920px] sm:max-w-[920px] overflow-hidden p-0 gap-0"
      style={{ borderTop: `3px solid ${statusTone.accent}` }}
    >
      <DialogHeader
        className="border-b border-[#ece9f0] px-6 py-4 pr-14"
        style={{ backgroundColor: statusTone.bg }}
      >
        <div className="flex items-start gap-3">
          <div
            className="grid size-10 shrink-0 place-items-center rounded-[10px] border"
            style={{
              borderColor: statusTone.border,
              backgroundColor: "#ffffff",
              color: statusTone.ink,
            }}
          >
            <Building2 size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="text-[16px] font-semibold text-[#1e1c22]">
                {mode === "edit" ? "Chỉnh sửa dự án" : "Khởi tạo dự án mới"}
              </DialogTitle>
              {liveCode && (
                <span className="rounded-[5px] border border-[#ead4a8] bg-[#f6ebd5] px-2 py-0.5 text-[11.5px] font-bold tabular-nums text-[#855f1b]">
                  {liveCode}
                </span>
              )}
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  borderColor: statusTone.border,
                  backgroundColor: "#ffffff",
                  color: statusTone.ink,
                }}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: statusTone.accent }}
                />
                {liveStatus}
              </span>
            </div>
            <DialogDescription className="mt-1 text-[12.5px] text-[#5b5863]">
              Nhập thông tin cơ bản về địa điểm, ngân sách và nhân lực dự kiến.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <AddProjectForm
        key={`${initialValues?.id ?? "new"}-${mode}-${open}`}
        existingIds={existingIds}
        onCancel={onCancel}
        onCreate={onCreate}
        initialValues={initialValues}
        mode={mode}
        status={liveStatus}
        onStatusChange={setLiveStatus}
        onCodeChange={setLiveCode}
      />
    </DialogContent>
  );
}

export default function AddProjectModal(props: AddProjectModalProps) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={(nextOpen) => !nextOpen && props.onCancel()}
    >
      <AddProjectModalContent
        key={`${props.initialValues?.id ?? "new"}-${props.mode ?? "create"}-${props.open}`}
        {...props}
      />
    </Dialog>
  );
}
