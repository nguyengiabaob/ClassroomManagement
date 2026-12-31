import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Layers,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Warehouse,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/features/Language/LanguageContext";
import {
  formatCompactVnd,
  formatShortDate,
  formatVnd,
  getProjectOverview,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "@/features/Project/projectOverviewService";
import {
  canManageProject,
  canWriteProjectTasks,
  getProjects,
  resolveProjectFinancialPermissions,
  type ProjectFinancialPermissions,
  type ProjectItem,
} from "@/features/Project/projectService";
import type { RootState } from "@/redux/store";
import MaterialCatalogPanel from "./MaterialCatalogPanel";
import MaterialPlanModal from "./MaterialPlanModal";
import MaterialTransactionModal from "./MaterialTransactionModal";
import {
  buildProjectMaterialsCsv,
  cancelMaterialTransaction,
  deleteProjectMaterialPlan,
  formatMaterialQty,
  getMaterialCatalog,
  getMaterialsError,
  getMaterialTxStatusMeta,
  getMaterialTxTypeMeta,
  getOverPlanExcessPct,
  getProjectMaterialsSummary,
  getProjectMaterialTransactions,
  getSuppliers,
  MATERIAL_TX_STATUSES,
  MATERIAL_TX_TYPES,
  postMaterialTransaction,
  type MaterialCatalogItem,
  type MaterialTransactionData,
  type MaterialTxStatus,
  type MaterialTxType,
  type ProjectMaterialRow,
  type ProjectMaterialsSummary,
  type SupplierItem,
} from "./materialsApiService";

interface MaterialsPageProps {
  project?: ProjectItem;
  embedded?: boolean;
  milestones?: ProjectMilestoneItem[];
  allocations?: ProjectBudgetAllocationItem[];
  canManage?: boolean;
  canWrite?: boolean;
  financialPermissions?: ProjectFinancialPermissions;
  approvalRequiredAbove?: number | null;
  onMaterialsChanged?: () => void;
  onOpenSettings?: () => void;
}

type MaterialsSubTab = "inventory" | "transactions" | "catalog";
type StockAlertFilter = "ALL" | "LOW_STOCK" | "OVER_PLAN";

interface SessionUserFallback {
  id?: number;
  role?: string;
}

function readStoredSessionUser(): SessionUserFallback {
  try {
    const raw = localStorage.getItem("user_session");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as SessionUserFallback)
      : {};
  } catch {
    return {};
  }
}

const TX_TYPE_BADGE: Record<
  "import" | "issue" | "return" | "adjust",
  string
> = {
  import: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  issue: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  return: "border-[#b2dcd6] bg-[#e6f4f2] text-[#00574f]",
  adjust: "border-[#fde68a] bg-[#fffbeb] text-[#b45309]",
};

const TX_STATUS_BADGE: Record<
  "draft" | "approved" | "posted" | "cancelled",
  string
> = {
  draft: "border-[#d4d1c9] bg-[#f8f7f4] text-[#475569]",
  approved: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  posted: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  cancelled: "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]",
};

