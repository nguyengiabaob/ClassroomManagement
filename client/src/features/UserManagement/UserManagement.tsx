import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  FileText,
  HardHat,
  Hash,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserBadge } from "@/components/ui/user-badge";
import {
  DEPARTMENT_OPTIONS,
  EMPLOYEE_STATUS_OPTIONS,
  type EmployeeItem,
  type EmployeeStatus,
  fetchEmployees,
  getInitials,
  loadEmployeesFromStorage,
  PROJECT_ASSIGNMENT_OPTIONS,
  saveEmployeesToStorage,
  suggestNextEmployeeCode,
} from "./UserManagementService";
import "./UserManagement.css";

const DEPT_COLORS = [
  "#b88d3e", // Ban chỉ huy — Champagne Gold
  "#2563eb", // Kết cấu & Thi công — Blue
  "#00766b", // Cơ điện (M&E) — Teal
  "#d97706", // An toàn (HSE) — Amber
  "#059669", // Hồ sơ QA/QC — Emerald
];

const DEPT_SHORT_LABELS: Record<string, string> = {
  "Ban chỉ huy công trường": "Ban chỉ huy",
  "Phòng Kết cấu & Thi công": "Kết cấu & Thi công",
  "Phòng Cơ điện (M&E)": "Cơ điện (M&E)",
  "Ban An toàn lao động (HSE)": "An toàn (HSE)",
  "Phòng Hồ sơ QA/QC & Trắc đạc": "Hồ sơ QA/QC",
};

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} ₫`;
}

function formatMillionVnd(amount: number): string {
  if (amount <= 0) return "0 ₫";
  if (amount < 1_000_000) return formatVnd(amount);
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(amount / 1_000_000)} tr ₫`;
}

const SORT_LABELS: Record<"code" | "dailyRate" | "workDays", string> = {
  code: "Sắp xếp: Mã nhân sự",
  workDays: "Sắp xếp: Ngày công cao nhất",
  dailyRate: "Sắp xếp: Đơn giá / ngày",
};

function getEmployeeStatusDotColor(status: EmployeeStatus): string {
  switch (status) {
    case "Đang làm việc":
      return "#059669";
    case "Đi công tác":
      return "#0284c7";
    case "Nghỉ phép":
      return "#d97706";
    default:
      return "#e11d48";
  }
}

function getStatusTone(status: "Tất cả" | EmployeeStatus): string {
  switch (status) {
    case "Đang làm việc":
      return "active";
    case "Đi công tác":
      return "trip";
    case "Nghỉ phép":
      return "leave";
    case "Tạm ngưng":
      return "paused";
    default:
      return "all";
  }
}

function getStatusPillClass(status: EmployeeStatus): string {
  switch (status) {
    case "Đang làm việc":
      return "is-active";
    case "Đi công tác":
      return "is-trip";
    case "Nghỉ phép":
      return "is-leave";
    default:
      return "is-paused";
  }
}

