import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router";

import { useLanguage } from "@/features/Language/LanguageContext";
import type { RootState } from "@/redux/store";
import { getProviders } from "./aiStreamClient";
import {
  AI_SETTINGS_CHANGED_EVENT,
  AI_SETTINGS_STORAGE_KEY,
  FALLBACK_PROVIDERS,
  extractRouteContext,
  isAiProviderId,
  loadAiSettings,
  saveAiSettings,
  type AiLocalSettings,
  type AiPageContext,
  type AiProviderId,
  type AiProviderInfo,
  type AiProvidersResponse,
} from "./aiTypes";

export interface PendingAiPrompt {
  id: number;
  text: string;
}

interface AiContextValue {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  pendingPrompt: PendingAiPrompt | null;
  sendPrompt: (text: string) => void;
  clearPendingPrompt: () => void;
  provider: AiProviderId;
  model: string;
  setProviderAndModel: (provider: AiProviderId, model: string) => void;
  providers: AiProviderInfo[];
  providersData: AiProvidersResponse | null;
  providersLoading: boolean;
  providersError: string | null;
  refreshProviders: () => Promise<void>;
  context: AiPageContext;
  registerPageSummary: (summary: Record<string, unknown> | null) => void;
}

const AiContext = createContext<AiContextValue | null>(null);

function resolveModelForProvider(
  providers: AiProviderInfo[],
  providerId: AiProviderId,
  preferredModel?: string,
): string {
  const providerInfo = providers.find((item) => item.id === providerId);
  if (!providerInfo || providerInfo.models.length === 0) {
    return preferredModel || "";
  }
  if (
    preferredModel &&
    providerInfo.models.some((item) => item.id === preferredModel)
  ) {
    return preferredModel;
  }
  return providerInfo.models[0].id;
}