export default function MaterialsPage({
  project: propProject,
  embedded = false,
  milestones: propMilestones,
  allocations: propAllocations,
  canManage: propCanManage,
  canWrite: propCanWrite,
  financialPermissions: propFinancialPermissions,
  approvalRequiredAbove: propApprovalThreshold,
  onMaterialsChanged,
  onOpenSettings,
}: MaterialsPageProps) {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const reduxUser = useSelector((state: RootState) => state.users);
  const currentUser = useMemo(() => {
    const fallback = readStoredSessionUser();
    return {
      id: reduxUser.id ?? fallback.id,
      role: reduxUser.role || fallback.role || "",
    };
  }, [reduxUser.id, reduxUser.role]);

  // Standalone mode project picker state
  const [standaloneProjects, setStandaloneProjects] = useState<ProjectItem[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(!propProject);
  const [selectedStandaloneProjectId, setSelectedStandaloneProjectId] =
    useState<number | null>(null);
  const [standaloneMilestones, setStandaloneMilestones] = useState<
    ProjectMilestoneItem[]
  >([]);
  const [standaloneAllocations, setStandaloneAllocations] = useState<
    ProjectBudgetAllocationItem[]
  >([]);
  const [standaloneThreshold, setStandaloneThreshold] = useState<number | null>(
    null,
  );
  const [standaloneProjectDetail, setStandaloneProjectDetail] =
    useState<ProjectItem | null>(null);

  useEffect(() => {
    if (propProject) return;
    const controller = new AbortController();
    getProjects(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setStandaloneProjects(res.data);
        setSelectedStandaloneProjectId((prev) => {
          if (prev && res.data.some((p) => p.id === prev)) return prev;
          return res.data[0]?.id ?? null;
        });
      })
      .catch(() => {
        // Standalone fallback handled by empty state
      })
      .finally(() => {
        if (!controller.signal.aborted) setProjectsLoading(false);
      });
    return () => controller.abort();
  }, [propProject]);

  const activeProject = useMemo(() => {
    if (propProject) return propProject;
    const base =
      standaloneProjects.find((p) => p.id === selectedStandaloneProjectId) ??
      standaloneProjects[0] ??
      null;
    if (base && standaloneProjectDetail?.id === base.id) {
      return standaloneProjectDetail;
    }
    return base;
  }, [
    propProject,
    standaloneProjects,
    selectedStandaloneProjectId,
    standaloneProjectDetail,
  ]);

  const activeProjectId = activeProject?.id ?? null;

  const canManage = useMemo(() => {
    if (propCanManage !== undefined) return propCanManage;
    return canManageProject(currentUser, activeProject);
  }, [propCanManage, currentUser, activeProject]);

  const canWrite = useMemo(() => {
    if (propCanWrite !== undefined) return propCanWrite;
    return canWriteProjectTasks(currentUser, activeProject);
  }, [propCanWrite, currentUser, activeProject]);

  const finPerms = useMemo(
    () =>
      propFinancialPermissions ??
      resolveProjectFinancialPermissions(currentUser, activeProject),
    [propFinancialPermissions, currentUser, activeProject],
  );
  const canManagePlans = finPerms.canManageMaterialPlans;
  const canPostTx = finPerms.canPostMaterialTransactions;
  const canApproveAbove = finPerms.canApproveAboveThreshold;

  // Fetch milestones & allocations in standalone mode when not provided via props
  useEffect(() => {
    if (!activeProjectId || (propMilestones && propAllocations)) return;
    const controller = new AbortController();
    getProjectOverview(activeProjectId, controller.signal)
      .then((ov) => {
        if (controller.signal.aborted) return;
        setStandaloneMilestones(ov.milestones);
        setStandaloneAllocations(ov.budgetSummary.allocations);
        setStandaloneThreshold(ov.costConfig?.approvalRequiredAbove ?? null);
        setStandaloneProjectDetail(ov.project);
      })
      .catch(() => {
        // Optional helper metadata
      });
    return () => controller.abort();
  }, [activeProjectId, propMilestones, propAllocations]);

  const approvalRequiredAbove = propApprovalThreshold ?? standaloneThreshold;

  const milestones = propMilestones ?? standaloneMilestones;
  const allocations = propAllocations ?? standaloneAllocations;

  // Live Materials data state
  const [subTab, setSubTab] = useState<MaterialsSubTab>("inventory");
  const [summary, setSummary] = useState<ProjectMaterialsSummary | null>(null);
  const [transactions, setTransactions] = useState<MaterialTransactionData[]>([]);
  const [catalog, setCatalog] = useState<MaterialCatalogItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(Boolean(activeProjectId));
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Filters
  const [invSearch, setInvSearch] = useState("");
  const [invCategory, setInvCategory] = useState("ALL");
  const [invAlertFilter, setInvAlertFilter] = useState<StockAlertFilter>("ALL");

  const [txTypeFilter, setTxTypeFilter] = useState<"ALL" | MaterialTxType>("ALL");
  const [txStatusFilter, setTxStatusFilter] = useState<"ALL" | MaterialTxStatus>(
    "ALL",
  );

  // Action & modal states
  const [busyTxId, setBusyTxId] = useState<number | null>(null);
  const [txModalConfig, setTxModalConfig] = useState<{
    open: boolean;
    type: MaterialTxType;
    materialId: number | null;
  }>({ open: false, type: "PURCHASE_IMPORT", materialId: null });
  const [planModalConfig, setPlanModalConfig] = useState<{
    open: boolean;
    editingRow: ProjectMaterialRow | null;
  }>({ open: false, editingRow: null });

  const refreshAll = useCallback(
    (notifyParent = false) => {
      setReloadTick((n) => n + 1);
      if (notifyParent) {
        onMaterialsChanged?.();
      }
    },
    [onMaterialsChanged],
  );

  useEffect(() => {
    if (!activeProjectId) return;
    const controller = new AbortController();

    Promise.all([
      getProjectMaterialsSummary(activeProjectId, controller.signal),
      getProjectMaterialTransactions(
        activeProjectId,
        { page: 1, pageSize: 100 },
        controller.signal,
      ),
      getMaterialCatalog({ activeOnly: false }, controller.signal).catch(
        () => [],
      ),
      getSuppliers({ activeOnly: false }, controller.signal).catch(() => []),
    ])
      .then(([sum, txRes, catList, supList]) => {
        if (controller.signal.aborted) return;
        setSummary(sum);
        setTransactions(txRes.items);
        setCatalog(catList);
        setSuppliers(supList);
        setError("");
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(getMaterialsError(err, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeProjectId, reloadTick, isEn]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const row of summary?.items ?? []) {
      if (row.category) set.add(row.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [summary?.items]);

  const filteredRows = useMemo(() => {
    const q = invSearch.trim().toLocaleLowerCase("vi");
    return (summary?.items ?? []).filter((row) => {
      if (invCategory !== "ALL" && row.category !== invCategory) return false;
      if (invAlertFilter === "LOW_STOCK" && !row.isLowStock) return false;
      if (invAlertFilter === "OVER_PLAN" && !row.isOverPlan) return false;
      if (!q) return true;
      return `${row.code} ${row.name} ${row.category} ${row.zone ?? ""} ${row.milestoneCode ?? ""} ${row.allocationName ?? ""}`
        .toLocaleLowerCase("vi")
        .includes(q);
    });
  }, [summary?.items, invSearch, invCategory, invAlertFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (txTypeFilter !== "ALL" && tx.type !== txTypeFilter) return false;
      if (txStatusFilter !== "ALL" && tx.status !== txStatusFilter) return false;
      return true;
    });
  }, [transactions, txTypeFilter, txStatusFilter]);

  const handleExportCsv = () => {
    if (!summary || filteredRows.length === 0) {
      toast.info(
        isEn ? "No rows to export." : "Không có dòng vật tư nào để xuất CSV.",
      );
      return;
    }
    const csv = buildProjectMaterialsCsv(filteredRows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${activeProject?.projectCode || `PRJ-${activeProjectId}`}-materials.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handlePostTx = async (tx: MaterialTransactionData) => {
    if (!canPostTx || busyTxId) return;
    setBusyTxId(tx.id);
    try {
      await postMaterialTransaction(tx.id);
      toast.success(
        isEn
          ? `Posted voucher ${tx.code} and updated stock & expenses.`
          : `Đã ghi sổ phiếu ${tx.code} và đồng bộ tồn kho & sổ chi phí.`,
      );
      refreshAll(true);
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setBusyTxId(null);
    }
  };

  const handleCancelTx = async (tx: MaterialTransactionData) => {
    if (!canPostTx || busyTxId) return;
    const needsDirector =
      Boolean(tx.needsDirectorApproval) ||
      (approvalRequiredAbove != null &&
        approvalRequiredAbove > 0 &&
        tx.netAmount > approvalRequiredAbove);
    if (tx.status === "POSTED" && needsDirector && !canApproveAbove) return;
    const confirmed = window.confirm(
      isEn
        ? `Cancel voucher ${tx.code}? If already posted, stock balances and auto-generated project expenses will be reversed.`
        : `Hủy phiếu ${tx.code}? Nếu phiếu đã ghi sổ, hệ thống sẽ hoàn tác tồn kho và các khoản chi phí tự động liên quan.`,
    );
    if (!confirmed) return;

    setBusyTxId(tx.id);
    try {
      await cancelMaterialTransaction(tx.id);
      toast.success(
        isEn
          ? `Cancelled voucher ${tx.code} and reversed ledger entries.`
          : `Đã hủy phiếu ${tx.code} và hoàn tác tồn kho / sổ chi phí.`,
      );
      refreshAll(true);
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    } finally {
      setBusyTxId(null);
    }
  };

  const handleDeletePlan = async (row: ProjectMaterialRow) => {
    if (!canManagePlans || !activeProjectId || !row.planId) return;
    const confirmed = window.confirm(
      isEn
        ? `Remove ${row.name} from this project's BOQ material plan?`
        : `Xóa định mức của "${row.name}" khỏi kế hoạch dự án?`,
    );
    if (!confirmed) return;
    try {
      await deleteProjectMaterialPlan(activeProjectId, row.planId);
      toast.success(
        isEn ? "Removed material plan." : "Đã xóa định mức vật tư khỏi dự án.",
      );
      refreshAll(true);
    } catch (err) {
      toast.error(getMaterialsError(err, isEn));
    }
  };

  const openTxModal = (type: MaterialTxType, materialId: number | null = null) => {
    setTxModalConfig({ open: true, type, materialId });
  };

  const kpis = summary?.kpis;
  const policy = summary?.materialCostPolicy ?? "ON_PURCHASE_DIRECT";

  return (
    <div
      className={
        embedded
          ? "space-y-4"
          : "mx-auto w-full max-w-[1360px] space-y-4 px-4 py-5 sm:px-6"
      }
    >
      {/* Standalone Header + Project Selector */}
      {!embedded && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#e6e4de] bg-white px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]">
              <Warehouse size={20} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-[#111111]">
                {isEn
                  ? "Construction Materials & Inventory Ledger"
                  : "Quản lý Vật tư & Tồn kho Công trình"}
              </h1>
              <p className="mt-0.5 text-[13px] text-[#5f6368]">
                {isEn
                  ? "Track BOQ norms, Moving Weighted Average stock, and automatic expense ledger sync per project."
                  : "Theo dõi định mức BOQ, giá bình quân gia quyền, phiếu nhập xuất và đồng bộ sổ chi phí dự án."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 min-w-[260px]">
            <Building2 size={15} className="shrink-0 text-[#855f1b]" aria-hidden="true" />
            <Select
              value={activeProjectId ? String(activeProjectId) : ""}
              disabled={projectsLoading || standaloneProjects.length === 0}
              onValueChange={(val) => {
                if (!val) return;
                setLoading(true);
                setError("");
                setSelectedStandaloneProjectId(Number(val));
              }}
            >
              <SelectTrigger className="h-9 w-full bg-white text-[12.5px]">
                <SelectValue>
                  {projectsLoading
                    ? isEn
                      ? "Loading projects..."
                      : "Đang tải dự án..."
                    : activeProject
                      ? `${activeProject.projectCode} · ${activeProject.name}`
                      : isEn
                        ? "Select project"
                        : "Chọn công trình"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {standaloneProjects.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.projectCode} · {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* No project available in standalone mode */}
      {!activeProjectId && !projectsLoading ? (
        <div className="rounded-xl border border-dashed border-[#d4d1c9] bg-white p-8 text-center">
          <Package size={28} className="mx-auto text-[#855f1b]" aria-hidden="true" />
          <h2 className="mt-2 text-[15px] font-semibold text-[#111111]">
            {isEn ? "No project selected" : "Chưa có dự án để quản lý vật tư"}
          </h2>
          <p className="mt-1 text-[12.5px] text-[#64748b]">
            {isEn
              ? "Create a project first to track material norms, site stock, and purchase/issue vouchers."
              : "Vui lòng tạo ít nhất một dự án trước khi thiết lập định mức vật tư và lập phiếu kho."}
          </p>
        </div>
      ) : (
        <>
          {/* Active Material Cost Policy Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e6ce9e] bg-[#fdf8ec] px-4 py-2.5">
            <div className="flex items-center gap-2.5 text-[12.5px] text-[#6d4d13]">
              <ShieldCheck size={16} className="shrink-0 text-[#855f1b]" aria-hidden="true" />
              <span>
                {policy === "ON_PURCHASE_DIRECT"
                  ? isEn
                    ? "Mode: Direct-to-Site (Project Expense is recorded immediately when Purchase Import is posted)"
                    : "Chế độ: Giao thẳng công trường (tính chi phí dự án ngay khi Ghi sổ phiếu nhập mua)"
                  : isEn
                    ? "Mode: Site Inventory (Moving Weighted Average — Project Expense is recorded on Site Issue)"
                    : "Chế độ: Quản lý tồn kho (giá bình quân gia quyền — tính chi phí khi Xuất thi công)"}
              </span>
              {summary?.location?.name && (
                <span className="hidden rounded-full border border-[#e6ce9e] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#855f1b] sm:inline-block">
                  {summary.location.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {onOpenSettings && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onOpenSettings}
                  className="h-7.5 gap-1.5 border-[#e6ce9e] bg-white text-[11.5px] font-semibold text-[#855f1b] hover:bg-[#f6ebd5]"
                >
                  <Settings2 size={13} aria-hidden="true" />
                  <span>{isEn ? "Cost Settings" : "Cấu hình chi phí"}</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setLoading(true);
                  refreshAll(false);
                }}
                className="h-7.5 gap-1 border-[#e6ce9e] bg-white text-[11.5px] text-[#6d4d13]"
              >
                <RefreshCw size={12.5} aria-hidden="true" />
                <span>{isEn ? "Refresh" : "Làm mới"}</span>
              </Button>
            </div>
          </div>

          {/* 4 Real Accounting KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#e6e4de] bg-white p-4">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#5f6368]">
                <span>{isEn ? "BOQ Material Norm" : "Định mức BOQ"}</span>
                <Layers size={15} className="text-[#855f1b]" aria-hidden="true" />
              </div>
              <strong className="mt-2 block text-[20px] font-bold text-[#111111] tabular-nums">
                {loading && !kpis ? "—" : formatCompactVnd(kpis?.plannedTotalValue ?? 0, isEn)}
              </strong>
              <span className="mt-0.5 block text-[11.5px] text-[#64748b] tabular-nums">
                {kpis?.totalCatalogItems ?? 0}{" "}
                {isEn ? "tracked material lines" : "hạng mục vật tư theo dõi"}
              </span>
            </div>

            <div className="rounded-xl border border-[#e6e4de] bg-white p-4">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#5f6368]">
                <span>
                  {isEn ? "Stock On Hand (Net)" : "Giá trị tồn kho (Trước VAT)"}
                </span>
                <Warehouse size={15} className="text-[#1d4ed8]" aria-hidden="true" />
              </div>
              <strong className="mt-2 block text-[20px] font-bold text-[#1d4ed8] tabular-nums">
                {loading && !kpis ? "—" : formatCompactVnd(kpis?.stockOnHandValue ?? 0, isEn)}
              </strong>
              <span className="mt-0.5 block text-[11.5px] text-[#64748b] tabular-nums">
                {isEn ? "Purchased (Net)" : "Tổng đã nhập (Net)"}:{" "}
                {formatCompactVnd(kpis?.purchasedTotalValue ?? 0, isEn)}
              </span>
            </div>

            <div className="rounded-xl border border-[#e6e4de] bg-white p-4">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#5f6368]">
                <span>
                  {isEn
                    ? "Consumed / Spend (Net)"
                    : "Đã tiêu thụ / Thực chi (Trước VAT)"}
                </span>
                <CheckCircle2 size={15} className="text-[#047857]" aria-hidden="true" />
              </div>
              <strong className="mt-2 block text-[20px] font-bold text-[#047857] tabular-nums">
                {loading && !kpis ? "—" : formatCompactVnd(kpis?.consumedTotalValue ?? 0, isEn)}
              </strong>
              <span className="mt-0.5 block text-[11.5px] text-[#64748b] tabular-nums">
                {kpis && kpis.plannedTotalValue > 0
                  ? `${Math.round((kpis.consumedTotalValue / kpis.plannedTotalValue) * 1000) / 10}% ${isEn ? "of BOQ norm" : "so với định mức BOQ"}`
                  : isEn
                    ? "Synced with project expenses"
                    : "Đồng bộ sổ chi phí dự án"}
              </span>
            </div>

            <div className="rounded-xl border border-[#e6e4de] bg-white p-4">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#5f6368]">
                <span>{isEn ? "Control Alerts" : "Cảnh báo kiểm soát"}</span>
                <AlertTriangle
                  size={15}
                  className={
                    (kpis?.lowStockCount ?? 0) + (kpis?.overPlanCount ?? 0) > 0
                      ? "text-[#be123c]"
                      : "text-[#059669]"
                  }
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex items-baseline gap-3 tabular-nums">
                <span
                  className={`text-[18px] font-bold ${
                    (kpis?.lowStockCount ?? 0) > 0
                      ? "text-[#b45309]"
                      : "text-[#111111]"
                  }`}
                >
                  {kpis?.lowStockCount ?? 0}{" "}
                  <small className="text-[11.5px] font-medium text-[#64748b]">
                    {isEn ? "low stock" : "sắp hết"}
                  </small>
                </span>
                <span className="text-[#cbd5e1]">·</span>
                <span
                  className={`text-[18px] font-bold ${
                    (kpis?.overPlanCount ?? 0) > 0
                      ? "text-[#be123c]"
                      : "text-[#111111]"
                  }`}
                >
                  {kpis?.overPlanCount ?? 0}{" "}
                  <small className="text-[11.5px] font-medium text-[#64748b]">
                    {isEn ? "over BOQ" : "vượt ĐM"}
                  </small>
                </span>
              </div>
              <span className="mt-0.5 block text-[11.5px] text-[#64748b]">
                {(kpis?.lowStockCount ?? 0) + (kpis?.overPlanCount ?? 0) === 0
                  ? isEn
                    ? "All materials within plan & safe stock"
                    : "Tồn kho và định mức trong ngưỡng an toàn"
                  : isEn
                    ? "Review highlighted items below"
                    : "Cần rà soát các vật tư được đánh dấu"}
              </span>
            </div>
          </div>

          {/* Sub-tab bar + global actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e6e4de] bg-white px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist">
              {(
                [
                  {
                    id: "inventory" as const,
                    label: isEn
                      ? `BOQ Norms & Site Stock (${summary?.items.length ?? 0})`
                      : `Định mức & Tồn kho công trình (${summary?.items.length ?? 0})`,
                    icon: Package,
                  },
                  {
                    id: "transactions" as const,
                    label: isEn
                      ? `Material Vouchers (${transactions.length})`
                      : `Lịch sử Phiếu Vật tư (${transactions.length})`,
                    icon: ClipboardList,
                  },
                  {
                    id: "catalog" as const,
                    label: isEn
                      ? "Catalog & Suppliers"
                      : "Danh mục chuẩn & Nhà cung cấp",
                    icon: BookOpen,
                  },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = subTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubTab(id)}
                    className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition-colors ${
                      active
                        ? "border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]"
                        : "border border-transparent text-[#5f6368] hover:bg-[#f8f7f4] hover:text-[#111111]"
                    }`}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openTxModal("PURCHASE_IMPORT", null)}
                  className="h-8.5 gap-1.5 bg-[var(--action)] px-3 text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>
                    {isEn
                      ? "New Voucher (Import / Issue)"
                      : "Lập phiếu Nhập/Xuất/Hoàn/Kiểm kê"}
                  </span>
                </Button>
              )}
              {canManagePlans && subTab === "inventory" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPlanModalConfig({ open: true, editingRow: null })
                  }
                  className="h-8.5 gap-1.5 border-[#d4d1c9] bg-white text-xs font-semibold"
                >
                  <PackagePlus size={14} aria-hidden="true" />
                  <span>
                    {isEn ? "Add Material Plan" : "Thêm vật tư vào dự án"}
                  </span>
                </Button>
              )}
              {subTab === "inventory" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExportCsv}
                  className="h-8.5 gap-1.5 border-[#d4d1c9] bg-white text-xs"
                >
                  <Download size={13.5} aria-hidden="true" />
                  <span>{isEn ? "Export CSV" : "Xuất CSV"}</span>
                </Button>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f5c2be] bg-[#ffedea] px-4 py-3 text-[13px] text-[#831c1e]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setLoading(true);
                  refreshAll(false);
                }}
                className="h-8 gap-1.5 border-[#e8a7a1] bg-white text-xs text-[#831c1e]"
              >
                <RefreshCw size={12.5} aria-hidden="true" />
                <span>{isEn ? "Retry" : "Thử lại"}</span>
              </Button>
            </div>
          )}

          {/* SUB-TAB 1: BOQ NORMS & SITE STOCK */}
          {subTab === "inventory" && (
            <section className="rounded-xl border border-[#e6e4de] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#f0efeb] px-4 py-3">
                <div className="relative min-w-[220px] flex-1 max-w-[340px]">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#64748b]"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder={
                      isEn
                        ? "Search code, material name, zone..."
                        : "Tìm mã, tên vật tư, kho bãi, mốc..."
                    }
                    className="h-8.5 bg-white pl-8.5 text-[12px]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-[175px]">
                    <Select
                      value={invCategory}
                      onValueChange={(v) => v && setInvCategory(v)}
                    >
                      <SelectTrigger className="h-8.5 w-full bg-white text-[12px]">
                        <SelectValue>
                          {invCategory === "ALL"
                            ? isEn
                              ? "All categories"
                              : "Tất cả nhóm vật tư"
                            : invCategory}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">
                          {isEn ? "All categories" : "Tất cả nhóm vật tư"}
                        </SelectItem>
                        {categories.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-0.5">
                    {(
                      [
                        ["ALL", isEn ? "All" : "Tất cả"],
                        ["LOW_STOCK", isEn ? "Low stock" : "Sắp hết kho"],
                        ["OVER_PLAN", isEn ? "Over BOQ" : "Vượt định mức"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setInvAlertFilter(key)}
                        className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                          invAlertFilter === key
                            ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                            : "border border-transparent text-[#5f6368] hover:text-[#111111]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loading && !summary ? (
                <div className="p-6 text-center text-[13px] text-[#64748b]">
                  {isEn
                    ? "Loading project materials & stock..."
                    : "Đang tải định mức & tồn kho công trình..."}
                </div>
              ) : filteredRows.length === 0 ? (
                <div className="p-8 text-center">
                  <Package
                    size={24}
                    className="mx-auto text-[#855f1b]"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-[13.5px] font-semibold text-[#111111]">
                    {(summary?.items.length ?? 0) === 0
                      ? isEn
                        ? "No materials tracked on this project yet"
                        : "Công trình chưa có hạng mục vật tư nào"
                      : isEn
                        ? "No materials match your current filter"
                        : "Không tìm thấy vật tư khớp bộ lọc"}
                  </p>
                  <p className="mt-1 text-[12px] text-[#64748b]">
                    {isEn
                      ? "Add a material norm or create a Purchase Import voucher to begin tracking Moving Weighted Average stock."
                      : "Thêm vật tư vào định mức BOQ hoặc lập phiếu Nhập mua để bắt đầu theo dõi tồn kho BQGQ."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[#eceae4] bg-[#faf9f5] text-[11px] font-semibold text-[#5f6368]">
                        <th className="px-3.5 py-2.5">
                          {isEn ? "Material" : "Mã & Tên vật tư"}
                        </th>
                        <th className="px-2.5 py-2.5">
                          {isEn ? "Category / Unit" : "Nhóm · ĐVT"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "BOQ Norm" : "Định mức"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "Stock On Hand" : "Tồn kho"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "MAC Price" : "Giá BQGQ"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "Net Consumed" : "Thực xuất ròng"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "Consumed Value" : "Giá trị tiêu thụ"}
                        </th>
                        <th className="px-2.5 py-2.5">
                          {isEn ? "Milestone / Budget" : "Mốc / Hạng mục"}
                        </th>
                        <th className="px-3 py-2.5 text-right">
                          {isEn ? "Quick Actions" : "Thao tác nhanh"}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#f1f0ec]">
                      {filteredRows.map((row) => {
                        const pctOfPlan =
                          row.plannedQty > 0
                            ? Math.round(
                                (Math.max(0, row.netConsumedQty) / row.plannedQty) *
                                  1000,
                              ) / 10
                            : 0;
                        const excessPct = getOverPlanExcessPct(row);
                        return (
                          <tr
                            key={`${row.materialId}-${row.planId ?? "noplan"}`}
                            className="transition-colors hover:bg-[#fcfaf3]"
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#855f1b] tabular-nums">
                                  {row.code}
                                </span>
                                {row.cocqVerified && (
                                  <span className="rounded border border-[#a7f3d0] bg-[#ecfdf5] px-1.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                                    CO/CQ
                                  </span>
                                )}
                                {row.isLowStock && (
                                  <span className="rounded border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309]">
                                    {isEn ? "Low stock" : "Sắp hết kho"}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 font-semibold text-[#111111]">
                                {row.name}
                              </div>
                              {row.zone && (
                                <div className="text-[11px] text-[#64748b]">
                                  {row.zone}
                                </div>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5">
                              <span className="block text-[#36333c]">
                                {row.category}
                              </span>
                              <span className="text-[11px] font-medium text-[#64748b]">
                                {row.unit}
                              </span>
                            </td>

                            <td className="px-2.5 py-2.5 text-right tabular-nums">
                              <span className="block font-semibold text-[#111111]">
                                {formatMaterialQty(row.plannedQty)}
                              </span>
                              <span className="text-[10.5px] text-[#64748b]">
                                {formatCompactVnd(row.plannedValue, isEn)}
                              </span>
                            </td>

                            <td className="px-2.5 py-2.5 text-right tabular-nums">
                              <span
                                className={`block font-bold ${
                                  row.isLowStock
                                    ? "text-[#b45309]"
                                    : "text-[#1d4ed8]"
                                }`}
                              >
                                {formatMaterialQty(row.qtyOnHand)}
                              </span>
                              <span className="text-[10.5px] text-[#64748b]">
                                {formatCompactVnd(row.stockValue, isEn)}
                              </span>
                            </td>

                            <td className="px-2.5 py-2.5 text-right font-medium text-[#36333c] tabular-nums">
                              {formatVnd(row.avgUnitCost)}
                            </td>

                            <td className="px-2.5 py-2.5 text-right tabular-nums">
                              <span className="block font-semibold text-[#111111]">
                                {formatMaterialQty(row.netConsumedQty)}
                              </span>
                              {row.plannedQty > 0 ? (
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    row.isOverPlan
                                      ? "bg-[#fff1f2] text-[#be123c] border border-[#fecdd3]"
                                      : "text-[#64748b]"
                                  }`}
                                >
                                  {pctOfPlan}%{" "}
                                  {row.isOverPlan && excessPct > 0
                                    ? `(+${excessPct}%)`
                                    : ""}
                                </span>
                              ) : (
                                <span className="text-[10.5px] text-[#64748b]">
                                  —
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right font-semibold text-[#047857] tabular-nums">
                              {formatVnd(row.consumedValue)}
                            </td>

                            <td className="px-2.5 py-2.5">
                              {row.milestoneCode && (
                                <span className="inline-block rounded border border-[#bfdbfe] bg-[#eff6ff] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#1d4ed8]">
                                  {row.milestoneCode}
                                </span>
                              )}
                              {row.allocationName && (
                                <span className="mt-0.5 block truncate max-w-[140px] text-[11px] text-[#475569]">
                                  {row.allocationName}
                                </span>
                              )}
                              {!row.milestoneCode && !row.allocationName && (
                                <span className="text-[11px] text-[#94a3b8]">—</span>
                              )}
                            </td>

                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                {canWrite && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTxModal("PURCHASE_IMPORT", row.materialId)
                                      }
                                      title={isEn ? "Purchase Import" : "Nhập mua"}
                                      className="inline-flex h-7 items-center gap-1 rounded border border-[#a7f3d0] bg-[#ecfdf5] px-2 text-[11px] font-semibold text-[#047857] hover:bg-[#d1fae5]"
                                    >
                                      <ArrowDownLeft size={12} aria-hidden="true" />
                                      <span>{isEn ? "In" : "Nhập"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTxModal("SITE_ISSUE", row.materialId)
                                      }
                                      title={isEn ? "Site Issue" : "Xuất thi công"}
                                      className="inline-flex h-7 items-center gap-1 rounded border border-[#bfdbfe] bg-[#eff6ff] px-2 text-[11px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe]"
                                    >
                                      <ArrowUpRight size={12} aria-hidden="true" />
                                      <span>{isEn ? "Out" : "Xuất"}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTxModal("SITE_RETURN", row.materialId)
                                      }
                                      title={isEn ? "Site Return" : "Hoàn kho"}
                                      className="inline-flex h-7 items-center gap-1 rounded border border-[#b2dcd6] bg-[#e6f4f2] px-1.5 text-[11px] font-semibold text-[#00574f] hover:bg-[#cceae5]"
                                    >
                                      <RotateCcw size={11.5} aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                                {canManagePlans && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPlanModalConfig({
                                          open: true,
                                          editingRow: row,
                                        })
                                      }
                                      title={isEn ? "Edit BOQ Plan" : "Sửa định mức"}
                                      className="grid size-7 place-items-center rounded border border-[#e6e4de] bg-white text-[#5f6368] hover:border-[#b88d3e] hover:text-[#855f1b]"
                                    >
                                      <Pencil size={12} aria-hidden="true" />
                                    </button>
                                    {row.planId && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeletePlan(row)}
                                        title={isEn ? "Delete Plan" : "Xóa định mức"}
                                        className="grid size-7 place-items-center rounded border border-transparent text-[#64748b] hover:bg-[#ffedea] hover:text-[#be123c]"
                                      >
                                        <Trash2 size={12} aria-hidden="true" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* SUB-TAB 2: MATERIAL TRANSACTIONS LEDGER */}
          {subTab === "transactions" && (
            <section className="rounded-xl border border-[#e6e4de] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#f0efeb] px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", ...MATERIAL_TX_TYPES] as const).map((t) => {
                    const active = txTypeFilter === t;
                    const label =
                      t === "ALL"
                        ? isEn
                          ? "All types"
                          : "Tất cả loại phiếu"
                        : getMaterialTxTypeMeta(t, isEn).label;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTxTypeFilter(t)}
                        className={`rounded-md border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                          active
                            ? "border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]"
                            : "border-[#e6e4de] bg-white text-[#5f6368] hover:text-[#111111]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="w-[165px]">
                  <Select
                    value={txStatusFilter}
                    onValueChange={(v) =>
                      v && setTxStatusFilter(v as "ALL" | MaterialTxStatus)
                    }
                  >
                    <SelectTrigger className="h-8.5 w-full bg-white text-[12px]">
                      <SelectValue>
                        {txStatusFilter === "ALL"
                          ? isEn
                            ? "All statuses"
                            : "Tất cả trạng thái"
                          : getMaterialTxStatusMeta(txStatusFilter, isEn).label}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">
                        {isEn ? "All statuses" : "Tất cả trạng thái"}
                      </SelectItem>
                      {MATERIAL_TX_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {getMaterialTxStatusMeta(st, isEn).label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {filteredTransactions.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#64748b]">
                  {isEn
                    ? "No material vouchers match your filter."
                    : "Chưa có phiếu vật tư nào khớp bộ lọc."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[#eceae4] bg-[#faf9f5] text-[11px] font-semibold text-[#5f6368]">
                        <th className="px-3.5 py-2.5">
                          {isEn ? "Voucher Code" : "Mã phiếu"}
                        </th>
                        <th className="px-2.5 py-2.5">{isEn ? "Type" : "Loại phiếu"}</th>
                        <th className="px-2.5 py-2.5">{isEn ? "Date" : "Ngày lập"}</th>
                        <th className="px-2.5 py-2.5">
                          {isEn ? "Supplier / Scope" : "NCC · Mốc · Hạng mục"}
                        </th>
                        <th className="px-2.5 py-2.5">
                          {isEn ? "Lines Summary" : "Vật tư"}
                        </th>
                        <th className="px-2.5 py-2.5 text-right">
                          {isEn ? "Net / VAT" : "Giá trị Net · VAT"}
                        </th>
                        <th className="px-2.5 py-2.5">{isEn ? "Status" : "Trạng thái"}</th>
                        {canPostTx && (
                          <th className="px-3 py-2.5 text-right">
                            {isEn ? "Actions" : "Thao tác"}
                          </th>
                        )}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#f1f0ec]">
                      {filteredTransactions.map((tx) => {
                        const typeMeta = getMaterialTxTypeMeta(tx.type, isEn);
                        const statusMeta = getMaterialTxStatusMeta(tx.status, isEn);
                        const busy = busyTxId === tx.id;
                        const needsDirector =
                          Boolean(tx.needsDirectorApproval) ||
                          (approvalRequiredAbove != null &&
                            approvalRequiredAbove > 0 &&
                            tx.netAmount > approvalRequiredAbove);
                        const postBlockedByDirector =
                          needsDirector && !canApproveAbove;
                        const linePreviewText = tx.items
                          .slice(0, 2)
                          .map(
                            (i) =>
                              `${i.materialName || i.materialCode || `#${i.materialId}`} (${formatMaterialQty(i.quantity)} ${i.unit || ""})`,
                          )
                          .join(", ");

                        return (
                          <tr key={tx.id} className="hover:bg-[#fcfaf3]">
                            <td className="px-3.5 py-2.5 font-bold text-[#1e1c22] tabular-nums">
                              {tx.code}
                              {tx.note && (
                                <span className="block max-w-[180px] truncate text-[11px] font-normal text-[#64748b]">
                                  {tx.note}
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${TX_TYPE_BADGE[typeMeta.tone]}`}
                              >
                                {typeMeta.label}
                              </span>
                            </td>

                            <td className="px-2.5 py-2.5 text-[#36333c] tabular-nums">
                              {formatShortDate(tx.transactionDate)}
                            </td>

                            <td className="px-2.5 py-2.5">
                              {tx.supplierName && (
                                <span className="block font-medium text-[#111111]">
                                  {tx.supplierName}
                                </span>
                              )}
                              <div className="flex flex-wrap items-center gap-1 text-[11px] text-[#64748b]">
                                {tx.milestoneCode && (
                                  <span className="rounded bg-[#eff6ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">
                                    {tx.milestoneCode}
                                  </span>
                                )}
                                {tx.allocationName && <span>{tx.allocationName}</span>}
                                {!tx.supplierName &&
                                  !tx.milestoneCode &&
                                  !tx.allocationName && <span>—</span>}
                              </div>
                            </td>

                            <td className="px-2.5 py-2.5">
                              <span className="font-semibold text-[#111111] tabular-nums">
                                {tx.items.length}{" "}
                                {isEn ? "line(s)" : "dòng"}
                              </span>
                              {linePreviewText && (
                                <span className="block max-w-[240px] truncate text-[11px] text-[#64748b]">
                                  {linePreviewText}
                                  {tx.items.length > 2
                                    ? ` +${tx.items.length - 2}`
                                    : ""}
                                </span>
                              )}
                            </td>

                            <td className="px-2.5 py-2.5 text-right tabular-nums">
                              <span className="block font-bold text-[#111111]">
                                {formatVnd(tx.netAmount)}
                              </span>
                              <span className="block text-[10.5px] text-[#64748b]">
                                {isEn ? "Net" : "Trước VAT"}
                                {tx.vatAmount > 0
                                  ? ` · VAT ${formatCompactVnd(tx.vatAmount, isEn)}`
                                  : ""}
                              </span>
                            </td>

                            <td className="px-2.5 py-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${TX_STATUS_BADGE[statusMeta.tone]}`}
                                >
                                  {statusMeta.label}
                                </span>
                                {needsDirector &&
                                  (tx.status === "DRAFT" ||
                                    tx.status === "APPROVED") && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309]">
                                      <AlertTriangle size={10} aria-hidden="true" />
                                      <span>
                                        {isEn
                                          ? "ADMIN approval"
                                          : "Cần Giám đốc (ADMIN) duyệt"}
                                      </span>
                                    </span>
                                  )}
                              </div>
                            </td>

                            {canPostTx && (
                              <td className="px-3 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {(tx.status === "DRAFT" ||
                                    tx.status === "APPROVED") && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={busy || postBlockedByDirector}
                                      title={
                                        postBlockedByDirector
                                          ? isEn
                                            ? "Director (ADMIN) approval required"
                                            : "Cần Giám đốc (ADMIN) duyệt"
                                          : undefined
                                      }
                                      onClick={() => void handlePostTx(tx)}
                                      className="h-7 gap-1 bg-[#059669] px-2.5 text-[11px] font-semibold text-white hover:bg-[#047857] disabled:opacity-45"
                                    >
                                      <CheckCircle2 size={12} aria-hidden="true" />
                                      <span>
                                        {isEn ? "Post" : "Ghi sổ"}
                                      </span>
                                    </Button>
                                  )}
                                  {tx.status !== "CANCELLED" && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={
                                        busy ||
                                        (tx.status === "POSTED" &&
                                          postBlockedByDirector)
                                      }
                                      title={
                                        tx.status === "POSTED" &&
                                        postBlockedByDirector
                                          ? isEn
                                            ? "Director (ADMIN) approval required"
                                            : "Cần Giám đốc (ADMIN) duyệt"
                                          : undefined
                                      }
                                      onClick={() => void handleCancelTx(tx)}
                                      className="h-7 gap-1 border-[#fecdd3] bg-white px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#fff1f2] disabled:opacity-45"
                                    >
                                      <XCircle size={12} aria-hidden="true" />
                                      <span>
                                        {isEn ? "Cancel" : "Hủy phiếu"}
                                      </span>
                                    </Button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* SUB-TAB 3: COMPANY CATALOG & SUPPLIERS */}
          {subTab === "catalog" && (
            <MaterialCatalogPanel
              catalog={catalog}
              suppliers={suppliers}
              canManage={canManage}
              isEn={isEn}
              onChanged={() => refreshAll(false)}
            />
          )}

          {/* Modals */}
          {txModalConfig.open && activeProject && (
            <MaterialTransactionModal
              key={`tx-${txModalConfig.type}-${txModalConfig.materialId ?? "none"}`}
              open={txModalConfig.open}
              onOpenChange={(open) =>
                setTxModalConfig((prev) => ({ ...prev, open }))
              }
              projectId={activeProject.id}
              projectName={activeProject.name}
              materialCostPolicy={policy}
              initialType={txModalConfig.type}
              initialMaterialId={txModalConfig.materialId}
              projectRows={summary?.items ?? []}
              catalog={catalog}
              suppliers={suppliers}
              milestones={milestones}
              allocations={allocations}
              canManage={canPostTx}
              canApproveAboveThreshold={canApproveAbove}
              approvalRequiredAbove={approvalRequiredAbove}
              isEn={isEn}
              onCompleted={() => refreshAll(true)}
            />
          )}

          {planModalConfig.open && activeProject && (
            <MaterialPlanModal
              key={`plan-${planModalConfig.editingRow?.materialId ?? "new"}`}
              open={planModalConfig.open}
              onOpenChange={(open) =>
                setPlanModalConfig((prev) => ({ ...prev, open }))
              }
              projectId={activeProject.id}
              editingRow={planModalConfig.editingRow}
              catalog={catalog}
              milestones={milestones}
              allocations={allocations}
              isEn={isEn}
              onSaved={() => refreshAll(true)}
              onCatalogCreated={(created) =>
                setCatalog((prev) => [created, ...prev])
              }
            />
          )}
        </>
      )}
    </div>
  );
}
