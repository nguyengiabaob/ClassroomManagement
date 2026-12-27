import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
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
import { UserBadge } from "@/components/ui/user-badge";
import {
  createWorker,
  deleteWorker,
  getLaborError,
  getWorkers,
  getWorkerTypeMeta,
  updateWorker,
  WORKER_TYPES,
  type WorkerItem,
  type WorkerType,
} from "@/features/Labor/laborApiService";
import { useLanguage } from "@/features/Language/LanguageContext";
import { formatVnd } from "@/features/Project/projectOverviewHelpers";
import { DEPARTMENT_OPTIONS, getInitials } from "./UserManagementService";
import "./UserManagement.css";

export default function UserManagement() {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const [workers, setWorkers] = useState<WorkerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | WorkerType>("ALL");
  const [activeOnly, setActiveOnly] = useState(true);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkerItem | null>(null);
  const [code, setCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [workerType, setWorkerType] = useState<WorkerType>("DAILY_WORKER");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState<string>(DEPARTMENT_OPTIONS[0]);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [defaultDailyRate, setDefaultDailyRate] = useState("550000");
  const [monthlySalary, setMonthlySalary] = useState("0");
  const [dailyAllowance, setDailyAllowance] = useState("50000");
  const [bankAccount, setBankAccount] = useState("");
  const [bankName, setBankName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<WorkerItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const load = async () => {
      setLoading(true);
      try {
        const list = await getWorkers(
          { activeOnly: activeOnly ? true : undefined },
          controller.signal,
        );
        if (mounted && !controller.signal.aborted) {
          setWorkers(list);
          setError("");
        }
      } catch (err) {
        if (mounted && !controller.signal.aborted) {
          setError(getLaborError(err, isEn));
        }
      } finally {
        if (mounted && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [activeOnly, reloadTick, isEn]);

  const refresh = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  const stats = useMemo(() => {
    const total = workers.length;
    const internal = workers.filter(
      (w) => w.workerType === "INTERNAL_STAFF",
    ).length;
    const daily = workers.filter((w) => w.workerType === "DAILY_WORKER").length;
    const subLead = workers.filter(
      (w) => w.workerType === "SUBCONTRACTOR_LEAD",
    ).length;
    const assignedCount = workers.filter(
      (w) => w.activeProjectsCount > 0,
    ).length;
    return { total, internal, daily, subLead, assignedCount };
  }, [workers]);

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");
    return workers.filter((w) => {
      if (typeFilter !== "ALL" && w.workerType !== typeFilter) return false;
      if (!q) return true;
      return `${w.code} ${w.fullName} ${w.role} ${w.department} ${w.phone} ${w.email} ${w.activeProjectNames.join(" ")}`
        .toLocaleLowerCase("vi")
        .includes(q);
    });
  }, [workers, searchQuery, typeFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setCode("");
    setFullName("");
    setWorkerType("DAILY_WORKER");
    setRole("Công nhân thi công");
    setDepartment(DEPARTMENT_OPTIONS[1]);
    setPhone("");
    setEmail("");
    setDefaultDailyRate("550000");
    setMonthlySalary("0");
    setDailyAllowance("50000");
    setBankAccount("");
    setBankName("");
    setIsActive(true);
    setNote("");
    setIsFormOpen(true);
  };

  const openEditModal = (worker: WorkerItem) => {
    setEditing(worker);
    setCode(worker.code);
    setFullName(worker.fullName);
    setWorkerType(worker.workerType);
    setRole(worker.role);
    setDepartment(worker.department || DEPARTMENT_OPTIONS[0]);
    setPhone(worker.phone);
    setEmail(worker.email);
    setDefaultDailyRate(String(Math.round(worker.defaultDailyRate)));
    setMonthlySalary(String(Math.round(worker.monthlySalary)));
    setDailyAllowance(String(Math.round(worker.dailyAllowance)));
    setBankAccount(worker.bankAccount ?? "");
    setBankName(worker.bankName ?? "");
    setIsActive(worker.isActive);
    setNote(worker.note ?? "");
    setIsFormOpen(true);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      toast.error(
        isEn
          ? "Please enter the worker's full name."
          : "Vui lòng nhập họ và tên nhân sự.",
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: code.trim() || undefined,
        fullName: trimmedName,
        workerType,
        role: role.trim() || "Nhân sự thi công",
        department: department.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        defaultDailyRate: Math.max(0, Number(defaultDailyRate) || 0),
        monthlySalary:
          workerType === "INTERNAL_STAFF"
            ? Math.max(0, Number(monthlySalary) || 0)
            : 0,
        dailyAllowance: Math.max(0, Number(dailyAllowance) || 0),
        bankAccount: bankAccount.trim() || null,
        bankName: bankName.trim() || null,
        isActive,
        note: note.trim() || null,
      };

      if (editing) {
        await updateWorker(editing.id, payload);
        toast.success(
          isEn
            ? `Updated worker "${trimmedName}"`
            : `Đã cập nhật hồ sơ nhân sự "${trimmedName}"`,
        );
      } else {
        await createWorker(payload);
        toast.success(
          isEn
            ? `Added "${trimmedName}" to company directory`
            : `Đã thêm "${trimmedName}" vào danh bạ nhân sự công ty`,
        );
      }
      setIsFormOpen(false);
      refresh();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const res = await deleteWorker(deleting.id);
      toast.success(
        res.deactivated
          ? isEn
            ? `Deactivated "${deleting.fullName}" (history preserved)`
            : `Đã chuyển "${deleting.fullName}" sang tạm ngưng (giữ lịch sử chấm công)`
          : isEn
            ? `Deleted "${deleting.fullName}"`
            : `Đã xóa nhân sự "${deleting.fullName}" khỏi danh bạ`,
      );
      setDeleting(null);
      refresh();
    } catch (err) {
      toast.error(getLaborError(err, isEn));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section
      className="w-full space-y-4 text-foreground"
      aria-label={isEn ? "Company Worker Directory" : "Danh bạ nhân sự công ty"}
    >
      {/* Header */}
      <header className="flex flex-col justify-between gap-3 rounded-xl border border-border border-t-[3px] border-t-[#b88d3e] bg-card px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-[#e6ce9e] bg-[#f6ebd5] text-[#6d4d13] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
          >
            <Users className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {isEn
                ? "Company Worker & Crew Directory"
                : "Danh bạ Nhân sự & Tổ đội Công ty"}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {loading
                ? isEn
                  ? "Syncing live worker directory..."
                  : "Đang tải danh bạ nhân sự từ hệ thống..."
                : isEn
                  ? `${stats.total} workers (${stats.assignedCount} assigned to active projects) — immediately assignable inside any project.`
                  : `${stats.total} nhân sự (${stats.assignedCount} người đang điều phối tại dự án) — sẵn sàng phân công trực tiếp vào mọi công trình.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw
              className={`size-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isEn ? "Refresh" : "Làm mới"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreateModal}
            className="h-9 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{isEn ? "Add Worker" : "Thêm nhân sự"}</span>
          </Button>
        </div>
      </header>

      {/* 4 Summary KPI Strip */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Total Directory" : "Tổng hồ sơ nhân sự"}
            </span>
            <div className="mt-1 text-2xl font-bold text-foreground tabular-nums">
              {loading ? "—" : stats.total}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
              {stats.assignedCount}{" "}
              {isEn ? "on active projects" : "đang tham gia dự án"}
            </p>
          </div>
          <div className="p-4">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Internal Staff / Engineers" : "Biên chế / Kỹ sư"}
            </span>
            <div className="mt-1 text-2xl font-bold text-[#1d4ed8] tabular-nums dark:text-[#93c5fd]">
              {loading ? "—" : stats.internal}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isEn ? "Monthly salary allocation" : "Lương tháng phân bổ"}
            </p>
          </div>
          <div className="p-4">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Daily Field Workers" : "Công nhật hiện trường"}
            </span>
            <div className="mt-1 text-2xl font-bold text-[#047857] tabular-nums dark:text-[#6ee7b7]">
              {loading ? "—" : stats.daily}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isEn ? "Daily wage attendance" : "Chấm công theo ngày"}
            </p>
          </div>
          <div className="p-4">
            <span className="text-xs font-medium text-muted-foreground">
              {isEn ? "Subcontractor / Crew Leads" : "Tổ đội / Thầu phụ"}
            </span>
            <div className="mt-1 text-2xl font-bold text-[#b45309] tabular-nums dark:text-[#fcd34d]">
              {loading ? "—" : stats.subLead}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isEn ? "Work package leads" : "Đầu mối giao khoán"}
            </p>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-xs text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b]/40 dark:text-[#fda4af]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={refresh}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw size={12.5} aria-hidden="true" />
            <span>{isEn ? "Retry" : "Thử lại"}</span>
          </Button>
        </div>
      )}

      {/* Main Directory Panel */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {/* Type filter tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div
            role="tablist"
            aria-label={isEn ? "Filter by worker type" : "Lọc theo loại nhân sự"}
            className="flex flex-wrap items-center gap-1"
          >
            {(["ALL", ...WORKER_TYPES] as const).map((tKey) => {
              const active = typeFilter === tKey;
              const count =
                tKey === "ALL"
                  ? workers.length
                  : workers.filter((w) => w.workerType === tKey).length;
              return (
                <button
                  key={tKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTypeFilter(tKey)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#e6ce9e] bg-[#faf6ec] text-[#855f1b] dark:border-[#6d4d13] dark:bg-[#332712] dark:text-[#deb975]"
                      : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  }`}
                >
                  <span>
                    {tKey === "ALL"
                      ? isEn
                        ? "All"
                        : "Tất cả"
                      : getWorkerTypeMeta(tKey, isEn).shortLabel}
                  </span>
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10.5px] tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px]">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Search code, name, phone, project..."
                    : "Tìm mã, họ tên, chức danh, dự án, SĐT..."
                }
                className="h-8.5 pl-8 text-xs"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="rounded border-border"
              />
              <span>{isEn ? "Active only" : "Chỉ hiện đang hoạt động"}</span>
            </label>
          </div>
        </div>

        {/* Table */}
        {loading && workers.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {isEn ? "Loading worker directory..." : "Đang tải danh sách nhân sự..."}
          </div>
        ) : filteredWorkers.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-foreground">
              {isEn
                ? "No workers found"
                : "Chưa có hồ sơ nhân sự nào khớp bộ lọc"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isEn
                ? "Add engineers, daily workers, or subcontractor leads so project managers can assign them directly."
                : "Thêm kỹ sư, công nhật hoặc tổ đội trưởng để chỉ huy trưởng có thể phân công trực tiếp vào các công trình."}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="mt-4 gap-1.5 bg-[var(--action)] text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
            >
              <Plus size={14} aria-hidden="true" />
              <span>{isEn ? "Add first worker" : "Thêm nhân sự đầu tiên"}</span>
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground">
                  <th className="px-4 py-2.5">
                    {isEn ? "Worker" : "Nhân sự"}
                  </th>
                  <th className="px-3 py-2.5">
                    {isEn ? "Type & Dept" : "Phân loại & Bộ phận"}
                  </th>
                  <th className="px-3 py-2.5">
                    {isEn ? "Active Projects" : "Dự án đang tham gia"}
                  </th>
                  <th className="px-3 py-2.5">
                    {isEn ? "Contact" : "Liên hệ"}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isEn ? "Default Rate / Salary" : "Đơn giá / Lương"}
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    {isEn ? "Actions" : "Thao tác"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredWorkers.map((w) => {
                  const typeMeta = getWorkerTypeMeta(w.workerType, isEn);
                  return (
                    <tr
                      key={w.id}
                      className="transition-colors hover:bg-muted/20"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserBadge
                            name={w.fullName}
                            initials={getInitials(w.fullName)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10.5px] font-bold text-foreground tabular-nums">
                                {w.code}
                              </span>
                              <span className="font-semibold text-foreground">
                                {w.fullName}
                              </span>
                              {!w.isActive && (
                                <span className="rounded-full border border-[#fecdd3] bg-[#fff1f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#be123c] dark:border-[#682135] dark:bg-[#2c151b] dark:text-[#fda4af]">
                                  {isEn ? "Inactive" : "Tạm ngưng"}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                              {w.role}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                            typeMeta.tone === "blue"
                              ? "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8] dark:border-[#1e3a5f] dark:bg-[#132036] dark:text-[#93c5fd]"
                              : typeMeta.tone === "amber"
                                ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309] dark:border-[#784910] dark:bg-[#2c210e] dark:text-[#fcd34d]"
                                : "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] dark:border-[#14533c] dark:bg-[#11261e] dark:text-[#6ee7b7]"
                          }`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        {w.department && (
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            {w.department}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        {w.activeProjectsCount === 0 ? (
                          <span className="text-[11px] text-muted-foreground">
                            {isEn ? "Unassigned" : "Chưa phân công"}
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1">
                            {w.activeProjectNames.slice(0, 2).map((pName) => (
                              <span
                                key={pName}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-foreground"
                              >
                                <Building2
                                  size={10.5}
                                  aria-hidden="true"
                                  className="text-[#855f1b] dark:text-[#deb975]"
                                />
                                <span className="max-w-[160px] truncate">
                                  {pName}
                                </span>
                              </span>
                            ))}
                            {w.activeProjectsCount > 2 && (
                              <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] font-semibold text-muted-foreground tabular-nums">
                                +{w.activeProjectsCount - 2}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-[11.5px] text-muted-foreground">
                        {w.phone && (
                          <div className="flex items-center gap-1 tabular-nums">
                            <Phone size={11} aria-hidden="true" />
                            <span>{w.phone}</span>
                          </div>
                        )}
                        {w.email && (
                          <div className="mt-0.5 flex items-center gap-1">
                            <Mail size={11} aria-hidden="true" />
                            <span className="max-w-[180px] truncate">
                              {w.email}
                            </span>
                          </div>
                        )}
                        {!w.phone && !w.email && <span>—</span>}
                      </td>

                      <td className="px-3 py-3 text-right tabular-nums">
                        {w.workerType === "INTERNAL_STAFF" &&
                        w.monthlySalary > 0 ? (
                          <>
                            <div className="font-bold text-foreground">
                              {formatVnd(w.monthlySalary)}
                            </div>
                            <div className="text-[10.5px] text-muted-foreground">
                              {isEn ? "/ month" : "/ tháng"}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-bold text-foreground">
                              {formatVnd(w.defaultDailyRate)}
                            </div>
                            <div className="text-[10.5px] text-muted-foreground">
                              {isEn ? "/ day" : "/ công"}
                              {w.dailyAllowance > 0
                                ? ` (+${formatVnd(w.dailyAllowance)})`
                                : ""}
                            </div>
                          </>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(w)}
                            title={isEn ? "Edit worker" : "Sửa hồ sơ"}
                            className="size-7.5 p-0 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil size={13.5} aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleting(w)}
                            title={isEn ? "Delete worker" : "Xóa nhân sự"}
                            className="size-7.5 p-0 text-[#be123c] hover:bg-[#fff1f2] dark:text-[#fda4af]"
                          >
                            <Trash2 size={13.5} aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Worker Modal */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isEn
                  ? `Edit Worker · ${editing.code}`
                  : `Cập nhật hồ sơ nhân sự · ${editing.code}`
                : isEn
                  ? "Add Worker to Company Directory"
                  : "Thêm nhân sự vào danh bạ công ty"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Workers saved here are synced via /api/labor/workers and immediately assignable in any project."
                : "Hồ sơ lưu tại đây được đồng bộ qua /api/labor/workers và sẵn sàng phân công ở mọi dự án."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave}>
            <DialogBody className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Full name *" : "Họ và tên *"}
                  </Label>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="KS. Nguyễn Văn Nam"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Worker code" : "Mã nhân sự (tự sinh nếu trống)"}
                  </Label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="NV-001"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Worker type" : "Phân loại nhân sự"}
                  </Label>
                  <Select
                    value={workerType}
                    onValueChange={(v) => setWorkerType(v as WorkerType)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue>
                        {getWorkerTypeMeta(workerType, isEn).label}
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
                    {isEn ? "Role / Trade" : "Chức danh / Tay nghề"}
                  </Label>
                  <Input
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Thợ cốp pha / Kỹ sư hiện trường"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Department / Crew" : "Phòng ban / Tổ đội"}
                  </Label>
                  <Input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Phòng Kết cấu & Thi công"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Phone" : "Số điện thoại"}
                  </Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0903 128 456"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Email</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nam.nguyen@company.vn"
                  />
                </div>

                {workerType === "INTERNAL_STAFF" ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {isEn
                        ? "Monthly gross salary (VNĐ)"
                        : "Lương tháng gộp (VNĐ)"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step={500000}
                      value={monthlySalary}
                      onChange={(e) => setMonthlySalary(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {isEn
                        ? "Default daily rate (VNĐ)"
                        : "Đơn giá ngày công mặc định (VNĐ)"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step={10000}
                      value={defaultDailyRate}
                      onChange={(e) => setDefaultDailyRate(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {isEn ? "Default daily allowance (VNĐ)" : "Phụ cấp ngày (VNĐ)"}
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
                      {isEn ? "Bank name" : "Ngân hàng"}
                    </Label>
                    <Input
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Vietcombank"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {isEn ? "Bank account" : "Số TK"}
                    </Label>
                    <Input
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="0123456789"
                    />
                  </div>
                </div>
              </div>

              {editing && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span>
                    {isEn
                      ? "Active (available for project assignment)"
                      : "Đang hoạt động (cho phép phân công vào dự án)"}
                  </span>
                </label>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">{isEn ? "Note" : "Ghi chú"}</Label>
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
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
                      ? "Add worker"
                      : "Thêm nhân sự"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Remove worker?" : "Xác nhận xóa / ngừng nhân sự?"}
            </DialogTitle>
            <DialogDescription>
              {deleting &&
                (isEn
                  ? `Remove "${deleting.fullName}" (${deleting.code})? If they have project attendance history, they will be safely deactivated instead of permanently deleted.`
                  : `Bạn có chắc muốn xóa "${deleting.fullName}" (${deleting.code})? Nếu đã có lịch sử chấm công, hệ thống sẽ chuyển sang trạng thái tạm ngưng để bảo toàn dữ liệu.`)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={isDeleting}
            >
              {isEn ? "Cancel" : "Hủy"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting
                ? isEn
                  ? "Removing..."
                  : "Đang xử lý..."
                : isEn
                  ? "Confirm remove"
                  : "Xác nhận"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
