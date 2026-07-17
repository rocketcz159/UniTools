import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native translation engine. The HTTP work (Ollama /
 * DeepL / LibreTranslate) happens in Rust so local servers aren't blocked by
 * CORS and API keys never touch the webview. This module invokes the command,
 * bridges backend progress into `onProgress` and forwards cancellation.
 */

/** Backend selection plus its connection settings (camelCase → Rust). */
export interface TranslateBackendConfig {
  /** One of `ollama`, `deepl`, `libretranslate`. */
  provider: string;
  /** Base URL for local/self-hosted backends. */
  endpoint?: string;
  /** Model name for the Ollama backend. */
  model?: string;
  /** API key for backends that require one (DeepL, LibreTranslate). */
  apiKey?: string;
  /** DeepL plan (`free` or `pro`). */
  plan?: string;
}

/** Result returned by the backend. */
export interface TranslateOutput {
  text: string;
  detectedSource?: string | null;
}

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "translation:progress";

export interface TranslateTextParams {
  config: TranslateBackendConfig;
  text: string;
  source: string;
  target: string;
  format?: "plain" | "html" | "markdown";
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Translates text through the configured native backend (desktop only). */
export async function translateText(
  params: TranslateTextParams,
): Promise<TranslateOutput> {
  if (!isTauriRuntime()) {
    throw new Error("Translation is only available in the desktop app.");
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
    void invoke("translate_cancel", { jobId });
  };
  params.signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TranslateOutput>("translate_text", {
      jobId,
      config: params.config,
      text: params.text,
      source: params.source,
      target: params.target,
      format: params.format,
    });
  } finally {
    unlisten?.();
    params.signal?.removeEventListener("abort", forwardCancel);
  }
}
