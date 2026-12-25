import { AxiosClient } from "@/shared/axios.client";

// ==================== TYPE DEFINITIONS & MODELS ====================

export type LanguageCatalog = Record<string, string>;
export type TranslationMap = Record<string, string>;

/**
 * Model biểu diễn một ngôn ngữ được cấu hình trên server
 */
export interface LanguageItem {
  id: number;
  companyId: number;
  code: string;
  name: string;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

/**
 * DTO tạo ngôn ngữ mới (POST /api/language)
 */
export interface CreateLanguageData {
  companyId: number;
  code: string;
  name: string;
  isDefault?: boolean;
  [key: string]: unknown;
}

/**
 * DTO thiết lập bản dịch (POST /api/language/translations)
 */
export interface SetTranslationsData {
  companyId: number;
  lang: string;
  translations: Record<string, string>;
  [key: string]: unknown;
}

/**
 * Dữ liệu trả về từ API getTranslations
 */
export interface GetTranslationsResponse {
  companyId?: number;
  lang?: string;
  translations?: TranslationMap;
  [key: string]: unknown;
}

// ==================== BACKEND API CALLS ====================

const BASE_PATH = "/api/language";

/**
 * GET /api/language?companyId={companyId}
 * Lấy danh sách các ngôn ngữ theo công ty
 */
export const getLanguages = async (companyId: number | string) => {
  return await AxiosClient.get<LanguageItem[]>(BASE_PATH, {
    params: {
      companyId: Number(companyId),
    },
  });
};

/**
 * POST /api/language
 * Thêm ngôn ngữ mới cho công ty
 */
export const createLanguage = async (data: CreateLanguageData) => {
  return await AxiosClient.post<LanguageItem>(BASE_PATH, {
    ...data,
    companyId: Number(data.companyId),
  });
};

/**
 * DELETE /api/language/:id
 * Xóa một ngôn ngữ theo ID
 */
export const deleteLanguage = async (id: number | string) => {
  return await AxiosClient.delete<void | { success?: boolean; message?: string }>(
    `${BASE_PATH}/${Number(id)}`,
  );
};

/**
 * GET /api/language/translations?companyId={companyId}&lang={lang}
 * Lấy danh sách các bản dịch của một ngôn ngữ theo công ty
 */
export const getTranslations = async (
  companyId: number | string,
  lang: string,
) => {
  return await AxiosClient.get<TranslationMap | GetTranslationsResponse>(
    `${BASE_PATH}/translations`,
    {
      params: {
        companyId: Number(companyId),
        lang: String(lang).trim(),
      },
    },
  );
};

/**
 * POST /api/language/translations
 * Lưu / cập nhật từ điển bản dịch cho công ty và mã ngôn ngữ
 */
export const setTranslations = async (data: SetTranslationsData) => {
  return await AxiosClient.post<void | { success?: boolean; message?: string }>(
    `${BASE_PATH}/translations`,
    {
      ...data,
      companyId: Number(data.companyId),
      lang: String(data.lang).trim(),
    },
  );
};

// ==================== CLIENT CATALOG & LOCAL PREFERENCES ====================

export const languageNames: Record<string, string> = {
  vi: "Tiếng Việt",
  en: "English",
};

const catalogs: Record<string, LanguageCatalog> = {
  vi: {},
  en: {
    "Tổng quan": "Overview",
    "Dự án": "Projects",
    "Quản lý Công trường": "Site management",
    "Thiết bị": "Equipment",
    "Hồ sơ & bản vẽ": "Files & drawings",
    "Công việc": "Tasks",
    "Vấn đề": "Issues",
    "Vật tư": "Materials",
    "Nhân sự": "People",
    "Quy trình": "Workflows",
    "Cài đặt": "Settings",
    "CHÍNH": "WORKSPACE",
    "VẬN HÀNH": "OPERATIONS",
    "Chính": "Workspace",
    "Vận hành": "Operations",
    "Dự án mới": "New project",
    "Hỗ trợ": "Help",
    "Tài khoản": "Account",
    "Xem thông tin tài khoản": "View account details",
    "Chỉ huy trưởng": "Site Superintendent",
    "Thành viên dự án": "Project Member",
    "Đăng xuất": "Sign out",
    "Mở menu thanh bên": "Open navigation menu",
    "Điều hướng chính": "Main navigation",
    "Tìm kiếm nhật ký": "Search activity",
    "Tìm kiếm nhật ký...": "Search activity...",
    "Tìm dự án, công việc hoặc chuyển trang...":
      "Search projects, tasks, or jump to a page...",
    "Chuyển nhanh": "Quick jump",
    "Tổng quan công trường": "Site overview",
    "Chỉ số tổng quan": "Key metrics",
    "Cập nhật": "Updated",
    "Làm mới": "Refresh",
    "Làm mới dữ liệu": "Refresh data",
    "Tạo công việc": "New task",
    "Bộ lọc phạm vi": "Scope filters",
    "Lọc theo dự án": "Filter by project",
    "Tất cả dự án": "All projects",
    "Khoảng thời gian công việc": "Task time window",
    "Tất cả": "All",
    "Hôm nay": "Today",
    "7 ngày tới": "Next 7 days",
    "Xóa lọc": "Clear filter",
    "Xóa bộ lọc": "Clear filters",
    "Tiến độ trung bình": "Average progress",
    "Đang đồng bộ dữ liệu dự án...": "Syncing project data...",
    "Chưa kết nối API dự án": "Projects API unavailable",
    "dự án đang thi công": "active projects",
    "Tổng ngân sách": "Total budget",
    "Đang tính tổng ngân sách...": "Calculating total budget...",
    "Thử tải lại dữ liệu dự án": "Retry loading projects",
    "Phân bổ trên": "Allocated across",
    "dự án": "projects",
    "Cảnh báo & QA/QC": "Alerts & QA/QC",
    "Cần xử lý": "Needs action",
    "vật tư": "materials",
    "nghiệm thu": "QA review",
    "Xem chi tiết": "View details",
    "Nhân sự hiện trường": "Site personnel",
    "Định biên dự án": "Planned headcount",
    "người": "people",
    "nhân sự đang hoạt động": "active personnel",
    "Tiến độ & ngân sách theo công trình": "Progress & budget by site",
    "So sánh tỷ lệ hoàn thành và ngân sách dự kiến":
      "Completion rate and planned budget comparison",
    "Xem tất cả": "View all",
    "Đang tải tiến độ dự án": "Loading project progress",
    "Không thể tải tiến độ dự án": "Could not load project progress",
    "Thử lại": "Retry",
    "Chưa có dự án nào trong phạm vi lọc.": "No projects in this scope.",
    "Quản lý dự án": "Manage projects",
    "Tiến độ": "Progress",
    "Công trường đang hoạt động": "Active sites",
    "Đang tải danh sách công trình...": "Loading site list...",
    "Dữ liệu công trình tạm thời chưa khả dụng": "Site data is temporarily unavailable",
    "dự án trong phạm vi hiển thị": "projects in view",
    "Không thể tải danh sách dự án": "Could not load projects",
    "Không có công trình nào khớp với bộ lọc hiện tại.":
      "No sites match the current filter.",
    "Hoàn thành": "Complete",
    "Hiển thị": "Showing",
    "Công việc sắp tới": "Upcoming tasks",
    "cần xử lý": "open",
    "chờ nghiệm thu": "pending QA",
    "Không có công việc nào trong phạm vi lọc.": "No tasks in this scope.",
    "Cập nhật trạng thái": "Update status",
    "Cảnh báo cần xử lý": "Alerts requiring action",
    "mục từ tồn kho vật tư & nghiệm thu QA/QC":
      "items from material stock & QA/QC review",
    "Không có cảnh báo khẩn cấp trong phạm vi này.":
      "No urgent alerts in this scope.",
    "Khẩn cấp": "Urgent",
    "Cảnh báo": "Warning",
    "Đang đồng bộ tiến độ công trình, công việc và cảnh báo hiện trường...":
      "Syncing site progress, tasks, and field alerts...",
    "Không thể tải API dự án — đang hiển thị công việc, vật tư và nhân sự cục bộ.":
      "Projects API unavailable — showing local tasks, materials, and personnel.",
    "cảnh báo cần xử lý": "alerts need attention",
    "hạng mục chờ nghiệm thu": "items pending QA review",
    "công trình đang thi công": "active sites",
    "công việc đang mở": "open tasks",
    "Thông báo": "Notifications",
    "thông báo mới": "new notifications",
    "thông báo": "notifications",
    "mới": "new",
    "mục": "items",
    "Xem": "View",
    "Trực tuyến": "Live",
    "Đồng bộ 30s": "30s sync",
    "Đang kết nối": "Connecting",
    "Ngoại tuyến": "Offline",
    "Đọc tất cả": "Mark all read",
    "Đánh dấu tất cả đã đọc": "Mark all as read",
    "Đánh dấu đã đọc": "Mark as read",
    "Đánh dấu chưa đọc": "Mark as unread",
    "Đã đọc": "Read",
    "Chưa đọc": "Unread",
    "Đã đọc hết": "All caught up",
    "Trước đó": "Earlier",
    "Thông báo trực tuyến": "Live notifications",
    "Cảnh báo vận hành": "Operational alerts",
    "Thông báo công việc & dự án (Realtime)": "Tasks & Projects (Realtime)",
    "Cảnh báo vật tư": "Material alerts",
    "Cảnh báo vật tư & công trường": "Material & site alerts",
    "Công việc & Hồ sơ khác": "Tasks & other records",
    "Tải thêm": "Load more",
    "Xem tất cả thông báo": "View all notifications",
    "Đang đồng bộ thông báo...": "Syncing notifications...",
    "Chưa có thông báo trực tuyến": "No live notifications yet",
    "Khi có cập nhật công việc, dự án hoặc lượt nhắc tên mới, thông báo sẽ xuất hiện ngay tại đây.":
      "New task, project, and mention updates will appear here in real time.",
    "Không có thông báo chưa đọc": "No unread notifications",
    "Chưa có thông báo mới": "No new notifications",
    "Mọi cập nhật công việc, vật tư và bản vẽ đã được xem.":
      "All task, material, and drawing updates have been reviewed.",
    "Tìm công việc, dự án, vật tư...": "Search tasks, projects, materials...",
    "Danh sách thông báo": "Notifications list",
    "Lọc danh sách thông báo": "Filter notifications",
    "Xóa từ khóa tìm kiếm": "Clear search query",
    "Mở cài đặt hệ thống": "Open system settings",
    "Danh sách thông báo đang trống": "No notifications to display",
    "Không có thông báo khớp bộ lọc": "No notifications match this filter",
    "Bạn đã ẩn hết các thông báo hiện tại. Bạn có thể nạp lại các cảnh báo công trường mới nhất.":
      "You dismissed all current alerts. You can restore the latest site alerts anytime.",
    "Thử chuyển sang tab Tất cả hoặc xóa từ khóa tìm kiếm.":
      "Try switching to the All tab or clearing your search.",
    "Tải lại thông báo": "Restore alerts",
    "Ẩn thông báo": "Dismiss notification",
    "Đã đánh dấu đã đọc": "Marked as read",
    "Đã đánh dấu chưa đọc": "Marked as unread",
    "Đã đánh dấu tất cả thông báo là đã đọc":
      "Marked all notifications as read",
    "Đã ẩn thông báo khỏi danh sách": "Notification dismissed",
    "Đã tải lại toàn bộ thông báo công trường": "Site alerts restored",
    "Tất cả thông báo công trường đã được xử lý.":
      "All site notifications have been reviewed.",
    "Hồ sơ": "Files",
    "Hệ thống": "System",
    "Cài đặt ngôn ngữ": "Language settings",
    "Ngôn ngữ": "Language",
    "Ngôn ngữ giao diện": "Interface language",
    "Tiếng Việt": "Vietnamese",
    "Mã công ty": "Company ID",
    "Công ty đang áp dụng": "Active company",
    "Áp dụng": "Apply",
    "Lưu thay đổi": "Save changes",
    "Thêm công ty": "Add company",
    "Chọn ngôn ngữ": "Choose a language",
    "Cấu hình theo công ty": "Company language settings",
    "Mỗi công ty có thể dùng một ngôn ngữ giao diện riêng.":
      "Each company can use its own interface language.",
    "Chưa có công ty nào được cấu hình.": "No companies configured yet.",
    "Ngôn ngữ được lưu cho công ty này trên trình duyệt hiện tại.":
      "This language preference is saved for this company in this browser.",
    "Thêm ngôn ngữ": "Add language",
    "Quay lại": "Back",
    "Kết nối MCP": "MCP Server",
    "AI Workspace": "AI Workspace",
    "Trợ lý AI": "AI Assistant",
  },
};

const SETTINGS_KEY = "cm_company_languages_v1";
const ACTIVE_COMPANY_KEY = "cm_active_company_id_v1";
const CHANGE_EVENT = "cm-company-language-changed";

export interface CompanyLanguageSetting {
  companyId: string;
  language: string;
}

function readSettings(): CompanyLanguageSetting[] {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompanyLanguageSetting =>
        !!item &&
        typeof item.companyId === "string" &&
        typeof item.language === "string",
    );
  } catch {
    return [];
  }
}

function announceChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getCompanyLanguageSettings() {
  return readSettings();
}

export function getActiveCompanyId() {
  return localStorage.getItem(ACTIVE_COMPANY_KEY) || "default";
}

export function getCompanyLanguage(companyId: string) {
  return (
    readSettings().find((item) => item.companyId === companyId)?.language ||
    "vi"
  );
}

export function syncActiveCatalog() {
  try {
    const activeId = getActiveCompanyId();
    const lang = getCompanyLanguage(activeId);
    const trans = getCompanyTranslations(activeId, lang);
    if (trans && Object.keys(trans).length > 0) {
      catalogs[lang] = {
        ...(catalogs[lang] || {}),
        ...trans,
      };
    }
  } catch {
    // Ignore storage read errors
  }
}

export function setActiveCompany(companyId: string) {
  const normalized = companyId.trim();
  if (!normalized) return;
  localStorage.setItem(ACTIVE_COMPANY_KEY, normalized);
  syncActiveCatalog();
  announceChange();
}

export function setCompanyLanguage(companyId: string, language: string) {
  const normalizedId = companyId.trim();
  if (!normalizedId || !catalogs[language]) return;
  const settings = readSettings();
  const next = settings.filter((item) => item.companyId !== normalizedId);
  next.push({ companyId: normalizedId, language });
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  localStorage.setItem(ACTIVE_COMPANY_KEY, normalizedId);
  syncActiveCatalog();
  announceChange();
}