export default function UserManagement() {
  const [employees, setEmployees] = useState<EmployeeItem[]>(() =>
    loadEmployeesFromStorage(),
  );
  const [lastUpdated, setLastUpdated] = useState("Hôm nay, 14:25");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"Tất cả" | EmployeeStatus>(
    "Tất cả",
  );
  const [departmentFilter, setDepartmentFilter] = useState<string>("Tất cả");
  const [sortBy, setSortBy] = useState<"code" | "dailyRate" | "workDays">(
    "code",
  );
  const [chartMetric, setChartMetric] = useState<"workdays" | "payroll">(
    "workdays",
  );

  // Create / Edit Modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeItem | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState<string>(DEPARTMENT_OPTIONS[0]);
  const [projectAssignment, setProjectAssignment] = useState<string>(
    PROJECT_ASSIGNMENT_OPTIONS[0],
  );
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [dailyRate, setDailyRate] = useState("980000");
  const [workDaysMonth, setWorkDaysMonth] = useState("24");
  const [targetDaysMonth, setTargetDaysMonth] = useState("26");
  const [status, setStatus] = useState<EmployeeStatus>("Đang làm việc");
  const [joinedDate, setJoinedDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [note, setNote] = useState("");

  // Delete Confirmation Modal state
  const [deletingEmployee, setDeletingEmployee] = useState<EmployeeItem | null>(
    null,
  );

  useEffect(() => {
    void fetchEmployees().then((list) => {
      setEmployees(list);
    });
  }, []);

  const persistEmployees = (next: EmployeeItem[]) => {
    setEmployees(next);
    saveEmployeesToStorage(next);
    const now = new Date();
    setLastUpdated(
      `Hôm nay, ${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes(),
      ).padStart(2, "0")}`,
    );
  };

  // Reconciled metrics computed directly from rows (§2.1 Data that tells the truth)
  const metrics = useMemo(() => {
    const total = employees.length;
    const active = employees.filter((e) => e.status === "Đang làm việc").length;
    const fieldTrip = employees.filter(
      (e) => e.status === "Đi công tác",
    ).length;
    const onLeave = employees.filter((e) => e.status === "Nghỉ phép").length;
    const paused = employees.filter((e) => e.status === "Tạm ngưng").length;

    console.assert(
      active + fieldTrip + onLeave + paused === total,
      "Employee status counts must sum to total headcount",
    );

    const totalWorkDays = employees.reduce(
      (sum, e) => sum + e.workDaysMonth,
      0,
    );
    const totalTargetDays = employees.reduce(
      (sum, e) => sum + e.targetDaysMonth,
      0,
    );
    const totalMonthlyPayroll = employees.reduce(
      (sum, e) => sum + e.dailyRate * e.workDaysMonth,
      0,
    );
    const activeProjectsCount = new Set(
      employees
        .filter((e) => e.status !== "Tạm ngưng")
        .map((e) => e.projectAssignment),
    ).size;

    const deptBreakdown = DEPARTMENT_OPTIONS.map((dept, index) => {
      const members = employees.filter((e) => e.department === dept);
      const count = members.length;
      const share = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
      const workDays = members.reduce((sum, e) => sum + e.workDaysMonth, 0);
      const targetDays = members.reduce((sum, e) => sum + e.targetDaysMonth, 0);
      const payroll = members.reduce(
        (sum, e) => sum + e.dailyRate * e.workDaysMonth,
        0,
      );
      const workPct =
        targetDays > 0 ? Math.round((workDays / targetDays) * 100) : 0;
      return {
        department: dept,
        shortLabel: DEPT_SHORT_LABELS[dept] ?? dept,
        count,
        share,
        workDays,
        targetDays,
        workPct,
        payroll,
        color: DEPT_COLORS[index % DEPT_COLORS.length],
      };
    }).filter((item) => item.count > 0);

    const maxDeptPayroll = Math.max(
      1,
      ...deptBreakdown.map((item) => item.payroll),
    );

    const circumference = 2 * Math.PI * 38;
    const rawSegments = EMPLOYEE_STATUS_OPTIONS.map((st) => {
      const count = employees.filter((e) => e.status === st).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        status: st,
        count,
        pct,
        color: getEmployeeStatusDotColor(st),
      };
    });
    const nonZeroCount = rawSegments.filter((s) => s.count > 0).length;
    let arcOffset = 0;
    const statusSegments = rawSegments.map((seg) => {
      const rawLen = total > 0 ? (seg.count / total) * circumference : 0;
      const drawLen =
        seg.count > 0
          ? nonZeroCount > 1
            ? Math.max(1.5, rawLen - 2)
            : rawLen
          : 0;
      const dashOffset = -arcOffset;
      arcOffset += rawLen;
      return {
        ...seg,
        dashArray: `${drawLen} ${circumference}`,
        dashOffset,
      };
    });

    return {
      total,
      active,
      fieldTrip,
      onLeave,
      paused,
      workingTotal: active + fieldTrip,
      totalWorkDays,
      totalTargetDays,
      totalMonthlyPayroll,
      activeProjectsCount,
      deptBreakdown,
      maxDeptPayroll,
      statusSegments,
    };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");
    const filtered = employees.filter((emp) => {
      const matchesStatus =
        statusFilter === "Tất cả" || emp.status === statusFilter;
      const matchesDept =
        departmentFilter === "Tất cả" || emp.department === departmentFilter;
      const matchesQuery =
        !q ||
        `${emp.code} ${emp.fullName} ${emp.role} ${emp.department} ${emp.projectAssignment} ${emp.phone} ${emp.email}`
          .toLocaleLowerCase("vi")
          .includes(q);
      return matchesStatus && matchesDept && matchesQuery;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "dailyRate") return b.dailyRate - a.dailyRate;
      if (sortBy === "workDays") return b.workDaysMonth - a.workDaysMonth;
      return a.code.localeCompare(b.code);
    });
  }, [employees, searchQuery, statusFilter, departmentFilter, sortBy]);

  const filteredPayrollSum = useMemo(
    () =>
      filteredEmployees.reduce(
        (sum, emp) => sum + emp.dailyRate * emp.workDaysMonth,
        0,
      ),
    [filteredEmployees],
  );

  const openCreateModal = () => {
    setEditingEmployee(null);
    setCode(suggestNextEmployeeCode(employees));
    setCodeError("");
    setFullName("");
    setRole("Kỹ sư hiện trường");
    setDepartment(DEPARTMENT_OPTIONS[0]);
    setProjectAssignment(PROJECT_ASSIGNMENT_OPTIONS[0]);
    setPhone("");
    setEmail("");
    setDailyRate("980000");
    setWorkDaysMonth("24");
    setTargetDaysMonth("26");
    setStatus("Đang làm việc");
    setJoinedDate(new Date().toISOString().slice(0, 10));
    setNote("");
    setIsFormOpen(true);
  };

  const openEditModal = (emp: EmployeeItem) => {
    setEditingEmployee(emp);
    setCode(emp.code);
    setCodeError("");
    setFullName(emp.fullName);
    setRole(emp.role);
    setDepartment(emp.department);
    setProjectAssignment(emp.projectAssignment);
    setPhone(emp.phone);
    setEmail(emp.email);
    setDailyRate(String(emp.dailyRate));
    setWorkDaysMonth(String(emp.workDaysMonth));
    setTargetDaysMonth(String(emp.targetDaysMonth));
    setStatus(emp.status);
    setJoinedDate(emp.joinedDate);
    setNote(emp.note ?? "");
    setIsFormOpen(true);
  };

  const handleSaveEmployee = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    const normalizedCode = code.trim().toUpperCase();

    if (!trimmedName) {
      toast.error("Vui lòng nhập họ và tên nhân sự.");
      return;
    }

    const isDuplicateCode = employees.some(
      (item) =>
        item.code.toUpperCase() === normalizedCode &&
        item.id !== editingEmployee?.id,
    );
    if (isDuplicateCode) {
      setCodeError("Mã nhân sự đã tồn tại trong sổ định biên.");
      return;
    }

    const parsedRate = Math.max(0, Number(dailyRate) || 0);
    const parsedTargetDays = Math.max(1, Math.min(31, Number(targetDaysMonth) || 26));
    const parsedWorkDays =
      status === "Tạm ngưng"
        ? 0
        : Math.max(0, Math.min(parsedTargetDays, Number(workDaysMonth) || 0));

    const payload: Omit<EmployeeItem, "id"> = {
      code: normalizedCode || suggestNextEmployeeCode(employees),
      fullName: trimmedName,
      role: role.trim() || "Kỹ sư hiện trường",
      department,
      projectAssignment,
      phone: phone.trim() || "Chưa cập nhật",
      email:
        email.trim().toLowerCase() ||
        `${normalizedCode.toLowerCase()}@constructfriendly.vn`,
      dailyRate: parsedRate,
      workDaysMonth: parsedWorkDays,
      targetDaysMonth: parsedTargetDays,
      status,
      joinedDate: joinedDate || new Date().toISOString().slice(0, 10),
      note: note.trim() || undefined,
    };

    if (editingEmployee) {
      const next = employees.map((item) =>
        item.id === editingEmployee.id ? { ...payload, id: item.id } : item,
      );
      persistEmployees(next);
      toast.success(`Đã cập nhật hồ sơ nhân sự "${trimmedName}"`);
    } else {
      const nextId =
        employees.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      persistEmployees([{ id: nextId, ...payload }, ...employees]);
      toast.success(`Đã thêm "${trimmedName}" vào danh sách nhân sự`);
    }

    setIsFormOpen(false);
    setEditingEmployee(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingEmployee) return;
    const targetName = deletingEmployee.fullName;
    const next = employees.filter((item) => item.id !== deletingEmployee.id);
    persistEmployees(next);
    setDeletingEmployee(null);
    toast.success(`Đã xóa nhân sự "${targetName}" khỏi danh sách`);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("Tất cả");
    setDepartmentFilter("Tất cả");
    setSortBy("code");
  };

  return (
    <section className="um-ledger" aria-label="Quản lý danh bạ nhân sự">
      {/* Framed Vibrant Page Header */}
      <header className="um-header">
        <div className="um-header-left">
          <span className="um-header-mark" aria-hidden="true">
            <Users size={19} />
          </span>
          <div className="um-title-group">
            <h1>Danh bạ &amp; Định biên Nhân sự</h1>
            <p className="um-finding">
              <strong>
                {metrics.workingTotal}/{metrics.total} kỹ sư &amp; đội trưởng
              </strong>{" "}
              đang điều phối tại {metrics.activeProjectsCount} dự án ·{" "}
              <span
                className={metrics.onLeave > 0 ? "font-semibold text-[#b45309]" : ""}
              >
                {metrics.onLeave} người nghỉ phép có đơn
              </span>{" "}
              và{" "}
              <span
                className={metrics.paused > 0 ? "font-semibold text-[#be123c]" : ""}
              >
                {metrics.paused} hồ sơ tạm ngưng
              </span>
              .
            </p>
          </div>
        </div>

        <div className="um-header-actions">
          <span className="um-stamp">Cập nhật {lastUpdated}</span>
          <button
            type="button"
            className="um-btn-primary"
            onClick={openCreateModal}
          >
            <Plus size={15} />
            Thêm nhân sự
          </button>
        </div>
      </header>

      {/* Visual Statistical Charts (§6: Thin Donut Ring + Ranked Horizontal Bar Chart) */}
      <div
        className="um-charts-grid"
        role="region"
        aria-label="Biểu đồ thống kê nhân sự"
      >
        {/* Chart 1: Attendance Status Distribution Donut Ring */}
        <article className="um-chart-card" data-tone="status">
          <div className="um-chart-head">
            <div className="flex items-center gap-2.5">
              <span className="um-chart-icon is-status" aria-hidden="true">
                <Activity size={15} />
              </span>
              <div>
                <h2 className="um-chart-title">Trạng thái hiện diện</h2>
                <span className="um-chart-sub">
                  <strong>
                    {metrics.workingTotal}/{metrics.total}
                  </strong>{" "}
                  đang trực &amp; công tác (
                  {metrics.total > 0
                    ? Math.round((metrics.workingTotal / metrics.total) * 100)
                    : 0}
                  %)
                </span>
              </div>
            </div>
            {statusFilter !== "Tất cả" && (
              <button
                type="button"
                className="um-chart-clear"
                onClick={() => setStatusFilter("Tất cả")}
              >
                Tất cả
              </button>
            )}
          </div>

          <div className="um-ring-layout">
            <svg
              width="92"
              height="92"
              viewBox="0 0 96 96"
              className="um-ring-svg"
              role="img"
              aria-label={`Tổng ${metrics.total} nhân sự theo trạng thái`}
            >
              <circle
                cx="48"
                cy="48"
                r="38"
                fill="none"
                stroke="#f0ebe0"
                strokeWidth="7"
              />
              {metrics.statusSegments.map((seg) =>
                seg.count > 0 ? (
                  <circle
                    key={seg.status}
                    cx="48"
                    cy="48"
                    r="38"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="7"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    transform="rotate(-90 48 48)"
                  />
                ) : null,
              )}
              <text
                x="48"
                y="46"
                textAnchor="middle"
                className="um-ring-total"
              >
                {metrics.total}
              </text>
              <text
                x="48"
                y="60"
                textAnchor="middle"
                className="um-ring-caption"
              >
                nhân sự
              </text>
            </svg>

            <div className="um-ring-legend">
              {metrics.statusSegments.map((seg) => {
                const active = statusFilter === seg.status;
                return (
                  <button
                    key={seg.status}
                    type="button"
                    className={`um-ring-row ${active ? "is-active" : ""}`}
                    onClick={() =>
                      setStatusFilter(active ? "Tất cả" : seg.status)
                    }
                  >
                    <span className="um-ring-label">
                      <span
                        className="um-ring-dot"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span>{seg.status}</span>
                    </span>
                    <span className="um-ring-val">
                      <strong>{seg.count}</strong>
                      <small>{seg.pct}%</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </article>

        {/* Chart 2: Ranked Department Workdays & Payroll Bars */}
        <article className="um-chart-card" data-tone="dept">
          <div className="um-chart-head">
            <div className="flex items-center gap-2.5">
              <span className="um-chart-icon is-dept" aria-hidden="true">
                <BarChart3 size={15} />
              </span>
              <div>
                <h2 className="um-chart-title">
                  {chartMetric === "workdays"
                    ? "Ngày công theo phòng ban"
                    : "Quỹ lương tạm tính theo phòng ban"}
                </h2>
                <span className="um-chart-sub">
                  {chartMetric === "workdays" ? (
                    <>
                      <strong>
                        {metrics.totalWorkDays}/{metrics.totalTargetDays} công
                      </strong>{" "}
                      (
                      {metrics.totalTargetDays > 0
                        ? Math.round(
                            (metrics.totalWorkDays / metrics.totalTargetDays) *
                              100,
                          )
                        : 0}
                      % kế hoạch tháng 10)
                    </>
                  ) : (
                    <>
                      Tổng quỹ lương{" "}
                      <strong>{formatVnd(metrics.totalMonthlyPayroll)}</strong>{" "}
                      ({metrics.totalWorkDays} công thực tế)
                    </>
                  )}
                </span>
              </div>
            </div>

            <div
              className="um-chart-toggle"
              role="group"
              aria-label="Chọn chỉ số biểu đồ phòng ban"
            >
              <button
                type="button"
                className={chartMetric === "workdays" ? "is-active" : ""}
                onClick={() => setChartMetric("workdays")}
              >
                Ngày công
              </button>
              <button
                type="button"
                className={chartMetric === "payroll" ? "is-active" : ""}
                onClick={() => setChartMetric("payroll")}
              >
                Quỹ lương
              </button>
            </div>
          </div>

          <div className="um-bar-list">
            {metrics.deptBreakdown.map((dept, deptIdx) => {
              const active = departmentFilter === dept.department;
              const widthPct =
                chartMetric === "workdays"
                  ? Math.min(100, dept.workPct)
                  : Math.round((dept.payroll / metrics.maxDeptPayroll) * 100);
              const barColor = DEPT_COLORS[deptIdx % DEPT_COLORS.length];
              const payrollShare =
                metrics.totalMonthlyPayroll > 0
                  ? Math.round(
                      (dept.payroll / metrics.totalMonthlyPayroll) * 100,
                    )
                  : 0;

              return (
                <button
                  key={dept.department}
                  type="button"
                  className={`um-bar-row ${active ? "is-active" : ""}`}
                  onClick={() =>
                    setDepartmentFilter(active ? "Tất cả" : dept.department)
                  }
                  title={`${dept.department}: ${dept.count} người · ${dept.workDays}/${dept.targetDays} công · ${formatVnd(dept.payroll)}`}
                >
                  <span className="um-bar-name">
                    {dept.shortLabel}
                    <small>{dept.count} ng</small>
                  </span>

                  <span className="um-bar-track" aria-hidden="true">
                    <span
                      className="um-bar-fill"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </span>

                  <span className="um-bar-val">
                    {chartMetric === "workdays" ? (
                      <>
                        <strong>
                          {dept.workDays}/{dept.targetDays}
                        </strong>
                        <small>{dept.workPct}%</small>
                      </>
                    ) : (
                      <>
                        <strong>{formatMillionVnd(dept.payroll)}</strong>
                        <small>{payrollShare}%</small>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </article>
      </div>

      {/* Main Ledger Table Panel (§7) */}
      <div className="um-panel">
        <div
          className="um-status-tabs"
          role="tablist"
          aria-label="Lọc trạng thái nhân sự"
        >
          {(["Tất cả", ...EMPLOYEE_STATUS_OPTIONS] as const).map((st) => {
            const count =
              st === "Tất cả"
                ? employees.length
                : employees.filter((e) => e.status === st).length;
            const isActive = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                data-tone={getStatusTone(st)}
                aria-selected={isActive}
                className={`um-status-tab ${isActive ? "is-active" : ""}`}
                onClick={() => setStatusFilter(st)}
              >
                <span className="um-status-tab-label">
                  {st !== "Tất cả" && (
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: getEmployeeStatusDotColor(st) }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{st}</span>
                </span>
                <span className="um-tab-count um-num">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="um-toolbar">
          <div className="um-toolbar-left">
            <label className="um-search">
              <Search size={14} />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Tìm tên, mã NV, dự án, SĐT, email..."
                aria-label="Tìm kiếm nhân sự"
              />
            </label>

            <Select
              value={departmentFilter}
              onValueChange={(value) => {
                if (value) setDepartmentFilter(value);
              }}
            >
              <SelectTrigger
                size="sm"
                className="um-select"
                aria-label="Lọc theo phòng ban"
              >
                <SelectValue>
                  {departmentFilter === "Tất cả"
                    ? "Tất cả phòng ban"
                    : departmentFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Tất cả">
                  <span className="size-2 shrink-0 rounded-[2px] bg-[#8c8f94]" />
                  <span>Tất cả phòng ban</span>
                </SelectItem>
                {DEPARTMENT_OPTIONS.map((dept, index) => (
                  <SelectItem key={dept} value={dept}>
                    <span
                      className="size-2 shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor:
                          DEPT_COLORS[index % DEPT_COLORS.length],
                      }}
                    />
                    <span>{dept}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sortBy}
              onValueChange={(value) => {
                if (value) {
                  setSortBy(value as "code" | "dailyRate" | "workDays");
                }
              }}
            >
              <SelectTrigger
                size="sm"
                className="um-select"
                aria-label="Sắp xếp theo"
              >
                <SelectValue>{SORT_LABELS[sortBy]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="code">Sắp xếp: Mã nhân sự</SelectItem>
                <SelectItem value="workDays">
                  Sắp xếp: Ngày công cao nhất
                </SelectItem>
                <SelectItem value="dailyRate">
                  Sắp xếp: Đơn giá / ngày
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <span className="um-count-summary">
            Hiển thị {filteredEmployees.length} / {employees.length} nhân sự
          </span>
        </div>

        {/* Honest Empty State Inside Frame (§11) */}
        {filteredEmployees.length === 0 ? (
          <div className="um-empty-box">
            <span>
              Không có nhân sự nào khớp bộ lọc hiện tại (
              {searchQuery || departmentFilter !== "Tất cả" || statusFilter !== "Tất cả"
                ? "đang áp dụng bộ lọc tìm kiếm"
                : "danh sách trống"}
              ).
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="um-btn-secondary"
                onClick={resetFilters}
              >
                <RotateCcw size={13} />
                Đặt lại bộ lọc
              </button>
              <button
                type="button"
                className="um-btn-primary"
                onClick={openCreateModal}
              >
                <Plus size={14} />
                Thêm nhân sự mới
              </button>
            </div>
          </div>
        ) : (
          <div className="um-table-wrap">
            <table className="um-table">
              <thead>
                <tr>
                  <th>Nhân sự & Liên hệ</th>
                  <th>Chức vụ & Phòng ban</th>
                  <th>Dự án điều phối</th>
                  <th className="is-num">Ngày công tháng</th>
                  <th className="is-num">Đơn giá / ngày</th>
                  <th className="is-num">Lương tạm tính</th>
                  <th>Trạng thái</th>
                  <th className="is-num">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((emp) => {
                  const ratio =
                    emp.targetDaysMonth > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (emp.workDaysMonth / emp.targetDaysMonth) * 100,
                          ),
                        )
                      : 0;
                  const monthlyTotal = emp.dailyRate * emp.workDaysMonth;

                  return (
                    <tr key={emp.id} onClick={() => openEditModal(emp)}>
                      <td>
                        <div className="um-identity">
                          <div className="um-identity-text">
                            <div className="um-name-line">
                              <UserBadge
                                name={emp.fullName}
                                role={emp.role}
                                department={emp.department}
                                size="md"
                                nameClassName="um-name"
                              />
                              <span className="um-code">{emp.code}</span>
                            </div>
                            <span className="um-subline pl-[38px]">
                              {emp.phone} · {emp.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="um-name">{emp.role}</div>
                        <span className="um-subline">{emp.department}</span>
                      </td>

                      <td>
                        <div className="um-name">{emp.projectAssignment}</div>
                        <span className="um-subline">
                          {emp.note ? emp.note : `Gia nhập ${emp.joinedDate}`}
                        </span>
                      </td>

                      <td className="is-num">
                        <div className="um-workdays-cell">
                          <span>
                            <strong>{emp.workDaysMonth}</strong>
                            <span style={{ color: "var(--muted)" }}>
                              {" "}
                              / {emp.targetDaysMonth} công
                            </span>
                          </span>
                          <div className="um-workdays-track">
                            <div
                              className={`um-workdays-fill ${
                                emp.workDaysMonth === 0
                                  ? "is-zero"
                                  : ratio >= 85
                                    ? "is-high"
                                    : ratio >= 60
                                      ? "is-mid"
                                      : "is-low"
                              }`}
                              style={{ width: `${ratio}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="is-num">{formatVnd(emp.dailyRate)}</td>

                      <td className="is-num">
                        {monthlyTotal > 0 ? (
                          <strong className="um-salary-val">
                            {formatVnd(monthlyTotal)}
                          </strong>
                        ) : (
                          <span style={{ color: "var(--muted)" }}>0 ₫</span>
                        )}
                      </td>

                      <td>
                        <span
                          className={`um-pill ${getStatusPillClass(emp.status)}`}
                        >
                          <span
                            className="size-[5px] shrink-0 rounded-full"
                            style={{
                              backgroundColor: getEmployeeStatusDotColor(
                                emp.status,
                              ),
                            }}
                            aria-hidden="true"
                          />
                          <span>{emp.status}</span>
                        </span>
                      </td>

                      <td
                        className="is-num"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="um-row-actions">
                          <button
                            type="button"
                            className="um-icon-btn"
                            onClick={() => openEditModal(emp)}
                            aria-label={`Sửa thông tin ${emp.fullName}`}
                            title="Sửa hồ sơ nhân sự"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="um-icon-btn is-danger"
                            onClick={() => setDeletingEmployee(emp)}
                            aria-label={`Xóa ${emp.fullName}`}
                            title="Xóa nhân sự"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer className="um-table-footer">
          <span>
            Hiển thị <strong>1–{filteredEmployees.length}</strong> trên tổng số{" "}
            <strong>{employees.length}</strong> hồ sơ nhân sự
          </span>
          <span>
            Tổng lương tạm tính theo danh sách hiển thị:{" "}
            <strong>{formatVnd(filteredPayrollSum)}</strong>
          </span>
        </footer>
      </div>

      {/* Create / Edit Employee Modal (§8.1) */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsFormOpen(false);
            setEditingEmployee(null);
            setCodeError("");
          }
        }}
      >
        <DialogContent
          className="um-edit-modal max-w-[680px]"
          data-mode={editingEmployee ? "edit" : "create"}
        >
          <DialogHeader className="um-edit-modal__header">
            <div className="flex items-start gap-3">
              {editingEmployee ? (
                <span
                  className={`um-edit-modal__avatar ${getStatusPillClass(status)}`}
                  aria-hidden="true"
                >
                  {getInitials(fullName || editingEmployee.fullName)}
                </span>
              ) : (
                <span className="um-edit-modal__icon-mark" aria-hidden="true">
                  <UserPlus size={18} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>
                    {editingEmployee
                      ? "Cập nhật hồ sơ nhân sự"
                      : "Thêm nhân sự công trường mới"}
                  </DialogTitle>
                  {editingEmployee && (
                    <span className="um-edit-modal__code-badge">
                      {editingEmployee.code}
                    </span>
                  )}
                  <span
                    className={`um-edit-modal__status-pill ${getStatusPillClass(status)}`}
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: getEmployeeStatusDotColor(status),
                      }}
                      aria-hidden="true"
                    />
                    {status}
                  </span>
                </div>
                <DialogDescription className="mt-1">
                  Điền thông tin định biên, dự án điều phối và đơn giá ngày công
                  để đồng bộ trực tiếp vào bảng lương tạm tính.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form
            onSubmit={handleSaveEmployee}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="um-modal-form">
              {/* Section 1: Identity */}
              <div className="um-modal-section" data-tone="identity">
                <div className="um-modal-section__head">
                  <span className="um-modal-section__icon" aria-hidden="true">
                    <User size={14} />
                  </span>
                  <span>Thông tin cá nhân &amp; chức vụ</span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="um-field sm:col-span-2">
                    <label htmlFor="um-fullname">Họ và tên nhân sự</label>
                    <div className="um-input-wrap">
                      <User size={14} aria-hidden="true" />
                      <input
                        id="um-fullname"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="VD: KS. Nguyễn Văn Nam"
                        required
                      />
                    </div>
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-code">Mã định danh</label>
                    <div className={`um-input-wrap ${codeError ? "is-error" : ""}`}>
                      <Hash size={14} aria-hidden="true" />
                      <input
                        id="um-code"
                        className="um-num"
                        value={code}
                        onChange={(event) => {
                          setCode(event.target.value.toUpperCase());
                          setCodeError("");
                        }}
                        placeholder="CF-NV09"
                        required
                      />
                    </div>
                    {codeError && (
                      <p className="um-field-error" role="alert">
                        {codeError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="um-field">
                    <label htmlFor="um-role">Chức vụ chuyên môn</label>
                    <div className="um-input-wrap">
                      <HardHat size={14} aria-hidden="true" />
                      <input
                        id="um-role"
                        value={role}
                        onChange={(event) => setRole(event.target.value)}
                        placeholder="VD: Kỹ sư Giám sát Kết cấu"
                        required
                      />
                    </div>
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-department">Phòng ban / Bộ phận</label>
                    <Select
                      value={department}
                      onValueChange={(value) => {
                        if (value) setDepartment(value);
                      }}
                    >
                      <SelectTrigger id="um-department" className="w-full bg-white">
                        <SelectValue>{department}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {DEPARTMENT_OPTIONS.map((dept, index) => (
                          <SelectItem key={dept} value={dept}>
                            <span
                              className="size-2 shrink-0 rounded-[2px]"
                              style={{
                                backgroundColor:
                                  DEPT_COLORS[index % DEPT_COLORS.length],
                              }}
                            />
                            <span>{dept}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Section 2: Assignment & Contact */}
              <div className="um-modal-section" data-tone="contact">
                <div className="um-modal-section__head">
                  <span className="um-modal-section__icon" aria-hidden="true">
                    <Building2 size={14} />
                  </span>
                  <span>Điều phối dự án &amp; liên hệ</span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="um-field">
                    <label htmlFor="um-project">Dự án điều phối hiện tại</label>
                    <Select
                      value={projectAssignment}
                      onValueChange={(value) => {
                        if (value) setProjectAssignment(value);
                      }}
                    >
                      <SelectTrigger id="um-project" className="w-full bg-white">
                        <SelectValue>{projectAssignment}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {PROJECT_ASSIGNMENT_OPTIONS.map((proj) => (
                          <SelectItem key={proj} value={proj}>
                            {proj}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-status">Trạng thái công tác</label>
                    <Select
                      value={status}
                      onValueChange={(value) => {
                        if (value) setStatus(value as EmployeeStatus);
                      }}
                    >
                      <SelectTrigger id="um-status" className="w-full bg-white">
                        <SelectValue>
                          <span className="flex items-center gap-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: getEmployeeStatusDotColor(status),
                              }}
                            />
                            <span>{status}</span>
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {EMPLOYEE_STATUS_OPTIONS.map((st) => (
                          <SelectItem key={st} value={st}>
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: getEmployeeStatusDotColor(st),
                              }}
                            />
                            <span>{st}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="um-field">
                    <label htmlFor="um-phone">Số điện thoại liên hệ</label>
                    <div className="um-input-wrap">
                      <Phone size={14} aria-hidden="true" />
                      <input
                        id="um-phone"
                        type="tel"
                        className="um-num"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="0903 128 456"
                        required
                      />
                    </div>
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-email">Email công việc</label>
                    <div className="um-input-wrap">
                      <Mail size={14} aria-hidden="true" />
                      <input
                        id="um-email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="ten.ho@constructfriendly.vn"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Payroll & Quota */}
              <div className="um-modal-section" data-tone="payroll">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="um-modal-section__head">
                    <span className="um-modal-section__icon" aria-hidden="true">
                      <Wallet size={14} />
                    </span>
                    <span>Định biên công &amp; lương tạm tính</span>
                  </div>
                  <span className="um-payroll-preview um-num">
                    Tạm tính:{" "}
                    <strong>
                      {formatVnd(
                        Math.max(0, Number(dailyRate) || 0) *
                          Math.max(0, Number(workDaysMonth) || 0),
                      )}
                    </strong>
                  </span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <div className="um-field">
                    <label htmlFor="um-rate">Đơn giá / ngày (VNĐ)</label>
                    <input
                      id="um-rate"
                      type="number"
                      min={0}
                      step={10000}
                      className="um-num"
                      value={dailyRate}
                      onChange={(event) => setDailyRate(event.target.value)}
                      required
                    />
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-workdays">Ngày công thực tế</label>
                    <input
                      id="um-workdays"
                      type="number"
                      min={0}
                      max={31}
                      className="um-num"
                      value={workDaysMonth}
                      onChange={(event) => setWorkDaysMonth(event.target.value)}
                      required
                    />
                  </div>

                  <div className="um-field">
                    <label htmlFor="um-targetdays">Định biên công / tháng</label>
                    <input
                      id="um-targetdays"
                      type="number"
                      min={1}
                      max={31}
                      className="um-num"
                      value={targetDaysMonth}
                      onChange={(event) => setTargetDaysMonth(event.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Note */}
              <div className="um-field">
                <label
                  htmlFor="um-note"
                  className="inline-flex items-center gap-1.5"
                >
                  <FileText size={13} className="text-[#855f1b]" aria-hidden="true" />
                  <span>Ghi chú chứng chỉ / Nhiệm vụ cụ thể</span>
                </label>
                <textarea
                  id="um-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="VD: Chứng chỉ giám sát hạng I, phụ trách nghiệm thu cốt thép Block A..."
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="um-btn-secondary um-btn-dialog"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingEmployee(null);
                  setCodeError("");
                }}
              >
                Hủy bỏ
              </button>
              <button type="submit" className="um-btn-primary um-btn-dialog">
                {editingEmployee ? "Lưu thay đổi" : "Thêm vào danh bạ"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Destructive Action Confirmation Dialog (§8.2) */}
      <Dialog
        open={Boolean(deletingEmployee)}
        onOpenChange={(open) => {
          if (!open) setDeletingEmployee(null);
        }}
      >
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Xác nhận xóa hồ sơ nhân sự</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ xóa hồ sơ khỏi sổ định biên công trường.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              Bạn sắp xóa hồ sơ của{" "}
              <strong className="font-semibold text-[#131416]">
                {deletingEmployee?.fullName} ({deletingEmployee?.code})
              </strong>
              . Quỹ lương tạm tính (
              <span className="um-num font-medium">
                {formatVnd(
                  (deletingEmployee?.dailyRate ?? 0) *
                    (deletingEmployee?.workDaysMonth ?? 0),
                )}
              </span>
              ) sẽ được khấu trừ tương ứng.
            </p>
          </DialogBody>

          <DialogFooter>
            <button
              type="button"
              className="um-btn-secondary um-btn-dialog"
              onClick={() => setDeletingEmployee(null)}
            >
              Giữ lại hồ sơ
            </button>
            <button
              type="button"
              className="um-btn-danger um-btn-dialog"
              onClick={handleConfirmDelete}
            >
              Xóa vĩnh viễn
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

