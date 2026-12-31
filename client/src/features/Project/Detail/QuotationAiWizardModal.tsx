import { Fragment, type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Link } from "react-router";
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
import {
  fetchProviderModels,
  fetchProviders,
} from "@/features/chat/chatWorkspaceApi";
import {
  DEFAULT_PROVIDER_CATALOG,
  normalizeProviderSelection,
  PROVIDER_META,
} from "@/features/chat/chatWorkspaceHelpers";
import type {
  ProviderCatalogItem,
  ProviderId,
} from "@/features/chat/chatWorkspaceTypes";
import {
  extractFileList,
  getFiles,
  normalizeFileItem,
  uploadFiles,
  type FileItem,
} from "@/features/FilesPage/fileService";
import { formatVnd } from "../projectOverviewHelpers";
import {
  AI_QUOTATION_FILE_ACCEPT,
  countLowConfidenceItems,
  countTotalDraftItems,
  filterEligibleParentQuotations,
  isSupportedAiQuotationFile,
  MAX_AI_QUOTATION_FILES,
  resolveQuotationAiStageIndex,
  startQuotationAiGeneration,
  streamQuotationAiJob,
  stripAiDraftMetadataToSections,
  validateQuotationAiStep1,
  type QuotationAiCommitTarget,
  type QuotationAiConfidence,
  type QuotationAiDraftDefaults,
  type QuotationAiDraftItem,
  type QuotationAiDraftResult,
  type QuotationAiDrawingUnit,
  type QuotationAiExtractionSummary,
  type QuotationAiImportMode,
  type QuotationAiMode,
} from "../projectQuotationAiService";
import {
  computeQuotationTotals,
  createProjectQuotation,
  getPricingModeLabel,
  getQuotationError,
  importProjectQuotationItems,
  QUOTATION_PRICING_MODES,
  type ProjectCostConfigData,
  type ProjectQuotationDetail,
  type ProjectQuotationSummary,
  type QuotationPricingMode,
} from "../projectQuotationService";

interface QuotationAiWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectName: string;
  costConfig?: ProjectCostConfigData;
  quotations: ProjectQuotationSummary[];
  activeDraft?: ProjectQuotationDetail | null;
  canEditDraft: boolean;
  isEn: boolean;
  onCreatedOrImported: (quotation: ProjectQuotationDetail) => void;
}

type WizardStep = 1 | 2 | 3;

const DRAWING_UNITS: Array<{ value: QuotationAiDrawingUnit; label: string }> = [
  { value: "mm", label: "mm (Milimet)" },
  { value: "cm", label: "cm (Centimet)" },
  { value: "m", label: "m (Met)" },
];

const AI_STAGES = [
  {
    key: "EXTRACTING_CAD",
    labelVi: "Trích xuất bản vẽ & tài liệu",
    labelEn: "Extracting CAD & documents",
    hintVi: "Đọc layer, block, text từ DWG/DXF, bảng PDF/Excel và hình ảnh",
    hintEn: "Parsing layers, blocks, texts from DWG/DXF, PDF/Excel, and images",
  },
  {
    key: "MATCHING_PRICES",
    labelVi: "Đối chiếu vật tư & đơn giá",
    labelEn: "Matching catalog & unit rates",
    hintVi: "Ánh xạ danh mục vật tư công trình và đơn giá tham chiếu",
    hintEn: "Matching material catalog items and reference pricing",
  },
  {
    key: "GENERATING_BOQ",
    labelVi: "Tổng hợp BOQ dự thảo",
    labelEn: "Generating structured BOQ",
    hintVi: "Phân chương, bóc tách khối lượng và gán độ tin cậy nguồn",
    hintEn: "Grouping sections, quantities, source references, and confidence",
  },
];

function getConfidenceStyle(confidence: QuotationAiConfidence | null | undefined): {
  labelVi: string;
  labelEn: string;
  className: string;
} {
  if (confidence === "high") {
    return {
      labelVi: "Cao",
      labelEn: "High",
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
    };
  }
  if (confidence === "low") {
    return {
      labelVi: "Thấp — Cần kiểm tra",
      labelEn: "Low — Review",
      className:
        "border-amber-300 bg-amber-100/90 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    labelVi: "Trung bình",
    labelEn: "Medium",
    className:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  };
}

function getFileTypeBadge(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".dwg")) return "DWG";
  if (lower.endsWith(".dxf")) return "DXF";
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".xlsx")) return "XLSX";
  if (lower.endsWith(".csv")) return "CSV";
  if (/\.(png|jpe?g|webp)$/i.test(lower)) return "IMG";
  return "FILE";
}