export function removeCompanyLanguage(companyId: string) {
  const normalizedId = companyId.trim();
  if (!normalizedId) return;
  const settings = readSettings().filter((item) => item.companyId !== normalizedId);
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  if (getActiveCompanyId() === normalizedId) {
    const fallback = settings[0]?.companyId || "default";
    localStorage.setItem(ACTIVE_COMPANY_KEY, fallback);
  }
  announceChange();
}

// ==================== COMPANY-SPECIFIC DICTIONARIES ====================

const TRANSLATIONS_PREFIX = "cm_trans_v2_";

/**
 * Lấy toàn bộ từ điển bản dịch của một công ty theo ngôn ngữ
 */
export function getCompanyTranslations(companyId: string, lang: string): TranslationMap {
  const normalizedId = companyId.trim();
  const normalizedLang = lang.trim();
  const storageKey = `${TRANSLATIONS_PREFIX}${normalizedId}_${normalizedLang}`;

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as TranslationMap;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  // Fallback sang catalog in-memory của ngôn ngữ đó
  return { ...(catalogs[normalizedLang] || {}) };
}

/**
 * Lưu từ điển bản dịch cho công ty và cập nhật tức thì vào catalog UI
 */
export function saveCompanyTranslations(
  companyId: string,
  lang: string,
  translations: TranslationMap,
) {
  const normalizedId = companyId.trim();
  const normalizedLang = lang.trim();
  const storageKey = `${TRANSLATIONS_PREFIX}${normalizedId}_${normalizedLang}`;

  try {
    localStorage.setItem(storageKey, JSON.stringify(translations));
  } catch (err) {
    console.warn("Could not save translations to localStorage:", err);
  }

  // Cập nhật catalog bộ nhớ để toàn bộ hàm t(...) lập tức dịch theo từ điển này
  catalogs[normalizedLang] = {
    ...(catalogs[normalizedLang] || {}),
    ...translations,
  };

  // Đồng bộ ngầm lên server nếu companyId là dạng số
  const numId = Number(normalizedId);
  if (Number.isInteger(numId) && numId > 0) {
    setTranslations({
      companyId: numId,
      lang: normalizedLang,
      translations,
    }).catch(() => {});
  }

  announceChange();
}

