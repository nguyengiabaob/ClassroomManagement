import { type FormEvent, type ReactNode, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ClipboardCheck,
  FolderOpen,
  Globe2,
  Package,
  Plug,
  RotateCcw,
} from "lucide-react";
import { useSearchParams } from "react-router";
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
  getCompanyLanguageSettings,
  languageNames,
} from "@/features/Language/languageService";
import LanguageSettingsPage from "@/features/Language/LanguageSettingsPage";
import {
  MATERIAL_CATEGORIES,
  type MaterialCategory,
} from "@/features/Materials/materialsService";
import McpSettingsPanel from "@/features/MCP/McpSettingsPanel";
import type {
  TaskCategory,
  TaskPriority,
} from "@/features/Project/Detail/ProjectTasksTab";
import {
  CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
} from "@/features/Task/detailTaskData";
import {
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  parseAllowedExtensions,
  saveAppSettings,
  type AppSettings,
  type SettingsSectionId,
} from "./settingsService";

interface HubCardItem {
  id: SettingsSectionId;
  title: string;
  description: string;
  icon: ReactNode;
  iconToneClass: string;
  summaryLines: string[];
  badge: string;
}

function isValidSection(value: string | null): value is SettingsSectionId {
  return (
    value === "language" ||
    value === "materials" ||
    value === "tasks" ||
    value === "files" ||
    value === "mcp"
  );
}

function SettingSectionRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 border-t border-[#e6e4de] py-6 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-8">
      <div className="pt-1">
        <h2 className="text-[15px] font-semibold text-[#111111]">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[#6b6b6b]">
          {description}
        </p>
      </div>
      <div className="rounded-xl border border-[#e6e4de] bg-white p-5">
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </div>
  );
}

function SettingToggleRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label
          htmlFor={id}
          className="cursor-pointer text-[13.5px] font-medium text-[#111111]"
        >
          {label}
        </label>
        <p className="mt-0.5 text-[12.5px] text-[#6b6b6b]">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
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

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get("section");
  const activeSection: SettingsSectionId | null = isValidSection(rawSection)
    ? rawSection
    : null;

  const { companyId: activeCompanyId, language: activeLanguage, t } =
    useLanguage();
  const isEn = activeLanguage.toLowerCase().startsWith("en");

  const [settings, setSettings] = useState<AppSettings>(() =>
    loadAppSettings(),
  );
  const [draft, setDraft] = useState<AppSettings>(() => loadAppSettings());

  const openSection = (section: SettingsSectionId | null) => {
    if (!section) {
      setSearchParams({});
      return;
    }
    setDraft(loadAppSettings());
    setSearchParams({ section });
  };

  const companyLangList = getCompanyLanguageSettings();

  const hubCards: HubCardItem[] = [
    {
      id: "language",
      title: "Cài đặt ngôn ngữ",
      description:
        "Quản lý ngôn ngữ hiển thị theo từng công ty, chọn công ty đang áp dụng và từ điển dịch JSON.",
      icon: <Globe2 size={19} strokeWidth={1.85} />,
      iconToneClass: "border-[#eadcc0] bg-[#f7efe0] text-[#6d4d13]",
      badge: `${companyLangList.length} công ty`,
      summaryLines: [
        `Đang áp dụng: ${activeCompanyId}`,
        `Ngôn ngữ hiện tại: ${languageNames[activeLanguage] ?? activeLanguage}`,
      ],
    },
    {
      id: "materials",
      title: "Cài đặt vật tư",
      description:
        "Thiết lập ngưỡng % cảnh báo sắp hết kho, nhóm vật tư, đơn vị mặc định và kiểm tra CO/CQ.",
      icon: <Package size={19} strokeWidth={1.85} />,
      iconToneClass: "border-[#d8e6df] bg-[#eef7f2] text-[#1f6a45]",
      badge: `Ngưỡng ${settings.materials.lowStockThresholdPct}%`,
      summaryLines: [
        `Hiển thị mặc định: ${settings.materials.defaultView === "table" ? "Bảng chi tiết" : "Thẻ vật tư"}`,
        `CO/CQ mặc định: ${settings.materials.requireCocqByDefault ? "Bật" : "Tắt"} · Nhóm: ${settings.materials.defaultCategory}`,
      ],
    },
    {
      id: "tasks",
      title: "Cài đặt công việc",
      description:
        "Chế độ mặc định trong dự án, phân loại và ưu tiên khi tạo mới, tự động đồng bộ tiến độ %.",
      icon: <ClipboardCheck size={19} strokeWidth={1.85} />,
      iconToneClass: "border-[#dce4f3] bg-[#eff4fb] text-[#1d4c85]",
      badge: `Ưu tiên ${settings.tasks.defaultPriority}`,
      summaryLines: [
        `Tab dự án: ${settings.tasks.defaultTabView === "table" ? "Bảng cây" : "Danh sách"}`,
        `Đồng bộ % theo trạng thái: ${settings.tasks.autoSyncProgressWithStatus ? "Tự động" : "Thủ công"}`,
      ],
    },
    {
      id: "files",
      title: "Cài đặt hồ sơ & bản vẽ",
      description:
        "Chế độ xem tệp mặc định, giới hạn dung lượng mỗi lần tải lên và định dạng bản vẽ cho phép.",
      icon: <FolderOpen size={19} strokeWidth={1.85} />,
      iconToneClass: "border-[#e5def2] bg-[#f4f1fa] text-[#513b8c]",
      badge: `Tối đa ${settings.files.maxUploadSizeMb} MB`,
      summaryLines: [
        `Chế độ xem: ${settings.files.defaultView === "grid" ? "Lưới" : "Danh sách"}`,
        `Xem trước ảnh: ${settings.files.imageThumbnailPreview ? "Hiển thị ảnh" : "Chỉ icon"}`,
      ],
    },
    {
      id: "mcp",
      title: isEn ? "MCP Server" : "Kết nối MCP",
      description: isEn
        ? "Connect Cursor, Claude Desktop, Gemini CLI, or Orca via Streamable HTTP and manage scoped API keys."
        : "Kết nối Cursor, Claude Desktop, Gemini CLI hoặc Orca qua Streamable HTTP và quản lý API key phân quyền.",
      icon: <Plug size={19} strokeWidth={1.85} />,
      iconToneClass: "border-[#e6ce9e] bg-[#fcf9f2] text-[#855f1b]",
      badge: "Streamable HTTP",
      summaryLines: [
        "Endpoint: /api/mcp",
        isEn
          ? "Scoped API keys (Read / Read + Write) · Activity log"
          : "API key phân quyền (Đọc / Đọc + Thực thi) · Nhật ký gọi tool",
      ],
    },
  ];

  if (activeSection === "language") {
    return <LanguageSettingsPage onBack={() => openSection(null)} />;
  }

  if (activeSection === "mcp") {
    return <McpSettingsPanel onBack={() => openSection(null)} />;
  }

  const handleSaveSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const saved = saveAppSettings(draft);
    setSettings(saved);
    setDraft(saved);
    toast.success("Đã lưu cài đặt hệ thống");
  };

  const handleResetSection = (
    section: Exclude<SettingsSectionId, "language" | "mcp">,
  ) => {
    const nextDraft: AppSettings = {
      ...draft,
      [section]: DEFAULT_APP_SETTINGS[section],
    };
    const saved = saveAppSettings(nextDraft);
    setSettings(saved);
    setDraft(saved);
    toast.success("Đã khôi phục cài đặt mặc định cho mục này");
  };

  if (activeSection === "materials" || activeSection === "tasks" || activeSection === "files") {
    const sectionCard = hubCards.find((c) => c.id === activeSection)!;

    return (
      <section className="mx-auto w-full max-w-[1040px] space-y-6 pb-8">
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openSection(null)}
            className="h-8 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
          >
            <ChevronLeft size={15} />
            <span>Quay lại Cài đặt</span>
          </Button>
        </div>

        <form onSubmit={handleSaveSettings}>
          <header className="flex flex-col justify-between gap-4 pb-5 md:flex-row md:items-end">
            <div className="flex items-start gap-3.5">
              <span
                className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${sectionCard.iconToneClass}`}
                aria-hidden="true"
              >
                {sectionCard.icon}
              </span>
              <div>
                <h1 className="text-[22px] font-semibold tracking-tight text-[#111111]">
                  {sectionCard.title}
                </h1>
                <p className="mt-1 text-[13.5px] text-[#5f6368]">
                  {sectionCard.description}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleResetSection(activeSection)}
                className="h-9 gap-1.5 border-[#d4d1c9] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
              >
                <RotateCcw size={14} />
                <span>Mặc định</span>
              </Button>
              <Button
                type="submit"
                className="h-9 bg-[var(--action)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                Lưu thay đổi
              </Button>
            </div>
          </header>

          {activeSection === "materials" && (
            <div>
              <SettingSectionRow
                title="Định mức & Cảnh báo tồn kho"
                description="Điều chỉnh ngưỡng phần trăm tồn kho so với kế hoạch để tự động chuyển trạng thái vật tư sang Sắp hết."
              >
                <div>
                  <label
                    htmlFor="mat-threshold"
                    className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                  >
                    Ngưỡng cảnh báo sắp hết (%)
                  </label>
                  <div className="flex items-center gap-3">
                    <Input
                      id="mat-threshold"
                      type="number"
                      min={5}
                      max={95}
                      value={draft.materials.lowStockThresholdPct}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          materials: {
                            ...prev.materials,
                            lowStockThresholdPct: Number(e.target.value),
                          },
                        }))
                      }
                      className="h-9 w-28 border-[#cdced1] bg-white text-[13.5px] tabular-nums"
                    />
                    <span className="text-[12.5px] text-[#6b6b6b]">
                      Nếu tồn kho thực tế dưới{" "}
                      <strong className="font-semibold text-[#111111]">
                        {draft.materials.lowStockThresholdPct}%
                      </strong>{" "}
                      định mức sẽ hiển thị cảnh báo Sắp hết.
                    </span>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-[#111111]">
                    Kiểu hiển thị mặc định trang Vật tư
                  </span>
                  <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-1">
                    {(
                      [
                        ["table", "Bảng chi tiết"],
                        ["cards", "Thẻ vật tư"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            materials: { ...prev.materials, defaultView: val },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                          draft.materials.defaultView === val
                            ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                            : "text-[#5f6368] hover:text-[#111111]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </SettingSectionRow>

              <SettingSectionRow
                title="Giá trị khởi tạo khi thêm vật tư"
                description="Áp dụng sẵn nhóm vật tư, đơn vị tính và trạng thái kiểm định CO/CQ khi mở hộp thoại tạo mới."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mat-default-cat"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Nhóm vật tư mặc định
                    </label>
                    <Select
                      value={draft.materials.defaultCategory}
                      onValueChange={(val) => {
                        if (!val) return;
                        setDraft((prev) => ({
                          ...prev,
                          materials: {
                            ...prev.materials,
                            defaultCategory: val as MaterialCategory,
                          },
                        }));
                      }}
                    >
                      <SelectTrigger
                        id="mat-default-cat"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>{draft.materials.defaultCategory}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {MATERIAL_CATEGORIES.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label
                      htmlFor="mat-default-unit"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Đơn vị tính mặc định
                    </label>
                    <Input
                      id="mat-default-unit"
                      value={draft.materials.defaultUnit}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          materials: {
                            ...prev.materials,
                            defaultUnit: e.target.value,
                          },
                        }))
                      }
                      placeholder="VD: Tấn, m³, Bao, Bộ..."
                      className="h-9 border-[#cdced1] bg-white text-[13.5px]"
                    />
                  </div>
                </div>

                <SettingToggleRow
                  id="mat-cocq-toggle"
                  label="Đánh dấu có chứng chỉ CO/CQ mặc định"
                  hint="Tự động bật trạng thái Đã kiểm định CO/CQ khi khai báo lô vật tư mới."
                  checked={draft.materials.requireCocqByDefault}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      materials: { ...prev.materials, requireCocqByDefault: next },
                    }))
                  }
                />
              </SettingSectionRow>
            </div>
          )}

          {activeSection === "tasks" && (
            <div>
              <SettingSectionRow
                title="Hiển thị & Quy trình trạng thái"
                description="Tùy chỉnh giao diện mặc định ở tab Công việc của dự án và quy tắc đồng bộ phần trăm tiến độ."
              >
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-[#111111]">
                    Chế độ xem mặc định trong tab Công việc
                  </span>
                  <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-1">
                    {(
                      [
                        ["list", "Danh sách"],
                        ["table", "Bảng cây"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            tasks: { ...prev.tasks, defaultTabView: val },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                          draft.tasks.defaultTabView === val
                            ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                            : "text-[#5f6368] hover:text-[#111111]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <SettingToggleRow
                  id="task-sync-progress"
                  label="Tự động đồng bộ % tiến độ khi đổi trạng thái"
                  hint="Ví dụ: chuyển sang Hoàn thành sẽ chốt 100%, Cần làm về 0%, Chờ nghiệm thu về 85%."
                  checked={draft.tasks.autoSyncProgressWithStatus}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      tasks: {
                        ...prev.tasks,
                        autoSyncProgressWithStatus: next,
                      },
                    }))
                  }
                />
              </SettingSectionRow>

              <SettingSectionRow
                title="Thông số công việc tạo mới"
                description="Giá trị mặc định khi tạo mới công việc trong Danh sách công việc hoặc Dự án."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="task-default-cat"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Hạng mục mặc định
                    </label>
                    <Select
                      value={draft.tasks.defaultCategory}
                      onValueChange={(val) => {
                        if (!val) return;
                        setDraft((prev) => ({
                          ...prev,
                          tasks: {
                            ...prev.tasks,
                            defaultCategory: val as TaskCategory,
                          },
                        }));
                      }}
                    >
                      <SelectTrigger
                        id="task-default-cat"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>{draft.tasks.defaultCategory}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORY_OPTIONS.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label
                      htmlFor="task-default-prio"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Mức ưu tiên mặc định
                    </label>
                    <Select
                      value={draft.tasks.defaultPriority}
                      onValueChange={(val) => {
                        if (!val) return;
                        setDraft((prev) => ({
                          ...prev,
                          tasks: {
                            ...prev.tasks,
                            defaultPriority: val as TaskPriority,
                          },
                        }));
                      }}
                    >
                      <SelectTrigger
                        id="task-default-prio"
                        className="w-full bg-white text-[13px]"
                      >
                        <SelectValue>{draft.tasks.defaultPriority}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITY_OPTIONS.map((prio) => (
                          <SelectItem key={prio} value={prio}>
                            {prio}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </SettingSectionRow>
            </div>
          )}

          {activeSection === "files" && (
            <div>
              <SettingSectionRow
                title="Hiển thị Hồ sơ & Bản vẽ"
                description="Chọn cách hiển thị mặc định và bật/tắt tải ảnh thu nhỏ khi duyệt kho tài liệu."
              >
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-[#111111]">
                    Chế độ xem mặc định
                  </span>
                  <div className="inline-flex rounded-lg border border-[#e6e4de] bg-[#f8f7f4] p-1">
                    {(
                      [
                        ["list", "Danh sách"],
                        ["grid", "Lưới"],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            files: { ...prev.files, defaultView: val },
                          }))
                        }
                        className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
                          draft.files.defaultView === val
                            ? "border border-[#e6ce9e] bg-white text-[#855f1b]"
                            : "text-[#5f6368] hover:text-[#111111]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <SettingToggleRow
                  id="files-thumb-toggle"
                  label="Hiển thị ảnh thu nhỏ trực tiếp cho tệp hình ảnh"
                  hint="Tự động nạp ảnh thật cho file JPG/PNG/WebP; nếu tắt sẽ hiển thị biểu tượng gọn."
                  checked={draft.files.imageThumbnailPreview}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      files: { ...prev.files, imageThumbnailPreview: next },
                    }))
                  }
                />
              </SettingSectionRow>

              <SettingSectionRow
                title="Giới hạn tải lên & Định dạng"
                description="Kiểm tra kích thước tối đa và phần mở rộng hợp lệ trước khi gửi tệp lên máy chủ."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
                  <div>
                    <label
                      htmlFor="files-max-mb"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Dung lượng tối đa (MB)
                    </label>
                    <Input
                      id="files-max-mb"
                      type="number"
                      min={1}
                      max={500}
                      value={draft.files.maxUploadSizeMb}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          files: {
                            ...prev.files,
                            maxUploadSizeMb: Number(e.target.value),
                          },
                        }))
                      }
                      className="h-9 border-[#cdced1] bg-white text-[13.5px] tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="files-extensions"
                      className="mb-1.5 block text-[13px] font-medium text-[#111111]"
                    >
                      Đuôi tệp cho phép (ngăn cách bằng dấu phẩy)
                    </label>
                    <Input
                      id="files-extensions"
                      value={draft.files.allowedExtensions}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          files: {
                            ...prev.files,
                            allowedExtensions: e.target.value,
                          },
                        }))
                      }
                      placeholder=".pdf, .dwg, .dxf, .png, .jpg"
                      className="h-9 border-[#cdced1] bg-white text-[13.5px]"
                    />
                    <p className="mt-1 text-[12px] text-[#6b6b6b]">
                      Đang nhận:{" "}
                      {parseAllowedExtensions(draft.files.allowedExtensions).join(
                        ", ",
                      ) || "Tất cả định dạng"}
                    </p>
                  </div>
                </div>
              </SettingSectionRow>
            </div>
          )}
        </form>
      </section>
    );
  }

  return (
    <section
      className="mx-auto w-full max-w-[1040px] space-y-6 pb-8"
      aria-labelledby="settings-hub-title"
    >
      <header className="border-b border-[#e6e4de] pb-5">
        <h1
          id="settings-hub-title"
          className="text-[24px] font-semibold tracking-tight text-[#111111]"
        >
          {t("Cài đặt")}
        </h1>
        <p className="mt-1 text-[14px] text-[#5f6368]">
          {isEn
            ? "Choose a module below to configure language, materials, tasks, files, and MCP server connections."
            : "Chọn một phân hệ bên dưới để thiết lập ngôn ngữ giao diện, định mức vật tư, quy trình công việc, hồ sơ bản vẽ và kết nối MCP."}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {hubCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => openSection(card.id)}
            className="group flex flex-col justify-between gap-4 rounded-xl border border-[#e6e4de] bg-white p-5 text-left transition-colors hover:border-[#b88d3e] hover:bg-[#fcfbf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b88d3e]/35"
          >
            <div className="flex w-full items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.iconToneClass}`}
                  aria-hidden="true"
                >
                  {card.icon}
                </span>
                <div>
                  <h2 className="text-[16px] font-semibold text-[#111111] group-hover:text-[#6d4d13]">
                    {card.title}
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#5f6368]">
                    {card.description}
                  </p>
                </div>
              </div>

              <span className="shrink-0 rounded-full border border-[#e6e4de] bg-[#faf8f4] px-2.5 py-0.5 text-[11px] font-medium text-[#5f6368] tabular-nums">
                {card.badge}
              </span>
            </div>

            <div className="flex w-full items-end justify-between gap-3 border-t border-[#f0efeb] pt-3.5">
              <div className="space-y-0.5 text-[12px] text-[#6b6b6b]">
                {card.summaryLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-[#855f1b] group-hover:text-[#6d4d13]">
                <span>Thiết lập</span>
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
