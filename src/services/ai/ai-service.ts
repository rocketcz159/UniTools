import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native AI engine. The HTTP work (OpenAI-compatible
 * chat completions — hosted OpenAI or a local Ollama / LM Studio server)
 * happens in Rust so local servers aren't blocked by CORS and API keys never
 * touch the webview. This module invokes the command, bridges backend progress
 * into `onProgress` and forwards cancellation.
 */

/** Backend selection plus its connection settings (camelCase → Rust). */
export interface AiBackendConfig {
  /** Currently `openai` (any OpenAI-compatible chat completions API). */
  provider: string;
  /** Base URL, e.g. `https://api.openai.com/v1` or `http://127.0.0.1:11434/v1`. */
  endpoint?: string;
  /** Model name, e.g. `gpt-4o-mini`. */
  model?: string;
  /** API key for hosted backends (omitted for keyless local servers). */
  apiKey?: string;
}

/** Result returned by the summarize command. */
export interface SummarizeOutput {
  text: string;
}

/** One conversation turn (camelCase → Rust). */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Result returned by the chat command. */
export interface ChatOutput {
  text: string;
}

/** Result returned by the extract-tables command. */
export interface TablesOutput {
  csv: string;
}

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "ai:progress";

export interface SummarizeParams {
  config: AiBackendConfig;
  text: string;
  length?: "short" | "medium" | "long";
  language?: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Summarizes text through the configured native backend (desktop only). */
export async function summarizeText(
  params: SummarizeParams,
): Promise<SummarizeOutput> {
  if (!isTauriRuntime()) {
    throw new Error("AI features are only available in the desktop app.");
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");

  const jobId = crypto.randomUUID();
  let unlisten: (() => void) | undefined;
  if (params.onProgress) {
    unlisten = await listen<ProgressPayload>(PROGRESS_EVENT, (event) => {
      const { jobId: incoming, done, total } = event.payload;
      if (incoming === jobId && total > 0) {
        params.onProgress?.(Math.min(done / total, 1));
      }
    });
  }

  const forwardCancel = () => {
    void invoke("ai_cancel", { jobId });
  };
  params.signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<SummarizeOutput>("ai_summarize", {
      jobId,
      config: params.config,
      text: params.text,
      length: params.length,
      language: params.language,
    });
  } finally {
    unlisten?.();
    params.signal?.removeEventListener("abort", forwardCancel);
  }
}

export interface ChatParams {
  config: AiBackendConfig;
  messages: ChatTurn[];
  /** Optional document the answers should be grounded in. */
  context?: string;
  language?: string;
  signal?: AbortSignal;
}

/** Answers a conversation grounded in an optional document (desktop only). */
export async function chatOverDocument(
  params: ChatParams,
): Promise<ChatOutput> {
  if (!isTauriRuntime()) {
    throw new Error("AI features are only available in the desktop app.");
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const jobId = crypto.randomUUID();

  const forwardCancel = () => {
    void invoke("ai_cancel", { jobId });
  };
  params.signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<ChatOutput>("ai_chat", {
      jobId,
      config: params.config,
      messages: params.messages,
      context: params.context,
      language: params.language,
    });
  } finally {
    params.signal?.removeEventListener("abort", forwardCancel);
  }
}

export interface ExtractTablesParams {
  config: AiBackendConfig;
  text: string;
  signal?: AbortSignal;
}

/** Extracts tabular data from text as CSV (desktop only). */
export async function extractTables(
  params: ExtractTablesParams,
): Promise<TablesOutput> {
  if (!isTauriRuntime()) {
    throw new Error("AI features are only available in the desktop app.");
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const jobId = crypto.randomUUID();

  const forwardCancel = () => {
    void invoke("ai_cancel", { jobId });
  };
  params.signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TablesOutput>("ai_extract_tables", {
      jobId,
      config: params.config,
      text: params.text,
    });
  } finally {
    params.signal?.removeEventListener("abort", forwardCancel);
  }
}
