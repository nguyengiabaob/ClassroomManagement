import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calculator,
  Check,
  Factory,
  Home,
  Lock,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Wrench,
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
import { formatVnd } from "../projectOverviewHelpers";
import { isMaterialPolicyLockedError } from "../financialApprovalsService";
import {
  applyProjectCostProfile,
  buildDefaultCostConfig,
  buildProjectCostConfigUpdatePayload,
  getMaterialPolicyLabel,
  getPricingModeLabel,
  getProfilePreset,
  getProjectCostConfig,
  getQuotationError,
  MATERIAL_COST_POLICIES,
  PROJECT_PROFILE_PRESETS,
  QUOTATION_PRICING_MODES,
  updateProjectCostConfig,
  type MaterialCostPolicy,
  type ProjectCostConfigData,
  type ProjectProfileCode,
  type QuotationPricingMode,
} from "../projectQuotationService";

interface ProjectCostConfigCardProps {
  projectId: number;
  projectCode: string;
  canManage: boolean;
  canEditCostConfig?: boolean;
  isEn: boolean;
  initialCostConfig?: ProjectCostConfigData;
  onConfigUpdated?: () => void;
}

const PROFILE_ICONS: Record<ProjectProfileCode, typeof Home> = {
  TOWNHOUSE_TURNKEY: Home,
  CIVIL_INDUSTRIAL: Factory,
  ME_INTERIOR: Wrench,
  CUSTOM: SlidersHorizontal,
};

function ConfigSwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-[#f0efeb] bg-[#fcfbf8] px-3.5 py-3">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="cursor-pointer text-[12.5px] font-medium text-[#111111]"
        >
          {label}
        </label>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6b6b6b]">
          {hint}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
          checked ? "bg-[#247b50]" : "bg-[#d4d1c9]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4.5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function sameConfig(a: ProjectCostConfigData, b: ProjectCostConfigData): boolean {
  return (
    a.profileCode === b.profileCode &&
    a.defaultPricingMode === b.defaultPricingMode &&
    a.materialCostPolicy === b.materialCostPolicy &&
    a.enableCentralWarehouse === b.enableCentralWarehouse &&
    a.enableDailyAttendance === b.enableDailyAttendance &&
    a.enableSubcontract === b.enableSubcontract &&
    a.enableSalaryAllocation === b.enableSalaryAllocation &&
    a.defaultOverheadPct === b.defaultOverheadPct &&
    a.defaultContingencyPct === b.defaultContingencyPct &&
    a.defaultProfitPct === b.defaultProfitPct &&
    a.defaultVatPct === b.defaultVatPct &&
    a.otNormalMultiplier === b.otNormalMultiplier &&
    a.otWeekendMultiplier === b.otWeekendMultiplier &&
    a.otHolidayMultiplier === b.otHolidayMultiplier &&
    a.approvalRequiredAbove === b.approvalRequiredAbove
  );
}