export default function QuotationAiWizardModal({
  open,
  onOpenChange,
  projectId,
  projectName,
  costConfig,
  quotations,
  activeDraft,
  canEditDraft,
  isEn,
  onCreatedOrImported,
}: QuotationAiWizardModalProps) {
  const [step, setStep] = useState<WizardStep>(1);

  // Step 1: Project files & upload
  const [projectFiles, setProjectFiles] = useState<FileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState("");
  const [fileSearch, setFileSearch] = useState("");
  const [selectedFileIds, setSelectedFileIds] = useState<number[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const eligibleParentQuotations = useMemo(
    () => filterEligibleParentQuotations(quotations),
    [quotations],
  );

  // Step 1: Quotation context
  const [mode, setMode] = useState<QuotationAiMode>("NEW_QUOTATION");
  const [parentQuotationId, setParentQuotationId] = useState<string>(() => {
    const eligible = filterEligibleParentQuotations(quotations);
    const defaultParent =
      eligible.find((q) => q.status === "APPROVED") ?? eligible[0];
    return defaultParent ? String(defaultParent.id) : "";
  });
  const [commitTarget, setCommitTarget] = useState<QuotationAiCommitTarget>(
    "NEW_DRAFT",
  );
  const [importMode, setImportMode] = useState<QuotationAiImportMode>("REPLACE");
  const [pricingMode, setPricingMode] = useState<QuotationPricingMode>(
    activeDraft?.pricingMode ?? costConfig?.defaultPricingMode ?? "UNIT_RATE",
  );
  const [drawingUnit, setDrawingUnit] = useState<QuotationAiDrawingUnit>("mm");
  const [instructions, setInstructions] = useState("");

  // Step 1: AI provider & model
  const [providers, setProviders] = useState<ProviderCatalogItem[]>(
    DEFAULT_PROVIDER_CATALOG,
  );
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>("google");
  const [selectedModel, setSelectedModel] = useState<string>(
    DEFAULT_PROVIDER_CATALOG[0].models[0].id,
  );
  const [ephemeralApiKey, setEphemeralApiKey] = useState("");
  const [refreshingModels, setRefreshingModels] = useState(false);

  // Step 2: Live SSE job progress
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStage, setJobStage] = useState<string>("EXTRACTING_CAD");
  const [jobProgressPct, setJobProgressPct] = useState<number>(10);
  const [jobMessage, setJobMessage] = useState<string>("");
  const [extractionSummary, setExtractionSummary] =
    useState<QuotationAiExtractionSummary | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [isRunningJob, setIsRunningJob] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Step 3: Editable draft preview & commit
  const [aiDraft, setAiDraft] = useState<QuotationAiDraftResult | null>(null);
  const [committing, setCommitting] = useState(false);

  const canUpdateCurrentDraft = Boolean(canEditDraft && activeDraft?.id);

  const effectiveMode: QuotationAiMode =
    eligibleParentQuotations.length === 0 ? "NEW_QUOTATION" : mode;
  const effectiveParentQuotation = useMemo(() => {
    if (effectiveMode !== "ADDENDUM") return null;
    return (
      eligibleParentQuotations.find((q) => String(q.id) === parentQuotationId) ??
      eligibleParentQuotations.find((q) => q.status === "APPROVED") ??
      eligibleParentQuotations[0] ??
      null
    );
  }, [effectiveMode, eligibleParentQuotations, parentQuotationId]);
  const effectiveParentQuotationId = effectiveParentQuotation
    ? String(effectiveParentQuotation.id)
    : "";
  const effectiveCommitTarget: QuotationAiCommitTarget =
    !canUpdateCurrentDraft || effectiveMode === "ADDENDUM"
      ? "NEW_DRAFT"
      : commitTarget;

  // Load project files & AI providers when modal opens
  const loadInitialResources = useCallback(async () => {
    try {
      const [filesRes, providersRes] = await Promise.all([
        getFiles({ projectId, pageSize: 100 }),
        fetchProviders().catch(() => null),
      ]);

      const normalizedFiles = extractFileList(filesRes.data).filter(
        (f) => f.kind !== "folder" && f.id > 0,
      );
      setProjectFiles(normalizedFiles);
      setFilesError("");

      if (providersRes && Array.isArray(providersRes.providers) && providersRes.providers.length > 0) {
        setProviders(providersRes.providers);
        const picked = normalizeProviderSelection(providersRes.providers);
        setSelectedProvider(picked.provider);
        setSelectedModel(picked.model);
        const pickedObj = providersRes.providers.find(
          (p) => p.id === picked.provider,
        );
        if (pickedObj?.hasKey) {
          void fetchProviderModels(picked.provider)
            .then((modelsRes) => {
              if (modelsRes.models.length > 0) {
                setProviders((prev) =>
                  prev.map((item) =>
                    item.id === picked.provider
                      ? { ...item, models: modelsRes.models }
                      : item,
                  ),
                );
                if (!modelsRes.models.some((m) => m.id === picked.model)) {
                  setSelectedModel(modelsRes.models[0].id);
                }
              }
            })
            .catch(() => {
              // Keep catalog fallback silently
            });
        }
      }
    } catch (err) {
      setFilesError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Could not load project files."
            : "Không thể tải danh sách tệp dự án.",
      );
    } finally {
      setFilesLoading(false);
    }
  }, [projectId, isEn]);

  const handleRetryLoadFiles = () => {
    setFilesLoading(true);
    setFilesError("");
    void loadInitialResources();
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void loadInitialResources();
      }
    });
    return () => {
      active = false;
    };
  }, [open, loadInitialResources]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const activeProviderObj = useMemo(
    () =>
      providers.find((p) => p.id === selectedProvider) ??
      DEFAULT_PROVIDER_CATALOG[0],
    [providers, selectedProvider],
  );

  const handleProviderChange = (nextProvider: ProviderId) => {
    setSelectedProvider(nextProvider);
    setEphemeralApiKey("");
    const target = providers.find((p) => p.id === nextProvider);
    setSelectedModel(target?.models[0]?.id ?? "");
    if (target?.hasKey) {
      setRefreshingModels(true);
      void fetchProviderModels(nextProvider)
        .then((res) => {
          if (res.models.length > 0) {
            setProviders((prev) =>
              prev.map((item) =>
                item.id === nextProvider ? { ...item, models: res.models } : item,
              ),
            );
            setSelectedModel(res.models[0].id);
          }
        })
        .catch(() => {
          // Keep existing models
        })
        .finally(() => setRefreshingModels(false));
    }
  };

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      const res = await fetchProviderModels(
        selectedProvider,
        activeProviderObj.hasKey ? undefined : ephemeralApiKey.trim() || undefined,
      );
      if (res.models.length > 0) {
        setProviders((prev) =>
          prev.map((item) =>
            item.id === selectedProvider ? { ...item, models: res.models } : item,
          ),
        );
        if (!res.models.some((m) => m.id === selectedModel)) {
          setSelectedModel(res.models[0].id);
        }
        toast.success(
          isEn
            ? `Loaded ${res.models.length} models.`
            : `Đã tải ${res.models.length} model.`,
        );
      }
    } catch {
      toast.error(
        isEn ? "Could not refresh models." : "Không thể làm mới danh sách model.",
      );
    } finally {
      setRefreshingModels(false);
    }
  };

  const filteredProjectFiles = useMemo(() => {
    const query = fileSearch.trim().toLowerCase();
    return projectFiles.filter((file) => {
      if (!isSupportedAiQuotationFile(file.originalName || file.name, file.mimeType)) {
        return false;
      }
      if (!query) return true;
      return (
        file.name.toLowerCase().includes(query) ||
        (file.originalName ?? "").toLowerCase().includes(query)
      );
    });
  }, [projectFiles, fileSearch]);

  const toggleFileSelection = (fileId: number) => {
    if (
      !selectedFileIds.includes(fileId) &&
      selectedFileIds.length >= MAX_AI_QUOTATION_FILES
    ) {
      toast.error(
        isEn
          ? `You can select up to ${MAX_AI_QUOTATION_FILES} source files per AI generation.`
          : `Chỉ được chọn tối đa ${MAX_AI_QUOTATION_FILES} tệp đầu vào cho mỗi lần phân tích AI.`,
      );
      return;
    }
    setSelectedFileIds((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : prev.length >= MAX_AI_QUOTATION_FILES
          ? prev
          : [...prev, fileId],
    );
  };

  const handleLocalFilesUpload = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    const accepted: File[] = [];
    const rejectedNames: string[] = [];
    for (const file of rawFiles) {
      if (isSupportedAiQuotationFile(file.name, file.type)) {
        accepted.push(file);
      } else {
        rejectedNames.push(file.name);
      }
    }

    if (rejectedNames.length > 0) {
      toast.error(
        isEn
          ? `Unsupported file(s): ${rejectedNames.join(", ")}. Allowed: DWG, DXF, PDF, XLSX, CSV, PNG/JPG/WEBP.`
          : `Định dạng chưa hỗ trợ: ${rejectedNames.join(", ")}. Hỗ trợ: DWG, DXF, PDF, XLSX, CSV, ảnh.`,
      );
    }
    if (accepted.length === 0) return;

    setUploadingFiles(true);
    try {
      const responses = await uploadFiles(accepted, { projectId });
      const uploadedItems = responses
        .map((res) => {
          const payload =
            res.data &&
            typeof res.data === "object" &&
            "data" in res.data &&
            (res.data as { data?: unknown }).data
              ? (res.data as { data: Record<string, unknown> }).data
              : (res.data as unknown as Record<string, unknown>);
          return normalizeFileItem(payload);
        })
        .filter((item) => item.id > 0);

      if (uploadedItems.length > 0) {
        setProjectFiles((prev) => {
          const existingIds = new Set(prev.map((f) => f.id));
          const merged = [
            ...uploadedItems.filter((item) => !existingIds.has(item.id)),
            ...prev,
          ];
          return merged;
        });

        const remainingSlots = Math.max(
          0,
          MAX_AI_QUOTATION_FILES - selectedFileIds.length,
        );
        const idsToAttach = uploadedItems
          .map((item) => item.id)
          .filter((id) => !selectedFileIds.includes(id))
          .slice(0, remainingSlots);

        if (idsToAttach.length > 0) {
          setSelectedFileIds((prev) =>
            Array.from(new Set([...prev, ...idsToAttach])).slice(
              0,
              MAX_AI_QUOTATION_FILES,
            ),
          );
        }

        if (idsToAttach.length < uploadedItems.length) {
          toast.warning(
            isEn
              ? `Uploaded ${uploadedItems.length} file(s), but only up to ${MAX_AI_QUOTATION_FILES} files can be selected for one AI run.`
              : `Đã tải lên ${uploadedItems.length} tệp, nhưng mỗi lần chạy AI chỉ chọn tối đa ${MAX_AI_QUOTATION_FILES} tệp.`,
          );
        } else {
          toast.success(
            isEn
              ? `Uploaded ${uploadedItems.length} file(s) to project.`
              : `Đã tải lên ${uploadedItems.length} tệp vào dự án và tự động chọn.`,
          );
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to upload files."
            : "Tải tệp lên dự án thất bại.",
      );
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      void handleLocalFilesUpload(event.dataTransfer.files);
    }
  };

  const step1Validation = useMemo(
    () =>
      validateQuotationAiStep1({
        fileIds: selectedFileIds,
        mode: effectiveMode,
        parentQuotationId: effectiveParentQuotation?.id ?? null,
        provider: selectedProvider,
        model: selectedModel,
        hasSavedKey: activeProviderObj.hasKey,
        ephemeralApiKey,
        commitTarget: effectiveCommitTarget,
        targetQuotationId: activeDraft?.id ?? null,
      }),
    [
      selectedFileIds,
      effectiveMode,
      effectiveParentQuotation?.id,
      selectedProvider,
      selectedModel,
      activeProviderObj.hasKey,
      ephemeralApiKey,
      effectiveCommitTarget,
      activeDraft?.id,
    ],
  );

  const handleStartGeneration = async () => {
    if (!step1Validation.valid) {
      const firstErr = step1Validation.errors[0];
      toast.error(isEn ? firstErr.messageEn : firstErr.messageVi);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStep(2);
    setIsRunningJob(true);
    setJobError(null);
    setJobId(null);
    setJobStage("EXTRACTING_CAD");
    setJobProgressPct(8);
    setJobMessage(
      isEn
        ? "Starting AI estimation job..."
        : "Đang khởi tạo tác vụ phân tích bản vẽ & bóc tách BOQ...",
    );
    setExtractionSummary(null);

    const parsedParentId =
      effectiveMode === "ADDENDUM" ? (effectiveParentQuotation?.id ?? null) : null;

    const draftDefaults: QuotationAiDraftDefaults = {
      title:
        effectiveMode === "ADDENDUM"
          ? isEn
            ? `AI Variation Order - ${projectName}`
            : `Phụ lục phát sinh AI - ${projectName}`
          : isEn
            ? `AI Quotation - ${projectName}`
            : `Báo giá AI - ${projectName}`,
      pricingMode,
      isVariationOrder: effectiveMode === "ADDENDUM",
      parentQuotationId: parsedParentId,
      overheadPct: costConfig?.defaultOverheadPct ?? 5,
      contingencyPct: costConfig?.defaultContingencyPct ?? 3,
      profitPct: costConfig?.defaultProfitPct ?? 10,
      vatPct: costConfig?.defaultVatPct ?? 8,
    };

    try {
      const started = await startQuotationAiGeneration(projectId, {
        fileIds: selectedFileIds,
        mode: effectiveMode,
        parentQuotationId: parsedParentId,
        targetQuotationId:
          effectiveCommitTarget === "EXISTING_DRAFT" && activeDraft
            ? activeDraft.id
            : null,
        pricingMode,
        drawingUnit,
        instructions: instructions.trim() || undefined,
        provider: selectedProvider,
        model: selectedModel,
        ephemeralApiKey:
          !activeProviderObj.hasKey && ephemeralApiKey.trim()
            ? ephemeralApiKey.trim()
            : undefined,
        language: isEn ? "en" : "vi",
      });

      if (controller.signal.aborted) return;
      setJobId(started.jobId);
      setJobStage(started.status || "EXTRACTING_CAD");

      await streamQuotationAiJob(
        projectId,
        started.jobId,
        {
          onProgress: (progress) => {
            if (progress.stage || progress.status) {
              setJobStage(progress.stage || progress.status || "EXTRACTING_CAD");
            }
            if (typeof progress.progressPct === "number") {
              setJobProgressPct(progress.progressPct);
            }
            if (progress.message) {
              setJobMessage(progress.message);
            }
            if (progress.extractionSummary) {
              setExtractionSummary(progress.extractionSummary);
            }
          },
          onResult: (draftResult) => {
            const hydrated: QuotationAiDraftResult = {
              ...draftResult,
              title: draftResult.title || draftDefaults.title || projectName,
              pricingMode: draftResult.pricingMode || pricingMode,
              isVariationOrder:
                effectiveMode === "ADDENDUM" || draftResult.isVariationOrder,
              parentQuotationId: parsedParentId ?? draftResult.parentQuotationId,
              overheadPct: draftResult.overheadPct,
              contingencyPct: draftResult.contingencyPct,
              profitPct: draftResult.profitPct,
              vatPct: draftResult.vatPct,
            };
            if (hydrated.extractionSummary) {
              setExtractionSummary(hydrated.extractionSummary);
            }
            setAiDraft(hydrated);
            setJobProgressPct(100);
            setIsRunningJob(false);
            setStep(3);
          },
          onError: (err) => {
            setJobError(err.message);
            setIsRunningJob(false);
          },
        },
        { signal: controller.signal, defaults: draftDefaults },
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setIsRunningJob(false);
        return;
      }
      setJobError(getQuotationError(err, isEn));
      setIsRunningJob(false);
    }
  };

  const handleCancelJob = () => {
    abortControllerRef.current?.abort();
    setIsRunningJob(false);
    setStep(1);
  };

  // Step 3: Live totals computation
  const computedPreview = useMemo(() => {
    if (!aiDraft) return null;
    return computeQuotationTotals({
      pricingMode: aiDraft.pricingMode,
      overheadPct: aiDraft.overheadPct,
      contingencyPct: aiDraft.contingencyPct,
      profitPct: aiDraft.profitPct,
      vatPct: aiDraft.vatPct,
      sections: aiDraft.sections,
    });
  }, [aiDraft]);

  const totalDraftItems = useMemo(
    () => (aiDraft ? countTotalDraftItems(aiDraft.sections) : 0),
    [aiDraft],
  );
  const lowConfidenceCount = useMemo(
    () => (aiDraft ? countLowConfidenceItems(aiDraft.sections) : 0),
    [aiDraft],
  );

  const updateDraftItem = (
    sectionIdx: number,
    itemIdx: number,
    patch: Partial<QuotationAiDraftItem>,
  ) => {
    setAiDraft((prev) => {
      if (!prev) return prev;
      const nextSections = prev.sections.map((sec, sIdx) => {
        if (sIdx !== sectionIdx) return sec;
        return {
          ...sec,
          items: sec.items.map((item, iIdx) =>
            iIdx === itemIdx ? { ...item, ...patch } : item,
          ),
        };
      });
      return { ...prev, sections: nextSections };
    });
  };

  const updateDraftSectionName = (sectionIdx: number, name: string) => {
    setAiDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((sec, sIdx) =>
          sIdx === sectionIdx ? { ...sec, name } : sec,
        ),
      };
    });
  };

  const removeDraftItem = (sectionIdx: number, itemIdx: number) => {
    setAiDraft((prev) => {
      if (!prev) return prev;
      const nextSections = prev.sections
        .map((sec, sIdx) =>
          sIdx === sectionIdx
            ? { ...sec, items: sec.items.filter((_, iIdx) => iIdx !== itemIdx) }
            : sec,
        )
        .filter((sec) => sec.items.length > 0);
      return { ...prev, sections: nextSections };
    });
  };

  const handleCommitDraft = async () => {
    if (!aiDraft || committing) return;
    if (aiDraft.sections.length === 0 || totalDraftItems === 0) {
      toast.error(
        isEn
          ? "No BOQ items left to save."
          : "Không còn công tác BOQ nào để lưu.",
      );
      return;
    }

    setCommitting(true);
    try {
      const cleanSections = stripAiDraftMetadataToSections(
        aiDraft.sections,
        aiDraft.pricingMode,
      );

      if (effectiveCommitTarget === "EXISTING_DRAFT" && activeDraft) {
        const updated = await importProjectQuotationItems(
          projectId,
          activeDraft.id,
          {
            mode: importMode,
            sections: cleanSections,
          },
        );
        toast.success(
          isEn
            ? `Updated draft ${updated.code} with ${totalDraftItems} AI-generated items (${importMode}).`
            : `Đã cập nhật bản nháp ${updated.code} với ${totalDraftItems} công tác từ AI (${importMode === "REPLACE" ? "Thay thế" : "Thêm nối tiếp"}).`,
        );
        onCreatedOrImported(updated);
        onOpenChange(false);
      } else {
        const created = await createProjectQuotation(projectId, {
          title:
            aiDraft.title.trim() ||
            (aiDraft.isVariationOrder
              ? `Phụ lục phát sinh AI - ${projectName}`
              : `Báo giá dự toán AI - ${projectName}`),
          pricingMode: aiDraft.pricingMode,
          isVariationOrder: aiDraft.isVariationOrder,
          parentQuotationId: aiDraft.isVariationOrder
            ? aiDraft.parentQuotationId
            : null,
          overheadPct: aiDraft.overheadPct,
          contingencyPct: aiDraft.contingencyPct,
          profitPct: aiDraft.profitPct,
          vatPct: aiDraft.vatPct,
          note: aiDraft.note,
          sections: cleanSections,
        });
        toast.success(
          isEn
            ? `Created AI draft ${created.code} (${totalDraftItems} items). Ready for QS review.`
            : `Đã tạo bản nháp ${created.code} (${totalDraftItems} công tác). Mở ngay trong trình chỉnh sửa BOQ để rà soát.`,
        );
        onCreatedOrImported(created);
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(getQuotationError(err, isEn));
    } finally {
      setCommitting(false);
    }
  };

  const activeStageIndex = resolveQuotationAiStageIndex(jobStage);

  const selectedFileChips = useMemo(
    () =>
      selectedFileIds
        .map((id) => projectFiles.find((f) => f.id === id))
        .filter((f): f is FileItem => Boolean(f)),
    [selectedFileIds, projectFiles],
  );

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && committing) return;
    if (!nextOpen && isRunningJob) {
      abortControllerRef.current?.abort();
      setIsRunningJob(false);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-[980px] sm:max-w-[980px] gap-0 overflow-hidden p-0">
        {/* Header + Step Indicator */}
        <DialogHeader className="border-b border-[#ece7dc] bg-[#fcfbf8] px-5 py-4 pr-12 dark:border-border dark:bg-card">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#e6ce9e] bg-[#fdf8ec] text-[#855f1b] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]">
              <Sparkles size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-[15.5px] font-semibold text-[#1a1409] dark:text-foreground">
                {isEn
                  ? "AI Quotation & Variation Order Wizard (DWG / Documents)"
                  : "Trợ lý AI lập Báo giá & Phụ lục phát sinh (DWG / Tài liệu)"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] text-[#5d5f60] dark:text-muted-foreground">
                {projectName} ·{" "}
                {isEn
                  ? "Extract quantities from CAD drawings, PDFs, or spreadsheets into a reviewable DRAFT BOQ."
                  : "Bóc tách khối lượng từ bản vẽ CAD, PDF, Excel hoặc hình ảnh thành bảng dự toán NHÁP để QS rà soát."}
              </DialogDescription>
            </div>
          </div>

          {/* 3-Step Rail */}
          <ol className="mt-3.5 grid grid-cols-3 gap-2 text-[11.5px]">
            {[
              {
                num: 1 as WizardStep,
                labelVi: "Chọn nguồn & ngữ cảnh",
                labelEn: "Source & Context",
              },
              {
                num: 2 as WizardStep,
                labelVi: "Tiến trình xử lý AI",
                labelEn: "AI Processing",
              },
              {
                num: 3 as WizardStep,
                labelVi: "Rà soát & Tạo nháp",
                labelEn: "Review & Commit",
              },
            ].map((item) => {
              const isDone = step > item.num;
              const isCurrent = step === item.num;
              return (
                <li
                  key={item.num}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                    isCurrent
                      ? "border-[#b88d3e] bg-[#fdf8ec] font-semibold text-[#6d4d13] dark:border-[#b88d3e]/70 dark:bg-[#2b200c] dark:text-[#deb975]"
                      : isDone
                        ? "border-emerald-200 bg-emerald-50/70 font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-[#e6e4de] bg-white text-[#64748b] dark:border-border dark:bg-background dark:text-muted-foreground"
                  }`}
                >
                  <span
                    className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? "bg-[#855f1b] text-white dark:bg-[#deb975] dark:text-[#1a1409]"
                        : isDone
                          ? "bg-emerald-600 text-white"
                          : "bg-[#eceae4] text-[#5d5f60] dark:bg-muted dark:text-muted-foreground"
                    }`}
                  >
                    {isDone ? <Check size={12} aria-hidden="true" /> : item.num}
                  </span>
                  <span className="truncate">
                    {isEn ? item.labelEn : item.labelVi}
                  </span>
                </li>
              );
            })}
          </ol>
        </DialogHeader>

        {/* Body */}
        <DialogBody className="max-h-[70vh] overflow-y-auto px-5 py-4">
          {/* ==================== STEP 1 ==================== */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Source files selection & drag-drop upload */}
              <div className="rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-4 space-y-3 dark:border-border dark:bg-muted/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#1a1409] dark:text-foreground">
                      {isEn
                        ? "1. Source Drawings & Documents"
                        : "1. Chọn bản vẽ & tài liệu đầu vào"}
                    </h3>
                    <p className="text-[11.5px] text-[#64748b] dark:text-muted-foreground">
                      {isEn
                        ? "Select existing project files or drop local .dwg, .dxf, .pdf, .xlsx, .csv, or images to upload directly."
                        : "Chọn từ thư viện dự án hoặc kéo thả tệp .dwg, .dxf, .pdf, .xlsx, .csv, ảnh để tải thẳng lên dự án."}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#e6ce9e] bg-[#fdf8ec] px-2.5 py-0.5 text-[11px] font-semibold text-[#855f1b] tabular-nums dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]">
                    {selectedFileIds.length}/{MAX_AI_QUOTATION_FILES}{" "}
                    {isEn ? "selected" : "tệp đã chọn"}
                  </span>
                </div>

                {/* Drag & Drop Upload Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDropFiles}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-3 transition-colors ${
                    isDragging
                      ? "border-[#b88d3e] bg-[#fdf8ec] dark:bg-[#2b200c]/50"
                      : "border-[#d4d1c9] bg-white dark:border-border dark:bg-background"
                  }`}
                >
                  <div className="flex items-center gap-2.5 text-[12px] text-[#5d5f60] dark:text-muted-foreground">
                    <Upload size={16} className="shrink-0 text-[#855f1b] dark:text-[#deb975]" aria-hidden="true" />
                    <span>
                      {uploadingFiles
                        ? isEn
                          ? "Uploading files to project..."
                          : "Đang tải tệp lên dự án..."
                        : isEn
                          ? "Drag & drop .dwg, .dxf, .pdf, .xlsx, .csv, .png, .jpg, .webp here"
                          : "Kéo thả .dwg, .dxf, .pdf, .xlsx, .csv, ảnh vào đây để tải lên dự án"}
                    </span>
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={AI_QUOTATION_FILE_ACCEPT}
                      onChange={(e) => {
                        if (e.target.files) {
                          void handleLocalFilesUpload(e.target.files);
                        }
                      }}
                      className="sr-only"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingFiles}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 gap-1.5 border-[#b88d3e] bg-white text-xs font-semibold text-[#855f1b] hover:bg-[#fdf8ec] dark:border-[#855f1b] dark:bg-background dark:text-[#deb975]"
                    >
                      {uploadingFiles ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload size={13} aria-hidden="true" />
                      )}
                      <span>{isEn ? "Upload Local Files" : "Tải tệp từ máy"}</span>
                    </Button>
                  </div>
                </div>

                {/* Selected chips */}
                {selectedFileChips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedFileChips.map((file) => (
                      <span
                        key={file.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#e6ce9e] bg-[#fdf8ec] px-2 py-1 text-[11.5px] font-medium text-[#6d4d13] dark:border-[#855f1b]/60 dark:bg-[#2b200c] dark:text-[#deb975]"
                      >
                        <span className="rounded bg-white/80 px-1 py-0.2 text-[10px] font-bold dark:bg-black/30">
                          {getFileTypeBadge(file.originalName || file.name)}
                        </span>
                        <span className="max-w-[200px] truncate">
                          {file.originalName || file.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleFileSelection(file.id)}
                          aria-label={isEn ? `Remove ${file.name}` : `Bỏ chọn ${file.name}`}
                          className="rounded p-0.5 hover:bg-black/10"
                        >
                          <X size={11} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Search + Project Files List */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search
                      size={13.5}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[#7a6b52] dark:text-muted-foreground"
                    />
                    <Input
                      type="search"
                      value={fileSearch}
                      onChange={(e) => setFileSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? "Filter project files (DWG, DXF, PDF, Excel, Images)..."
                          : "Tìm nhanh tệp dự án (DWG, DXF, PDF, Excel, Ảnh)..."
                      }
                      className="h-8.5 bg-white pl-8 text-xs dark:bg-background"
                    />
                  </div>

                  {filesLoading ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#e6e4de] bg-white px-3 py-4 text-xs text-[#64748b] dark:border-border dark:bg-background dark:text-muted-foreground">
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      <span>
                        {isEn ? "Loading project files..." : "Đang tải danh sách tệp dự án..."}
                      </span>
                    </div>
                  ) : filesError ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                      <span>{filesError}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRetryLoadFiles}
                        className="h-7 text-[11.5px]"
                      >
                        {isEn ? "Retry" : "Thử lại"}
                      </Button>
                    </div>
                  ) : filteredProjectFiles.length === 0 ? (
                    <div className="rounded-lg border border-[#e6e4de] bg-white px-3 py-4 text-center text-xs text-[#64748b] dark:border-border dark:bg-background dark:text-muted-foreground">
                      {isEn
                        ? "No matching DWG/DXF/PDF/Excel/Image files in this project yet. Upload one above."
                        : "Chưa có tệp DWG/DXF/PDF/Excel/Ảnh phù hợp trong dự án. Hãy tải lên từ máy ở khung trên."}
                    </div>
                  ) : (
                    <div className="max-h-[168px] divide-y divide-[#f1f0ec] overflow-y-auto rounded-lg border border-[#e6e4de] bg-white dark:divide-border dark:border-border dark:bg-background">
                      {filteredProjectFiles.map((file) => {
                        const checked = selectedFileIds.includes(file.id);
                        const displayName = file.originalName || file.name;
                        const badge = getFileTypeBadge(displayName);
                        return (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => toggleFileSelection(file.id)}
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                              checked
                                ? "bg-[#fdf8ec] dark:bg-[#2b200c]/55"
                                : "hover:bg-[#faf8f4] dark:hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`grid size-4 shrink-0 place-items-center rounded border ${
                                  checked
                                    ? "border-[#855f1b] bg-[#855f1b] text-white dark:border-[#deb975] dark:bg-[#deb975] dark:text-[#1a1409]"
                                    : "border-[#cbd5e1] bg-white dark:border-zinc-600 dark:bg-zinc-900"
                                }`}
                              >
                                {checked && <Check size={11} aria-hidden="true" />}
                              </span>
                              {badge === "IMG" ? (
                                <ImageIcon size={14} className="shrink-0 text-[#64748b]" aria-hidden="true" />
                              ) : badge === "XLSX" || badge === "CSV" ? (
                                <FileSpreadsheet size={14} className="shrink-0 text-emerald-600" aria-hidden="true" />
                              ) : badge === "DWG" || badge === "DXF" ? (
                                <Layers size={14} className="shrink-0 text-[#855f1b] dark:text-[#deb975]" aria-hidden="true" />
                              ) : (
                                <FileText size={14} className="shrink-0 text-[#2563eb]" aria-hidden="true" />
                              )}
                              <span className="truncate font-medium text-[#1a1409] dark:text-foreground">
                                {displayName}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-[11px] text-[#64748b] tabular-nums dark:text-muted-foreground">
                              <span className="rounded border border-[#e6e4de] bg-[#faf9f5] px-1.5 py-0.2 font-semibold dark:border-border dark:bg-muted">
                                {badge}
                              </span>
                              <span>{file.size}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Document Type & Commit Target */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-[#e6e4de] bg-white p-3.5 dark:border-border dark:bg-background">
                  <Label className="text-[12.5px] font-semibold text-[#1a1409] dark:text-foreground">
                    {isEn ? "2. Document Type" : "2. Loại tài liệu cần tạo"}
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMode("NEW_QUOTATION")}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        effectiveMode === "NEW_QUOTATION"
                          ? "border-[#b88d3e] bg-[#fdf8ec] font-semibold text-[#6d4d13] dark:border-[#b88d3e] dark:bg-[#2b200c] dark:text-[#deb975]"
                          : "border-[#e6e4de] bg-[#fcfbf8] text-[#5d5f60] hover:bg-white dark:border-border dark:bg-muted/20 dark:text-muted-foreground"
                      }`}
                    >
                      <span className="block">
                        {isEn ? "New Quotation" : "Báo giá mới"}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] font-normal opacity-80">
                        {isEn ? "Full BOQ estimate" : "Lập dự toán tổng thể"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={eligibleParentQuotations.length === 0}
                      onClick={() => {
                        setMode("ADDENDUM");
                        setCommitTarget("NEW_DRAFT");
                        if (
                          !eligibleParentQuotations.some(
                            (q) => String(q.id) === parentQuotationId,
                          )
                        ) {
                          const fallbackParent =
                            eligibleParentQuotations.find(
                              (q) => q.status === "APPROVED",
                            ) ?? eligibleParentQuotations[0];
                          setParentQuotationId(
                            fallbackParent ? String(fallbackParent.id) : "",
                          );
                        }
                      }}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:opacity-45 ${
                        effectiveMode === "ADDENDUM"
                          ? "border-[#b88d3e] bg-[#fdf8ec] font-semibold text-[#6d4d13] dark:border-[#b88d3e] dark:bg-[#2b200c] dark:text-[#deb975]"
                          : "border-[#e6e4de] bg-[#fcfbf8] text-[#5d5f60] hover:bg-white dark:border-border dark:bg-muted/20 dark:text-muted-foreground"
                      }`}
                    >
                      <span className="block">
                        {isEn ? "Addendum / VO" : "Phụ lục phát sinh"}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] font-normal opacity-80">
                        {isEn ? "Linked to parent BOQ" : "Gắn với báo giá gốc"}
                      </span>
                    </button>
                  </div>

                  {eligibleParentQuotations.length === 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      {isEn
                        ? "No eligible parent quotation (active non-addendum BOQ) available for Variation Orders yet."
                        : "Chưa có báo giá gốc hợp lệ (không phải phụ lục và chưa bị từ chối/thay thế) để lập Phụ lục phát sinh."}
                    </p>
                  )}

                  {effectiveMode === "ADDENDUM" &&
                    eligibleParentQuotations.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <Label className="text-[11.5px] text-[#5d5f60] dark:text-muted-foreground">
                          {isEn ? "Parent Quotation" : "Báo giá gốc"}
                        </Label>
                        <Select
                          value={effectiveParentQuotationId}
                          onValueChange={(val) =>
                            val !== null && setParentQuotationId(val)
                          }
                        >
                          <SelectTrigger className="h-8.5 text-xs">
                            <SelectValue
                              placeholder={
                                isEn
                                  ? "Select parent quotation"
                                  : "Chọn báo giá gốc"
                              }
                            >
                              {effectiveParentQuotation
                                ? `${effectiveParentQuotation.code} (v${effectiveParentQuotation.version}) — ${effectiveParentQuotation.title}`
                                : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {eligibleParentQuotations.map((q) => (
                              <SelectItem key={q.id} value={String(q.id)}>
                                {q.code} (v{q.version}) — {q.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                </div>

                {/* Commit Target (only when editable draft exists) */}
                <div className="space-y-2 rounded-xl border border-[#e6e4de] bg-white p-3.5 dark:border-border dark:bg-background">
                  <Label className="text-[12.5px] font-semibold text-[#1a1409] dark:text-foreground">
                    {isEn ? "3. Save Target" : "3. Đích lưu kết quả"}
                  </Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCommitTarget("NEW_DRAFT")}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        effectiveCommitTarget === "NEW_DRAFT"
                          ? "border-[#b88d3e] bg-[#fdf8ec] font-semibold text-[#6d4d13] dark:border-[#b88d3e] dark:bg-[#2b200c] dark:text-[#deb975]"
                          : "border-[#e6e4de] bg-[#fcfbf8] text-[#5d5f60] hover:bg-white dark:border-border dark:bg-muted/20 dark:text-muted-foreground"
                      }`}
                    >
                      <span className="block">
                        {isEn ? "Create New Draft" : "Tạo bản nháp mới"}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] font-normal opacity-80">
                        {isEn ? "Safe new DRAFT version" : "Tạo báo giá NHÁP riêng"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!canUpdateCurrentDraft || effectiveMode === "ADDENDUM"}
                      onClick={() => setCommitTarget("EXISTING_DRAFT")}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:opacity-45 ${
                        effectiveCommitTarget === "EXISTING_DRAFT"
                          ? "border-[#2563eb] bg-[#eff6ff] font-semibold text-[#1d4ed8] dark:border-blue-500/60 dark:bg-blue-950/40 dark:text-blue-300"
                          : "border-[#e6e4de] bg-[#fcfbf8] text-[#5d5f60] hover:bg-white dark:border-border dark:bg-muted/20 dark:text-muted-foreground"
                      }`}
                    >
                      <span className="block">
                        {isEn ? "Update Current Draft" : "Cập nhật bản nháp hiện tại"}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] font-normal opacity-80">
                        {canUpdateCurrentDraft && activeDraft
                          ? `${activeDraft.code} (v${activeDraft.version})`
                          : isEn
                            ? "No editable draft selected"
                            : "Chưa chọn bản nháp mở"}
                      </span>
                    </button>
                  </div>

                  {effectiveCommitTarget === "EXISTING_DRAFT" &&
                    canUpdateCurrentDraft && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setImportMode("REPLACE")}
                        className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium ${
                          importMode === "REPLACE"
                            ? "border-[#b88d3e] bg-[#fdf8ec] text-[#6d4d13] dark:bg-[#2b200c] dark:text-[#deb975]"
                            : "border-[#e6e4de] text-[#64748b] dark:border-border dark:text-muted-foreground"
                        }`}
                      >
                        {isEn ? "Replace BOQ (REPLACE)" : "Thay thế BOQ (REPLACE)"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode("APPEND")}
                        className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium ${
                          importMode === "APPEND"
                            ? "border-[#2563eb] bg-[#eff6ff] text-[#1d4ed8] dark:bg-blue-950/40 dark:text-blue-300"
                            : "border-[#e6e4de] text-[#64748b] dark:border-border dark:text-muted-foreground"
                        }`}
                      >
                        {isEn ? "Append Sections (APPEND)" : "Thêm nối tiếp (APPEND)"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Pricing Mode, Drawing Unit, AI Provider & Model */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#e6e4de] bg-white p-3.5 dark:border-border dark:bg-background">
                  <div className="space-y-1.5">
                    <Label className="text-[12px] font-semibold text-[#1a1409] dark:text-foreground">
                      {isEn ? "Pricing Mode" : "Chế độ tính giá"}
                    </Label>
                    <Select
                      value={pricingMode}
                      onValueChange={(val) =>
                        val && setPricingMode(val as QuotationPricingMode)
                      }
                    >
                      <SelectTrigger className="h-8.5 text-xs">
                        <SelectValue>
                          {getPricingModeLabel(pricingMode, isEn)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {QUOTATION_PRICING_MODES.map((pm) => (
                          <SelectItem key={pm} value={pm}>
                            {getPricingModeLabel(pm, isEn)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[12px] font-semibold text-[#1a1409] dark:text-foreground">
                      {isEn ? "CAD Drawing Unit" : "Đơn vị bản vẽ CAD"}
                    </Label>
                    <Select
                      value={drawingUnit}
                      onValueChange={(val) =>
                        val && setDrawingUnit(val as QuotationAiDrawingUnit)
                      }
                    >
                      <SelectTrigger className="h-8.5 text-xs">
                        <SelectValue>{drawingUnit}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {DRAWING_UNITS.map((u) => (
                          <SelectItem key={u.value} value={u.value}>
                            {u.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* AI Provider + Model + Optional Ephemeral Key */}
                <div className="space-y-2 rounded-xl border border-[#e6e4de] bg-white p-3.5 dark:border-border dark:bg-background">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-[12px] font-semibold text-[#1a1409] dark:text-foreground">
                      {isEn ? "AI Provider & Model" : "Nhà cung cấp & Model AI"}
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.2 text-[10.5px] font-medium ${
                          activeProviderObj.hasKey
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        <KeyRound size={10.5} aria-hidden="true" />
                        {activeProviderObj.hasKey
                          ? isEn
                            ? "Saved key"
                            : "Đã lưu key"
                          : isEn
                            ? "Key needed"
                            : "Cần API key"}
                      </span>
                      <button
                        type="button"
                        disabled={refreshingModels}
                        onClick={() => void handleRefreshModels()}
                        title={isEn ? "Refresh models" : "Làm mới danh sách model"}
                        className="rounded p-1 text-[#64748b] hover:bg-[#f6ebd5] hover:text-[#6d4d13] dark:hover:bg-muted"
                      >
                        <RefreshCw
                          size={12}
                          className={refreshingModels ? "animate-spin" : ""}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Select
                      value={selectedProvider}
                      onValueChange={(val) =>
                        val && handleProviderChange(val as ProviderId)
                      }
                    >
                      <SelectTrigger className="h-8.5 text-xs">
                        <SelectValue>{activeProviderObj.label}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {providers.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.label} {p.hasKey ? "●" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={selectedModel}
                      onValueChange={(val) => val && setSelectedModel(val)}
                    >
                      <SelectTrigger className="h-8.5 text-xs">
                        <SelectValue>
                          {activeProviderObj.models.find(
                            (m) => m.id === selectedModel,
                          )?.label ?? selectedModel}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {activeProviderObj.models.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {!activeProviderObj.hasKey && (
                    <div className="space-y-1 pt-0.5">
                      <Input
                        type="password"
                        value={ephemeralApiKey}
                        onChange={(e) => setEphemeralApiKey(e.target.value)}
                        placeholder={
                          isEn
                            ? `Temporary ${PROVIDER_META[selectedProvider]?.shortLabel ?? selectedProvider} API key (session only)...`
                            : `Nhập API key tạm của ${PROVIDER_META[selectedProvider]?.shortLabel ?? selectedProvider} (không lưu DB)...`
                        }
                        className="h-8 text-xs font-mono"
                      />
                      <p className="text-[10.5px] text-[#64748b] dark:text-muted-foreground">
                        {isEn ? "Or save your key permanently in " : "Hoặc lưu key mã hóa vĩnh viễn tại "}
                        <Link
                          to="/chat"
                          className="font-semibold text-[#855f1b] underline dark:text-[#deb975]"
                        >
                          AI Workspace (/chat)
                        </Link>
                        .
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Scope / Instructions */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="ai-boq-instructions"
                  className="text-[12.5px] font-semibold text-[#1a1409] dark:text-foreground"
                >
                  {isEn
                    ? "Scope & Estimation Notes (Optional)"
                    : "Phạm vi bóc tách & ghi chú cho AI (Tùy chọn)"}
                </Label>
                <Textarea
                  id="ai-boq-instructions"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={
                    isEn
                      ? "E.g., Focus on structural concrete + rebar for floor 1-3, exclude furniture, apply HCMC market unit prices..."
                      : "VD: Tập trung bóc tách phần thô tầng 1-3 và hệ thống điện chiếu sáng, bỏ qua nội thất rời, ưu tiên đơn giá danh mục vật tư..."
                  }
                  className="text-xs"
                />
              </div>
            </div>
          )}

          {/* ==================== STEP 2 ==================== */}
          {step === 2 && (
            <div className="space-y-4 py-2">
              <div className="rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-5 dark:border-border dark:bg-muted/20">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {jobError ? (
                      <AlertCircle
                        size={18}
                        className="shrink-0 text-red-600 dark:text-red-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Loader2
                        size={18}
                        className="shrink-0 animate-spin text-[#855f1b] dark:text-[#deb975]"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#1a1409] dark:text-foreground">
                        {jobError
                          ? isEn
                            ? "AI Generation Interrupted"
                            : "Quá trình tạo báo giá gặp lỗi"
                          : isEn
                            ? "AI is analyzing drawings and building your BOQ..."
                            : "AI đang phân tích bản vẽ và tổng hợp bảng BOQ..."}
                      </h3>
                      <p className="text-[12px] text-[#64748b] dark:text-muted-foreground">
                        {jobMessage ||
                          (isEn
                            ? "Streaming live progress..."
                            : "Đang nhận tiến trình trực tiếp từ máy chủ...")}
                        {jobId ? ` · Job ${jobId.slice(0, 8)}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#855f1b] tabular-nums dark:text-[#deb975]">
                    {Math.round(jobProgressPct)}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#e6e2d8] dark:bg-muted">
                  <div
                    className={`h-full transition-all duration-300 ${
                      jobError ? "bg-red-500" : "bg-[#855f1b] dark:bg-[#deb975]"
                    }`}
                    style={{ width: `${Math.min(100, Math.max(5, jobProgressPct))}%` }}
                  />
                </div>

                {/* 3 Pipeline Stages */}
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {AI_STAGES.map((stg, idx) => {
                    const isStageDone = !jobError && activeStageIndex > idx;
                    const isStageActive = !jobError && activeStageIndex === idx;
                    return (
                      <div
                        key={stg.key}
                        className={`rounded-lg border p-3 text-xs transition-colors ${
                          isStageActive
                            ? "border-[#b88d3e] bg-[#fdf8ec] dark:border-[#b88d3e]/70 dark:bg-[#2b200c]"
                            : isStageDone
                              ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/40"
                              : "border-[#e6e4de] bg-white opacity-70 dark:border-border dark:bg-background"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-[#1a1409] dark:text-foreground">
                          {isStageDone ? (
                            <CheckCircle2
                              size={14}
                              className="shrink-0 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : isStageActive ? (
                            <Loader2
                              size={14}
                              className="shrink-0 animate-spin text-[#855f1b] dark:text-[#deb975]"
                              aria-hidden="true"
                            />
                          ) : (
                            <span className="size-3.5 shrink-0 rounded-full border border-[#cbd5e1] dark:border-zinc-600" />
                          )}
                          <span>{isEn ? stg.labelEn : stg.labelVi}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748b] dark:text-muted-foreground">
                          {isEn ? stg.hintEn : stg.hintVi}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Extraction Summary */}
              {extractionSummary && (
                <div className="rounded-xl border border-[#e6e4de] bg-white p-4 space-y-3 dark:border-border dark:bg-background">
                  <h4 className="text-[12.5px] font-semibold text-[#1a1409] dark:text-foreground">
                    {isEn ? "Live Extraction Summary" : "Tóm tắt bóc tách bản vẽ"}
                  </h4>

                  {(extractionSummary.filesProcessed > 0 ||
                    extractionSummary.layersCount > 0 ||
                    extractionSummary.blocksCount > 0 ||
                    extractionSummary.textsCount > 0 ||
                    extractionSummary.files.length > 0) && (
                    <div className="grid grid-cols-2 divide-y divide-[#eceae4] rounded-lg border border-[#e6e4de] sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-border dark:border-border">
                      <div className="p-2.5">
                        <span className="block text-[11px] text-[#64748b] dark:text-muted-foreground">
                          {isEn ? "Files Processed" : "Tệp đã đọc"}
                        </span>
                        <span className="text-[18px] font-bold text-[#1a1409] tabular-nums dark:text-foreground">
                          {extractionSummary.filesProcessed}
                          {extractionSummary.totalFiles
                            ? `/${extractionSummary.totalFiles}`
                            : ""}
                        </span>
                      </div>
                      <div className="p-2.5">
                        <span className="block text-[11px] text-[#64748b] dark:text-muted-foreground">
                          CAD Layers
                        </span>
                        <span className="text-[18px] font-bold text-[#1a1409] tabular-nums dark:text-foreground">
                          {extractionSummary.layersCount}
                        </span>
                      </div>
                      <div className="p-2.5">
                        <span className="block text-[11px] text-[#64748b] dark:text-muted-foreground">
                          CAD Blocks
                        </span>
                        <span className="text-[18px] font-bold text-[#1a1409] tabular-nums dark:text-foreground">
                          {extractionSummary.blocksCount}
                        </span>
                      </div>
                      <div className="p-2.5">
                        <span className="block text-[11px] text-[#64748b] dark:text-muted-foreground">
                          {isEn ? "Text Entities" : "Ghi chú / Text"}
                        </span>
                        <span className="text-[18px] font-bold text-[#1a1409] tabular-nums dark:text-foreground">
                          {extractionSummary.textsCount}
                        </span>
                      </div>
                    </div>
                  )}

                  {extractionSummary.summaryText && (
                    <p className="rounded-lg border border-[#eceae4] bg-[#fcfbf8] px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-[#475569] dark:border-border dark:bg-muted/30 dark:text-muted-foreground">
                      {extractionSummary.summaryText}
                    </p>
                  )}

                  {extractionSummary.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle size={13.5} aria-hidden="true" />
                        <span>{isEn ? "Extraction Warnings" : "Cảnh báo bóc tách"}</span>
                      </div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11.5px]">
                        {extractionSummary.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Job Error Card */}
              {jobError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{jobError}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStep(1)}
                      className="h-8 text-xs"
                    >
                      <ArrowLeft size={13} aria-hidden="true" />
                      <span>{isEn ? "Back to Step 1" : "Quay lại bước 1"}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleStartGeneration()}
                      className="h-8 gap-1.5 bg-[var(--action)] text-xs text-white hover:bg-[var(--action-hover)]"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>{isEn ? "Retry" : "Thử lại"}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 3 ==================== */}
          {step === 3 && aiDraft && computedPreview && (
            <div className="space-y-4">
              {/* Top Review Metadata */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-3.5 md:grid-cols-[1fr_auto] dark:border-border dark:bg-muted/20">
                <div className="space-y-1.5">
                  <Label className="text-[11.5px] font-semibold text-[#5d5f60] dark:text-muted-foreground">
                    {effectiveCommitTarget === "EXISTING_DRAFT" && activeDraft
                      ? isEn
                        ? `Updating Existing Draft: ${activeDraft.code} (${importMode})`
                        : `Đang cập nhật bản nháp: ${activeDraft.code} (${importMode === "REPLACE" ? "Thay thế" : "Thêm nối tiếp"})`
                      : isEn
                        ? "Draft Quotation Title"
                        : "Tiêu đề Báo giá / Phụ lục dự thảo"}
                  </Label>
                  {effectiveCommitTarget === "NEW_DRAFT" ? (
                    <Input
                      value={aiDraft.title}
                      onChange={(e) =>
                        setAiDraft((prev) =>
                          prev ? { ...prev, title: e.target.value } : prev,
                        )
                      }
                      className="h-8.5 bg-white text-xs font-semibold dark:bg-background"
                    />
                  ) : (
                    <p className="text-xs font-semibold text-[#1a1409] dark:text-foreground">
                      {activeDraft?.title}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 self-end">
                  <span className="rounded-md border border-[#e6e4de] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#1a1409] tabular-nums dark:border-border dark:bg-background dark:text-foreground">
                    {aiDraft.sections.length} {isEn ? "sections" : "chương"} ·{" "}
                    {totalDraftItems} {isEn ? "items" : "công tác"}
                  </span>
                  {lowConfidenceCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2.5 py-1 text-[11.5px] font-semibold text-amber-900 tabular-nums dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300">
                      <AlertTriangle size={12.5} aria-hidden="true" />
                      {lowConfidenceCount}{" "}
                      {isEn ? "low-confidence" : "mục độ tin cậy thấp"}
                    </span>
                  )}
                </div>
              </div>

              {/* Extraction summary note in Step 3 when available */}
              {(aiDraft.extractionSummary?.summaryText ||
                extractionSummary?.summaryText) && (
                <div className="rounded-lg border border-[#e6e4de] bg-white px-3.5 py-2.5 text-xs text-[#475569] dark:border-border dark:bg-background dark:text-muted-foreground">
                  <span className="font-semibold text-[#1a1409] dark:text-foreground">
                    {isEn ? "Extraction Summary: " : "Tóm tắt bóc tách: "}
                  </span>
                  <span className="whitespace-pre-wrap">
                    {aiDraft.extractionSummary?.summaryText ||
                      extractionSummary?.summaryText}
                  </span>
                </div>
              )}

              {/* Warnings from AI */}
              {aiDraft.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>
                      {isEn
                        ? "AI Review Notes & Warnings"
                        : "Lưu ý & cảnh báo cần QS rà soát"}
                    </span>
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11.5px]">
                    {aiDraft.warnings.slice(0, 6).map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Editable Preview Table */}
              <div className="max-h-[300px] overflow-auto rounded-xl border border-[#e6e4de] bg-white dark:border-border dark:bg-background">
                <table className="w-full min-w-[780px] border-collapse text-left text-[11.5px]">
                  <thead className="sticky top-0 z-10 bg-[#faf9f5] text-[10.5px] font-semibold text-[#5f6368] dark:bg-muted dark:text-muted-foreground">
                    <tr className="border-b border-[#e6e4de] dark:border-border">
                      <th className="px-2.5 py-2 w-[28%]">
                        {isEn ? "Work Item" : "Tên công tác"}
                      </th>
                      <th className="px-2 py-2 w-[72px]">
                        {isEn ? "Unit" : "ĐVT"}
                      </th>
                      <th className="px-2 py-2 text-right w-[82px]">
                        {isEn ? "Qty" : "KL"}
                      </th>
                      {aiDraft.pricingMode === "AREA_PACKAGE" && (
                        <th className="px-2 py-2 text-right w-[74px]">
                          {isEn ? "Factor" : "Hệ số"}
                        </th>
                      )}
                      {aiDraft.pricingMode === "DETAILED_BREAKDOWN" ? (
                        <>
                          <th className="px-2 py-2 text-right w-[94px]">
                            {isEn ? "Material" : "ĐG VT"}
                          </th>
                          <th className="px-2 py-2 text-right w-[94px]">
                            {isEn ? "Labor" : "ĐG NC"}
                          </th>
                          <th className="px-2 py-2 text-right w-[90px]">
                            {isEn ? "Machine" : "ĐG Máy"}
                          </th>
                        </>
                      ) : (
                        <th className="px-2 py-2 text-right w-[112px]">
                          {isEn ? "Unit Price" : "Đơn giá"}
                        </th>
                      )}
                      <th className="px-2 py-2 text-right w-[114px]">
                        {isEn ? "Line Total" : "Thành tiền"}
                      </th>
                      <th className="px-2 py-2 w-[124px]">
                        {isEn ? "Source / Conf." : "Nguồn / Tin cậy"}
                      </th>
                      <th className="px-1.5 py-2 w-[34px]" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f0ec] tabular-nums dark:divide-border">
                    {aiDraft.sections.map((section, sIdx) => {
                      const computedSec = computedPreview.sections[sIdx];
                      const colSpanMain =
                        aiDraft.pricingMode === "DETAILED_BREAKDOWN"
                          ? 6
                          : aiDraft.pricingMode === "AREA_PACKAGE"
                            ? 5
                            : 4;
                      return (
                        <Fragment key={section.clientKey || `sec-${sIdx}`}>
                          <tr className="bg-[#fdf8ec] font-semibold text-[#6d4d13] dark:bg-[#2b200c]/70 dark:text-[#deb975]">
                            <td colSpan={colSpanMain} className="px-2.5 py-1.5">
                              <div className="flex items-center gap-2">
                                <span className="shrink-0 text-[11px] opacity-80">
                                  {section.code || String(sIdx + 1).padStart(2, "0")}
                                </span>
                                <input
                                  type="text"
                                  value={section.name}
                                  onChange={(e) =>
                                    updateDraftSectionName(sIdx, e.target.value)
                                  }
                                  className="w-full bg-transparent text-[12px] font-semibold outline-none focus:underline"
                                />
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-right font-bold">
                              {formatVnd(computedSec?.subtotal ?? 0)}
                            </td>
                            <td colSpan={2} className="px-2 py-1.5 text-[10.5px] opacity-75">
                              {section.items.length} {isEn ? "items" : "mục"}
                            </td>
                          </tr>

                          {section.items.map((item, iIdx) => {
                            const computedItem = computedSec?.items[iIdx];
                            const isLowConf = item.confidence === "low";
                            const confMeta = getConfidenceStyle(item.confidence);

                            return (
                              <tr
                                key={item.clientKey || `item-${sIdx}-${iIdx}`}
                                className={
                                  isLowConf
                                    ? "bg-amber-50/75 hover:bg-amber-50 dark:bg-amber-950/25 dark:hover:bg-amber-950/35"
                                    : "bg-white hover:bg-[#fcfbf8] dark:bg-background dark:hover:bg-muted/30"
                                }
                              >
                                <td className="px-2 py-1.5 align-top">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) =>
                                      updateDraftItem(sIdx, iIdx, {
                                        name: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-[11.5px] font-medium text-[#1a1409] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:text-foreground dark:focus:bg-background"
                                  />
                                  {item.materialCatalogId && (
                                    <span className="mt-0.5 ml-1 inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.2 text-[10px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                                      <Package size={10} aria-hidden="true" />
                                      <span>
                                        {isEn ? "Catalog" : "Danh mục"} #
                                        {item.materialCatalogId}
                                      </span>
                                    </span>
                                  )}
                                </td>

                                <td className="px-1.5 py-1.5 align-top">
                                  <input
                                    type="text"
                                    value={item.unit}
                                    onChange={(e) =>
                                      updateDraftItem(sIdx, iIdx, {
                                        unit: e.target.value,
                                      })
                                    }
                                    className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-[11.5px] text-[#5f6368] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:text-muted-foreground dark:focus:bg-background"
                                  />
                                </td>

                                <td className="px-1.5 py-1.5 align-top">
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={item.quantity}
                                    onChange={(e) =>
                                      updateDraftItem(sIdx, iIdx, {
                                        quantity: Math.max(
                                          0,
                                          Number(e.target.value) || 0,
                                        ),
                                      })
                                    }
                                    className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                  />
                                </td>

                                {aiDraft.pricingMode === "AREA_PACKAGE" && (
                                  <td className="px-1.5 py-1.5 align-top">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.05"
                                      value={item.areaFactor}
                                      onChange={(e) =>
                                        updateDraftItem(sIdx, iIdx, {
                                          areaFactor: Math.max(
                                            0,
                                            Number(e.target.value) || 0,
                                          ),
                                        })
                                      }
                                      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                    />
                                  </td>
                                )}

                                {aiDraft.pricingMode === "DETAILED_BREAKDOWN" ? (
                                  <>
                                    <td className="px-1.5 py-1.5 align-top">
                                      <input
                                        type="number"
                                        min={0}
                                        value={item.materialUnitPrice}
                                        onChange={(e) =>
                                          updateDraftItem(sIdx, iIdx, {
                                            materialUnitPrice: Math.max(
                                              0,
                                              Number(e.target.value) || 0,
                                            ),
                                          })
                                        }
                                        className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5 align-top">
                                      <input
                                        type="number"
                                        min={0}
                                        value={item.laborUnitPrice}
                                        onChange={(e) =>
                                          updateDraftItem(sIdx, iIdx, {
                                            laborUnitPrice: Math.max(
                                              0,
                                              Number(e.target.value) || 0,
                                            ),
                                          })
                                        }
                                        className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5 align-top">
                                      <input
                                        type="number"
                                        min={0}
                                        value={item.machineUnitPrice}
                                        onChange={(e) =>
                                          updateDraftItem(sIdx, iIdx, {
                                            machineUnitPrice: Math.max(
                                              0,
                                              Number(e.target.value) || 0,
                                            ),
                                          })
                                        }
                                        className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                      />
                                    </td>
                                  </>
                                ) : (
                                  <td className="px-1.5 py-1.5 align-top">
                                    <input
                                      type="number"
                                      min={0}
                                      value={item.unitPrice}
                                      onChange={(e) =>
                                        updateDraftItem(sIdx, iIdx, {
                                          unitPrice: Math.max(
                                            0,
                                            Number(e.target.value) || 0,
                                          ),
                                        })
                                      }
                                      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11.5px] outline-none hover:border-[#e6e4de] focus:border-[#b88d3e] focus:bg-white dark:focus:bg-background"
                                    />
                                  </td>
                                )}

                                <td className="px-2 py-2 align-top text-right font-semibold text-[#1a1409] dark:text-foreground">
                                  {formatVnd(computedItem?.lineTotal ?? 0)}
                                </td>

                                <td className="px-2 py-1.5 align-top">
                                  <div className="flex flex-col gap-1">
                                    {item.sourceRef && (
                                      <span
                                        title={item.sourceRef}
                                        className="inline-block max-w-[120px] truncate rounded border border-[#e6e4de] bg-[#faf9f5] px-1.5 py-0.2 text-[10px] font-medium text-[#5d5f60] dark:border-border dark:bg-muted dark:text-muted-foreground"
                                      >
                                        {item.sourceRef}
                                      </span>
                                    )}
                                    {item.confidence && (
                                      <span
                                        className={`inline-flex w-fit items-center rounded border px-1.5 py-0.2 text-[10px] font-semibold ${confMeta.className}`}
                                      >
                                        {isEn ? confMeta.labelEn : confMeta.labelVi}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-1 py-1.5 align-top text-center">
                                  <button
                                    type="button"
                                    onClick={() => removeDraftItem(sIdx, iIdx)}
                                    title={isEn ? "Remove item" : "Xóa dòng"}
                                    className="rounded p-1 text-[#94a3b8] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                  >
                                    <Trash2 size={13} aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Live Totals Waterfall */}
              <div className="rounded-xl border border-[#e6e4de] bg-[#fcfbf8] p-4 dark:border-border dark:bg-muted/20">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {/* Percentage Controls */}
                  {effectiveCommitTarget === "NEW_DRAFT" ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-2">
                      {(
                        [
                          {
                            key: "overheadPct",
                            labelVi: "Chi phí chung (%)",
                            labelEn: "Overhead (%)",
                          },
                          {
                            key: "contingencyPct",
                            labelVi: "Dự phòng (%)",
                            labelEn: "Contingency (%)",
                          },
                          {
                            key: "profitPct",
                            labelVi: "Lợi nhuận (%)",
                            labelEn: "Profit (%)",
                          },
                          {
                            key: "vatPct",
                            labelVi: "Thuế VAT (%)",
                            labelEn: "VAT (%)",
                          },
                        ] as const
                      ).map((field) => (
                        <div key={field.key} className="space-y-1">
                          <Label className="text-[11px] text-[#5d5f60] dark:text-muted-foreground">
                            {isEn ? field.labelEn : field.labelVi}
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={aiDraft[field.key]}
                            onChange={(e) =>
                              setAiDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [field.key]: Math.max(
                                        0,
                                        Number(e.target.value) || 0,
                                      ),
                                    }
                                  : prev,
                              )
                            }
                            className="h-8 bg-white text-right text-xs tabular-nums dark:bg-background"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center text-xs text-[#5d5f60] dark:text-muted-foreground">
                      {isEn
                        ? "Overhead, contingency, profit, and VAT rates will be preserved from your target draft quotation."
                        : "Các tỷ lệ chi phí chung, dự phòng, lợi nhuận và VAT sẽ giữ theo cấu hình của bản nháp đang cập nhật."}
                    </div>
                  )}

                  {/* Waterfall Numbers */}
                  <dl className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex items-center justify-between text-[#5d5f60] dark:text-muted-foreground">
                      <dt>{isEn ? "Direct Cost" : "Chi phí trực tiếp"}</dt>
                      <dd className="font-semibold text-[#1a1409] dark:text-foreground">
                        {formatVnd(computedPreview.directCostTotal)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between text-[#5d5f60] dark:text-muted-foreground">
                      <dt>
                        {isEn ? "Overhead" : "Chi phí chung"} ({aiDraft.overheadPct}%)
                      </dt>
                      <dd>{formatVnd(computedPreview.overheadAmount)}</dd>
                    </div>
                    <div className="flex items-center justify-between text-[#5d5f60] dark:text-muted-foreground">
                      <dt>
                        {isEn ? "Contingency" : "Dự phòng"} ({aiDraft.contingencyPct}%)
                      </dt>
                      <dd>{formatVnd(computedPreview.contingencyAmount)}</dd>
                    </div>
                    <div className="flex items-center justify-between text-[#5d5f60] dark:text-muted-foreground">
                      <dt>
                        {isEn ? "Profit" : "Lợi nhuận dự kiến"} ({aiDraft.profitPct}%)
                      </dt>
                      <dd>{formatVnd(computedPreview.profitAmount)}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#e6e4de] pt-1.5 font-semibold text-[#1a1409] dark:border-border dark:text-foreground">
                      <dt>{isEn ? "Net Pre-VAT" : "Giá trị trước VAT"}</dt>
                      <dd>{formatVnd(computedPreview.subtotalBeforeVat)}</dd>
                    </div>
                    <div className="flex items-center justify-between text-[#5d5f60] dark:text-muted-foreground">
                      <dt>VAT ({aiDraft.vatPct}%)</dt>
                      <dd>{formatVnd(computedPreview.vatAmount)}</dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#e6ce9e] pt-1.5 text-[13.5px] font-bold text-[#855f1b] dark:border-[#855f1b]/60 dark:text-[#deb975]">
                      <dt>{isEn ? "Gross Incl. VAT" : "Tổng cộng (gồm VAT)"}</dt>
                      <dd>{formatVnd(computedPreview.grandTotal)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}
        </DialogBody>

        {/* Footer */}
        <DialogFooter className="border-t border-[#ece7dc] bg-[#fcfbf8] px-5 py-3 dark:border-border dark:bg-card">
          {step === 1 && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDialogOpenChange(false)}
              >
                {isEn ? "Cancel" : "Hủy"}
              </Button>
              <Button
                type="button"
                disabled={!step1Validation.valid || uploadingFiles}
                onClick={() => void handleStartGeneration()}
                className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {isEn ? "Generate BOQ with AI" : "Phân tích & Tạo BOQ bằng AI"}
                </span>
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleCancelJob}
              >
                {isRunningJob
                  ? isEn
                    ? "Cancel Processing"
                    : "Hủy xử lý"
                  : isEn
                    ? "Back to Step 1"
                    : "Quay lại bước 1"}
              </Button>
            </>
          )}

          {step === 3 && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={committing}
                onClick={() => setStep(1)}
                className="gap-1.5"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{isEn ? "Reconfigure" : "Chọn lại nguồn"}</span>
              </Button>
              <Button
                type="button"
                disabled={committing || totalDraftItems === 0}
                onClick={() => void handleCommitDraft()}
                className="gap-1.5 bg-[var(--action)] text-white hover:bg-[var(--action-hover)] disabled:opacity-50"
              >
                {committing ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={14} aria-hidden="true" />
                )}
                <span>
                  {committing
                    ? isEn
                      ? "Saving Draft..."
                      : "Đang lưu bản nháp..."
                    : effectiveCommitTarget === "EXISTING_DRAFT"
                      ? isEn
                        ? `Apply ${totalDraftItems} Items (${importMode})`
                        : `Cập nhật ${totalDraftItems} công tác (${importMode})`
                      : isEn
                        ? `Create DRAFT Quotation (${totalDraftItems} items)`
                        : `Tạo Báo giá NHÁP (${totalDraftItems} công tác)`}
                </span>
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