/**
 * Thêm hoặc cập nhật một cặp key-value bản dịch
 */
export function addCompanyTranslationKey(
  companyId: string,
  lang: string,
  key: string,
  value: string,
) {
  const cleanKey = key.trim();
  if (!cleanKey) return;
  const current = getCompanyTranslations(companyId, lang);
  current[cleanKey] = value.trim();
  saveCompanyTranslations(companyId, lang, current);
}

/**
 * Xóa một key khỏi từ điển bản dịch của công ty
 */
export function deleteCompanyTranslationKey(
  companyId: string,
  lang: string,
  key: string,
) {
  const current = getCompanyTranslations(companyId, lang);
  if (key in current) {
    delete current[key];
    saveCompanyTranslations(companyId, lang, current);
  }
}

export function subscribeToLanguageChanges(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function translate(language: string, source: string) {
  return catalogs[language]?.[source] ?? catalogs.vi[source] ?? source;
}

/**
 * Đăng ký hoặc nạp bộ từ điển bản dịch vào catalog cục bộ
 */
export function registerLanguage(
  code: string,
  name: string,
  catalog: LanguageCatalog,
) {
  const normalizedCode = code.trim().toLowerCase();
  if (!/^[a-z]{2,3}(?:-[a-z0-9]+)?$/.test(normalizedCode) || !name.trim())
    return;
  languageNames[normalizedCode] = name.trim();
  catalogs[normalizedCode] = {
    ...(catalogs[normalizedCode] || {}),
    ...catalog,
  };
  announceChange();
}

/**
 * Helper: Đồng bộ bản dịch từ server về client catalog
 */
export async function syncTranslationsFromServer(
  companyId: number | string,
  lang: string,
  languageName?: string,
) {
  try {
    const res = await getTranslations(companyId, lang);
    const data = res.data;
    const dictionary: TranslationMap =
      data && typeof data === "object"
        ? (("translations" in data && data.translations) as TranslationMap) ||
          (data as TranslationMap)
        : {};

    registerLanguage(
      lang,
      languageName || languageNames[lang] || lang.toUpperCase(),
      dictionary,
    );
    return dictionary;
  } catch (error) {
    console.error(`Không thể nạp bản dịch cho ${lang} từ server:`, error);
    return null;
  }
}
