import { authorizedFetch } from "@/features/chat/chatWorkspaceApi";
import { AxiosClient } from "@/shared/axios.client";
import {
  isFailedQuotationAiStatus,
  isTerminalQuotationAiStatus,
  normalizeQuotationAiJobState,
  parseQuotationAiSseChunk,
  type QuotationAiDraftDefaults,
  type QuotationAiDraftResult,
  type QuotationAiJobState,
  type QuotationAiProgressPayload,
  type StartQuotationAiGenerationPayload,
  type StartQuotationAiGenerationResponse,
} from "./projectQuotationAiHelpers";

export * from "./projectQuotationAiHelpers";

const basePath = "/api/project";

function unwrapResponse(value: unknown): unknown {
  if (
    value &&
    typeof value === "object" &&
    "success" in value &&
    (value as { success?: unknown }).success === false
  ) {
    const msg = (value as { message?: unknown }).message;
    throw new Error(
      typeof msg === "string" && msg.trim()
        ? msg
        : "Yêu cầu tạo báo giá AI không thành công.",
    );
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("data" in record && record.data !== undefined && !Array.isArray(record.data)) {
      return record.data;
    }
  }
  return value;
}

export async function startQuotationAiGeneration(
  projectId: number,
  payload: StartQuotationAiGenerationPayload,
): Promise<StartQuotationAiGenerationResponse> {
  const response = await AxiosClient.post<unknown>(
    `${basePath}/${projectId}/quotations/ai-generate`,
    payload,
  );
  const raw = unwrapResponse(response.data) as Record<string, unknown>;
  const jobId =
    typeof raw?.jobId === "string" && raw.jobId.trim()
      ? raw.jobId.trim()
      : typeof raw?.job_id === "string" && raw.job_id.trim()
        ? raw.job_id.trim()
        : typeof raw?.id === "string" && raw.id.trim()
          ? raw.id.trim()
          : "";
  if (!jobId) {
    throw new Error("Không nhận được mã tác vụ AI (jobId) từ máy chủ.");
  }
  const status =
    typeof raw?.status === "string" && raw.status.trim()
      ? raw.status.trim()
      : "QUEUED";
  return { jobId, status };
}

export async function getQuotationAiJobStatus(
  projectId: number,
  jobId: string,
  signal?: AbortSignal,
  defaults?: QuotationAiDraftDefaults,
): Promise<QuotationAiJobState> {
  const response = await AxiosClient.get<unknown>(
    `${basePath}/${projectId}/quotations/ai-jobs/${encodeURIComponent(jobId)}`,
    { signal },
  );
  return normalizeQuotationAiJobState(
    unwrapResponse(response.data),
    jobId,
    defaults,
  );
}

export interface StreamQuotationAiJobHandlers {
  onProgress?: (progress: QuotationAiProgressPayload) => void;
  onResult?: (draft: QuotationAiDraftResult) => void;
  onError?: (error: { message: string; code?: string }) => void;
}

export interface StreamQuotationAiJobOptions {
  signal?: AbortSignal;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  defaults?: QuotationAiDraftDefaults;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function pollUntilTerminal(
  projectId: number,
  jobId: string,
  handlers: StreamQuotationAiJobHandlers,
  options: StreamQuotationAiJobOptions,
): Promise<void> {
  const pollIntervalMs = options.pollIntervalMs ?? 2000;
  const maxPollAttempts = options.maxPollAttempts ?? 90;

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    if (options.signal?.aborted) return;

    const job = await getQuotationAiJobStatus(
      projectId,
      jobId,
      options.signal,
      options.defaults,
    );
    handlers.onProgress?.({
      jobId: job.jobId,
      status: job.status,
      stage: job.stage,
      progressPct: job.progressPct,
      message: job.message,
      extractionSummary: job.extractionSummary,
    });

    if (isFailedQuotationAiStatus(job.status)) {
      handlers.onError?.({
        message: job.error || job.message || "Tác vụ tạo báo giá AI thất bại.",
        code: job.errorCode ?? undefined,
      });
      return;
    }

    if (isTerminalQuotationAiStatus(job.status)) {
      if (job.result) {
        handlers.onResult?.(job.result);
      } else {
        handlers.onError?.({
          message: "Tác vụ AI đã hoàn tất nhưng không trả về dữ liệu dự toán.",
        });
      }
      return;
    }

    await waitWithAbort(pollIntervalMs, options.signal);
  }

  handlers.onError?.({
    message: "Quá thời gian chờ xử lý AI. Vui lòng thử lại.",
    code: "POLL_TIMEOUT",
  });
}

/**
 * Streams live progress and result from `/api/project/:projectId/quotations/ai-jobs/:jobId/stream`
 * using `authorizedFetch` (Bearer + 401 refresh) with automatic polling fallback if the SSE stream
 * drops or closes before reaching a terminal state.
 */
export async function streamQuotationAiJob(
  projectId: number,
  jobId: string,
  handlers: StreamQuotationAiJobHandlers,
  options: StreamQuotationAiJobOptions = {},
): Promise<void> {
  let receivedTerminal = false;
  const streamPath = `${basePath}/${projectId}/quotations/ai-jobs/${encodeURIComponent(jobId)}/stream`;

  const dispatch = (
    evt: ReturnType<typeof parseQuotationAiSseChunk>["events"][number],
  ) => {
    if (evt.event === "progress") {
      handlers.onProgress?.(evt.data);
    } else if (evt.event === "result") {
      receivedTerminal = true;
      handlers.onResult?.(evt.data);
    } else if (evt.event === "error") {
      receivedTerminal = true;
      handlers.onError?.(evt.data);
    }
  };

  try {
    const response = await authorizedFetch(streamPath, {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
      },
      signal: options.signal,
    });

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      let errMsg = `Không thể theo dõi tiến trình AI (${response.status}).`;
      try {
        const body = (await response.json()) as { message?: string };
        if (typeof body?.message === "string" && body.message.trim()) {
          errMsg = body.message.trim();
        }
      } catch {
        // Keep status message
      }
      handlers.onError?.({ message: errMsg, code: String(response.status) });
      return;
    }

    if (response.ok && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const { events, remainder } = parseQuotationAiSseChunk(
            buffer,
            options.defaults,
          );
          buffer = remainder;
          for (const evt of events) {
            dispatch(evt);
          }
          if (receivedTerminal) break;
        }

        buffer += decoder.decode();
        if (!receivedTerminal && buffer.trim()) {
          const { events } = parseQuotationAiSseChunk(
            `${buffer}\n\n`,
            options.defaults,
          );
          for (const evt of events) {
            dispatch(evt);
          }
        }
      } finally {
        reader.releaseLock();
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    // Fall through to graceful polling fallback below
  }

  if (!receivedTerminal && !options.signal?.aborted) {
    await pollUntilTerminal(projectId, jobId, handlers, options);
  }
}