export function AiContextProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const user = useSelector((state: RootState) => state.users);
  const { language } = useLanguage();

  const [isOpen, setIsOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<PendingAiPrompt | null>(
    null,
  );
  const promptCounterRef = useRef(0);

  const [localSettings, setLocalSettings] = useState<AiLocalSettings>(() =>
    loadAiSettings(),
  );
  const [providersData, setProvidersData] =
    useState<AiProvidersResponse | null>(null);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [pageSummary, setPageSummary] = useState<Record<
    string,
    unknown
  > | null>(null);

  const providers = useMemo<AiProviderInfo[]>(() => {
    if (providersData && providersData.providers.length > 0) {
      return providersData.providers;
    }
    return FALLBACK_PROVIDERS;
  }, [providersData]);

  const syncWithProvidersCatalog = useCallback((data: AiProvidersResponse) => {
    if (!data.providers || data.providers.length === 0) return;

    const hasStoredPreference = Boolean(
      localStorage.getItem(AI_SETTINGS_STORAGE_KEY),
    );
    const current = loadAiSettings();

    const storedProviderObj = data.providers.find(
      (p) => p.id === current.provider,
    );
    const storedModelValid = Boolean(
      storedProviderObj?.models.some((m) => m.id === current.model),
    );

    if (hasStoredPreference && storedProviderObj && storedModelValid) {
      setLocalSettings(current);
      return;
    }

    const defaultProvider: AiProviderId = isAiProviderId(data.defaultProvider)
      ? data.defaultProvider
      : data.providers[0].id;
    const defaultModel = resolveModelForProvider(
      data.providers,
      defaultProvider,
      data.defaultModel,
    );

    const next = saveAiSettings({
      provider: defaultProvider,
      model: defaultModel,
    });
    setLocalSettings(next);
  }, []);

  const refreshProviders = useCallback(async () => {
    setProvidersLoading(true);
    try {
      const data = await getProviders();
      setProvidersData(data);
      setProvidersError(null);
      syncWithProvidersCatalog(data);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unable to reach AI service";
      setProvidersError(message);
    } finally {
      setProvidersLoading(false);
    }
  }, [syncWithProvidersCatalog]);

  useEffect(() => {
    const controller = new AbortController();
    getProviders(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setProvidersData(data);
        setProvidersError(null);
        syncWithProvidersCatalog(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Unable to reach AI service";
        setProvidersError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProvidersLoading(false);
        }
      });
    return () => controller.abort();
  }, [syncWithProvidersCatalog]);

  useEffect(() => {
    const syncLocal = () => setLocalSettings(loadAiSettings());
    window.addEventListener(AI_SETTINGS_CHANGED_EVENT, syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      window.removeEventListener(AI_SETTINGS_CHANGED_EVENT, syncLocal);
      window.removeEventListener("storage", syncLocal);
    };
  }, []);

  const setProviderAndModel = useCallback(
    (nextProvider: AiProviderId, nextModel: string) => {
      const resolvedModel = resolveModelForProvider(
        providers,
        nextProvider,
        nextModel,
      );
      const saved = saveAiSettings({
        provider: nextProvider,
        model: resolvedModel || nextModel,
      });
      setLocalSettings(saved);
    },
    [providers],
  );

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);
  const toggleDrawer = useCallback(() => setIsOpen((prev) => !prev), []);

  const sendPrompt = useCallback((rawText: string) => {
    const text = rawText.trim();
    if (!text) {
      setIsOpen(true);
      return;
    }
    promptCounterRef.current += 1;
    setPendingPrompt({ id: promptCounterRef.current, text });
    setIsOpen(true);
  }, []);

  const clearPendingPrompt = useCallback(() => {
    setPendingPrompt(null);
  }, []);

  const registerPageSummary = useCallback(
    (summary: Record<string, unknown> | null) => {
      setPageSummary(summary);
    },
    [],
  );

  const normalizedLanguage: "vi" | "en" = language
    .toLowerCase()
    .startsWith("en")
    ? "en"
    : "vi";

  const context = useMemo<AiPageContext>(() => {
    const routeCtx = extractRouteContext(location.pathname);
    const mergedSummary: Record<string, unknown> = {
      ...(pageSummary || {}),
    };

    if (user) {
      mergedSummary.user = {
        id: user.id,
        name: user.name,
        role: user.role,
      };
    }

    return {
      ...routeCtx,
      language: normalizedLanguage,
      pageSummary:
        Object.keys(mergedSummary).length > 0 ? mergedSummary : undefined,
    };
  }, [location.pathname, normalizedLanguage, pageSummary, user]);

  const value = useMemo<AiContextValue>(
    () => ({
      isOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      pendingPrompt,
      sendPrompt,
      clearPendingPrompt,
      provider: localSettings.provider,
      model: localSettings.model,
      setProviderAndModel,
      providers,
      providersData,
      providersLoading,
      providersError,
      refreshProviders,
      context,
      registerPageSummary,
    }),
    [
      isOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      pendingPrompt,
      sendPrompt,
      clearPendingPrompt,
      localSettings.provider,
      localSettings.model,
      setProviderAndModel,
      providers,
      providersData,
      providersLoading,
      providersError,
      refreshProviders,
      context,
      registerPageSummary,
    ],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAiCopilot(): AiContextValue {
  const ctx = useContext(AiContext);
  if (!ctx) {
    throw new Error("useAiCopilot must be used inside AiContextProvider");
  }
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOptionalAiCopilot(): AiContextValue | null {
  return useContext(AiContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRegisterAiPageContext(
  summary: Record<string, unknown> | null,
): void {
  const ctx = useContext(AiContext);
  const serialized = useMemo(() => {
    if (!summary) return "";
    try {
      return JSON.stringify(summary);
    } catch {
      return "";
    }
  }, [summary]);

  useEffect(() => {
    if (!ctx) return;
    if (!serialized) {
      ctx.registerPageSummary(null);
      return;
    }
    try {
      ctx.registerPageSummary(
        JSON.parse(serialized) as Record<string, unknown>,
      );
    } catch {
      ctx.registerPageSummary(null);
    }
    return () => {
      ctx.registerPageSummary(null);
    };
  }, [ctx, serialized]);
}
