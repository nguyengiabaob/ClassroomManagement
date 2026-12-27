import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Search, UserPlus, Users } from "lucide-react";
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
import { formatVnd } from "@/features/Project/projectOverviewHelpers";
import {
  createLaborAssignment,
  createWorker,
  getLaborError,
  getPayModelMeta,
  getWorkers,
  getWorkerTypeMeta,
  PAY_MODELS,
  updateLaborAssignment,
  WORKER_TYPES,
  type PayModel,
  type ProjectLaborAssignmentItem,
  type WorkerItem,
  type WorkerType,
} from "./laborApiService";

interface LaborAssignmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  editing: ProjectLaborAssignmentItem | null;
  existingWorkerIds: number[];
  isEn: boolean;
  onSaved: () => void;
}

const DEFAULT_TEAMS = [
  "Ban chỉ huy công trường",
  "Tổ Kết cấu - Bê tông",
  "Tổ Cơ điện M&E",
  "Tổ Hoàn thiện - Kiến trúc",
  "Ban An toàn HSE",
  "Tổ đội khoán ngoài",
];

export default function LaborAssignmentModal({
  open,
  onOpenChange,
  projectId,
  editing,
  existingWorkerIds,
  isEn,
  onSaved,
}: LaborAssignmentModalProps) {
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [workers, setWorkers] = useState<WorkerItem[]>([]);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [workerSearch, setWorkerSearch] = useState("");
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(() =>
    editing ? String(editing.workerId) : "",
  );

  // New inline worker fields
  const [newCode, setNewCode] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newWorkerType, setNewWorkerType] =
    useState<WorkerType>("DAILY_WORKER");
  const [newPhone, setNewPhone] = useState("");
  const [newDepartment, setNewDepartment] = useState(DEFAULT_TEAMS[1]);
  const [newMonthlySalary, setNewMonthlySalary] = useState("0");

  // Assignment config fields
  const [payModel, setPayModel] = useState<PayModel>(
    () => editing?.payModel ?? "DAILY_WAGE",
  );
  const [roleOnProject, setRoleOnProject] = useState(
    () => editing?.roleOnProject ?? "Công nhân thi công",
  );
  const [teamName, setTeamName] = useState(
    () => editing?.teamName || DEFAULT_TEAMS[1],
  );
  const [projectDailyRate, setProjectDailyRate] = useState(() =>
    editing ? String(Math.round(editing.projectDailyRate)) : "550000",
  );
  const [dailyAllowance, setDailyAllowance] = useState(() =>
    editing ? String(Math.round(editing.dailyAllowance)) : "50000",
  );
  const [monthlyAllocationPct, setMonthlyAllocationPct] = useState(() =>
    editing ? String(editing.monthlyAllocationPct) : "100",
  );
  const [startDate, setStartDate] = useState(
    () => editing?.startDate ?? new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(() => editing?.endDate ?? "");
  const [note, setNote] = useState(() => editing?.note ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || editing) return;
    const controller = new AbortController();
    let active = true;

    const fetchDir = async () => {
      setLoadingWorkers(true);
      try {
        const list = await getWorkers({ activeOnly: true }, controller.signal);
        if (active && !controller.signal.aborted) {
          setWorkers(list);
        }
      } catch (err) {
        if (active && !controller.signal.aborted) {
          toast.error(getLaborError(err, isEn));
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoadingWorkers(false);
        }
      }
    };

    void fetchDir();
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, editing, isEn]);

  const existingSet = useMemo(
    () => new Set(existingWorkerIds),
    [existingWorkerIds],
  );

  const availableWorkers = useMemo(() => {
    const q = workerSearch.trim().toLocaleLowerCase("vi");
    return workers.filter((w) => {
      if (existingSet.has(w.id)) return false;
      if (!q) return true;
      return `${w.code} ${w.fullName} ${w.role} ${w.department} ${w.phone}`
        .toLocaleLowerCase("vi")
        .includes(q);
    });
  }, [workers, existingSet, workerSearch]);

  const handleSelectWorker = (workerIdStr: string) => {
    setSelectedWorkerId(workerIdStr);
    const found = workers.find((w) => String(w.id) === workerIdStr);
    if (!found) return;
    setRoleOnProject(found.role || "Nhân sự thi công");
    setTeamName(found.department || DEFAULT_TEAMS[1]);
    setProjectDailyRate(String(Math.round(found.defaultDailyRate || 500000)));
    setDailyAllowance(String(Math.round(found.dailyAllowance || 0)));
    if (found.workerType === "INTERNAL_STAFF") {
      setPayModel("MONTHLY_SALARY");
    } else if (found.workerType === "SUBCONTRACTOR_LEAD") {
      setPayModel("SUBCONTRACT");
    } else {
      setPayModel("DAILY_WAGE");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      const parsedDailyRate = Math.max(0, Number(projectDailyRate) || 0);
      const parsedAllowance = Math.max(0, Number(dailyAllowance) || 0);
      const parsedAllocPct = Math.max(
        0,
        Math.min(100, Number(monthlyAllocationPct) || 0),
      );

      if (editing) {
        await updateLaborAssignment(editing.id, {
          payModel,
          roleOnProject: roleOnProject.trim() || editing.roleOnProject,
          teamName: teamName.trim() || DEFAULT_TEAMS[0],
          projectDailyRate: parsedDailyRate,
          dailyAllowance: parsedAllowance,
          monthlyAllocationPct: parsedAllocPct,
          startDate: startDate || null,
          endDate: endDate || null,
          note: note.trim() || null,
        });
        toast.success(
          isEn
            ? "Updated project labor assignment"
            : "Đã cập nhật phân công nhân sự dự án",
        );
      } else {
        let workerId = Number(selectedWorkerId);
        if (mode === "new") {
          const trimmedName = newFullName.trim();
          if (!trimmedName) {
            toast.error(
              isEn
                ? "Please enter the worker's full name."
                : "Vui lòng nhập họ tên nhân sự mới.",
            );
            setSaving(false);
            return;
          }
          const created = await createWorker({
            code: newCode.trim() || undefined,
            fullName: trimmedName,
            workerType: newWorkerType,
            role: roleOnProject.trim() || "Nhân sự thi công",
            department: newDepartment.trim() || teamName.trim(),
            phone: newPhone.trim() || undefined,
            defaultDailyRate: parsedDailyRate,
            dailyAllowance: parsedAllowance,
            monthlySalary:
              newWorkerType === "INTERNAL_STAFF"
                ? Math.max(0, Number(newMonthlySalary) || 0)
                : 0,
          });
          workerId = created.id;
        } else if (!Number.isInteger(workerId) || workerId <= 0) {
          toast.error(
            isEn
              ? "Please select a worker from the company directory."
              : "Vui lòng chọn một nhân sự từ danh bạ công ty.",
          );
          setSaving(false);
          return;
        }

        await createLaborAssignment(projectId, {
          workerId,
          payModel,
          roleOnProject: roleOnProject.trim() || "Nhân sự thi công",
          teamName: teamName.trim() || DEFAULT_TEAMS[1],
          projectDailyRate: parsedDailyRate,
          dailyAllowance: parsedAllowance,
          monthlyAllocationPct: parsedAllocPct,
          startDate: startDate || null,
          endDate: endDate || null,
          note: note.trim() || null,
        });
        toast.success(
          isEn
            ? "Assigned worker to project"
            : "Đã phân công nhân sự vào dự án",
        );
      }

      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? isEn
                ? `Edit assignment · ${editing.workerName}`
                : `Cập nhật phân công · ${editing.workerName}`
              : isEn
                ? "Assign Worker to Project"
                : "Phân công nhân sự vào dự án"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? isEn
                ? "Update pay model, project daily rate, allowance, or salary allocation %."
                : "Điều chỉnh cơ chế tính công, đơn giá ngày công, phụ cấp hoặc tỷ lệ phân bổ lương."
              : isEn
                ? "Pick from the company worker directory or create a new worker inline."
                : "Chọn nhân sự có sẵn từ danh bạ công ty hoặc tạo hồ sơ nhân sự mới ngay tại đây."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <DialogBody className="space-y-4">
            {!editing && (
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("existing")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === "existing"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Users size={13} aria-hidden="true" />
                  <span>
                    {isEn ? "From Company Directory" : "Chọn từ danh bạ công ty"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("new")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === "new"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <UserPlus size={13} aria-hidden="true" />
                  <span>{isEn ? "Create New Worker" : "Tạo nhân sự mới"}</span>
                </button>
              </div>
            )}

            {!editing && mode === "existing" && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    value={workerSearch}
                    onChange={(e) => setWorkerSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? "Search worker by code, name, phone..."
                        : "Tìm theo mã NV, họ tên, chức danh, SĐT..."
                    }
                    className="pl-8 text-xs"
                  />
                </div>

                {loadingWorkers ? (
                  <p className="py-3 text-center text-xs text-muted-foreground">
                    {isEn
                      ? "Loading company workers..."
                      : "Đang tải danh bạ nhân sự công ty..."}
                  </p>
                ) : availableWorkers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                    {isEn
                      ? "No available workers match. Switch to 'Create New Worker' to add one."
                      : "Không có nhân sự khả dụng phù hợp. Chuyển sang 'Tạo nhân sự mới' để thêm nhanh."}
                  </div>
                ) : (
                  <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-muted/20 p-2">
                    {availableWorkers.map((w) => {
                      const selected = selectedWorkerId === String(w.id);
                      const typeMeta = getWorkerTypeMeta(w.workerType, isEn);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => handleSelectWorker(String(w.id))}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                            selected
                              ? "border-[#b88d3e] bg-[#faf6ec] dark:border-[#b88d3e] dark:bg-[#332712]/60"
                              : "border-transparent bg-card hover:border-border"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-[#855f1b] dark:text-[#deb975]">
                                {w.code}
                              </span>
                              <span className="truncate text-xs font-semibold text-foreground">
                                {w.fullName}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                              {w.role}
                              {w.department ? ` · ${w.department}` : ""}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="block text-[10.5px] font-medium text-muted-foreground">
                              {typeMeta.shortLabel}
                            </span>
                            <span className="text-[11px] font-semibold text-foreground tabular-nums">
                              {w.workerType === "INTERNAL_STAFF" &&
                              w.monthlySalary > 0
                                ? `${formatVnd(w.monthlySalary)}/th`
                                : `${formatVnd(w.defaultDailyRate)}/công`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {!editing && mode === "new" && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Full name *" : "Họ và tên *"}
                  </Label>
                  <Input
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Worker code (optional)" : "Mã nhân sự (tự sinh nếu trống)"}
                  </Label>
                  <Input
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="NV-015"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Worker type" : "Phân loại nhân sự"}
                  </Label>
                  <Select
                    value={newWorkerType}
                    onValueChange={(v) => {
                      const next = v as WorkerType;
                      setNewWorkerType(next);
                      setPayModel(
                        next === "INTERNAL_STAFF"
                          ? "MONTHLY_SALARY"
                          : next === "SUBCONTRACTOR_LEAD"
                            ? "SUBCONTRACT"
                            : "DAILY_WAGE",
                      );
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {getWorkerTypeMeta(newWorkerType, isEn).label}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {WORKER_TYPES.map((wt) => (
                        <SelectItem key={wt} value={wt}>
                          {getWorkerTypeMeta(wt, isEn).label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Phone" : "Số điện thoại"}
                  </Label>
                  <Input
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0909 123 456"
                  />
                </div>
                {newWorkerType === "INTERNAL_STAFF" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs">
                      {isEn
                        ? "Monthly gross salary (VNĐ)"
                        : "Lương tháng gộp (VNĐ)"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step={500000}
                      value={newMonthlySalary}
                      onChange={(e) => setNewMonthlySalary(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {isEn ? "Pay model on project" : "Cơ chế tính chi phí"}
                </Label>
                <Select
                  value={payModel}
                  onValueChange={(v) => setPayModel(v as PayModel)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue>
                      {getPayModelMeta(payModel, isEn).label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {PAY_MODELS.map((pm) => (
                      <SelectItem key={pm} value={pm}>
                        {getPayModelMeta(pm, isEn).label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {isEn ? "Role on project" : "Vai trò tại dự án"}
                </Label>
                <Input
                  value={roleOnProject}
                  onChange={(e) => setRoleOnProject(e.target.value)}
                  placeholder="Thợ sắt / Kỹ sư giám sát..."
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {isEn ? "Team / Crew" : "Tổ đội / Phòng ban"}
                </Label>
                <Input
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Tổ Kết cấu - Bê tông"
                />
              </div>

              {payModel === "MONTHLY_SALARY" ? (
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn
                      ? "Monthly allocation % (0-100)"
                      : "Tỷ lệ phân bổ lương vào dự án (%)"}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={monthlyAllocationPct}
                    onChange={(e) => setMonthlyAllocationPct(e.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Project daily rate (VNĐ)" : "Đơn giá ngày công (VNĐ)"}
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step={10000}
                    value={projectDailyRate}
                    onChange={(e) => setProjectDailyRate(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {isEn ? "Daily allowance (VNĐ)" : "Phụ cấp ngày (ăn/đi lại)"}
                </Label>
                <Input
                  type="number"
                  min={0}
                  step={10000}
                  value={dailyAllowance}
                  onChange={(e) => setDailyAllowance(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Start date" : "Từ ngày"}
                  </Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "End date" : "Đến ngày"}
                  </Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">{isEn ? "Note" : "Ghi chú"}</Label>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isEn
                    ? "Shift assignment, safety note..."
                    : "Ghi chú phân công ca trực, khu vực thi công..."
                }
              />
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[var(--action)] text-white hover:bg-[var(--action-hover)]"
            >
              {saving
                ? isEn
                  ? "Saving..."
                  : "Đang lưu..."
                : editing
                  ? isEn
                    ? "Save changes"
                    : "Lưu thay đổi"
                  : isEn
                    ? "Assign to project"
                    : "Xác nhận phân công"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
