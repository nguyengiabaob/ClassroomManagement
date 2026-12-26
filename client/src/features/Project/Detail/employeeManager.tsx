import { type FormEvent, Fragment, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  HardHat,
  Hash,
  Layers,
  ListChecks,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UsersRound,
  X,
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
import { Textarea } from "@/components/ui/textarea";
import { UserBadge } from "@/components/ui/user-badge";
import type { ProjectItem } from "../projectService";

export type AttendanceStatus =
  | "Đúng giờ"
  | "Đi muộn"
  | "Vắng mặt"
  | "Nghỉ phép";

export type AvatarTone = "teal" | "amber" | "terracotta";

export interface EmployeeAttendanceRecord {
  id: number;
  date: string;
  shift: string;
  checkIn: string;
  checkOut: string;
  workUnits: number;
  status: AttendanceStatus;
  note: string;
}

export interface ProjectEmployee {
  id: number;
  code: string;
  name: string;
  role: string;
  team: string;
  phone: string;
  checkIn: string;
  checkOut: string;
  status: AttendanceStatus;
  avatarTone: AvatarTone;
  note?: string;
  attendanceHistory?: EmployeeAttendanceRecord[];
}

const ATTENDANCE_FILTERS: Array<"Tất cả" | AttendanceStatus> = [
  "Tất cả",
  "Đúng giờ",
  "Đi muộn",
  "Vắng mặt",
  "Nghỉ phép",
];

const ATTENDANCE_DESCRIPTIONS: Record<AttendanceStatus, string> = {
  "Đúng giờ": "Có mặt đúng giờ theo quy định ca trực tại công trường",
  "Đi muộn": "Check-in sau 07:15 AM tại cổng kiểm soát",
  "Vắng mặt": "Không có mặt trong ca thi công hoặc chưa điểm danh",
  "Nghỉ phép": "Nghỉ phép có đơn đã được Ban chỉ huy phê duyệt",
};

const TEAM_SHORT_LABELS: Record<string, string> = {
  "Ban chỉ huy công trường": "Ban chỉ huy",
  "Tổ Kết cấu - Bê tông": "Kết cấu - Bê tông",
  "Tổ Cơ điện M&E": "Cơ điện M&E",
  "Tổ Hoàn thiện - Kiến trúc": "Hoàn thiện",
  "Ban An toàn HSE": "An toàn HSE",
};

const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getShortPersonName(fullName: string): string {
  const parts = fullName.replace(/\([^)]*\)/g, "").trim().split(/\s+/);
  return parts[parts.length - 1] || fullName;
}

function getRecordBadgeLabel(rec: EmployeeAttendanceRecord): string {
  if (rec.status === "Đúng giờ") return rec.checkIn !== "--:--" ? rec.checkIn : "Đủ ca";
  if (rec.status === "Đi muộn") return rec.checkIn !== "--:--" ? rec.checkIn : "Muộn";
  return rec.status === "Nghỉ phép" ? "Phép" : "Vắng";
}

const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "Đúng giờ",
  "Đi muộn",
  "Vắng mặt",
  "Nghỉ phép",
];

function getAttendanceDotColor(status: AttendanceStatus): string {
  switch (status) {
    case "Đúng giờ":
      return "#059669";
    case "Đi muộn":
      return "#d97706";
    case "Vắng mặt":
      return "#e11d48";
    default:
      return "#0284c7";
  }
}

function getTeamTone(teamName: string): string {
  if (teamName.includes("Ban chỉ huy")) return "cmd";
  if (teamName.includes("Kết cấu")) return "structure";
  if (teamName.includes("Cơ điện")) return "me";
  if (teamName.includes("Hoàn thiện")) return "finishing";
  if (teamName.includes("HSE")) return "hse";
  return "all";
}

function getStatusFilterTone(filterName: "Tất cả" | AttendanceStatus): string {
  switch (filterName) {
    case "Đúng giờ":
      return "ontime";
    case "Đi muộn":
      return "late";
    case "Vắng mặt":
      return "absent";
    case "Nghỉ phép":
      return "leave";
    default:
      return "all";
  }
}

const TEAM_OPTIONS = [
  "Ban chỉ huy công trường",
  "Tổ Kết cấu - Bê tông",
  "Tổ Cơ điện M&E",
  "Tổ Hoàn thiện - Kiến trúc",
  "Ban An toàn HSE",
];

export function getEmployeesStorageKey(projectId: number) {
  return `cm_project_employees_v1_${projectId}`;
}

