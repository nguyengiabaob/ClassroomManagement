import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Calculator,
  CheckCircle2,
  Copy,
  Factory,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  Home,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { downloadFileAuthenticated } from "@/features/FilesPage/fileService";
import { OnlyOfficeEditorModal } from "@/features/FilesPage/OnlyOfficeEditorModal";
import {
  getMaterialCatalog,
  type MaterialCatalogItem,
} from "@/features/Materials/materialsApiService";
import {
  formatVnd,
  type ProjectBudgetAllocationItem,
  type ProjectMilestoneItem,
} from "../projectOverviewHelpers";
import type { ProjectFinancialPermissions } from "../projectPermissionsHelpers";
import type { ProjectItem } from "../projectService";
import {
  buildQuotationUpdatePayload,
  cloneProjectQuotation,
  createProjectQuotation,
  deleteProjectQuotation,
  exportQuotationExcel,
  getPricingModeLabel,
  getProjectQuotationDetail,
  getProjectQuotations,
  getQuotationError,
  getQuotationStatusMeta,
  getQuotationTemplates,
  SYSTEM_FALLBACK_TEMPLATES,
  updateProjectQuotation,
  updateProjectQuotationStatus,
  type ProjectCostConfigData,
  type ProjectProfileCode,
  type ProjectQuotationDetail,
  type ProjectQuotationSummary,
  type QuotationStatus,
  type QuotationTemplateData,
} from "../projectQuotationService";
import QuotationAiWizardModal from "./QuotationAiWizardModal";
import QuotationBoqEditor from "./QuotationBoqEditor";
import QuotationImportModal from "./QuotationImportModal";
import {
  ApplyBaselineModal,
  CreateQuotationModal,
  SaveTemplateModal,
} from "./QuotationModals";

interface ProjectQuotationTabProps {
  project: ProjectItem;
  costConfig?: ProjectCostConfigData;
  milestones: ProjectMilestoneItem[];
  allocations: ProjectBudgetAllocationItem[];
  canManage: boolean;
  financialPermissions?: ProjectFinancialPermissions;
  isEn: boolean;
  onOverviewChanged: () => void;
}

const STATUS_BADGE_STYLES: Record<
  "draft" | "sent" | "approved" | "rejected" | "superseded",
  string
> = {
  draft: "border-[#d4d1c9] bg-[#f8f7f4] text-[#475569]",
  sent: "border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]",
  approved: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  rejected: "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]",
  superseded: "border-[#e2e8f0] bg-[#f1f5f9] text-[#64748b]",
};

const QUICK_STARTER_CARDS: Array<{
  profileCode: ProjectProfileCode;
  templateCode: "SYS_TOWNHOUSE" | "SYS_CIVIL" | "SYS_ME_INTERIOR" | "SYS_BLANK";
  labelVi: string;
  labelEn: string;
  hintVi: string;
  hintEn: string;
  icon: typeof Home;
}> = [
  {
    profileCode: "TOWNHOUSE_TURNKEY",
    templateCode: "SYS_TOWNHOUSE",
    labelVi: "Nhà phố trọn gói",
    labelEn: "Townhouse Turnkey",
    hintVi: "Tính diện tích quy đổi theo hệ số móng, sàn, mái (m²)",
    hintEn: "Area-package BOQ with foundation, floor & roof factors",
    icon: Home,
  },
  {
    profileCode: "CIVIL_INDUSTRIAL",
    templateCode: "SYS_CIVIL",
    labelVi: "Dân dụng / Nhà xưởng",
    labelEn: "Civil / Industrial",
    hintVi: "Bóc tách định mức Vật tư + Nhân công + Máy thi công",
    hintEn: "Detailed breakdown of Material + Labor + Equipment rates",
    icon: Factory,
  },
  {
    profileCode: "ME_INTERIOR",
    templateCode: "SYS_ME_INTERIOR",
    labelVi: "M&E / Nội thất",
    labelEn: "M&E / Interior",
    hintVi: "Đơn giá tổng hợp theo hạng mục thiết bị & lắp đặt",
    hintEn: "Unit-rate BOQ for MEP systems & interior fit-out",
    icon: Wrench,
  },
  {
    profileCode: "CUSTOM",
    templateCode: "SYS_BLANK",
    labelVi: "Tạo báo giá trống",
    labelEn: "Blank Quotation",
    hintVi: "Khởi tạo bảng trống, tự thêm chương & trộn chế độ giá",
    hintEn: "Start blank and mix any pricing mode per section",
    icon: SlidersHorizontal,
  },
];