export default function ProjectCostConfigCard({
  projectId,
  projectCode,
  canManage,
  canEditCostConfig,
  isEn,
  initialCostConfig,
  onConfigUpdated,
}: ProjectCostConfigCardProps) {
  const allowEdit = canEditCostConfig ?? canManage;
  const [savedConfig, setSavedConfig] = useState<ProjectCostConfigData>(
    () => initialCostConfig ?? buildDefaultCostConfig(projectId, "CUSTOM"),
  );
  const [draft, setDraft] = useState<ProjectCostConfigData>(
    () => initialCostConfig ?? buildDefaultCostConfig(projectId, "CUSTOM"),
  );
  const [loading, setLoading] = useState(!initialCostConfig);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [applyingProfile, setApplyingProfile] =
    useState<ProjectProfileCode | null>(null);
  const [policyLocked, setPolicyLocked] = useState(
    Boolean(initialCostConfig?.materialPolicyLocked),
  );

  useEffect(() => {
    const controller = new AbortController();
    getProjectCostConfig(projectId, controller.signal)
      .then((cfg) => {
        if (!controller.signal.aborted) {
          setSavedConfig(cfg);
          setDraft(cfg);
          if (cfg.materialPolicyLocked) {
            setPolicyLocked(true);
          }
          setError("");
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(getQuotationError(err, isEn));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [projectId, reloadTick, isEn]);

  const isDirty = useMemo(
    () => !sameConfig(draft, savedConfig),
    [draft, savedConfig],
  );

  const activePreset = getProfilePreset(draft.profileCode);

  const handleApplyProfile = async (profileCode: ProjectProfileCode) => {
    if (!allowEdit || applyingProfile || saving) return;
    setApplyingProfile(profileCode);
    try {
      const updated = await applyProjectCostProfile(projectId, profileCode);
      setSavedConfig(updated);
      setDraft(updated);
      if (updated.materialPolicyLocked) setPolicyLocked(true);
      setError("");
      toast.success(
        isEn
          ? `Applied profile: ${getProfilePreset(profileCode).labelEn}`
          : `Đã áp dụng hồ sơ: ${getProfilePreset(profileCode).labelVi}`,
      );
      onConfigUpdated?.();
    } catch (err) {
      if (isMaterialPolicyLockedError(err)) {
        setPolicyLocked(true);
        setDraft((prev) => ({
          ...prev,
          materialCostPolicy: savedConfig.materialCostPolicy,
        }));
      }
      toast.error(getQuotationError(err, isEn));
    } finally {
      setApplyingProfile(null);
    }
  };

  const handleSave = async () => {
    if (!allowEdit || saving || applyingProfile) return;
    setSaving(true);
    try {
      const updated = await updateProjectCostConfig(
        projectId,
        buildProjectCostConfigUpdatePayload(draft),
      );
      setSavedConfig(updated);
      setDraft(updated);
      if (updated.materialPolicyLocked) setPolicyLocked(true);
      toast.success(
        isEn
          ? "Saved project cost configuration."
          : "Đã lưu cấu hình dự toán & chi phí dự án.",
      );
      onConfigUpdated?.();
    } catch (err) {
      if (isMaterialPolicyLockedError(err)) {
        setPolicyLocked(true);
        setDraft((prev) => ({
          ...prev,
          materialCostPolicy: savedConfig.materialCostPolicy,
        }));
      }
      toast.error(getQuotationError(err, isEn));
    } finally {
      setSaving(false);
    }
  };

  const updateNum = (
    key:
      | "defaultOverheadPct"
      | "defaultContingencyPct"
      | "defaultProfitPct"
      | "defaultVatPct"
      | "otNormalMultiplier"
      | "otWeekendMultiplier"
      | "otHolidayMultiplier",
    raw: string,
  ) => {
    const val = Number(raw);
    setDraft((prev) => ({
      ...prev,
      [key]: Number.isFinite(val) && val >= 0 ? val : 0,
    }));
  };

  return (
    <section
      aria-labelledby="project-cost-config-heading"
      className="rounded-xl border border-[#e6e4de] bg-white"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-[#f0efeb] px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b]"
            aria-hidden="true"
          >
            <Calculator size={18} />
          </span>
          <div>
            <h2
              id="project-cost-config-heading"
              className="text-[14.5px] font-semibold text-[#111111]"
            >
              {isEn
                ? "Estimation & Project Cost Configuration"
                : "Cấu hình Dự toán & Chi phí dự án"}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#5f6368]">
              {isEn
                ? "Configure default BOQ mode, material costing policy, labor modes, markups, OT multipliers, and approval thresholds."
                : "Thiết lập chế độ báo giá mặc định, chính sách hạch toán vật tư, nhân công, tỷ lệ chi phí và ngưỡng duyệt chi."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!allowEdit && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2.5 py-0.5 text-[11px] font-semibold text-[#b45309]">
              <Lock size={11} aria-hidden="true" />
              {isEn
                ? "Director (ADMIN) only"
                : "Chỉ Giám đốc (ADMIN) được sửa cấu hình chi phí"}
            </span>
          )}
          <span className="shrink-0 rounded-full border border-[#e6ce9e] bg-[#fcf9f2] px-2.5 py-0.5 text-[11.5px] font-medium text-[#855f1b] tabular-nums">
            {projectCode} · {isEn ? activePreset.labelEn : activePreset.labelVi}
          </span>
        </div>
      </div>

      <div className="space-y-5 p-5">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f5c2be] bg-[#ffedea] px-3.5 py-2.5 text-[12.5px] text-[#831c1e]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setError("");
                setReloadTick((n) => n + 1);
              }}
              className="h-8 gap-1.5 border-[#e8a7a1] bg-white text-[12px] text-[#831c1e]"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>{isEn ? "Retry" : "Thử lại"}</span>
            </Button>
          </div>
        )}

        {loading ? (
          <div className="rounded-lg border border-[#e6e4de] bg-[#fcfbf8] p-4 text-[13px] text-[#6b6b6b]">
            {isEn
              ? "Loading project cost configuration..."
              : "Đang tải cấu hình chi phí dự án..."}
          </div>
        ) : !allowEdit ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3.5 py-3 text-[12.5px] text-[#92400e]">
              <Lock size={15} className="mt-0.5 shrink-0 text-[#b45309]" aria-hidden="true" />
              <span>
                {isEn
                  ? "Read-only summary. Only the Director (ADMIN) can modify project cost configuration or apply preset profiles."
                  : "Chỉ Giám đốc (ADMIN) được sửa cấu hình chi phí hoặc áp dụng hồ sơ mẫu cho dự án."}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "Active profile" : "Hồ sơ áp dụng"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111]">
                  {isEn ? activePreset.labelEn : activePreset.labelVi}
                </strong>
              </div>
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "Default BOQ mode" : "Chế độ báo giá mặc định"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111]">
                  {getPricingModeLabel(draft.defaultPricingMode, isEn)}
                </strong>
              </div>
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "Material costing" : "Hạch toán vật tư"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111]">
                  {getMaterialPolicyLabel(draft.materialCostPolicy, isEn)}
                </strong>
              </div>
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn
                    ? "Overhead / Contingency / Profit / VAT"
                    : "Phí chung / Dự phòng / Lợi nhuận / VAT"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111] tabular-nums">
                  {draft.defaultOverheadPct}% / {draft.defaultContingencyPct}% /{" "}
                  {draft.defaultProfitPct}% / {draft.defaultVatPct}%
                </strong>
              </div>
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "OT multipliers" : "Hệ số tăng ca (Thường / Cuối tuần / Lễ)"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111] tabular-nums">
                  {draft.otNormalMultiplier}x / {draft.otWeekendMultiplier}x /{" "}
                  {draft.otHolidayMultiplier}x
                </strong>
              </div>
              <div className="rounded-lg border border-[#f0efeb] bg-[#fcfbf8] p-3">
                <span className="block text-[11px] font-medium text-[#6b6b6b]">
                  {isEn ? "Approval threshold" : "Ngưỡng yêu cầu duyệt"}
                </span>
                <strong className="mt-1 block text-[13px] font-semibold text-[#111111] tabular-nums">
                  {draft.approvalRequiredAbove != null
                    ? formatVnd(draft.approvalRequiredAbove)
                    : isEn
                      ? "Not set"
                      : "Không giới hạn"}
                </strong>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Quick Profile Switcher */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#111111]">
                    {isEn ? "Quick Profile Switcher" : "Chuyển nhanh Hồ sơ chi phí mẫu"}
                  </h3>
                  <p className="text-[11.5px] text-[#6b6b6b]">
                    {isEn
                      ? "Apply a preset profile to immediately populate recommended BOQ, inventory, and markup defaults."
                      : "Áp dụng nhanh bộ thông số khuyến nghị theo loại công trình (có thể tùy chỉnh chi tiết bên dưới)."}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {PROJECT_PROFILE_PRESETS.map((preset) => {
                  const Icon = PROFILE_ICONS[preset.code];
                  const active = draft.profileCode === preset.code;
                  const busy = applyingProfile === preset.code;
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      disabled={Boolean(applyingProfile) || saving}
                      onClick={() => void handleApplyProfile(preset.code)}
                      className={`flex flex-col justify-between gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-60 ${
                        active
                          ? "border-[#b88d3e] bg-[#fdf8ec]"
                          : "border-[#e6e4de] bg-white hover:border-[#d4d1c9] hover:bg-[#fcfbf8]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`grid size-7 place-items-center rounded-md border ${
                            active
                              ? "border-[#e6ce9e] bg-[#f6ebd5] text-[#855f1b]"
                              : "border-[#e6e4de] bg-[#f8f7f4] text-[#5f6368]"
                          }`}
                          aria-hidden="true"
                        >
                          <Icon size={14} />
                        </span>
                        {active && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#f6ebd5] px-2 py-0.5 text-[10.5px] font-semibold text-[#855f1b]">
                            <Check size={11} aria-hidden="true" />
                            {isEn ? "Active" : "Đang dùng"}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="block text-[12.5px] font-semibold text-[#111111]">
                          {busy
                            ? isEn
                              ? "Applying..."
                              : "Đang áp dụng..."
                            : isEn
                              ? preset.labelEn
                              : preset.labelVi}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#6b6b6b]">
                          {isEn ? preset.summaryEn : preset.summaryVi}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pricing mode & Material policy */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#f0efeb] pt-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cost-cfg-pricing-mode"
                  className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                >
                  {isEn ? "Default quotation pricing mode" : "Chế độ lập báo giá mặc định"}
                </label>
                <Select
                  value={draft.defaultPricingMode}
                  onValueChange={(val) => {
                    if (!val) return;
                    setDraft((prev) => ({
                      ...prev,
                      defaultPricingMode: val as QuotationPricingMode,
                    }));
                  }}
                >
                  <SelectTrigger
                    id="cost-cfg-pricing-mode"
                    className="w-full bg-white text-[13px]"
                  >
                    <SelectValue>
                      {getPricingModeLabel(draft.defaultPricingMode, isEn)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {QUOTATION_PRICING_MODES.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {getPricingModeLabel(mode, isEn)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                  <label
                    htmlFor="cost-cfg-material-policy"
                    className="block text-[13px] font-medium text-[#111111]"
                  >
                    {isEn ? "Material cost accounting policy" : "Chính sách hạch toán vật tư"}
                  </label>
                  {policyLocked && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[10.5px] font-semibold text-[#b45309]">
                      <Lock size={10} aria-hidden="true" />
                      {isEn ? "Locked (posted vouchers)" : "Đã khóa (đã có phiếu ghi sổ)"}
                    </span>
                  )}
                </div>
                <Select
                  value={draft.materialCostPolicy}
                  disabled={policyLocked}
                  onValueChange={(val) => {
                    if (!val || policyLocked) return;
                    setDraft((prev) => ({
                      ...prev,
                      materialCostPolicy: val as MaterialCostPolicy,
                    }));
                  }}
                >
                  <SelectTrigger
                    id="cost-cfg-material-policy"
                    className="w-full bg-white text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <SelectValue>
                      {getMaterialPolicyLabel(draft.materialCostPolicy, isEn)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {MATERIAL_COST_POLICIES.map((policy) => (
                      <SelectItem key={policy} value={policy}>
                        {getMaterialPolicyLabel(policy, isEn)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {policyLocked && (
                  <p className="mt-1 text-[11px] text-[#b45309]">
                    {isEn
                      ? "Cannot change policy after material vouchers have been posted."
                      : "Không thể đổi chính sách hạch toán vật tư sau khi đã có phiếu ghi sổ (POSTED)."}
                  </p>
                )}
              </div>
            </div>

            {/* Warehouse & Labor Mode Toggles */}
            <div className="space-y-2.5 border-t border-[#f0efeb] pt-5">
              <h3 className="text-[13px] font-semibold text-[#111111]">
                {isEn ? "Warehouse & Workforce Modes" : "Chế độ Kho vật tư & Nhân công"}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ConfigSwitchRow
                  id="cost-cfg-central-warehouse"
                  label={isEn ? "Central warehouse tracking" : "Bật quản lý Kho tổng"}
                  hint={
                    isEn
                      ? "Track stock transfers between company warehouse and project site."
                      : "Theo dõi điều chuyển vật tư từ kho tổng công ty về công trình."
                  }
                  checked={draft.enableCentralWarehouse}
                  onChange={(next) =>
                    setDraft((prev) => ({ ...prev, enableCentralWarehouse: next }))
                  }
                />
                <ConfigSwitchRow
                  id="cost-cfg-daily-attendance"
                  label={isEn ? "Daily site attendance" : "Chấm công nhật trực tiếp"}
                  hint={
                    isEn
                      ? "Record daily worker attendance and overtime shifts on site."
                      : "Ghi nhận bảng chấm công ngày và tăng ca của công nhân tại hiện trường."
                  }
                  checked={draft.enableDailyAttendance}
                  onChange={(next) =>
                    setDraft((prev) => ({ ...prev, enableDailyAttendance: next }))
                  }
                />
                <ConfigSwitchRow
                  id="cost-cfg-subcontract"
                  label={isEn ? "Subcontractor / Crew packages" : "Giao khoán tổ đội / Thầu phụ"}
                  hint={
                    isEn
                      ? "Track progress-based volume payments to crews and subcontractors."
                      : "Quản lý hợp đồng giao khoán khối lượng và thanh toán đợt cho tổ đội."
                  }
                  checked={draft.enableSubcontract}
                  onChange={(next) =>
                    setDraft((prev) => ({ ...prev, enableSubcontract: next }))
                  }
                />
                <ConfigSwitchRow
                  id="cost-cfg-salary-alloc"
                  label={isEn ? "Monthly salary allocation" : "Phân bổ lương tháng ban chỉ huy"}
                  hint={
                    isEn
                      ? "Allocate monthly salaried engineers and site managers to project cost."
                      : "Phân bổ chi phí lương tháng của kỹ sư, chỉ huy trưởng vào giá thành dự án."
                  }
                  checked={draft.enableSalaryAllocation}
                  onChange={(next) =>
                    setDraft((prev) => ({ ...prev, enableSalaryAllocation: next }))
                  }
                />
              </div>
            </div>

            {/* Financial defaults & OT multipliers */}
            <div className="space-y-4 border-t border-[#f0efeb] pt-5">
              <h3 className="text-[13px] font-semibold text-[#111111]">
                {isEn
                  ? "Default Financial Markups, OT Rates & Approval Threshold"
                  : "Thông số tài chính mặc định, Hệ số OT & Ngưỡng duyệt"}
              </h3>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="cost-cfg-overhead"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "Overhead (%)" : "% Chi phí chung"}
                  </label>
                  <Input
                    id="cost-cfg-overhead"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.defaultOverheadPct}
                    onChange={(e) => updateNum("defaultOverheadPct", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-contingency"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "Contingency (%)" : "% Dự phòng"}
                  </label>
                  <Input
                    id="cost-cfg-contingency"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.defaultContingencyPct}
                    onChange={(e) => updateNum("defaultContingencyPct", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-profit"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "Expected Profit (%)" : "% Lợi nhuận kỳ vọng"}
                  </label>
                  <Input
                    id="cost-cfg-profit"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.defaultProfitPct}
                    onChange={(e) => updateNum("defaultProfitPct", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-vat"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "VAT (%)" : "% VAT"}
                  </label>
                  <Input
                    id="cost-cfg-vat"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.defaultVatPct}
                    onChange={(e) => updateNum("defaultVatPct", e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="cost-cfg-ot-weekday"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "OT Weekday (x)" : "Hệ số OT Ngày thường"}
                  </label>
                  <Input
                    id="cost-cfg-ot-weekday"
                    type="number"
                    min={1}
                    max={5}
                    step="0.1"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.otNormalMultiplier}
                    onChange={(e) => updateNum("otNormalMultiplier", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-ot-weekend"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "OT Weekend (x)" : "Hệ số OT Cuối tuần"}
                  </label>
                  <Input
                    id="cost-cfg-ot-weekend"
                    type="number"
                    min={1}
                    max={5}
                    step="0.1"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.otWeekendMultiplier}
                    onChange={(e) => updateNum("otWeekendMultiplier", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-ot-holiday"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "OT Holiday (x)" : "Hệ số OT Ngày lễ"}
                  </label>
                  <Input
                    id="cost-cfg-ot-holiday"
                    type="number"
                    min={1}
                    max={5}
                    step="0.1"
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.otHolidayMultiplier}
                    onChange={(e) => updateNum("otHolidayMultiplier", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cost-cfg-approval-threshold"
                    className="mb-1 block text-[12px] font-medium text-[#36333c]"
                  >
                    {isEn ? "Approval threshold (VNĐ)" : "Ngưỡng yêu cầu duyệt (VNĐ)"}
                  </label>
                  <Input
                    id="cost-cfg-approval-threshold"
                    type="number"
                    min={0}
                    step={1_000_000}
                    placeholder={isEn ? "Optional" : "Không giới hạn"}
                    className="h-9 bg-white text-[13px] tabular-nums"
                    value={draft.approvalRequiredAbove ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        setDraft((prev) => ({
                          ...prev,
                          approvalRequiredAbove: null,
                        }));
                        return;
                      }
                      const num = Number(raw);
                      setDraft((prev) => ({
                        ...prev,
                        approvalRequiredAbove:
                          Number.isFinite(num) && num >= 0 ? num : null,
                      }));
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0efeb] pt-4">
              <span className="text-[12px] text-[#6b6b6b]">
                {isDirty
                  ? isEn
                    ? "You have unsaved cost configuration changes."
                    : "Bạn có thay đổi cấu hình chi phí chưa lưu."
                  : isEn
                    ? "Cost configuration is synced."
                    : "Cấu hình chi phí đã được đồng bộ."}
              </span>

              <Button
                type="button"
                disabled={!isDirty || saving || Boolean(applyingProfile)}
                onClick={() => void handleSave()}
                className="h-9 gap-1.5 bg-[var(--action)] px-4 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:opacity-50"
              >
                <Save size={14} aria-hidden="true" />
                <span>
                  {saving
                    ? isEn
                      ? "Saving..."
                      : "Đang lưu..."
                    : isEn
                      ? "Save Cost Config"
                      : "Lưu cấu hình chi phí"}
                </span>
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
