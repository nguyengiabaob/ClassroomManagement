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
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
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

export default function LanguageSettingsPage() {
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
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-5 md:flex-row md:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 uppercase tracking-wider">
            <Globe2 size={15} className="text-[#00766b]" />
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
          className="h-10 rounded-xl bg-[#00766b] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#00665c] focus-visible:ring-2 focus-visible:ring-[#00766b]/30"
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
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-7 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15"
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/60 bg-teal-50/60 px-2.5 py-1 text-teal-800">
              <span className="size-1.5 rounded-full bg-[#00766b]" />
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
                className="mt-4 h-9 rounded-lg bg-[#00766b] px-3.5 text-xs font-semibold text-white hover:bg-[#00665c]"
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
                        isActive ? "bg-teal-50/20" : ""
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
                                <span className="rounded bg-teal-100 px-1.5 py-0.2 text-[10px] font-medium text-teal-800">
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
                            className="h-8 rounded-lg border-teal-200 bg-teal-50/40 px-2.5 text-xs font-semibold text-[#00766b] hover:bg-teal-50 hover:text-[#00665c]"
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
                              <Check size={14} className="mr-1 text-[#00766b]" />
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
        <DialogContent className="sm:max-w-[440px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl">
          <DialogHeader className="border-b border-slate-100 bg-[#fbfbfd] p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-[#00766b]">
                <Plus size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {t("Thêm công ty")}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Thiết lập cấu hình ngôn ngữ hiển thị theo mã công ty.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleAddCompanySubmit} className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="company-id-input" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {t("Mã công ty")} <span className="text-rose-500">*</span>
              </label>
              <Input
                id="company-id-input"
                autoFocus
                required
                maxLength={80}
                value={newCompanyId}
                onChange={(e) => setNewCompanyId(e.target.value)}
                placeholder="VD: company-001, CT-SUDICO..."
                className="h-10 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="language-select" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {t("Chọn ngôn ngữ")} <span className="text-rose-500">*</span>
              </label>
              <select
                id="language-select"
                value={newLanguage}
                onChange={(e) => setNewLanguage(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15"
              >
                {Object.entries(languageNames).map(([code, name]) => (
                  <option key={code} value={code}>
                    {t(name)} ({code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newApplyImmediate}
                onChange={(e) => setNewApplyImmediate(e.target.checked)}
                className="size-4 rounded border-slate-300 text-[#00766b] focus:ring-[#00766b]/30 accent-[#00766b]"
              />
              <span>{t("Áp dụng")} làm công ty hoạt động ngay sau khi tạo</span>
            </label>

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddCompanyOpen(false)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                {t("Quay lại")}
              </Button>
              <Button
                type="submit"
                disabled={!newCompanyId.trim()}
                className="h-10 rounded-xl bg-[#00766b] px-5 text-sm font-semibold text-white hover:bg-[#00665c]"
              >
                {t("Lưu thay đổi")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Modal Chỉnh Sửa Ngôn Ngữ Công Ty */}
      <Dialog open={Boolean(editCompanySetting)} onOpenChange={(open) => !open && setEditCompanySetting(null)}>
        <DialogContent className="sm:max-w-[440px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl">
          <DialogHeader className="border-b border-slate-100 bg-[#fbfbfd] p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                <Pencil size={20} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Cập nhật ngôn ngữ
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Công ty: <strong className="text-slate-800">{editCompanySetting?.companyId}</strong>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleEditCompanySubmit} className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="edit-language-select" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                {t("Ngôn ngữ giao diện")}
              </label>
              <select
                id="edit-language-select"
                autoFocus
                value={editCompanyLanguage}
                onChange={(e) => setEditCompanyLanguage(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15"
              >
                {Object.entries(languageNames).map(([code, name]) => (
                  <option key={code} value={code}>
                    {t(name)} ({code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditCompanySetting(null)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                {t("Quay lại")}
              </Button>
              <Button
                type="submit"
                className="h-10 rounded-xl bg-[#00766b] px-5 text-sm font-semibold text-white hover:bg-[#00665c]"
              >
                {t("Lưu thay đổi")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Modal Xác Nhận Xóa Công Ty */}
      <Dialog open={Boolean(deleteCompanySetting)} onOpenChange={(open) => !open && setDeleteCompanySetting(null)}>
        <DialogContent className="sm:max-w-[420px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl">
          <DialogHeader className="border-b border-slate-100 bg-rose-50/50 p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <AlertCircle size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Xóa cấu hình công ty
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Hành động này sẽ xóa cấu hình ngôn ngữ đã lưu.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6">
            <p className="text-sm text-slate-700">
              Bạn có chắc chắn muốn xóa cấu hình cho công ty{" "}
              <strong className="text-slate-900 font-semibold">"{deleteCompanySetting?.companyId}"</strong> không?
            </p>
            {deleteCompanySetting?.companyId === activeCompanyId && (
              <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-700">
                Lưu ý: Đây là công ty đang được kích hoạt. Sau khi xóa, hệ thống sẽ chuyển về cấu hình mặc định.
              </p>
            )}

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteCompanySetting(null)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                {t("Quay lại")}
              </Button>
              <Button
                type="button"
                onClick={handleDeleteCompanySubmit}
                className="h-10 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Xác nhận xóa
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* ==================== 0. MODAL CHI TIẾT TỪ ĐIỂN NGÔN NGỮ ==================== */}
      <Dialog open={Boolean(detailCompany)} onOpenChange={(open) => !open && closeDetailView()}>
        <DialogContent className="sm:max-w-4xl lg:max-w-5xl w-[95vw] h-[88vh] max-h-[850px] flex flex-col p-0 overflow-hidden bg-white border-slate-200 shadow-2xl rounded-2xl">
          {detailCompany && (
            <>
              {/* Header */}
              <DialogHeader className="border-b border-slate-200/80 bg-[#fbfbfd] px-6 py-4 shrink-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pr-8">
                  <div className="flex items-center gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-[#00766b]">
                      <BookOpen size={20} />
                    </div>
                    <div>
                      <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <span>Chi tiết từ điển ngôn ngữ</span>
                        <span className="text-[#00766b] font-mono text-base font-bold bg-teal-50/80 border border-teal-200/70 px-2 py-0.5 rounded-lg">
                          {detailCompany.companyId}
                        </span>
                      </DialogTitle>
                      <DialogDescription className="mt-0.5 text-xs text-slate-500">
                        Quản lý các cặp từ khóa (key) và bản dịch (value). Cập nhật sẽ phản ánh trực tiếp lên văn bản toàn hệ thống.
                      </DialogDescription>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 shadow-2xs">
                      {detailCompany.language.toUpperCase()} · {t(languageNames[detailCompany.language] ?? detailCompany.language)}
                    </span>
                    {detailCompany.companyId === activeCompanyId && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                        Đang áp dụng
                      </span>
                    )}
                  </div>
                </div>
              </DialogHeader>

              {/* Action Toolbar */}
              <div className="flex flex-col justify-between gap-3 border-b border-slate-200/70 bg-[#fafafc] px-6 py-3 sm:flex-row sm:items-center shrink-0">
                {/* Search */}
                <div className="relative flex items-center sm:w-80">
                  <Search size={15} className="pointer-events-none absolute left-3 text-slate-400" />
                  <input
                    type="text"
                    value={dictSearchQuery}
                    onChange={(e) => {
                      setDictSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm theo từ khóa (key) hoặc bản dịch..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-7 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15"
                  />
                  {dictSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setDictSearchQuery("");
                        setCurrentPage(1);
                      }}
                      className="absolute right-2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Option 1 & Option 2 Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Option 1: Nhập file JSON */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8.5 rounded-lg border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-white shadow-2xs"
                  >
                    <Upload size={13} className="mr-1.5 text-[#00766b]" />
                    1. Nhập file JSON
                  </Button>

                  {/* Option 2: Thêm từ khóa */}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setNewKey("");
                      setNewValue("");
                      setIsAddKeyModalOpen(true);
                    }}
                    className="h-8.5 rounded-lg bg-[#00766b] px-3 text-xs font-semibold text-white shadow-2xs hover:bg-[#00665c]"
                  >
                    <Plus size={14} className="mr-1" />
                    2. Thêm từ khóa
                  </Button>

                  {/* Utility: Nạp mẫu */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLoadSample}
                    title="Nạp bộ từ điển mẫu (340+ từ khóa)"
                    className="h-8.5 rounded-lg px-2 text-xs text-amber-700 hover:bg-amber-50"
                  >
                    <Sparkles size={13} className="mr-1 text-amber-600" />
                    Nạp mẫu
                  </Button>

                  {/* Utility: Xuất JSON */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleExportJSON}
                    disabled={Object.keys(translations).length === 0}
                    title="Xuất từ điển ra file JSON"
                    className="h-8.5 rounded-lg px-2 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    <Download size={13} className="mr-1" />
                    Xuất JSON
                  </Button>
                </div>
              </div>

              {/* Scrollable Table Area */}
              <div className="flex-1 overflow-y-auto px-6 py-3 min-h-0">
                {filteredTranslationsList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center text-slate-500">
                    <BookOpen size={38} className="text-slate-300" strokeWidth={1.5} />
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      {dictSearchQuery ? "Không tìm thấy từ khóa phù hợp" : "Từ điển hiện đang trống"}
                    </p>
                    <p className="mt-1 max-w-md text-xs text-slate-500">
                      {dictSearchQuery
                        ? `Không có từ khóa hoặc bản dịch nào khớp với "${dictSearchQuery}".`
                        : "Nhập file JSON dạng đối tượng key-value hoặc thêm từng từ khóa thủ công để hoàn thiện từ điển."}
                    </p>
                    {!dictSearchQuery && (
                      <div className="mt-4 flex gap-2">
                        <Button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8.5 rounded-lg bg-[#00766b] px-3 text-xs font-semibold text-white hover:bg-[#00665c]"
                        >
                          <Upload size={13} className="mr-1.5" /> Nhập file JSON ngay
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleLoadSample}
                          className="h-8.5 rounded-lg border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Sparkles size={13} className="mr-1.5 text-amber-600" /> Nạp bộ từ điển mẫu
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-slate-200/90 shadow-2xs">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/90 shadow-xs">
                        <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-3 w-12 text-center">STT</th>
                          <th className="py-2.5 px-4 w-[36%]">Từ khóa (Key)</th>
                          <th className="py-2.5 px-4">Bản dịch (Value)</th>
                          <th className="py-2.5 px-4 text-right w-20">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {paginatedEntries.map(([k, v], idx) => {
                          const rowNum = (currentPage - 1) * ITEMS_PER_PAGE + idx + 1;
                          return (
                            <tr key={k} className="transition-colors hover:bg-slate-50/80 group">
                              <td className="py-2 px-3 text-center text-xs text-slate-400 font-mono">
                                {rowNum}
                              </td>
                              <td className="py-2 px-4">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-xs font-semibold text-slate-900 break-all select-all">
                                    {k}
                                  </span>
                                  <button
                                    type="button"
                                    title="Sao chép từ khóa"
                                    onClick={() => handleCopyKey(k)}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-700 p-0.5 rounded"
                                  >
                                    <Copy size={12} />
                                  </button>
                                </div>
                              </td>
                              <td className="py-2 px-4">
                                <span className="text-xs text-slate-800 break-words leading-relaxed">
                                  {v || <em className="text-slate-400 text-xs">(chuỗi rỗng)</em>}
                                </span>
                              </td>
                              <td className="py-2 px-4 text-right">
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
                                    className="text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                  >
                                    <Pencil size={13} />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    title="Xóa từ khóa"
                                    onClick={() => setDeleteKeyName(k)}
                                    className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
                )}
              </div>

              {/* Modal Footer */}
              <DialogFooter className="border-t border-slate-200/80 bg-[#fbfbfd] px-6 py-3 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>
                    Tổng: <strong className="font-semibold text-slate-800">{Object.keys(translations).length}</strong> từ khóa
                  </span>
                  {dictSearchQuery && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span>Khớp: {filteredTranslationsList.length}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="h-7.5 rounded-lg px-2 text-xs"
                      >
                        <ChevronLeft size={13} className="mr-0.5" /> Trước
                      </Button>
                      <span className="px-2 font-medium text-xs text-slate-700">
                        {currentPage} / {totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="h-7.5 rounded-lg px-2 text-xs"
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
                    className="h-8 rounded-lg px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Đóng
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Thêm từ khóa thủ công (Option 2) */}
      <Dialog open={isAddKeyModalOpen} onOpenChange={setIsAddKeyModalOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl z-[60]">
          <DialogHeader className="border-b border-slate-100 bg-[#fbfbfd] p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-[#00766b]">
                <Plus size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Thêm từ khóa mới vào từ điển
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Công ty: <strong className="text-slate-800">{detailCompany?.companyId}</strong> ({detailCompany?.language.toUpperCase()})
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleAddKeySubmit} className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="new-key-input" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Mã từ khóa (Key) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="new-key-input"
                autoFocus
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="VD: MapSearchPlaceholder, ProjectName, project..."
                className="h-10 rounded-xl font-mono text-sm"
              />
              <p className="text-[11px] text-slate-400">
                Key được gọi qua hàm <code>t("key")</code> trong giao diện để hiển thị bản dịch.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-value-input" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Nội dung bản dịch (Value) <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="new-value-input"
                required
                rows={3}
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="VD: Tìm kiếm địa điểm hoặc địa chỉ..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15 resize-y"
              />
            </div>

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddKeyModalOpen(false)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={!newKey.trim()}
                className="h-10 rounded-xl bg-[#00766b] px-5 text-sm font-semibold text-white hover:bg-[#00665c]"
              >
                Lưu từ khóa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Sửa bản dịch */}
      <Dialog open={Boolean(editKeyItem)} onOpenChange={(open) => !open && setEditKeyItem(null)}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl z-[60]">
          <DialogHeader className="border-b border-slate-100 bg-[#fbfbfd] p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                <Pencil size={20} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Chỉnh sửa bản dịch
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Từ khóa: <code className="font-mono font-semibold text-slate-800">{editKeyItem?.key}</code>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleEditKeySubmit} className="p-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="edit-value-input" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Nội dung bản dịch mới <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="edit-value-input"
                autoFocus
                required
                rows={4}
                value={editKeyValue}
                onChange={(e) => setEditKeyValue(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 transition focus:border-[#00766b] focus:outline-none focus:ring-2 focus:ring-[#00766b]/15 resize-y"
              />
            </div>

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditKeyItem(null)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                className="h-10 rounded-xl bg-[#00766b] px-5 text-sm font-semibold text-white hover:bg-[#00665c]"
              >
                Cập nhật bản dịch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Xác nhận Xóa Key */}
      <Dialog open={Boolean(deleteKeyName)} onOpenChange={(open) => !open && setDeleteKeyName(null)}>
        <DialogContent className="sm:max-w-[420px] rounded-2xl p-0 overflow-hidden bg-white border-slate-200 shadow-2xl z-[60]">
          <DialogHeader className="border-b border-slate-100 bg-rose-50/50 p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600">
                <AlertCircle size={22} />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Xóa từ khóa khỏi từ điển
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Thao tác này sẽ xóa key khỏi bộ dịch của công ty.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6">
            <p className="text-sm text-slate-700">
              Bạn có chắc chắn muốn xóa từ khóa{" "}
              <code className="font-mono font-semibold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                {deleteKeyName}
              </code>{" "}
              không?
            </p>

            <DialogFooter className="mt-6 flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteKeyName(null)}
                className="h-10 rounded-xl px-4 text-sm"
              >
                Hủy
              </Button>
              <Button
                type="button"
                onClick={handleDeleteKeySubmit}
                className="h-10 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Xác nhận xóa
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