export default function ProjectQuotationTab({
  project,
  costConfig,
  milestones,
  allocations,
  canManage,
  financialPermissions,
  isEn,
  onOverviewChanged,
}: ProjectQuotationTabProps) {
  const canEditQuotations =
    financialPermissions?.canEditQuotations ?? canManage;
  const canApproveAbove =
    financialPermissions?.canApproveAboveThreshold ?? false;
  const canApproveBelow =
    financialPermissions?.canApproveBelowThreshold ?? canManage;
  const canApproveAny = canApproveAbove || canApproveBelow;

  const [quotations, setQuotations] = useState<ProjectQuotationSummary[]>([]);
  const [templates, setTemplates] = useState<QuotationTemplateData[]>([]);
  const [materialCatalog, setMaterialCatalog] = useState<MaterialCatalogItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [serverDetail, setServerDetail] =
    useState<ProjectQuotationDetail | null>(null);
  const [draft, setDraft] = useState<ProjectQuotationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailReloadTick, setDetailReloadTick] = useState(0);
  const [isDirty, setIsDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [aiWizardOpen, setAiWizardOpen] = useState(false);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [officeTarget, setOfficeTarget] = useState<{
    fileId: number;
    fileName: string;
  } | null>(null);

  // Load quotations list & templates
  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      getProjectQuotations(project.id, controller.signal),
      getQuotationTemplates(controller.signal).catch(() => []),
      getMaterialCatalog({ activeOnly: true }, controller.signal).catch(() => []),
    ])
      .then(([list, tpls, catalogItems]) => {
        if (controller.signal.aborted) return;
        setQuotations(list);
        setTemplates(tpls);
        setMaterialCatalog(catalogItems);
        setListError("");
        setSelectedId((prev) => {
          if (prev && list.some((q) => q.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setListError(getQuotationError(err, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setListLoading(false);
        }
      });

    return () => controller.abort();
  }, [project.id, reloadTick, isEn]);

  // Load selected quotation detail
  useEffect(() => {
    if (!selectedId) {
      return;
    }
    const controller = new AbortController();

    getProjectQuotationDetail(selectedId, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return;
        setServerDetail(detail);
        setDraft(detail);
        setIsDirty(false);
        setDetailError("");
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setDetailError(getQuotationError(err, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedId, detailReloadTick, isEn]);

  const activeDraft = selectedId && draft?.id === selectedId ? draft : null;
  const activeServer =
    selectedId && serverDetail?.id === selectedId ? serverDetail : null;

  const syncUpdatedDetail = useCallback((updated: ProjectQuotationDetail) => {
    setServerDetail(updated);
    setDraft(updated);
    setIsDirty(false);
    setQuotations((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item));
    });
  }, []);

  const handleSelectQuotation = (id: number) => {
    if (id === selectedId) return;
    setDetailLoading(true);
    setDetailError("");
    setSelectedId(id);
  };

  const handleRetryDetail = () => {
    if (!selectedId) return;
    setDetailLoading(true);
    setDetailError("");
    setDetailReloadTick((n) => n + 1);
  };

  const handleRetryList = () => {
    setListLoading(true);
    setListError("");
    setReloadTick((n) => n + 1);
  };

  const handleQuickCreateFromStarter = async (
    profileCode: ProjectProfileCode,
    templateCode: "SYS_TOWNHOUSE" | "SYS_CIVIL" | "SYS_ME_INTERIOR" | "SYS_BLANK",
  ) => {
    if (!canEditQuotations || actionBusy) return;
    setActionBusy(`quick-${profileCode}`);
    try {
      const serverMatch = templates.find(
        (t) => t.code === templateCode || t.profileCode === profileCode,
      );
      const fallbackMatch =
        SYSTEM_FALLBACK_TEMPLATES.find((t) => t.code === templateCode) ??
        SYSTEM_FALLBACK_TEMPLATES[SYSTEM_FALLBACK_TEMPLATES.length - 1];
      const tpl = serverMatch ?? fallbackMatch;

      const created = await createProjectQuotation(project.id, {
        title: `${tpl.name} - ${project.name}`,
        templateCode: serverMatch?.code ?? templateCode,
        pricingMode: tpl.pricingMode,
        overheadPct: tpl.defaultOverheadPct,
        contingencyPct: tpl.defaultContingencyPct,
        profitPct: tpl.defaultProfitPct,
        vatPct: tpl.defaultVatPct,
      });
      toast.success(
        isEn
          ? `Created quotation ${created.code}.`
          : `Đã tạo báo giá ${created.code}.`,
      );
      setQuotations((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setServerDetail(created);
      setDraft(created);
      setIsDirty(false);
      onOverviewChanged();
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveBoq = async () => {
    if (!activeDraft || !canEditQuotations || saving) return;
    setSaving(true);
    try {
      const payload = buildQuotationUpdatePayload(activeDraft);
      const updated = await updateProjectQuotation(activeDraft.id, payload);
      syncUpdatedDetail(updated);
      toast.success(
        isEn ? "Saved quotation BOQ." : "Đã lưu bảng báo giá dự toán.",
      );
      onOverviewChanged();
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus: QuotationStatus) => {
    if (!activeDraft || (!canEditQuotations && !canApproveAny) || actionBusy) {
      return;
    }
    if (isDirty) {
      toast.error(
        isEn
          ? "Please save your BOQ changes before changing status."
          : "Vui lòng lưu bảng dự toán trước khi chuyển trạng thái.",
      );
      return;
    }
    setActionBusy(`status-${nextStatus}`);
    try {
      const updated = await updateProjectQuotationStatus(
        activeDraft.id,
        nextStatus,
      );
      syncUpdatedDetail(updated);
      toast.success(
        isEn
          ? `Updated status to ${getQuotationStatusMeta(nextStatus, true).label}.`
          : `Đã chuyển trạng thái sang "${getQuotationStatusMeta(nextStatus, false).label}".`,
      );
      onOverviewChanged();
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setActionBusy(null);
    }
  };

  const handleClone = async () => {
    if (!activeDraft || !canEditQuotations || actionBusy) return;
    setActionBusy("clone");
    try {
      const cloned = await cloneProjectQuotation(activeDraft.id, {
        markPreviousSuperseded: true,
      });
      toast.success(
        isEn
          ? `Created version v${cloned.version} (${cloned.code}).`
          : `Đã nhân bản phiên bản v${cloned.version} (${cloned.code}).`,
      );
      setSelectedId(cloned.id);
      setServerDetail(cloned);
      setDraft(cloned);
      setIsDirty(false);
      setReloadTick((n) => n + 1);
      onOverviewChanged();
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setActionBusy(null);
    }
  };

  const handleExportExcel = async () => {
    if (!activeDraft || actionBusy) return;
    if (isDirty) {
      toast.error(
        isEn
          ? "Please save your BOQ changes before exporting to Excel."
          : "Vui lòng lưu bảng dự toán trước khi xuất Excel.",
      );
      return;
    }
    setActionBusy("export-excel");
    try {
      const result = await exportQuotationExcel(activeDraft.id);
      const patched: ProjectQuotationDetail = {
        ...activeDraft,
        exportedFileId: result.fileId,
        exportedFileName: result.fileName,
        exportedAt: result.exportedAt,
      };
      syncUpdatedDetail(patched);
      setOfficeTarget({ fileId: result.fileId, fileName: result.fileName });
      toast.success(
        isEn
          ? `Exported "${result.fileName}" and opened in ONLYOFFICE.`
          : `Đã xuất "${result.fileName}" và mở trong ONLYOFFICE.`,
      );
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setActionBusy(null);
    }
  };

  const handleOpenExistingExcel = () => {
    if (!activeDraft?.exportedFileId) return;
    setOfficeTarget({
      fileId: activeDraft.exportedFileId,
      fileName:
        activeDraft.exportedFileName ||
        `${activeDraft.code}-v${activeDraft.version}.xlsx`,
    });
  };

  const handleDelete = async () => {
    if (
      !activeDraft ||
      !canEditQuotations ||
      actionBusy ||
      activeDraft.status === "APPROVED" ||
      activeDraft.appliedToBudgetAt != null
    ) {
      return;
    }
    const confirmed = window.confirm(
      isEn
        ? `Delete quotation ${activeDraft.code} (v${activeDraft.version})? This cannot be undone.`
        : `Xóa báo giá ${activeDraft.code} (v${activeDraft.version})? Thao tác này không thể hoàn tác.`,
    );
    if (!confirmed) return;

    setActionBusy("delete");
    try {
      await deleteProjectQuotation(activeDraft.id);
      toast.success(
        isEn
          ? `Deleted quotation ${activeDraft.code}.`
          : `Đã xóa báo giá ${activeDraft.code}.`,
      );
      const remaining = quotations.filter((q) => q.id !== activeDraft.id);
      setQuotations(remaining);
      setServerDetail(null);
      setDraft(null);
      setIsDirty(false);
      setSelectedId(remaining[0]?.id ?? null);
      onOverviewChanged();
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setActionBusy(null);
    }
  };

  const isLockedApprovedOrApplied = Boolean(
    activeDraft &&
      (activeDraft.status === "APPROVED" ||
        activeDraft.appliedToBudgetAt != null),
  );

  const canEditDraft = useMemo(() => {
    if (!canEditQuotations || !activeDraft) return false;
    return (
      activeDraft.status !== "APPROVED" &&
      activeDraft.status !== "SUPERSEDED" &&
      activeDraft.appliedToBudgetAt == null
    );
  }, [canEditQuotations, activeDraft]);

  const activeNeedsDirectorApproval = useMemo(() => {
    if (!activeDraft) return false;
    if (activeDraft.needsDirectorApproval) return true;
    const threshold = costConfig?.approvalRequiredAbove;
    return (
      threshold != null &&
      threshold > 0 &&
      activeDraft.subtotalBeforeVat > threshold
    );
  }, [activeDraft, costConfig?.approvalRequiredAbove]);

  const approveBlockedByDirector =
    activeNeedsDirectorApproval && !canApproveAbove;

  const readOnlyReason = useMemo(() => {
    if (!activeDraft) return undefined;
    if (!canEditQuotations) {
      return isEn
        ? "Read-only view. Your project role does not have permission to edit BOQ quotations."
        : "Chế độ chỉ xem. Vai trò dự án của bạn không có quyền chỉnh sửa báo giá.";
    }
    if (
      activeDraft.status === "APPROVED" ||
      activeDraft.appliedToBudgetAt != null
    ) {
      return isEn
        ? "Approved or budget-applied quotations are locked. Please click \"Clone New Version\" to create a revision."
        : "Báo giá đã duyệt hoặc đã áp dụng làm ngân sách dự án và được khóa bất biến. Vui lòng nhấn \"Nhân bản phiên bản mới\" để tạo phiên bản điều chỉnh.";
    }
    if (activeDraft.status === "SUPERSEDED") {
      return isEn
        ? "This version has been superseded by a newer revision."
        : "Phiên bản này đã được thay thế bởi phiên bản mới hơn.";
    }
    return undefined;
  }, [canEditQuotations, activeDraft, isEn]);

  if (listLoading) {
    return (
      <div className="rounded-xl border border-[#e6e4de] bg-white p-6 text-[13px] text-[#6b6b6b]">
        {isEn
          ? "Loading quotations & estimation BOQs..."
          : "Đang tải danh sách báo giá & bảng dự toán..."}
      </div>
    );
  }

  if (listError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f5c2be] bg-[#ffedea] px-4 py-3.5 text-[13px] text-[#831c1e]"
      >
        <div className="flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
          <span>{listError}</span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRetryList}
          className="h-8 gap-1.5 border-[#e8a7a1] bg-white text-[12px] text-[#831c1e]"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{isEn ? "Retry" : "Thử lại"}</span>
        </Button>
      </div>
    );
  }

  // Inviting Empty State with 1-click starter templates
  if (quotations.length === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#e6e4de] bg-white p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]">
                <Calculator size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[16px] font-semibold text-[#111111]">
                  {isEn
                    ? "Start your first Quotation & BOQ"
                    : "Bắt đầu lập Báo giá & Dự toán công trình"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#5f6368]">
                  {isEn
                    ? "Create a BOQ in 3 modes (Detailed Breakdown, Unit Rate, or Area Package), export to ONLYOFFICE Excel, and apply directly as your project budget."
                    : "Hỗ trợ 3 chế độ tính giá (Bóc tách định mức, Đơn giá tổng hợp, Trọn gói m²), xuất Excel chỉnh trực tiếp trên ONLYOFFICE và áp dụng làm ngân sách dự án."}
                </p>
              </div>
            </div>

            {canEditQuotations && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAiWizardOpen(true)}
                  className="h-9 gap-1.5 border-[#b88d3e] bg-[#fdf8ec] px-3.5 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]"
                >
                  <Sparkles size={14} aria-hidden="true" />
                  <span>
                    {isEn
                      ? "Create with AI (DWG / Docs)"
                      : "Tạo bằng AI (DWG / Tài liệu)"}
                  </span>
                </Button>
                <Button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="h-9 shrink-0 gap-1.5 bg-[var(--action)] px-4 text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>{isEn ? "Custom Quotation" : "Tạo báo giá tùy chỉnh"}</span>
                </Button>
              </div>
            )}
          </div>

          {canEditQuotations ? (
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {QUICK_STARTER_CARDS.map((card) => {
                const Icon = card.icon;
                const busy = actionBusy === `quick-${card.profileCode}`;
                return (
                  <button
                    key={card.profileCode}
                    type="button"
                    disabled={Boolean(actionBusy)}
                    onClick={() =>
                      void handleQuickCreateFromStarter(
                        card.profileCode,
                        card.templateCode,
                      )
                    }
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-4 text-left transition-colors hover:border-[#b88d3e] hover:bg-[#fdf8ec] disabled:opacity-60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="grid size-8 place-items-center rounded-lg border border-[#e6ce9e] bg-white text-[#855f1b]">
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#1d4ed8]">
                        {busy
                          ? isEn
                            ? "Creating..."
                            : "Đang tạo..."
                          : isEn
                            ? "1-click start"
                            : "Khởi tạo nhanh"}
                      </span>
                    </div>
                    <div>
                      <strong className="block text-[13.5px] font-semibold text-[#111111]">
                        {isEn ? card.labelEn : card.labelVi}
                      </strong>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-[#64748b]">
                        {isEn ? card.hintEn : card.hintVi}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 rounded-lg border border-[#e6e4de] bg-[#fcfbf8] px-3.5 py-2.5 text-[12.5px] text-[#5f6368]">
              {isEn
                ? "No quotations have been created for this project yet."
                : "Dự án chưa có báo giá nào. Liên hệ Quản lý dự án để khởi tạo bảng dự toán."}
            </p>
          )}
        </div>

        {createModalOpen && (
          <CreateQuotationModal
            open={createModalOpen}
            onOpenChange={setCreateModalOpen}
            projectId={project.id}
            projectName={project.name}
            costConfig={costConfig}
            templates={templates}
            existingQuotations={quotations}
            isEn={isEn}
            onCreated={(created) => {
              setQuotations((prev) => [created, ...prev]);
              setSelectedId(created.id);
              setServerDetail(created);
              setDraft(created);
              setIsDirty(false);
              onOverviewChanged();
            }}
          />
        )}

        {aiWizardOpen && (
          <QuotationAiWizardModal
            open={aiWizardOpen}
            onOpenChange={setAiWizardOpen}
            projectId={project.id}
            projectName={project.name}
            costConfig={costConfig}
            quotations={quotations}
            activeDraft={null}
            canEditDraft={false}
            isEn={isEn}
            onCreatedOrImported={(created) => {
              setQuotations((prev) => [created, ...prev]);
              setSelectedId(created.id);
              setServerDetail(created);
              setDraft(created);
              setIsDirty(false);
              onOverviewChanged();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Quotation List / Version Switcher */}
      <div className="rounded-xl border border-[#e6e4de] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]">
              <Calculator size={16} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                {isEn
                  ? `Quotations & Variation Orders (${quotations.length})`
                  : `Danh sách Báo giá & Phụ lục phát sinh (${quotations.length})`}
              </h2>
              <p className="text-[11.5px] text-[#64748b]">
                {isEn
                  ? "Select a version to edit BOQ, export to ONLYOFFICE Excel, or apply approved totals to budget."
                  : "Chọn phiên bản để chỉnh sửa bảng BOQ, xuất Excel ONLYOFFICE hoặc áp dụng ngân sách."}
              </p>
            </div>
          </div>

          {canEditQuotations && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAiWizardOpen(true)}
                className="h-8.5 gap-1.5 border-[#b88d3e] bg-[#fdf8ec] px-3 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {isEn
                    ? "Create with AI (DWG / Docs)"
                    : "Tạo bằng AI (DWG / Tài liệu)"}
                </span>
              </Button>
              <Button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="h-8.5 gap-1.5 bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)]"
              >
                <FilePlus2 size={14} aria-hidden="true" />
                <span>{isEn ? "New Quotation" : "Tạo báo giá mới"}</span>
              </Button>
            </div>
          )}
        </div>

        {/* Version cards strip */}
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {quotations.map((q) => {
            const selected = q.id === selectedId;
            const statusMeta = getQuotationStatusMeta(q.status, isEn);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => handleSelectQuotation(q.id)}
                className={`min-w-[235px] max-w-[280px] shrink-0 rounded-lg border p-3 text-left transition-colors ${
                  selected
                    ? "border-[#b88d3e] bg-[#fdf8ec]"
                    : "border-[#e6e4de] bg-[#fcfbf8] hover:border-[#d4d1c9] hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-[11.5px] font-bold text-[#855f1b] tabular-nums">
                      {q.code}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-[#36333c] border border-[#e6e4de] tabular-nums">
                      v{q.version}
                    </span>
                    {q.isVariationOrder && (
                      <span className="rounded bg-[#fffbeb] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309] border border-[#fde68a]">
                        {isEn ? "VO" : "Phát sinh"}
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${STATUS_BADGE_STYLES[statusMeta.tone]}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <p className="mt-1.5 truncate text-[12.5px] font-semibold text-[#111111]">
                  {q.title}
                </p>

                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                  <div className="tabular-nums">
                    <span className="font-bold text-[#1e1c22]">
                      {formatVnd(q.subtotalBeforeVat)}
                    </span>
                    <span className="ml-1 text-[10px] text-[#64748b]">
                      {isEn ? "Net" : "Trước VAT"}
                    </span>
                  </div>
                  {q.appliedToBudgetAt && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#047857]">
                      <CheckCircle2 size={11.5} aria-hidden="true" />
                      {isEn ? "Budgeted" : "Đã áp dụng NS"}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Quotation Actions Bar + Editor */}
      {detailLoading ? (
        <div className="rounded-xl border border-[#e6e4de] bg-white p-6 text-[13px] text-[#6b6b6b]">
          {isEn ? "Loading BOQ details..." : "Đang tải chi tiết bảng dự toán..."}
        </div>
      ) : detailError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f5c2be] bg-[#ffedea] px-4 py-3 text-[13px] text-[#831c1e]"
        >
          <span>{detailError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetryDetail}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{isEn ? "Retry" : "Thử lại"}</span>
          </Button>
        </div>
      ) : activeDraft ? (
        <>
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#e6e4de] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#e6ce9e] bg-[#fdf8ec] px-2 py-0.5 text-[11.5px] font-bold text-[#855f1b] tabular-nums">
                {activeDraft.code} · v{activeDraft.version}
              </span>
              {(() => {
                const meta = getQuotationStatusMeta(activeDraft.status, isEn);
                return (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_STYLES[meta.tone]}`}
                  >
                    {meta.label}
                  </span>
                );
              })()}
              <span className="text-[12px] text-[#64748b]">
                {getPricingModeLabel(activeDraft.pricingMode, isEn)}
              </span>
              {activeDraft.appliedToBudgetAt && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  {isEn ? "Applied to project budget" : "Đã áp dụng ngân sách dự án"}
                </span>
              )}
              {activeNeedsDirectorApproval &&
                !isLockedApprovedOrApplied &&
                activeDraft.status === "SENT" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-semibold text-[#b45309]">
                    <AlertTriangle size={11.5} aria-hidden="true" />
                    {isEn
                      ? "Director (ADMIN) Approval Required"
                      : "Cần Giám đốc (ADMIN) duyệt"}
                  </span>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Status transitions (disabled once APPROVED or applied to budget) */}
              {canEditQuotations &&
                !isLockedApprovedOrApplied &&
                activeDraft.status === "DRAFT" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(actionBusy)}
                    onClick={() => void handleStatusChange("SENT")}
                    className="h-8 gap-1.5 border-[#bfdbfe] bg-[#eff6ff] text-[12px] font-semibold text-[#1d4ed8] hover:bg-[#dbeafe]"
                  >
                    <Send size={13} aria-hidden="true" />
                    <span>{isEn ? "Mark Sent" : "Gửi khách hàng"}</span>
                  </Button>
                )}

              {canApproveAny &&
                !isLockedApprovedOrApplied &&
                activeDraft.status === "SENT" && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={Boolean(actionBusy) || approveBlockedByDirector}
                      title={
                        approveBlockedByDirector
                          ? isEn
                            ? "Director (ADMIN) approval required"
                            : "Cần Giám đốc (ADMIN) duyệt"
                          : undefined
                      }
                      onClick={() => void handleStatusChange("APPROVED")}
                      className="h-8 gap-1.5 bg-[#059669] text-[12px] font-semibold text-white hover:bg-[#047857] disabled:opacity-45"
                    >
                      <CheckCircle2 size={13} aria-hidden="true" />
                      <span>{isEn ? "Approve" : "Duyệt báo giá"}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(actionBusy) || approveBlockedByDirector}
                      title={
                        approveBlockedByDirector
                          ? isEn
                            ? "Director (ADMIN) approval required"
                            : "Cần Giám đốc (ADMIN) duyệt"
                          : undefined
                      }
                      onClick={() => void handleStatusChange("REJECTED")}
                      className="h-8 gap-1.5 border-[#fecdd3] bg-[#fff1f2] text-[12px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] disabled:opacity-45"
                    >
                      <XCircle size={13} aria-hidden="true" />
                      <span>{isEn ? "Reject" : "Từ chối"}</span>
                    </Button>
                  </>
                )}

              {canEditQuotations &&
                !isLockedApprovedOrApplied &&
                activeDraft.status === "REJECTED" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(actionBusy)}
                    onClick={() => void handleStatusChange("DRAFT")}
                    className="h-8 gap-1.5 text-[12px]"
                  >
                    <span>{isEn ? "Reopen Draft" : "Chuyển về Nháp"}</span>
                  </Button>
                )}

              {/* Apply to budget baseline */}
              {canEditQuotations &&
                activeDraft.status === "APPROVED" &&
                !activeDraft.appliedToBudgetAt && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={Boolean(actionBusy)}
                    onClick={() => setApplyModalOpen(true)}
                    className="h-8 gap-1.5 bg-[#059669] text-[12px] font-semibold text-white hover:bg-[#047857]"
                  >
                    <FileCheck2 size={13.5} aria-hidden="true" />
                    <span>
                      {isEn
                        ? "Apply as Project Budget"
                        : "Áp dụng làm Ngân sách dự án"}
                    </span>
                  </Button>
                )}

              {/* AI Quotation / Addendum Wizard (DWG / Documents) */}
              {(canEditQuotations || canEditDraft) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={Boolean(actionBusy)}
                  onClick={() => setAiWizardOpen(true)}
                  className="h-8 gap-1.5 border-[#b88d3e] bg-[#fdf8ec] text-[12px] font-semibold text-[#855f1b] hover:bg-[#f6ebd5] dark:border-[#855f1b] dark:bg-[#2b200c] dark:text-[#deb975]"
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>
                    {isEn
                      ? "Create with AI (DWG / Docs)"
                      : "Tạo bằng AI (DWG / Tài liệu)"}
                  </span>
                </Button>
              )}

              {/* Import BOQ from Excel (.xlsx) — Mode A */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(actionBusy) || !canEditDraft}
                title={
                  !canEditDraft
                    ? readOnlyReason ||
                      (isEn
                        ? "Cannot import into an approved or read-only quotation."
                        : "Không thể Import Excel vào báo giá đã duyệt hoặc chỉ xem.")
                    : isEn
                      ? "Import BOQ sections & items from Excel (.xlsx)"
                      : "Nhập các chương & công tác BOQ từ tệp Excel (.xlsx)"
                }
                onClick={() => setImportModalOpen(true)}
                className="h-8 gap-1.5 border-[#e6ce9e] bg-[#fdf8ec] text-[12px] font-semibold text-[#855f1b] hover:bg-[#f6ebd5] disabled:opacity-45"
              >
                <Upload size={13} aria-hidden="true" />
                <span>{isEn ? "Import Excel (.xlsx)" : "Import BOQ từ Excel"}</span>
              </Button>

              {/* Clone v+1 */}
              {canEditQuotations && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={Boolean(actionBusy)}
                  onClick={() => void handleClone()}
                  className="h-8 gap-1.5 border-[#d4d1c9] bg-white text-[12px]"
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>
                    {actionBusy === "clone"
                      ? isEn
                        ? "Cloning..."
                        : "Đang nhân bản..."
                      : isEn
                        ? "Clone New Version"
                        : "Nhân bản phiên bản mới"}
                  </span>
                </Button>
              )}

              {/* Export & Open ONLYOFFICE (Mode A Read-Only) */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(actionBusy)}
                onClick={() => void handleExportExcel()}
                className="h-8 gap-1.5 border-[#a7f3d0] bg-[#ecfdf5] text-[12px] font-semibold text-[#047857] hover:bg-[#d1fae5]"
              >
                <FileSpreadsheet size={13.5} aria-hidden="true" />
                <span>
                  {actionBusy === "export-excel"
                    ? isEn
                      ? "Exporting..."
                      : "Đang xuất Excel..."
                    : isEn
                      ? "Export & Preview Excel (ONLYOFFICE)"
                      : "Xuất & Xem Excel (ONLYOFFICE)"}
                </span>
              </Button>

              {activeDraft.exportedFileId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleOpenExistingExcel}
                  className="h-8 gap-1.5 border-[#d4d1c9] bg-white text-[12px] text-[#047857]"
                >
                  <FileSpreadsheet size={13} aria-hidden="true" />
                  <span>
                    {isEn ? "Reopen Exported Excel" : "Mở lại Excel đã xuất"}
                  </span>
                </Button>
              )}

              {/* Save as company template */}
              {canEditQuotations && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSaveTemplateOpen(true)}
                  className="h-8 gap-1.5 border-[#d4d1c9] bg-white text-[12px]"
                >
                  <BookmarkPlus size={13} aria-hidden="true" />
                  <span>{isEn ? "Save Template" : "Lưu thành mẫu"}</span>
                </Button>
              )}

              {/* Delete (disabled if applied to budget) */}
              {canEditQuotations && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    Boolean(actionBusy) || isLockedApprovedOrApplied
                  }
                  title={
                    isLockedApprovedOrApplied
                      ? isEn
                        ? "Cannot delete an approved or budget-applied quotation."
                        : "Không thể xóa báo giá đã duyệt hoặc đã áp dụng làm ngân sách dự án."
                      : isEn
                        ? "Delete quotation"
                        : "Xóa báo giá"
                  }
                  onClick={() => void handleDelete()}
                  className="h-8 gap-1 border-[#fecdd3] bg-white text-[12px] text-[#be123c] hover:bg-[#fff1f2] disabled:opacity-40"
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>{isEn ? "Delete" : "Xóa"}</span>
                </Button>
              )}
            </div>
          </div>

          {/* 3-Mode Interactive BOQ Editor */}
          <QuotationBoqEditor
            draft={activeDraft}
            onChange={(next) => {
              setDraft(next);
              setIsDirty(true);
            }}
            milestones={milestones}
            allocations={allocations}
            materialCatalog={materialCatalog}
            canEdit={canEditDraft}
            readOnlyReason={readOnlyReason}
            isDirty={isDirty}
            saving={saving}
            isEn={isEn}
            onSave={() => void handleSaveBoq()}
            onReset={() => {
              if (activeServer) {
                setDraft(activeServer);
                setIsDirty(false);
              }
            }}
          />
        </>
      ) : null}

      {/* Modals */}
      {createModalOpen && (
        <CreateQuotationModal
          open={createModalOpen}
          onOpenChange={setCreateModalOpen}
          projectId={project.id}
          projectName={project.name}
          costConfig={costConfig}
          templates={templates}
          existingQuotations={quotations}
          isEn={isEn}
          onCreated={(created) => {
            setQuotations((prev) => [created, ...prev]);
            setSelectedId(created.id);
            setServerDetail(created);
            setDraft(created);
            setIsDirty(false);
            onOverviewChanged();
          }}
        />
      )}

      {applyModalOpen && activeDraft && (
        <ApplyBaselineModal
          open={applyModalOpen}
          onOpenChange={setApplyModalOpen}
          quotation={activeDraft}
          isEn={isEn}
          onApplied={(result) => {
            syncUpdatedDetail(result.quotation);
            onOverviewChanged();
          }}
        />
      )}

      {saveTemplateOpen && activeDraft && (
        <SaveTemplateModal
          open={saveTemplateOpen}
          onOpenChange={setSaveTemplateOpen}
          quotation={activeDraft}
          isEn={isEn}
          onSaved={(tpl) => {
            setTemplates((prev) => [tpl, ...prev]);
          }}
        />
      )}

      {importModalOpen && activeDraft && (
        <QuotationImportModal
          open={importModalOpen}
          onOpenChange={setImportModalOpen}
          projectId={project.id}
          quotation={activeDraft}
          isEn={isEn}
          onImported={(updated) => {
            syncUpdatedDetail(updated);
            onOverviewChanged();
          }}
        />
      )}

      {aiWizardOpen && (
        <QuotationAiWizardModal
          open={aiWizardOpen}
          onOpenChange={setAiWizardOpen}
          projectId={project.id}
          projectName={project.name}
          costConfig={costConfig}
          quotations={quotations}
          activeDraft={activeDraft}
          canEditDraft={canEditDraft}
          isEn={isEn}
          onCreatedOrImported={(result) => {
            syncUpdatedDetail(result);
            setSelectedId(result.id);
            onOverviewChanged();
          }}
        />
      )}

      {/* ONLYOFFICE Full-Screen Excel Preview Modal (Mode A: Read-Only) */}
      <OnlyOfficeEditorModal
        open={Boolean(officeTarget)}
        fileId={officeTarget?.fileId}
        fileName={officeTarget?.fileName ?? ""}
        mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        isReadOnly
        readOnlyNotice={
          isEn
            ? "View/Print mode (ONLYOFFICE Read-Only) — edit the BOQ directly on the web or use Import Excel."
            : "Chế độ chỉ xem/in (ONLYOFFICE Read-Only) — chỉnh sửa BOQ trực tiếp trên web hoặc dùng Import Excel"
        }
        onClose={() => setOfficeTarget(null)}
        onSavedOrClosed={() => {
          setDetailReloadTick((n) => n + 1);
          onOverviewChanged();
        }}
        onDownload={() => {
          if (officeTarget) {
            void downloadFileAuthenticated({
              id: officeTarget.fileId,
              fileName: officeTarget.fileName,
            });
          }
        }}
      />
    </div>
  );
}
