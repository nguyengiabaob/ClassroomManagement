import { useState, useMemo, useRef, type FormEvent, type ChangeEvent } from "react";
import {
  BookOpen,
  Building2,
  Check,
  Download,
  Globe2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  ChevronLeft,
  ChevronRight,
  Copy,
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
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "./LanguageContext";
import {
  getCompanyLanguageSettings,
  getCompanyTranslations,
  saveCompanyTranslations,
  addCompanyTranslationKey,
  deleteCompanyTranslationKey,
  languageNames,
  setActiveCompany,
  setCompanyLanguage,
  removeCompanyLanguage,
  type CompanyLanguageSetting,
} from "./languageService";
import { SAMPLE_DICTIONARY } from "./sampleTranslations";

const ITEMS_PER_PAGE = 25;

export default function LanguageSettingsPage({
  onBack,
}: {
  onBack?: () => void;
}) {
  const { companyId: activeCompanyId, t } = useLanguage();
  const [settings, setSettings] = useState<CompanyLanguageSetting[]>(getCompanyLanguageSettings);
  const [searchQuery, setSearchQuery] = useState("");

  // Navigation: null = list of companies, otherwise detail view of selected company
  const [detailCompany, setDetailCompany] = useState<CompanyLanguageSetting | null>(null);

  // Detail view dictionary state
  const [translations, setTranslationsState] = useState<Record<string, string>>({});
  const [dictSearchQuery, setDictSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Modals state for Company List
  const [isAddCompanyOpen, setIsAddCompanyOpen] = useState(false);
  const [newCompanyId, setNewCompanyId] = useState("");
  const [newLanguage, setNewLanguage] = useState("vi");
  const [newApplyImmediate, setNewApplyImmediate] = useState(true);

  const [editCompanySetting, setEditCompanySetting] = useState<CompanyLanguageSetting | null>(null);
  const [editCompanyLanguage, setEditCompanyLanguage] = useState("vi");

  const [deleteCompanySetting, setDeleteCompanySetting] = useState<CompanyLanguageSetting | null>(null);

  // Modals state for Detail Key-Value
  const [isAddKeyModalOpen, setIsAddKeyModalOpen] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");

  const [editKeyItem, setEditKeyItem] = useState<{ key: string; value: string } | null>(null);
  const [editKeyValue, setEditKeyValue] = useState("");

  const [deleteKeyName, setDeleteKeyName] = useState<string | null>(null);

  // Load translations when opening detail view
  const openDetailView = (company: CompanyLanguageSetting) => {
    const dict = getCompanyTranslations(company.companyId, company.language);
    setTranslationsState(dict);
    setDetailCompany(company);
    setDictSearchQuery("");
    setCurrentPage(1);
  };

  const closeDetailView = () => {
    setDetailCompany(null);
    setTranslationsState({});
    setDictSearchQuery("");
    setCurrentPage(1);
  };

  // Filter company list
  const filteredSettings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return settings;
    return settings.filter(
      (s) =>
        s.companyId.toLowerCase().includes(q) ||
        (languageNames[s.language] ?? s.language).toLowerCase().includes(q),
    );
  }, [settings, searchQuery]);

  // Filter dictionary key-values in detail view
  const filteredTranslationsList = useMemo(() => {
    const entries = Object.entries(translations);
    const q = dictSearchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      ([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q),
    );
  }, [translations, dictSearchQuery]);

  // Pagination for dictionary table
  const totalPages = Math.max(1, Math.ceil(filteredTranslationsList.length / ITEMS_PER_PAGE));
  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredTranslationsList.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredTranslationsList, currentPage]);

  // Apply active company
  const handleApplyCompany = (companyId: string) => {
    setActiveCompany(companyId);
    toast.success(`${t("Công ty đang áp dụng")}: ${companyId}`);
  };

  // Add company submit
  const handleAddCompanySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const id = newCompanyId.trim();
    if (!id) return;

    setCompanyLanguage(id, newLanguage);
    if (newApplyImmediate) {
      setActiveCompany(id);
    }

    setSettings(getCompanyLanguageSettings());
    setIsAddCompanyOpen(false);
    setNewCompanyId("");
    setNewLanguage("vi");
    toast.success(t("Lưu thay đổi"));
  };

  // Edit language submit
  const handleEditCompanySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editCompanySetting) return;

    setCompanyLanguage(editCompanySetting.companyId, editCompanyLanguage);
    setSettings(getCompanyLanguageSettings());
    setEditCompanySetting(null);
    toast.success(t("Lưu thay đổi"));
  };

  // Delete company submit
  const handleDeleteCompanySubmit = () => {
    if (!deleteCompanySetting) return;

    removeCompanyLanguage(deleteCompanySetting.companyId);
    setSettings(getCompanyLanguageSettings());
    toast.success(`Đã xóa cấu hình: ${deleteCompanySetting.companyId}`);
    setDeleteCompanySetting(null);
  };

  // ==================== OPTION 1: IMPORT JSON FILE ====================
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailCompany) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          toast.error("File JSON không hợp lệ: Cần là định dạng đối tượng { \"key\": \"value\" }");
          return;
        }

        const newEntries: Record<string, string> = {};
        let count = 0;
        for (const [k, v] of Object.entries(parsed)) {
          if (k.trim()) {
            newEntries[k.trim()] = String(v ?? "");
            count++;
          }
        }

        const merged = { ...translations, ...newEntries };
        saveCompanyTranslations(detailCompany.companyId, detailCompany.language, merged);
        setTranslationsState(merged);
        setCurrentPage(1);
        toast.success(`Đã nhập thành công ${count} từ khóa từ file JSON! Văn bản giao diện đã được cập nhật.`);
      } catch (err) {
        toast.error("Lỗi khi đọc file JSON: Vui lòng kiểm tra cú pháp file.");
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  // Quick load sample dictionary
  const handleLoadSample = () => {
    if (!detailCompany) return;
    const merged = { ...translations, ...SAMPLE_DICTIONARY };
    saveCompanyTranslations(detailCompany.companyId, detailCompany.language, merged);
    setTranslationsState(merged);
    setCurrentPage(1);
    toast.success(`Đã nạp ${Object.keys(SAMPLE_DICTIONARY).length} từ khóa mẫu vào từ điển!`);
  };

  // Export dictionary to JSON file
  const handleExportJSON = () => {
    if (!detailCompany) return;
    const jsonStr = JSON.stringify(translations, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `translations_${detailCompany.companyId}_${detailCompany.language}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất file JSON từ điển thành công!");
  };

  // ==================== OPTION 2: MODAL FORM ADD KEY-VALUE ====================
  const handleAddKeySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detailCompany) return;

    const cleanKey = newKey.trim();
    if (!cleanKey) {
      toast.error("Vui lòng nhập từ khóa (key)");
      return;
    }

    addCompanyTranslationKey(detailCompany.companyId, detailCompany.language, cleanKey, newValue);
    setTranslationsState((prev) => ({ ...prev, [cleanKey]: newValue.trim() }));
    setIsAddKeyModalOpen(false);
    setNewKey("");
    setNewValue("");
    toast.success(`Đã thêm từ khóa "${cleanKey}" thành công!`);
  };

  // Edit single key submit
  const handleEditKeySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!detailCompany || !editKeyItem) return;

    addCompanyTranslationKey(detailCompany.companyId, detailCompany.language, editKeyItem.key, editKeyValue);
    setTranslationsState((prev) => ({ ...prev, [editKeyItem.key]: editKeyValue.trim() }));
    setEditKeyItem(null);
    setEditKeyValue("");
    toast.success(`Đã cập nhật bản dịch cho "${editKeyItem.key}"!`);
  };

  // Delete single key submit
  const handleDeleteKeySubmit = () => {
    if (!detailCompany || !deleteKeyName) return;

    deleteCompanyTranslationKey(detailCompany.companyId, detailCompany.language, deleteKeyName);
    setTranslationsState((prev) => {
      const copy = { ...prev };
      delete copy[deleteKeyName];
      return copy;
    });
    toast.success(`Đã xóa từ khóa "${deleteKeyName}"`);
    setDeleteKeyName(null);
  };

  // Copy key helper
  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    toast.info(`Đã sao chép: ${key}`);
  };

  // ==================== COMPANY LIST VIEW RENDER ====================
  return (
    <section className="w-full space-y-6 py-2" aria-labelledby="language-settings-title">
      {/* Hidden File Input for JSON import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFileChange}
      />
      {onBack && (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBack}
            className="h-8 gap-1.5 border-[#d4d1c9] bg-white px-3 text-[13px] font-medium text-[#131416] hover:bg-[#f8f7f4]"
          >
            <ChevronLeft size={15} />
            <span>Quay lại Cài đặt</span>
          </Button>
        </div>
      )}
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-5 md:flex-row md:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 uppercase tracking-wider">
            <Globe2 size={15} className="text-[#855f1b]" />
            <span>{t("Cài đặt")} · {t("Ngôn ngữ giao diện")}</span>
          </div>
          <h1 id="language-settings-title" className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {t("Cài đặt ngôn ngữ")}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t("Mỗi công ty có thể dùng một ngôn ngữ giao diện riêng.")} Bấm <strong>"Chi tiết"</strong> để nhập file JSON từ điển hoặc thêm các cặp từ khóa dịch.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setIsAddCompanyOpen(true)}
          className="h-10 rounded-xl bg-[var(--action)] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
        >
          <Plus size={16} className="mr-1.5" />
          {t("Thêm công ty")}
        </Button>
      </header>

      {/* Main Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Top Control Bar */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5 sm:flex-row sm:items-center bg-[#fafafc]">
          {/* Search Box */}
          <div className="relative flex items-center sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã công ty..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-7 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-[#b88d3e] focus:outline-none focus:ring-2 focus:ring-[#b88d3e]/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Quick Active Status Badge */}
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span>
              {settings.length} {t("công ty đã cấu hình")}
            </span>
            <span className="hidden text-slate-300 sm:inline">|</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ce9e] bg-[#f6ebd5]/65 px-2.5 py-1 text-[#855f1b]">
              <span className="size-1.5 rounded-full bg-[#b88d3e]" />
              {t("Công ty đang áp dụng")}: <strong className="font-semibold">{activeCompanyId}</strong>
            </span>
          </div>
        </div>

        {/* Table Body */}
        {filteredSettings.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center text-slate-500">
            <Building2 size={36} className="text-slate-300" strokeWidth={1.5} />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {searchQuery ? "Không tìm thấy cấu hình phù hợp" : t("Chưa có công ty nào được cấu hình.")}
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              {searchQuery
                ? `Không có công ty nào khớp với từ khóa "${searchQuery}".`
                : "Thêm cấu hình công ty đầu tiên để quản lý ngôn ngữ hiển thị theo từng phân vùng."}
            </p>
            {!searchQuery && (
              <Button
                type="button"
                onClick={() => setIsAddCompanyOpen(true)}
                className="mt-4 h-9 rounded-lg bg-[var(--action)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                <Plus size={14} className="mr-1" /> {t("Thêm công ty")}
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200/90 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">{t("Mã công ty")}</th>
                  <th className="py-3 px-5">{t("Ngôn ngữ giao diện")}</th>
                  <th className="py-3 px-5">{t("Trạng thái")}</th>
                  <th className="py-3 px-5 text-right">{t("Thao tác")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSettings.map((item) => {
                  const isActive = item.companyId === activeCompanyId;
                  const langName = languageNames[item.language] ?? item.language;

                  return (
                    <tr
                      key={item.companyId}
                      className={`transition-colors hover:bg-slate-50/70 ${
                        isActive ? "bg-[#fcf9f2]" : ""
                      }`}
                    >
                      {/* Mã công ty */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 font-mono text-xs font-bold shadow-2xs">
                            {item.companyId.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 flex items-center gap-2">
                              <span>{item.companyId}</span>
                              {isActive && (
                                <span className="rounded border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.2 text-[10px] font-semibold text-[#855f1b]">
                                  Active
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400">
                              {isActive ? "Đang chạy trên phiên này" : "Cấu hình đã lưu"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Ngôn ngữ áp dụng */}
                      <td className="py-3.5 px-5">
                        <div className="inline-flex items-center gap-2">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                            {item.language.toUpperCase()}
                          </span>
                          <span className="font-medium text-slate-800">
                            {t(langName)}
                          </span>
                        </div>
                      </td>

                      {/* Trạng thái áp dụng */}
                      <td className="py-3.5 px-5">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            <span className="size-1.5 rounded-full bg-emerald-600 animate-pulse" />
                            {t("Công ty đang áp dụng")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                            <span className="size-1.5 rounded-full bg-slate-400" />
                            Đã lưu trữ
                          </span>
                        )}
                      </td>

                      {/* Thao tác */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* Nút xem Chi tiết từ điển */}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openDetailView(item)}
                            className="h-8 rounded-lg border-[#e6ce9e] bg-[#fcf9f2] px-2.5 text-xs font-semibold text-[#855f1b] hover:bg-[#f6ebd5] hover:text-[#6d4d13]"
                          >
                            <BookOpen size={13} className="mr-1" />
                            Chi tiết
                          </Button>

                          {!isActive && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleApplyCompany(item.companyId)}
                              className="h-8 rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Check size={14} className="mr-1 text-[#855f1b]" />
                              {t("Áp dụng")}
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            title={t("Lưu thay đổi")}
                            onClick={() => {
                              setEditCompanySetting(item);
                              setEditCompanyLanguage(item.language);
                            }}
                            className="text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil size={14} />
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            title="Xóa cấu hình"
                            onClick={() => setDeleteCompanySetting(item)}
                            className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 size={14} />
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

      {/* ==================== MODALS CHO COMPANY ==================== */}

      {/* 1. Modal Thêm Công Ty Mới */}
      <Dialog open={isAddCompanyOpen} onOpenChange={setIsAddCompanyOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{t("Thêm công ty")}</DialogTitle>
            <DialogDescription>
              Thiết lập cấu hình ngôn ngữ hiển thị theo mã công ty.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleAddCompanySubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-4">
              <div className="grid gap-1.5">
                <label
                  htmlFor="company-id-input"
                  className="text-[13px] font-medium text-[#131416]"
                >
                  {t("Mã công ty")} <span className="text-[#c4242a]">*</span>
                </label>
                <Input
                  id="company-id-input"
                  autoFocus
                  required
                  maxLength={80}
                  value={newCompanyId}
                  onChange={(e) => setNewCompanyId(e.target.value)}
                  placeholder="VD: company-001, CT-SUDICO..."
                  className="h-[38px] rounded-[6px] border-[#cdced1] bg-white px-3 text-[14px] text-[#131416] placeholder:text-[#6b6b6b] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
                />
              </div>

              <div className="grid gap-1.5">
                <label
                  htmlFor="language-select"
                  className="text-[13px] font-medium text-[#131416]"
                >
                  {t("Chọn ngôn ngữ")} <span className="text-[#c4242a]">*</span>
                </label>
                <Select
                  value={newLanguage}
                  onValueChange={(value) => value && setNewLanguage(value)}
                >
                  <SelectTrigger id="language-select" className="w-full">
                    <SelectValue>
                      <span className="inline-flex items-center gap-2">
                        <span className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[11px] font-semibold text-[#855f1b]">
                          {newLanguage.toUpperCase()}
                        </span>
                        <span>{t(languageNames[newLanguage] ?? newLanguage)}</span>
                      </span>
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(languageNames).map(([code, name]) => (
                      <SelectItem key={code} value={code}>
                        <span className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[11px] font-semibold text-[#855f1b]">
                          {code.toUpperCase()}
                        </span>
                        <span>{t(name)}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-[13px] text-[#131416]">
                <input
                  type="checkbox"
                  checked={newApplyImmediate}
                  onChange={(e) => setNewApplyImmediate(e.target.checked)}
                  className="size-4 rounded-[4px] border-[#cdced1] accent-[#b88d3e]"
                />
                <span>{t("Áp dụng")} làm công ty hoạt động ngay sau khi tạo</span>
              </label>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddCompanyOpen(false)}
                className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
              >
                {t("Quay lại")}
              </Button>
              <Button
                type="submit"
                disabled={!newCompanyId.trim()}
                className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:border-[#e4e8ea] disabled:bg-[#ebedee] disabled:text-[#6b6b6b] disabled:opacity-100"
              >
                {t("Lưu thay đổi")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Modal Chỉnh Sửa Ngôn Ngữ Công Ty */}
      <Dialog
        open={Boolean(editCompanySetting)}
        onOpenChange={(open) => !open && setEditCompanySetting(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Cập nhật ngôn ngữ</DialogTitle>
            <DialogDescription>
              Công ty:{" "}
              <strong className="font-medium text-[#131416]">
                {editCompanySetting?.companyId}
              </strong>
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleEditCompanySubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-1.5">
              <label
                htmlFor="edit-language-select"
                className="text-[13px] font-medium text-[#131416]"
              >
                {t("Ngôn ngữ giao diện")}
              </label>
              <Select
                value={editCompanyLanguage}
                onValueChange={(value) => value && setEditCompanyLanguage(value)}
              >
                <SelectTrigger id="edit-language-select" className="w-full">
                  <SelectValue>
                    <span className="inline-flex items-center gap-2">
                      <span className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[11px] font-semibold text-[#855f1b]">
                        {editCompanyLanguage.toUpperCase()}
                      </span>
                      <span>
                        {t(languageNames[editCompanyLanguage] ?? editCompanyLanguage)}
                      </span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(languageNames).map(([code, name]) => (
                    <SelectItem key={code} value={code}>
                      <span className="rounded-[4px] border border-[#e6ce9e] bg-[#f6ebd5] px-1.5 py-0.5 text-[11px] font-semibold text-[#855f1b]">
                        {code.toUpperCase()}
                      </span>
                      <span>{t(name)}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditCompanySetting(null)}
                className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
              >
                {t("Quay lại")}
              </Button>
              <Button
                type="submit"
                className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                {t("Lưu thay đổi")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Modal Xác Nhận Xóa Công Ty */}
      <Dialog
        open={Boolean(deleteCompanySetting)}
        onOpenChange={(open) => !open && setDeleteCompanySetting(null)}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Xóa cấu hình công ty</DialogTitle>
            <DialogDescription>
              Hành động này sẽ xóa cấu hình ngôn ngữ đã lưu.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="grid gap-3">
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              Bạn có chắc chắn muốn xóa cấu hình cho công ty{" "}
              <strong className="font-semibold text-[#131416]">
                &ldquo;{deleteCompanySetting?.companyId}&rdquo;
              </strong>{" "}
              không?
            </p>
            {deleteCompanySetting?.companyId === activeCompanyId && (
              <p className="rounded-[6px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12.5px] leading-[1.45] text-[#92400e]">
                Lưu ý: Đây là công ty đang được kích hoạt. Sau khi xóa, hệ thống
                sẽ chuyển về cấu hình mặc định.
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteCompanySetting(null)}
              className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
            >
              {t("Quay lại")}
            </Button>
            <Button
              type="button"
              onClick={handleDeleteCompanySubmit}
              className="h-9 rounded-[6px] bg-[#c4242a] px-4 text-[13.5px] font-medium text-white hover:bg-[#a61d22]"
            >
              Xác nhận xóa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== MODAL CHI TIẾT TỪ ĐIỂN NGÔN NGỮ ==================== */}
      <Dialog
        open={Boolean(detailCompany)}
        onOpenChange={(open) => !open && closeDetailView()}
      >
        <DialogContent className="h-[88dvh] max-h-[820px] w-[calc(100%-1.5rem)] max-w-4xl sm:w-[95vw] lg:max-w-5xl">
          {detailCompany && (
            <>
              <DialogHeader>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle>Chi tiết từ điển ngôn ngữ</DialogTitle>
                      <span className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-2 py-0.5 text-[12.5px] font-medium text-[#131416]">
                        {detailCompany.companyId}
                      </span>
                      {detailCompany.companyId === activeCompanyId && (
                        <span className="rounded-full bg-[#dcfae5] px-2.5 py-0.5 text-[11.5px] font-medium text-[#04250e]">
                          Đang áp dụng
                        </span>
                      )}
                    </div>
                    <DialogDescription className="mt-1">
                      Quản lý các cặp từ khóa (key) và bản dịch (value) áp dụng
                      cho toàn hệ thống.
                    </DialogDescription>
                  </div>

                  <span className="w-fit rounded-[6px] border border-[#e4e8ea] bg-[#f8fafb] px-2.5 py-1 text-[12px] font-medium text-[#5d5f60]">
                    {detailCompany.language.toUpperCase()} ·{" "}
                    {t(
                      languageNames[detailCompany.language] ??
                        detailCompany.language,
                    )}
                  </span>
                </div>
              </DialogHeader>

              {/* Action Toolbar */}
              <div className="flex shrink-0 flex-col justify-between gap-2.5 border-b border-[#eceff1] bg-[#f8fafb] px-4 py-2.5 sm:flex-row sm:items-center sm:px-6 sm:py-3">
                <div className="relative flex items-center sm:w-72">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 text-[#5d5f60]"
                  />
                  <input
                    type="text"
                    value={dictSearchQuery}
                    onChange={(e) => {
                      setDictSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm từ khóa hoặc bản dịch..."
                    className="h-8 w-full rounded-[6px] border border-[#cdced1] bg-white pl-8.5 pr-7 text-[13px] text-[#131416] placeholder:text-[#6b6b6b] transition-colors focus:border-[#b88d3e] focus:outline-none focus:ring-2 focus:ring-[#b88d3e]/20"
                  />
                  {dictSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setDictSearchQuery("");
                        setCurrentPage(1);
                      }}
                      aria-label="Xóa tìm kiếm"
                      className="absolute right-2 text-[#5d5f60] hover:text-[#131416]"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 rounded-[6px] border-[#cdced1] bg-white px-2.5 text-[12.5px] font-medium text-[#131416] hover:bg-[#f4f6f8] sm:px-3"
                  >
                    <Upload size={13} className="mr-1.5 text-[#5d5f60]" />
                    Nhập JSON
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setNewKey("");
                      setNewValue("");
                      setIsAddKeyModalOpen(true);
                    }}
                    className="h-8 rounded-[6px] bg-[var(--action)] px-2.5 text-[12.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] sm:px-3"
                  >
                    <Plus size={14} className="mr-1" />
                    Thêm từ khóa
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLoadSample}
                    title="Nạp bộ từ điển mẫu (340+ từ khóa)"
                    className="h-8 rounded-[6px] px-2 text-[12.5px] font-medium text-[#5d5f60] hover:bg-[#ebedee] hover:text-[#131416] sm:px-2.5"
                  >
                    <Sparkles size={13} className="mr-1 text-[#855f1b]" />
                    Nạp mẫu
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleExportJSON}
                    disabled={Object.keys(translations).length === 0}
                    title="Xuất từ điển ra file JSON"
                    className="h-8 rounded-[6px] px-2 text-[12.5px] font-medium text-[#5d5f60] hover:bg-[#ebedee] hover:text-[#131416] sm:px-2.5"
                  >
                    <Download size={13} className="mr-1" />
                    Xuất JSON
                  </Button>
                </div>
              </div>

              {/* Scrollable Table / Mobile List Area */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
                {filteredTranslationsList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#cdced1] bg-[#f8fafb] px-6 py-14 text-center">
                    <BookOpen
                      size={28}
                      className="text-[#6b6b6b]"
                      strokeWidth={1.5}
                    />
                    <p className="mt-3 text-[14px] font-medium text-[#131416]">
                      {dictSearchQuery
                        ? "Không tìm thấy từ khóa phù hợp"
                        : "Từ điển hiện đang trống"}
                    </p>
                    <p className="mt-1 max-w-md text-[13px] text-[#5d5f60]">
                      {dictSearchQuery
                        ? `Không có từ khóa hoặc bản dịch nào khớp với "${dictSearchQuery}".`
                        : "Nhập file JSON dạng đối tượng key-value hoặc thêm từng từ khóa thủ công để hoàn thiện từ điển."}
                    </p>
                    {!dictSearchQuery && (
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <Button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-9 rounded-[6px] bg-[#deb975] px-3.5 text-[13px] font-semibold text-[#1a1409] hover:bg-[#cfa65a]"
                        >
                          <Upload size={14} className="mr-1.5" /> Nhập file JSON
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleLoadSample}
                          className="h-9 rounded-[6px] border-[#cdced1] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
                        >
                          <Sparkles size={14} className="mr-1.5 text-[#855f1b]" />{" "}
                          Nạp bộ mẫu
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Mobile 2-line list view (app-screens §12) */}
                    <div className="divide-y divide-[#f0f1f2] overflow-hidden rounded-[8px] border border-[#e4e8ea] bg-white sm:hidden">
                      {paginatedEntries.map(([k, v], idx) => {
                        const rowNum =
                          (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
                        return (
                          <div
                            key={k}
                            className="flex items-start justify-between gap-2.5 px-3.5 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-[11.5px] tabular-nums text-[#6b6b6b]">
                                  {rowNum}.
                                </span>
                                <code className="truncate text-[12.5px] font-medium text-[#131416]">
                                  {k}
                                </code>
                              </div>
                              <p className="mt-0.5 text-[13px] leading-[1.45] break-words text-[#5d5f60]">
                                {v || "—"}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                title="Chỉnh sửa bản dịch"
                                onClick={() => {
                                  setEditKeyItem({ key: k, value: v });
                                  setEditKeyValue(v);
                                }}
                                className="rounded-[6px] text-[#5d5f60] hover:bg-[#ebedee] hover:text-[#131416]"
                              >
                                <Pencil size={13} />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                title="Xóa từ khóa"
                                onClick={() => setDeleteKeyName(k)}
                                className="rounded-[6px] text-[#5d5f60] hover:bg-[#ffedea] hover:text-[#c4242a]"
                              >
                                <Trash2 size={13} />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop table view */}
                    <div className="hidden overflow-x-auto rounded-[8px] border border-[#e4e8ea] bg-white sm:block">
                      <table className="w-full border-collapse text-left text-[13.5px]">
                        <thead className="sticky top-0 z-10 border-b border-[#e4e8ea] bg-[#f8fafb]">
                          <tr className="text-[12px] font-medium text-[#5d5f60]">
                            <th className="w-12 px-3 py-2.5 text-right font-medium tabular-nums">
                              #
                            </th>
                            <th className="w-[36%] px-4 py-2.5 font-medium">
                              Từ khóa
                            </th>
                            <th className="px-4 py-2.5 font-medium">Bản dịch</th>
                            <th className="w-24 px-4 py-2.5 text-right font-medium">
                              Thao tác
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f0f1f2] bg-white">
                          {paginatedEntries.map(([k, v], idx) => {
                            const rowNum =
                              (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
                            return (
                              <tr
                                key={k}
                                className="group transition-colors hover:bg-[#f8fafb]"
                              >
                                <td className="px-3 py-2.5 text-right text-[12px] tabular-nums text-[#6b6b6b]">
                                  {rowNum}
                                </td>
                                <td className="px-4 py-2.5">
                                  <div className="flex items-center gap-1.5">
                                    <code className="break-all text-[12.5px] font-medium text-[#131416] select-all">
                                      {k}
                                    </code>
                                    <button
                                      type="button"
                                      title="Sao chép từ khóa"
                                      onClick={() => handleCopyKey(k)}
                                      className="rounded-[4px] p-1 text-[#5d5f60] opacity-0 transition-opacity hover:bg-[#ebedee] hover:text-[#131416] group-hover:opacity-100 focus-visible:opacity-100"
                                    >
                                      <Copy size={12} />
                                    </button>
                                  </div>
                                </td>
                                <td className="px-4 py-2.5">
                                  <span className="text-[13px] leading-[1.45] break-words text-[#131416]">
                                    {v || (
                                      <span className="text-[12.5px] text-[#6b6b6b]">
                                        —
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      title="Chỉnh sửa bản dịch"
                                      onClick={() => {
                                        setEditKeyItem({ key: k, value: v });
                                        setEditKeyValue(v);
                                      }}
                                      className="rounded-[6px] text-[#5d5f60] hover:bg-[#ebedee] hover:text-[#131416]"
                                    >
                                      <Pencil size={13} />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      title="Xóa từ khóa"
                                      onClick={() => setDeleteKeyName(k)}
                                      className="rounded-[6px] text-[#5d5f60] hover:bg-[#ffedea] hover:text-[#c4242a]"
                                    >
                                      <Trash2 size={13} />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Modal Footer */}
              <DialogFooter className="flex-row flex-wrap items-center justify-between">
                <div className="flex items-center gap-3 text-[12.5px] tabular-nums text-[#5d5f60]">
                  <span>
                    Tổng:{" "}
                    <strong className="font-medium text-[#131416]">
                      {Object.keys(translations).length}
                    </strong>{" "}
                    từ khóa
                  </span>
                  {dictSearchQuery && (
                    <>
                      <span className="text-[#cdced1]">·</span>
                      <span>Khớp: {filteredTranslationsList.length}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                        className="h-8 rounded-[6px] border-[#cdced1] bg-white px-2.5 text-[12.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
                      >
                        <ChevronLeft size={13} className="mr-0.5" /> Trước
                      </Button>
                      <span className="px-1.5 text-[12.5px] font-medium tabular-nums text-[#131416]">
                        {currentPage} / {totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="h-8 rounded-[6px] border-[#cdced1] bg-white px-2.5 text-[12.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
                      >
                        Sau <ChevronRight size={13} className="ml-0.5" />
                      </Button>
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={closeDetailView}
                    className="h-8 rounded-[6px] border-[#cdced1] bg-white px-3.5 text-[13px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
                  >
                    Đóng
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Thêm từ khóa thủ công */}
      <Dialog open={isAddKeyModalOpen} onOpenChange={setIsAddKeyModalOpen}>
        <DialogContent
          overlayClassName="z-[60]"
          className="z-[60] sm:max-w-[460px]"
        >
          <DialogHeader>
            <DialogTitle>Thêm từ khóa mới vào từ điển</DialogTitle>
            <DialogDescription>
              Công ty:{" "}
              <strong className="font-medium text-[#131416]">
                {detailCompany?.companyId}
              </strong>{" "}
              ({detailCompany?.language.toUpperCase()})
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleAddKeySubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-4">
              <div className="grid gap-1.5">
                <label
                  htmlFor="new-key-input"
                  className="text-[13px] font-medium text-[#131416]"
                >
                  Mã từ khóa <span className="text-[#c4242a]">*</span>
                </label>
                <Input
                  id="new-key-input"
                  autoFocus
                  required
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  placeholder="VD: MapSearchPlaceholder, ProjectName..."
                  className="h-[38px] rounded-[6px] border-[#cdced1] bg-white px-3 text-[14px] text-[#131416] placeholder:text-[#6b6b6b] focus-visible:border-[#b88d3e] focus-visible:ring-[#b88d3e]/20"
                />
                <p className="text-[12px] text-[#5d5f60]">
                  Key được gọi qua hàm <code>t(&quot;key&quot;)</code> trong
                  giao diện.
                </p>
              </div>

              <div className="grid gap-1.5">
                <label
                  htmlFor="new-value-input"
                  className="text-[13px] font-medium text-[#131416]"
                >
                  Nội dung bản dịch <span className="text-[#c4242a]">*</span>
                </label>
                <textarea
                  id="new-value-input"
                  required
                  rows={3}
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="VD: Tìm kiếm địa điểm hoặc địa chỉ..."
                  className="w-full resize-y rounded-[6px] border border-[#cdced1] bg-white p-3 text-[14px] text-[#131416] placeholder:text-[#6b6b6b] transition-colors focus:border-[#b88d3e] focus:outline-none focus:ring-2 focus:ring-[#b88d3e]/20"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddKeyModalOpen(false)}
                className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={!newKey.trim()}
                className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)] disabled:border-[#e4e8ea] disabled:bg-[#ebedee] disabled:text-[#6b6b6b] disabled:opacity-100"
              >
                Lưu từ khóa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Sửa bản dịch */}
      <Dialog
        open={Boolean(editKeyItem)}
        onOpenChange={(open) => !open && setEditKeyItem(null)}
      >
        <DialogContent
          overlayClassName="z-[60]"
          className="z-[60] sm:max-w-[460px]"
        >
          <DialogHeader>
            <DialogTitle>Chỉnh sửa bản dịch</DialogTitle>
            <DialogDescription>
              Từ khóa:{" "}
              <code className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-1.5 py-0.5 text-[12.5px] font-medium text-[#131416]">
                {editKeyItem?.key}
              </code>
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleEditKeySubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogBody className="grid gap-1.5">
              <label
                htmlFor="edit-value-input"
                className="text-[13px] font-medium text-[#131416]"
              >
                Nội dung bản dịch mới <span className="text-[#c4242a]">*</span>
              </label>
              <textarea
                id="edit-value-input"
                autoFocus
                required
                rows={4}
                value={editKeyValue}
                onChange={(e) => setEditKeyValue(e.target.value)}
                className="w-full resize-y rounded-[6px] border border-[#cdced1] bg-white p-3 text-[14px] text-[#131416] transition-colors focus:border-[#b88d3e] focus:outline-none focus:ring-2 focus:ring-[#b88d3e]/20"
              />
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditKeyItem(null)}
                className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="h-9 rounded-[6px] bg-[var(--action)] px-4 text-[13.5px] font-semibold text-white hover:bg-[var(--action-hover)] active:bg-[var(--action-active)] focus-visible:ring-2 focus-visible:ring-[var(--action-ring)]"
              >
                Cập nhật bản dịch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Xác nhận Xóa Key */}
      <Dialog
        open={Boolean(deleteKeyName)}
        onOpenChange={(open) => !open && setDeleteKeyName(null)}
      >
        <DialogContent
          overlayClassName="z-[60]"
          className="z-[60] sm:max-w-[420px]"
        >
          <DialogHeader>
            <DialogTitle>Xóa từ khóa khỏi từ điển</DialogTitle>
            <DialogDescription>
              Thao tác này sẽ xóa khóa dịch khỏi bộ từ điển của công ty.
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <p className="text-[13.5px] leading-[1.5] text-[#131416]">
              Bạn có chắc chắn muốn xóa từ khóa{" "}
              <code className="rounded-[4px] border border-[#e4e8ea] bg-[#f4f6f8] px-1.5 py-0.5 text-[12.5px] font-medium text-[#131416]">
                {deleteKeyName}
              </code>{" "}
              không?
            </p>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteKeyName(null)}
              className="h-9 rounded-[6px] border-[#cdced1] bg-white px-4 text-[13.5px] font-medium text-[#131416] hover:bg-[#f4f6f8]"
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={handleDeleteKeySubmit}
              className="h-9 rounded-[6px] bg-[#c4242a] px-4 text-[13.5px] font-medium text-white hover:bg-[#a61d22]"
            >
              Xác nhận xóa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