export function getEmployeeInitials(name: string): string {
  const clean = name
    .replace(/^(KS\.|KTS\.|TS\.|Tổ trưởng|Đội)\s*/i, "")
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function createInitialEmployees(project: ProjectItem): ProjectEmployee[] {
  const prefix = project.projectCode.split("-")[0] || "NS";
  const totalWorkforce = Math.max(1, project.expectedPersonnel || 24);
  const teamWorkers = Math.max(4, Math.round(totalWorkforce * 0.45));

  return [
    {
      id: 1,
      code: `${prefix}-NV01`,
      name: "KS. Nguyễn Văn Nam",
      role: "Chỉ huy trưởng công trường",
      team: "Ban chỉ huy công trường",
      phone: "0903 128 456",
      checkIn: "06:55",
      checkOut: "17:45",
      status: "Đúng giờ",
      avatarTone: "teal",
      note: "Điều phối tổng thể & nghiệm thu cốt thép",
    },
    {
      id: 2,
      code: `${prefix}-NV02`,
      name: "KS. Lê Minh Hiếu",
      role: "Kỹ sư trưởng Cơ điện (M&E)",
      team: "Tổ Cơ điện M&E",
      phone: "0918 442 910",
      checkIn: "07:05",
      checkOut: "17:30",
      status: "Đúng giờ",
      avatarTone: "teal",
      note: "Giám sát lắp đặt trục điện - cấp thoát nước",
    },
    {
      id: 3,
      code: `${prefix}-NV03`,
      name: "KS. Trần Đình Tú",
      role: "Giám sát An toàn lao động (HSE)",
      team: "Ban An toàn HSE",
      phone: "0987 615 204",
      checkIn: "07:28",
      checkOut: "17:30",
      status: "Đi muộn",
      avatarTone: "amber",
      note: "Kiểm tra giàn giáo mặt ngoài & thiết bị nâng",
    },
    {
      id: 4,
      code: `${prefix}-NV04`,
      name: "KTS. Phạm Thu Hà",
      role: "Kiến trúc sư hiện trường",
      team: "Tổ Hoàn thiện - Kiến trúc",
      phone: "0932 880 119",
      checkIn: "07:10",
      checkOut: "17:30",
      status: "Đúng giờ",
      avatarTone: "teal",
      note: "Kiểm soát vật liệu hoàn thiện & bản vẽ shopdrawing",
    },
    {
      id: 5,
      code: `${prefix}-TD05`,
      name: `Tổ trưởng Đặng Quốc Khánh (${teamWorkers} công nhân)`,
      role: "Tổ trưởng Cốt thép - Bê tông",
      team: "Tổ Kết cấu - Bê tông",
      phone: "0974 309 552",
      checkIn: "07:00",
      checkOut: "17:30",
      status: "Đúng giờ",
      avatarTone: "amber",
      note: `Quản lý trực tiếp ${teamWorkers}/${totalWorkforce} nhân lực dự kiến`,
    },
    {
      id: 6,
      code: `${prefix}-NV06`,
      name: "KS. Vũ Hoàng Long",
      role: "Kỹ sư Trắc đạc & Hồ sơ QA/QC",
      team: "Ban chỉ huy công trường",
      phone: "0965 712 830",
      checkIn: "--:--",
      checkOut: "--:--",
      status: "Nghỉ phép",
      avatarTone: "terracotta",
      note: "Nghỉ phép có đơn đã duyệt",
    },
  ];
}

function formatDateViShort(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function getWorkUnitsForStatus(status: AttendanceStatus, index = 0): number {
  if (status === "Vắng mặt" || status === "Nghỉ phép") return 0;
  if (status === "Đi muộn") return 0.85;
  return index % 3 === 1 ? 1.25 : 1.0;
}

function buildDefaultAttendanceHistory(
  emp: ProjectEmployee,
  project: ProjectItem,
): EmployeeAttendanceRecord[] {
  const isLeaveOrAbsent =
    emp.status === "Vắng mặt" || emp.status === "Nghỉ phép";
  const baseShift =
    emp.team === "Tổ Cơ điện M&E"
      ? "Ca ngày · Trục kỹ thuật M&E"
      : emp.team === "Ban An toàn HSE"
        ? "Ca ngày · Tuần tra HSE"
        : "Ca ngày · Khu vực thi công chính";

  return [
    {
      id: 1,
      date: "2026-11-08",
      shift: baseShift,
      checkIn: emp.checkIn,
      checkOut: emp.checkOut,
      workUnits: getWorkUnitsForStatus(emp.status, 0),
      status: emp.status,
      note:
        emp.note ||
        `Trực điều phối hiện trường dự án ${project.projectCode}`,
    },
    {
      id: 2,
      date: "2026-11-07",
      shift: `${baseShift} (Tăng ca)`,
      checkIn: "06:55",
      checkOut: "19:30",
      workUnits: 1.25,
      status: "Đúng giờ",
      note: "Nghiệm thu khối lượng giai đoạn & bàn giao ca tối",
    },
    {
      id: 3,
      date: "2026-11-06",
      shift: baseShift,
      checkIn: "07:00",
      checkOut: "17:30",
      workUnits: 1.0,
      status: "Đúng giờ",
      note: "Giám sát thi công theo bản vẽ shopdrawing đã duyệt",
    },
    {
      id: 4,
      date: "2026-11-05",
      shift: baseShift,
      checkIn: emp.id % 2 === 0 ? "07:25" : "06:58",
      checkOut: "17:30",
      workUnits: emp.id % 2 === 0 ? 0.85 : 1.0,
      status: emp.id % 2 === 0 ? "Đi muộn" : "Đúng giờ",
      note:
        emp.id % 2 === 0
          ? "Họp giao ban vật tư tại kho tổng trước khi vào cổng"
          : "Kiểm tra tim cốt & an toàn khu vực thi công",
    },
    {
      id: 5,
      date: "2026-11-04",
      shift: baseShift,
      checkIn: isLeaveOrAbsent ? "--:--" : "07:02",
      checkOut: isLeaveOrAbsent ? "--:--" : "17:35",
      workUnits: isLeaveOrAbsent ? 0 : 1.0,
      status: isLeaveOrAbsent ? "Nghỉ phép" : "Đúng giờ",
      note: isLeaveOrAbsent
        ? "Nghỉ phép có đơn báo trước Ban chỉ huy"
        : "Phối hợp kiểm định chất lượng vật tư đầu vào",
    },
    {
      id: 6,
      date: "2026-11-03",
      shift: baseShift,
      checkIn: "06:50",
      checkOut: "17:30",
      workUnits: 1.0,
      status: "Đúng giờ",
      note: "Bàn giao mặt bằng tuần mới & đối chiếu định mức",
    },
  ];
}

export function loadProjectEmployees(project: ProjectItem): ProjectEmployee[] {
  try {
    const raw = localStorage.getItem(getEmployeesStorageKey(project.id));
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectEmployee[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((emp) => ({
          ...emp,
          attendanceHistory:
            Array.isArray(emp.attendanceHistory) &&
            emp.attendanceHistory.length > 0
              ? emp.attendanceHistory
              : buildDefaultAttendanceHistory(emp, project),
        }));
      }
    }
  } catch {
    // Fallback to seeded employees
  }
  const seeded = createInitialEmployees(project).map((emp) => ({
    ...emp,
    attendanceHistory: buildDefaultAttendanceHistory(emp, project),
  }));
  saveProjectEmployees(project.id, seeded);
  return seeded;
}

export function saveProjectEmployees(
  projectId: number,
  employees: ProjectEmployee[],
) {
  try {
    localStorage.setItem(
      getEmployeesStorageKey(projectId),
      JSON.stringify(employees),
    );
    window.dispatchEvent(
      new CustomEvent("cm-project-employees-updated", {
        detail: { projectId },
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

function getStatusChipClass(status: AttendanceStatus): string {
  switch (status) {
    case "Đúng giờ":
      return "is-ontime";
    case "Đi muộn":
      return "is-late";
    case "Vắng mặt":
      return "is-absent";
    default:
      return "is-leave";
  }
}

export default function EmployeeManager({ project }: { project: ProjectItem }) {
  const [employees, setEmployees] = useState<ProjectEmployee[]>(() =>
    loadProjectEmployees(project),
  );
  const [attendanceDate, setAttendanceDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"Tất cả" | AttendanceStatus>(
    "Tất cả",
  );
  const [viewMode, setViewMode] = useState<"roster" | "timeline">("roster");
  const [calendarMonth, setCalendarMonth] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] =
    useState<ProjectEmployee | null>(null);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [role, setRole] = useState("");
  const [team, setTeam] = useState(TEAM_OPTIONS[0]);
  const [phone, setPhone] = useState("");
  const [checkIn, setCheckIn] = useState("07:00");
  const [checkOut, setCheckOut] = useState("17:30");
  const [status, setStatus] = useState<AttendanceStatus>("Đúng giờ");
  const [note, setNote] = useState("");
  const [editingHistory, setEditingHistory] = useState<
    EmployeeAttendanceRecord[]
  >([]);
  const [newLogDate, setNewLogDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [newLogShift, setNewLogShift] = useState(
    "Ca ngày · Khu vực thi công chính",
  );
  const [newLogStatus, setNewLogStatus] =
    useState<AttendanceStatus>("Đúng giờ");
  const [newLogNote, setNewLogNote] = useState("");

  // Quick attendance status dialog state
  const [statusTargetEmployee, setStatusTargetEmployee] =
    useState<ProjectEmployee | null>(null);
  const [selectedQuickStatus, setSelectedQuickStatus] =
    useState<AttendanceStatus>("Đúng giờ");

  // Delete confirmation state
  const [deletingEmployee, setDeletingEmployee] =
    useState<ProjectEmployee | null>(null);

  useEffect(() => {
    setEmployees(loadProjectEmployees(project));
  }, [project]);

  const updateEmployees = (next: ProjectEmployee[]) => {
    setEmployees(next);
    saveProjectEmployees(project.id, next);
  };

  const stats = useMemo(() => {
    const total = employees.length;
    const onTime = employees.filter((e) => e.status === "Đúng giờ").length;
    const late = employees.filter((e) => e.status === "Đi muộn").length;
    const absent = employees.filter(
      (e) => e.status === "Vắng mặt" || e.status === "Nghỉ phép",
    ).length;
    const presentCount = onTime + late;
    const attendanceRate =
      total > 0 ? Math.round((presentCount / total) * 100) : 0;

    return { total, onTime, late, absent, presentCount, attendanceRate };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi");
    return employees.filter((emp) => {
      const matchesStatus =
        statusFilter === "Tất cả" || emp.status === statusFilter;
      const matchesQuery =
        !q ||
        `${emp.code} ${emp.name} ${emp.role} ${emp.team} ${emp.phone}`
          .toLocaleLowerCase("vi")
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [employees, searchQuery, statusFilter]);

  const groupedEmployees = useMemo(() => {
    const orderedTeams = [
      ...TEAM_OPTIONS.filter((t) =>
        filteredEmployees.some((e) => e.team === t),
      ),
      ...Array.from(new Set(filteredEmployees.map((e) => e.team))).filter(
        (t) => !TEAM_OPTIONS.includes(t),
      ),
    ];

    return orderedTeams.map((teamName) => {
      const members = filteredEmployees.filter((e) => e.team === teamName);
      const presentCount = members.filter(
        (e) => e.status === "Đúng giờ" || e.status === "Đi muộn",
      ).length;
      return { team: teamName, members, presentCount };
    });
  }, [filteredEmployees]);

  const recordsByDate = useMemo(() => {
    const map = new Map<
      string,
      Array<{ emp: ProjectEmployee; rec: EmployeeAttendanceRecord }>
    >();
    filteredEmployees.forEach((emp) => {
      (emp.attendanceHistory ?? []).forEach((rec) => {
        if (!rec.date) return;
        const list = map.get(rec.date) ?? [];
        list.push({ emp, rec });
        map.set(rec.date, list);
      });
    });
    return map;
  }, [filteredEmployees]);

  const latestRecordDate = useMemo(() => {
    const allDates = Array.from(recordsByDate.keys()).sort();
    return allDates[allDates.length - 1] ?? attendanceDate;
  }, [recordsByDate, attendanceDate]);

  const activeCalendarMonth = useMemo(() => {
    if (calendarMonth) return calendarMonth;
    const [y, m] = latestRecordDate.split("-").map(Number);
    if (y && m) return { year: y, month: m - 1 };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [calendarMonth, latestRecordDate]);

  const calendarCells = useMemo(() => {
    const { year, month } = activeCalendarMonth;
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: totalSlots }, (_, idx) => {
      const d = new Date(year, month, idx - startOffset + 1);
      const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
      const weekday = idx % 7;
      return {
        iso,
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        isWeekend: weekday >= 5,
      };
    });
  }, [activeCalendarMonth]);

  const shiftCalendarMonth = (delta: number) => {
    const next = new Date(
      activeCalendarMonth.year,
      activeCalendarMonth.month + delta,
      1,
    );
    setCalendarMonth({ year: next.getFullYear(), month: next.getMonth() });
  };

  const activeCalDate = selectedCalDate ?? latestRecordDate;
  const activeCalEntries = recordsByDate.get(activeCalDate) ?? [];

  const handleQuickAttendanceChange = (
    emp: ProjectEmployee,
    nextStatus: AttendanceStatus,
  ) => {
    if (emp.status === nextStatus) return;
    const nextCheckIn =
      nextStatus === "Vắng mặt" || nextStatus === "Nghỉ phép"
        ? "--:--"
        : emp.checkIn === "--:--"
          ? nextStatus === "Đi muộn"
            ? "07:35"
            : "07:00"
          : emp.checkIn;
    const nextCheckOut =
      nextStatus === "Vắng mặt" || nextStatus === "Nghỉ phép"
        ? "--:--"
        : emp.checkOut === "--:--"
          ? "17:30"
          : emp.checkOut;

    const updated = employees.map((item) => {
      if (item.id !== emp.id) return item;
      const baseHistory =
        item.attendanceHistory ?? buildDefaultAttendanceHistory(item, project);
      const nextHistory = baseHistory.map((log, idx) =>
        idx === 0 || log.date === attendanceDate
          ? {
              ...log,
              status: nextStatus,
              checkIn: nextCheckIn,
              checkOut: nextCheckOut,
              workUnits: getWorkUnitsForStatus(nextStatus, 0),
            }
          : log,
      );
      return {
        ...item,
        status: nextStatus,
        checkIn: nextCheckIn,
        checkOut: nextCheckOut,
        attendanceHistory: nextHistory,
      };
    });
    updateEmployees(updated);
    toast.success(`Đã cập nhật chấm công "${emp.name}": ${nextStatus}`);
  };

  const handleMarkAllPresent = () => {
    const updated = employees.map((emp) => ({
      ...emp,
      status: "Đúng giờ" as AttendanceStatus,
      checkIn: emp.checkIn === "--:--" ? "07:00" : emp.checkIn,
      checkOut: emp.checkOut === "--:--" ? "17:30" : emp.checkOut,
    }));
    updateEmployees(updated);
    toast.success("Đã chấm công có mặt đúng giờ cho toàn bộ nhân sự");
  };

  const openCreateModal = () => {
    const prefix = project.projectCode.split("-")[0] || "NS";
    const existingCodes = new Set(employees.map((e) => e.code.toUpperCase()));
    let num = employees.length + 1;
    let suggested = `${prefix}-NV${String(num).padStart(2, "0")}`;
    while (existingCodes.has(suggested.toUpperCase())) {
      num += 1;
      suggested = `${prefix}-NV${String(num).padStart(2, "0")}`;
    }

    setEditingEmployee(null);
    setCode(suggested);
    setCodeError("");
    setName("");
    setRole("Kỹ sư hiện trường");
    setTeam(TEAM_OPTIONS[0]);
    setPhone("");
    setCheckIn("07:00");
    setCheckOut("17:30");
    setStatus("Đúng giờ");
    setNote("");
    setEditingHistory([]);
    setIsModalOpen(true);
  };

  const openEditModal = (emp: ProjectEmployee) => {
    const history =
      emp.attendanceHistory && emp.attendanceHistory.length > 0
        ? emp.attendanceHistory
        : buildDefaultAttendanceHistory(emp, project);
    setEditingEmployee(emp);
    setCode(emp.code);
    setCodeError("");
    setName(emp.name);
    setRole(emp.role);
    setTeam(emp.team);
    setPhone(emp.phone);
    setCheckIn(emp.checkIn === "--:--" ? "07:00" : emp.checkIn);
    setCheckOut(emp.checkOut === "--:--" ? "17:30" : emp.checkOut);
    setStatus(emp.status);
    setNote(emp.note ?? "");
    setEditingHistory(history);
    setNewLogDate(attendanceDate);
    setNewLogShift(`Ca ngày · ${emp.team}`);
    setNewLogStatus("Đúng giờ");
    setNewLogNote("");
    setIsModalOpen(true);
  };

  const handleHistoryRowStatusChange = (
    recordId: number,
    nextStatus: AttendanceStatus,
  ) => {
    setEditingHistory((prev) =>
      prev.map((rec, idx) => {
        if (rec.id !== recordId) return rec;
        const isOff = nextStatus === "Vắng mặt" || nextStatus === "Nghỉ phép";
        const nextIn = isOff
          ? "--:--"
          : rec.checkIn === "--:--"
            ? nextStatus === "Đi muộn"
              ? "07:30"
              : "07:00"
            : rec.checkIn;
        const nextOut = isOff
          ? "--:--"
          : rec.checkOut === "--:--"
            ? "17:30"
            : rec.checkOut;
        if (idx === 0) {
          setStatus(nextStatus);
          if (!isOff) {
            setCheckIn(nextIn);
            setCheckOut(nextOut);
          }
        }
        return {
          ...rec,
          status: nextStatus,
          checkIn: nextIn,
          checkOut: nextOut,
          workUnits: getWorkUnitsForStatus(nextStatus, idx),
        };
      }),
    );
  };

  const handleAddHistoryRecord = () => {
    if (!newLogDate) return;
    const isOff = newLogStatus === "Vắng mặt" || newLogStatus === "Nghỉ phép";
    const nextId =
      editingHistory.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const newRec: EmployeeAttendanceRecord = {
      id: nextId,
      date: newLogDate,
      shift: newLogShift.trim() || `Ca ngày · ${team}`,
      checkIn: isOff
        ? "--:--"
        : newLogStatus === "Đi muộn"
          ? "07:28"
          : checkIn || "07:00",
      checkOut: isOff ? "--:--" : checkOut || "17:30",
      workUnits: getWorkUnitsForStatus(newLogStatus, 0),
      status: newLogStatus,
      note:
        newLogNote.trim() ||
        note.trim() ||
        `Chấm công tại dự án ${project.projectCode}`,
    };

    const withoutSameDate = editingHistory.filter(
      (item) => item.date !== newLogDate,
    );
    const nextList = [newRec, ...withoutSameDate].sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    setEditingHistory(nextList);
    setNewLogNote("");
    toast.success(
      `Đã ghi nhận bản ghi chấm công ngày ${formatDateViShort(newLogDate)}`,
    );
  };

  const handleDeleteHistoryRecord = (recordId: number) => {
    setEditingHistory((prev) => prev.filter((item) => item.id !== recordId));
  };

  const historySummary = useMemo(() => {
    const totalDays = editingHistory.length;
    const onTimeDays = editingHistory.filter(
      (r) => r.status === "Đúng giờ",
    ).length;
    const lateDays = editingHistory.filter(
      (r) => r.status === "Đi muộn",
    ).length;
    const offDays = editingHistory.filter(
      (r) => r.status === "Vắng mặt" || r.status === "Nghỉ phép",
    ).length;
    const totalUnits = editingHistory.reduce(
      (sum, r) => sum + (Number(r.workUnits) || 0),
      0,
    );
    return { totalDays, onTimeDays, lateDays, offDays, totalUnits };
  }, [editingHistory]);

  const handleSaveEmployee = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const normalizedCode = code.trim().toUpperCase();

    if (!trimmedName) {
      toast.error("Vui lòng nhập họ tên nhân sự hoặc tên tổ đội");
      return;
    }

    const duplicate = employees.some(
      (item) =>
        item.code.toUpperCase() === normalizedCode &&
        item.id !== editingEmployee?.id,
    );
    if (duplicate) {
      setCodeError("Mã nhân sự này đã tồn tại");
      return;
    }

    const isOff = status === "Vắng mặt" || status === "Nghỉ phép";
    const avatarTone: AvatarTone =
      status === "Đi muộn"
        ? "amber"
        : isOff
          ? "terracotta"
          : "teal";

    if (editingEmployee) {
      const syncedHistory: EmployeeAttendanceRecord[] =
        editingHistory.length > 0
          ? editingHistory.map((rec, idx) =>
              idx === 0
                ? {
                    ...rec,
                    status,
                    checkIn: isOff ? "--:--" : checkIn || "07:00",
                    checkOut: isOff ? "--:--" : checkOut || "17:30",
                    workUnits: getWorkUnitsForStatus(status, 0),
                    note: note.trim() || rec.note,
                  }
                : rec,
            )
          : buildDefaultAttendanceHistory(editingEmployee, project);

      const updated = employees.map((item) =>
        item.id === editingEmployee.id
          ? {
              ...item,
              code: normalizedCode || item.code,
              name: trimmedName,
              role: role.trim() || "Kỹ sư hiện trường",
              team,
              phone: phone.trim() || "Chưa cập nhật",
              checkIn: isOff ? "--:--" : checkIn || "07:00",
              checkOut: isOff ? "--:--" : checkOut || "17:30",
              status,
              avatarTone,
              note: note.trim(),
              attendanceHistory: syncedHistory,
            }
          : item,
      );
      updateEmployees(updated);
      toast.success(`Đã cập nhật thông tin & bảng chấm công "${trimmedName}"`);
    } else {
      const nextId =
        employees.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1;
      const newEmp: ProjectEmployee = {
        id: nextId,
        code: normalizedCode || `NV-${String(nextId).padStart(2, "0")}`,
        name: trimmedName,
        role: role.trim() || "Kỹ sư hiện trường",
        team,
        phone: phone.trim() || "Chưa cập nhật",
        checkIn: isOff ? "--:--" : checkIn || "07:00",
        checkOut: isOff ? "--:--" : checkOut || "17:30",
        status,
        avatarTone,
        note: note.trim(),
      };
      newEmp.attendanceHistory = buildDefaultAttendanceHistory(newEmp, project);
      updateEmployees([newEmp, ...employees]);
      toast.success(
        `Đã thêm "${trimmedName}" vào danh sách nhân lực dự kiến`,
      );
    }

    setIsModalOpen(false);
    setEditingEmployee(null);
  };

  const confirmDeleteEmployee = () => {
    if (!deletingEmployee) return;
    const updated = employees.filter((item) => item.id !== deletingEmployee.id);
    updateEmployees(updated);
    toast.success(`Đã xóa nhân sự "${deletingEmployee.name}"`);
    setDeletingEmployee(null);
  };

  const openStatusDialog = (emp: ProjectEmployee) => {
    setStatusTargetEmployee(emp);
    setSelectedQuickStatus(emp.status);
  };

  const handleConfirmQuickStatus = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!statusTargetEmployee) return;
    handleQuickAttendanceChange(statusTargetEmployee, selectedQuickStatus);
    setStatusTargetEmployee(null);
  };

  const renderStatusPill = (emp: ProjectEmployee) => (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        openStatusDialog(emp);
      }}
      className={`emp-status-pill ${getStatusChipClass(emp.status)}`}
      title="Nhấn để cập nhật trạng thái chấm công"
      aria-label={`Cập nhật trạng thái ${emp.name}: ${emp.status}`}
    >
      <span
        className="emp-status-dot"
        style={{ backgroundColor: getAttendanceDotColor(emp.status) }}
        aria-hidden="true"
      />
      <span>{emp.status}</span>
    </button>
  );

  const onTimePct =
    stats.total > 0 ? Math.round((stats.onTime / stats.total) * 100) : 0;
  const latePct =
    stats.total > 0 ? Math.round((stats.late / stats.total) * 100) : 0;
  const offPct = Math.max(0, 100 - onTimePct - latePct);
  const hasActiveFilter =
    statusFilter !== "Tất cả" || searchQuery.trim() !== "";

  return (
    <section className="emp-ladder" aria-label="Quản lý chấm công nhân lực">
      {/* Framed Header Band */}
      <header className="emp-header">
        <div className="emp-header__top">
          <div className="emp-header__left">
            <span className="emp-header__mark" aria-hidden="true">
              <UsersRound size={18} />
            </span>
            <div className="emp-header__copy">
              <h2 className="emp-header__title">
                Điểm danh &amp; Tổ đội hiện trường
              </h2>
              <p className="emp-header__finding">
                Hiện diện{" "}
                <strong>
                  {stats.presentCount}/{stats.total} người
                </strong>{" "}
                ({stats.attendanceRate}%) ·{" "}
                <span className="emp-finding-chip is-ontime">
                  {stats.onTime} đúng giờ
                </span>{" "}
                ·{" "}
                <span
                  className={`emp-finding-chip ${stats.late > 0 ? "is-late" : ""}`}
                >
                  {stats.late} đi muộn
                </span>{" "}
                ·{" "}
                <span
                  className={`emp-finding-chip ${stats.absent > 0 ? "is-absent" : ""}`}
                >
                  {stats.absent} nghỉ / vắng
                </span>{" "}
                · Định biên {project.expectedPersonnel} người
              </p>
            </div>
          </div>

          <div className="emp-header__actions">
            <div
              className="emp-view-switch"
              role="group"
              aria-label="Chế độ xem nhân sự"
            >
              <button
                type="button"
                className={`emp-view-btn ${viewMode === "roster" ? "is-active" : ""}`}
                aria-pressed={viewMode === "roster"}
                onClick={() => setViewMode("roster")}
              >
                <ListChecks size={14} />
                <span>Điểm danh ngày</span>
              </button>
              <button
                type="button"
                className={`emp-view-btn ${viewMode === "timeline" ? "is-active" : ""}`}
                aria-pressed={viewMode === "timeline"}
                onClick={() => setViewMode("timeline")}
              >
                <CalendarRange size={14} />
                <span>Lịch</span>
              </button>
            </div>

            <button
              type="button"
              className="emp-secondary-btn"
              onClick={handleMarkAllPresent}
            >
              <CheckCheck size={14} />
              <span>Chấm công tất cả</span>
            </button>

            <button
              type="button"
              className="emp-primary-btn"
              onClick={openCreateModal}
            >
              <UserPlus size={14} />
              <span>Thêm nhân sự</span>
            </button>
          </div>
        </div>

        <div className="emp-header__controls">
          <label className="emp-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Tìm tên, mã NV, SĐT..."
              aria-label="Tìm kiếm nhân sự"
            />
          </label>

          <label className="emp-date-chip">
            <CalendarDays size={14} aria-hidden="true" />
            <input
              type="date"
              value={attendanceDate}
              onChange={(event) => setAttendanceDate(event.target.value)}
              aria-label="Chọn ngày chấm công"
            />
          </label>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("Tất cả");
                setSearchQuery("");
              }}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap text-[#6d4d13] hover:bg-[#f6ebd5]"
            >
              <X size={13} />
              <span>Xóa lọc</span>
            </button>
          )}
        </div>
      </header>

      {/* Clickable Attendance Status Filter Cards */}
      <div
        className="emp-filter-cards"
        role="group"
        aria-label="Lọc theo trạng thái chấm công"
      >
        {ATTENDANCE_FILTERS.map((filterName) => {
          const count =
            filterName === "Tất cả"
              ? employees.length
              : employees.filter((e) => e.status === filterName).length;
          const share =
            employees.length > 0
              ? Math.round((count / employees.length) * 100)
              : 0;
          const active = statusFilter === filterName;
          return (
            <button
              key={filterName}
              type="button"
              data-tone={getStatusFilterTone(filterName)}
              aria-pressed={active}
              className={`emp-filter-card ${active ? "is-active" : ""}`}
              onClick={() =>
                setStatusFilter(
                  active && filterName !== "Tất cả" ? "Tất cả" : filterName,
                )
              }
            >
              <span className="emp-filter-card__label">
                {filterName !== "Tất cả" && (
                  <span
                    className="emp-status-dot"
                    style={{
                      backgroundColor: getAttendanceDotColor(filterName),
                    }}
                    aria-hidden="true"
                  />
                )}
                <span>{filterName}</span>
              </span>
              <span className="emp-filter-card__value">
                <strong className="emp-filter-count">{count}</strong>
                <small>{share}%</small>
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Open Ledger or 6-Day Timeline */}
      <div className="emp-ledger-panel">
        {filteredEmployees.length === 0 ? (
          <div className="emp-empty">
            <UsersRound size={28} className="mx-auto text-[#855f1b]" />
            <h3>Không tìm thấy nhân sự phù hợp</h3>
            <p>
              Hãy thử từ khóa hoặc bộ lọc khác, hoặc thêm kỹ sư / tổ đội mới
              vào danh sách nhân lực dự kiến của công trình.
            </p>
            <Button
              type="button"
              onClick={openCreateModal}
              className="h-[34px] bg-[var(--action)] text-[13px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
            >
              <Plus size={15} />
              Thêm nhân sự mới
            </Button>
          </div>
        ) : viewMode === "timeline" ? (
          <div className="emp-cal">
            <div className="emp-cal-header">
              <h3 className="emp-cal-title">
                Tháng {activeCalendarMonth.month + 1}, {activeCalendarMonth.year}
              </h3>
              <div className="emp-cal-nav">
                <button
                  type="button"
                  className="emp-cal-nav-btn"
                  aria-label="Tháng trước"
                  onClick={() => shiftCalendarMonth(-1)}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="emp-cal-today-btn"
                  onClick={() => {
                    const [y, m] = latestRecordDate.split("-").map(Number);
                    if (y && m) setCalendarMonth({ year: y, month: m - 1 });
                    setSelectedCalDate(latestRecordDate);
                  }}
                >
                  Gần nhất
                </button>
                <button
                  type="button"
                  className="emp-cal-nav-btn"
                  aria-label="Tháng sau"
                  onClick={() => shiftCalendarMonth(1)}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="emp-cal-grid-wrap">
              <div className="emp-cal-weekdays" role="row">
                {WEEKDAY_LABELS.map((label, idx) => (
                  <span
                    key={label}
                    className={idx >= 5 ? "is-weekend" : ""}
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="emp-cal-grid" role="grid">
                {calendarCells.map((cell) => {
                  const entries = recordsByDate.get(cell.iso) ?? [];
                  const isToday = cell.iso === latestRecordDate;
                  const isSelected = cell.iso === activeCalDate;
                  const visible = entries.slice(0, 3);
                  const extraCount = entries.length - visible.length;

                  return (
                    <div
                      key={cell.iso}
                      role="gridcell"
                      aria-selected={isSelected}
                      className={`emp-cal-cell ${!cell.inMonth ? "is-outside" : ""} ${cell.isWeekend ? "is-weekend" : ""} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                      onClick={() => {
                        setSelectedCalDate(cell.iso);
                        if (!cell.inMonth) {
                          const [y, m] = cell.iso.split("-").map(Number);
                          if (y && m) setCalendarMonth({ year: y, month: m - 1 });
                        }
                      }}
                    >
                      <span className="emp-cal-day">{cell.day}</span>
                      <div className="emp-cal-entries">
                        {visible.map(({ emp, rec }) => (
                          <UserBadge
                            key={emp.id}
                            name={emp.name}
                            role={emp.role}
                            department={emp.team}
                            date={formatDateViShort(rec.date)}
                            trigger={
                              <button
                                type="button"
                                className={`emp-cal-pill emp-tl-mark ${getStatusChipClass(rec.status)}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openEditModal(emp);
                                }}
                              >
                                <span className="emp-cal-pill-name">
                                  {getShortPersonName(emp.name)}
                                </span>
                                <span className="emp-cal-pill-time">
                                  {getRecordBadgeLabel(rec)}
                                </span>
                              </button>
                            }
                          />
                        ))}
                        {extraCount > 0 && (
                          <span className="emp-cal-more">+{extraCount} khác</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeCalEntries.length > 0 && (
              <div className="emp-cal-detail">
                <div className="emp-cal-detail-head">
                  <strong>
                    Chi tiết ngày {formatDateViShort(activeCalDate)}
                  </strong>
                  <span>{activeCalEntries.length} bản ghi</span>
                </div>
                <div className="emp-cal-detail-list">
                  {activeCalEntries.map(({ emp, rec }) => (
                    <button
                      key={emp.id}
                      type="button"
                      className="emp-cal-detail-row"
                      onClick={() => openEditModal(emp)}
                    >
                      <span className="emp-cal-detail-person">
                        <UserBadge
                          name={emp.name}
                          role={emp.role}
                          department={emp.team}
                          size="sm"
                          nameClassName="emp-name-trigger"
                        />
                      </span>
                      <span className={`emp-tl-mark ${getStatusChipClass(rec.status)}`}>
                        {rec.status} · {getRecordBadgeLabel(rec)}
                      </span>
                      <span className="emp-cal-detail-units">
                        {rec.workUnits.toFixed(2)} công
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="emp-tl-legend">
              <div className="emp-tl-legend-items">
                <span className="emp-tl-swatch">
                  <i className="is-ontime" aria-hidden="true" />
                  Đúng giờ
                </span>
                <span className="emp-tl-swatch">
                  <i className="is-late" aria-hidden="true" />
                  Đi muộn
                </span>
                <span className="emp-tl-swatch">
                  <i className="is-leave" aria-hidden="true" />
                  Nghỉ phép
                </span>
                <span className="emp-tl-swatch">
                  <i className="is-absent" aria-hidden="true" />
                  Vắng mặt
                </span>
              </div>
              <span>Nhấn vào ngày để xem danh sách, nhấn nhân sự để sửa công</span>
            </div>
          </div>
        ) : (
          <>
            <div className="emp-table-wrap emp-table-wrap--roster">
              <table className="emp-table">
                <thead>
                  <tr>
                    <th>Nhân sự & Vai trò</th>
                    <th>Ca làm việc & Nhiệm vụ</th>
                    <th className="is-num">Trạng thái</th>
                    <th className="is-num">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedEmployees.map((group) => (
                    <Fragment key={group.team}>
                      <tr
                        className="emp-group-row"
                        data-tone={getTeamTone(group.team)}
                      >
                        <td colSpan={4}>
                          <div className="emp-group-head">
                            <strong>{group.team}</strong>
                            <span className="emp-group-badge">
                              {group.presentCount}/{group.members.length} có mặt
                            </span>
                          </div>
                        </td>
                      </tr>
                      {group.members.map((emp) => {
                        const isOffShift =
                          emp.checkIn === "--:--" || emp.checkOut === "--:--";
                        return (
                          <tr
                            key={emp.id}
                            className="emp-data-row"
                            onClick={() => openEditModal(emp)}
                          >
                            <td>
                              <div className="emp-person-copy">
                                <div className="emp-name-line">
                                  <UserBadge
                                    name={emp.name}
                                    role={emp.role}
                                    department={emp.team}
                                    size="md"
                                    nameClassName="emp-name-trigger"
                                  />
                                  <span className="emp-code-tag">
                                    {emp.code}
                                  </span>
                                </div>
                                <span className="emp-person-meta pl-[38px]">
                                  {emp.role} · {emp.phone}
                                </span>
                              </div>
                            </td>

                            <td>
                              <span
                                className={`emp-time-text ${
                                  isOffShift ? "is-off" : ""
                                }`}
                              >
                                {isOffShift
                                  ? "—"
                                  : `${emp.checkIn} – ${emp.checkOut}`}
                              </span>
                              {emp.note && (
                                <span
                                  className="emp-note-line"
                                  title={emp.note}
                                >
                                  {emp.note}
                                </span>
                              )}
                            </td>

                            <td
                              className="is-num"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {renderStatusPill(emp)}
                            </td>

                            <td
                              className="is-num"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="emp-row-actions">
                                <button
                                  type="button"
                                  className="emp-icon-btn"
                                  onClick={() => openEditModal(emp)}
                                  aria-label={`Chỉnh sửa ${emp.name}`}
                                  title="Chỉnh sửa & xem lịch chấm công"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="emp-icon-btn is-danger"
                                  onClick={() => setDeletingEmployee(emp)}
                                  aria-label={`Xóa ${emp.name}`}
                                  title="Xóa khỏi danh sách"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="emp-mobile-list">
              {filteredEmployees.map((emp) => {
                const isOffShift =
                  emp.checkIn === "--:--" || emp.checkOut === "--:--";
                return (
                  <div
                    key={emp.id}
                    className="emp-mobile-row"
                    onClick={() => openEditModal(emp)}
                  >
                    <div className="emp-mobile-top">
                      <div className="emp-person-copy">
                        <UserBadge
                          name={emp.name}
                          role={emp.role}
                          department={emp.team}
                          size="sm"
                          nameClassName="emp-name-trigger"
                        />
                        <span className="emp-person-meta pl-[34px]">
                          {emp.code} · {emp.role}
                        </span>
                      </div>

                      <div
                        className="emp-row-actions"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="emp-icon-btn"
                          onClick={() => openEditModal(emp)}
                          aria-label={`Chỉnh sửa ${emp.name}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="emp-icon-btn is-danger"
                          onClick={() => setDeletingEmployee(emp)}
                          aria-label={`Xóa ${emp.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="emp-mobile-foot">
                      <span>
                        {isOffShift
                          ? "Nghỉ ca"
                          : `${emp.checkIn} – ${emp.checkOut}`}{" "}
                        · {TEAM_SHORT_LABELS[emp.team] ?? emp.team}
                      </span>
                      <div onClick={(event) => event.stopPropagation()}>
                        {renderStatusPill(emp)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Quick Attendance Status Picker Dialog (matches TaskStatusDialog) */}
      <Dialog
        open={Boolean(statusTargetEmployee)}
        onOpenChange={(open) => !open && setStatusTargetEmployee(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#eadcc0] bg-[#f7efe0] text-[#6d4d13]"
                aria-hidden="true"
              >
                <RefreshCw size={16} strokeWidth={1.85} />
              </span>
              <div className="min-w-0">
                <DialogTitle>Cập nhật trạng thái chấm công</DialogTitle>
                <DialogDescription className="truncate">
                  {statusTargetEmployee
                    ? `${statusTargetEmployee.code} · ${statusTargetEmployee.name}`
                    : ""}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleConfirmQuickStatus} className="flex flex-col">
            <DialogBody className="flex flex-col gap-2">
              <div
                role="radiogroup"
                aria-label="Chọn trạng thái chấm công"
                className="flex flex-col gap-2"
              >
                {ATTENDANCE_STATUSES.map((st) => {
                  const isSelected = selectedQuickStatus === st;
                  const isCurrent = statusTargetEmployee?.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedQuickStatus(st)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "border-[#b88d3e] bg-[#fdfaf2]"
                          : "border-[#e6e4de] bg-white hover:bg-[#f8f7f4]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: getAttendanceDotColor(st) }}
                            aria-hidden="true"
                          />
                          <span className="text-[13.5px] font-semibold text-[#111111]">
                            {st}
                          </span>
                          {isCurrent && (
                            <span className="rounded bg-[#f0efeb] px-1.5 py-0.5 text-[11px] font-medium text-[#5f6368]">
                              Hiện tại
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 pl-4 text-[12px] text-[#5f6368]">
                          {ATTENDANCE_DESCRIPTIONS[st]}
                        </p>
                      </div>

                      {isSelected && (
                        <Check
                          size={16}
                          className="mt-0.5 shrink-0 text-[#855f1b]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStatusTargetEmployee(null)}
                className="h-9 border-[#d4d1c9] bg-white text-[13px] font-medium text-[#111111]"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="h-9 border border-[var(--action)] bg-[var(--action)] text-[13px] font-semibold text-white hover:border-[var(--action-hover)] hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                Cập nhật trạng thái
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Employee Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsModalOpen(false);
            setEditingEmployee(null);
            setCodeError("");
          }
        }}
      >
        <DialogContent
          className={`task-modal emp-modal ${
            editingEmployee ? "max-w-[900px]" : "max-w-[650px]"
          }`}
          data-mode={editingEmployee ? "edit" : "create"}
        >
          <DialogHeader className="emp-modal__header">
            <div className="flex items-start gap-3">
              {editingEmployee ? (
                <span
                  className={`emp-modal__avatar ${getStatusChipClass(status)}`}
                  aria-hidden="true"
                >
                  {getEmployeeInitials(name || editingEmployee.name)}
                </span>
              ) : (
                <span className="emp-modal__icon-mark" aria-hidden="true">
                  <UserPlus size={18} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>
                    {editingEmployee
                      ? "Cập nhật thông tin & Chấm công"
                      : "Thêm Kỹ sư / Tổ đội phụ trách"}
                  </DialogTitle>
                  <span className="emp-modal__code-badge">
                    {project.projectCode}
                  </span>
                  {editingEmployee && (
                    <span
                      className={`emp-status-pill ${getStatusChipClass(status)}`}
                    >
                      <span
                        className="emp-status-dot"
                        style={{
                          backgroundColor: getAttendanceDotColor(status),
                        }}
                        aria-hidden="true"
                      />
                      {status}
                    </span>
                  )}
                </div>
                <DialogDescription className="mt-1">
                  {editingEmployee
                    ? `Hồ sơ điều phối và nhật ký chấm công của ${editingEmployee.name} tại dự án ${project.name}.`
                    : `Nhân sự thuộc dự án ${project.name}, đồng bộ trực tiếp vào lựa chọn phụ trách công việc.`}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form
            onSubmit={handleSaveEmployee}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="task-modal__form">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="task-modal__field sm:col-span-2">
                  <div className="task-modal__label-row">
                    <label htmlFor="emp-name" className="task-modal__label">
                      Họ tên Kỹ sư / Tên tổ đội
                    </label>
                    <span className="task-modal__hint">Bắt buộc</span>
                  </div>
                  <div className="task-modal__input-box">
                    <UserCheck size={15} aria-hidden="true" />
                    <Input
                      id="emp-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="VD: KS. Nguyễn Văn Nam hoặc Tổ cốp pha 1"
                      required
                    />
                  </div>
                </div>

                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <label htmlFor="emp-code" className="task-modal__label">
                      Mã định danh
                    </label>
                  </div>
                  <div
                    className={`task-modal__input-box ${
                      codeError ? "is-error" : ""
                    }`}
                  >
                    <Hash size={15} aria-hidden="true" />
                    <Input
                      id="emp-code"
                      className="is-mono"
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value.toUpperCase());
                        setCodeError("");
                      }}
                      placeholder="NV-01"
                      required
                    />
                  </div>
                  {codeError && (
                    <p className="task-modal__error" role="alert">
                      {codeError}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <label htmlFor="emp-role" className="task-modal__label">
                      Chức vụ / Vai trò chuyên môn
                    </label>
                  </div>
                  <div className="task-modal__input-box">
                    <HardHat size={15} aria-hidden="true" />
                    <Input
                      id="emp-role"
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                      placeholder="VD: Kỹ sư giám sát kết cấu"
                      required
                    />
                  </div>
                </div>

                <div className="task-modal__field">
                  <div className="task-modal__label-row">
                    <label htmlFor="emp-phone" className="task-modal__label">
                      Số điện thoại liên hệ
                    </label>
                  </div>
                  <div className="task-modal__input-box">
                    <Phone size={15} aria-hidden="true" />
                    <Input
                      id="emp-phone"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="0903 128 456"
                    />
                  </div>
                </div>
              </div>

              <div className="task-modal__field">
                <div className="task-modal__label-row">
                  <span className="task-modal__label">Bộ phận / Tổ đội</span>
                </div>
                <div className="task-modal__chips">
                  {TEAM_OPTIONS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      data-tone={getTeamTone(t)}
                      className={`task-modal__chip emp-modal__chip ${
                        team === t ? "is-selected" : ""
                      }`}
                      onClick={() => setTeam(t)}
                    >
                      <Layers size={13} aria-hidden="true" />
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="task-modal__field">
                <div className="task-modal__label-row">
                  <span className="task-modal__label">
                    Trạng thái chấm công & Khung giờ ca
                  </span>
                </div>
                <div className="task-modal__progress-panel emp-modal__status-panel">
                  <div className="task-modal__status-pills">
                    {ATTENDANCE_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        data-tone={getStatusFilterTone(st)}
                        className={`task-modal__status-btn emp-modal__status-btn ${
                          status === st ? "is-selected" : ""
                        }`}
                        onClick={() => setStatus(st)}
                      >
                        <span
                          className="emp-status-dot"
                          style={{
                            backgroundColor: getAttendanceDotColor(st),
                          }}
                          aria-hidden="true"
                        />
                        <span>{st}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="task-modal__field">
                      <label htmlFor="emp-checkin" className="task-modal__label">
                        Giờ Check-in
                      </label>
                      <div className="task-modal__input-box">
                        <Clock size={15} aria-hidden="true" />
                        <Input
                          id="emp-checkin"
                          type="time"
                          value={checkIn}
                          onChange={(event) => setCheckIn(event.target.value)}
                        />
                      </div>
                    </div>
                    <div className="task-modal__field">
                      <label
                        htmlFor="emp-checkout"
                        className="task-modal__label"
                      >
                        Giờ Check-out dự kiến
                      </label>
                      <div className="task-modal__input-box">
                        <Clock size={15} aria-hidden="true" />
                        <Input
                          id="emp-checkout"
                          type="time"
                          value={checkOut}
                          onChange={(event) => setCheckOut(event.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="task-modal__field">
                <div className="task-modal__label-row">
                  <label htmlFor="emp-note" className="task-modal__label">
                    Ghi chú phân công ca
                  </label>
                </div>
                <Textarea
                  id="emp-note"
                  rows={2}
                  className="task-modal__textarea"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Khu vực trực ca, nhiệm vụ trọng tâm trong ngày..."
                />
              </div>

              {editingEmployee && (
                <div className="emp-history-section">
                  <div className="emp-history-head">
                    <div className="flex items-start gap-2.5">
                      <span className="emp-history-icon-mark" aria-hidden="true">
                        <CalendarDays size={16} />
                      </span>
                      <div>
                        <h4 className="emp-history-title">
                          Bảng danh sách chấm công tại dự án · {project.name}
                        </h4>
                        <p className="emp-history-subtitle">
                          Lịch sử điểm danh ca trực của{" "}
                          <strong>{name || editingEmployee.name}</strong> (
                          {code || editingEmployee.code}) tại công trường{" "}
                          {project.projectCode}
                        </p>
                      </div>
                    </div>

                    <div className="emp-history-summary">
                      <span className="emp-history-pill is-total">
                        Tổng: <strong>{historySummary.totalDays}</strong> buổi (
                        <strong>{historySummary.totalUnits.toFixed(2)}</strong>{" "}
                        công)
                      </span>
                      <span className="emp-history-pill is-ontime">
                        Đúng giờ: <strong>{historySummary.onTimeDays}</strong>
                      </span>
                      <span className="emp-history-pill is-late">
                        Đi muộn: <strong>{historySummary.lateDays}</strong>
                      </span>
                      <span className="emp-history-pill is-off">
                        Vắng/Phép: <strong>{historySummary.offDays}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Quick Add Attendance Record Row */}
                  <div className="emp-history-quickadd">
                    <input
                      type="date"
                      className="emp-history-input"
                      value={newLogDate}
                      onChange={(e) => setNewLogDate(e.target.value)}
                      aria-label="Ngày chấm công bổ sung"
                    />
                    <input
                      type="text"
                      className="emp-history-input"
                      value={newLogShift}
                      onChange={(e) => setNewLogShift(e.target.value)}
                      placeholder="Ca trực & phân khu..."
                      aria-label="Ca trực và phân khu"
                    />
                    <Select
                      value={newLogStatus}
                      onValueChange={(value) => {
                        if (value) setNewLogStatus(value as AttendanceStatus);
                      }}
                    >
                      <SelectTrigger
                        size="sm"
                        className="emp-history-select w-full"
                        aria-label="Trạng thái ngày chấm công"
                      >
                        <SelectValue>
                          <span className="flex items-center gap-1.5">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  getAttendanceDotColor(newLogStatus),
                              }}
                            />
                            <span>{newLogStatus}</span>
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {ATTENDANCE_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{
                                backgroundColor: getAttendanceDotColor(st),
                              }}
                            />
                            <span>{st}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <input
                      type="text"
                      className="emp-history-input"
                      value={newLogNote}
                      onChange={(e) => setNewLogNote(e.target.value)}
                      placeholder="Ghi chú công việc trong ca..."
                      aria-label="Ghi chú ngày công"
                    />
                    <button
                      type="button"
                      className="emp-history-add-btn"
                      onClick={handleAddHistoryRecord}
                    >
                      <Plus size={14} />
                      Ghi chấm công
                    </button>
                  </div>

                  {/* Employee Project Attendance Table */}
                  <div className="emp-history-table-wrap">
                    <table className="emp-history-table">
                      <thead>
                        <tr>
                          <th>Ngày chấm công</th>
                          <th>Ca trực & Phân khu</th>
                          <th>Giờ vào / ra</th>
                          <th className="is-num">Số công</th>
                          <th>Trạng thái</th>
                          <th>Ghi chú công việc</th>
                          <th className="is-num">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {editingHistory.map((rec, idx) => (
                          <tr key={rec.id}>
                            <td>
                              <div className="emp-history-date-cell">
                                <strong>{formatDateViShort(rec.date)}</strong>
                                {idx === 0 && (
                                  <span className="emp-history-latest-tag">
                                    Ca gần nhất
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span className="emp-history-shift">
                                {rec.shift}
                              </span>
                            </td>
                            <td>
                              <span className="emp-history-time">
                                <Clock size={12} aria-hidden="true" />
                                {rec.checkIn} - {rec.checkOut}
                              </span>
                            </td>
                            <td className="is-num">
                              <strong className="emp-history-units">
                                {Number(rec.workUnits).toFixed(2)} công
                              </strong>
                            </td>
                            <td>
                              <Select
                                value={rec.status}
                                onValueChange={(value) => {
                                  if (value) {
                                    handleHistoryRowStatusChange(
                                      rec.id,
                                      value as AttendanceStatus,
                                    );
                                  }
                                }}
                              >
                                <SelectTrigger
                                  size="xs"
                                  className={`emp-history-status-select ${getStatusChipClass(
                                    rec.status,
                                  )}`}
                                  aria-label={`Trạng thái chấm công ngày ${rec.date}`}
                                >
                                  <SelectValue>
                                    <span className="flex items-center gap-1.5">
                                      <span
                                        className="size-1.5 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor:
                                            getAttendanceDotColor(rec.status),
                                        }}
                                      />
                                      <span>{rec.status}</span>
                                    </span>
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  {ATTENDANCE_STATUSES.map((st) => (
                                    <SelectItem key={st} value={st}>
                                      <span
                                        className="size-2 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor:
                                            getAttendanceDotColor(st),
                                        }}
                                      />
                                      <span>{st}</span>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td>
                              <span className="emp-history-note">{rec.note}</span>
                            </td>
                            <td className="is-num">
                              <button
                                type="button"
                                className="emp-history-del-btn"
                                onClick={() => handleDeleteHistoryRecord(rec.id)}
                                aria-label={`Xóa bản ghi ngày ${rec.date}`}
                                title="Xóa bản ghi ngày công"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="task-modal__cancel-btn"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingEmployee(null);
                  setCodeError("");
                }}
              >
                Hủy bỏ
              </Button>
              <Button type="submit" className="task-modal__submit-btn">
                {editingEmployee ? "Lưu cập nhật" : "Thêm vào nhân lực dự án"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingEmployee)}
        onOpenChange={(open) => !open && setDeletingEmployee(null)}
      >
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Xóa nhân sự khỏi dự án</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ gỡ nhân sự khỏi danh sách điều phối công trường.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              Bạn có chắc chắn muốn xóa{" "}
              <strong className="font-semibold text-[#131416]">
                {deletingEmployee?.name}
              </strong>{" "}
              ({deletingEmployee?.code}) khỏi danh sách nhân lực của dự án{" "}
              <strong className="font-semibold text-[#131416]">
                {project.name}
              </strong>
              ?
            </p>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingEmployee(null)}
              className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={confirmDeleteEmployee}
              className="h-9 rounded-[6px] bg-[#c4242a] px-4 text-[13.5px] font-medium text-white hover:bg-[#a61d22]"
            >
              Xóa nhân sự
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

