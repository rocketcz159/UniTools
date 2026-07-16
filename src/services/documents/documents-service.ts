import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native document/data conversion engine. Every operation
 * is a Rust `#[tauri::command]` invoked here; this module bridges backend
 * progress events into the caller's `onProgress` callback and forwards
 * cancellation.
 *
 * Document work requires the desktop runtime, so calls throw a clear error in
 * the browser preview instead of silently doing nothing.
 */

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "documents:progress";

interface RunDocumentCommandOptions {
  command: string;
  args: Record<string, unknown>;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

async function runDocumentCommand<TResult>({
  command,
  args,
  jobId,
  onProgress,
  signal,
}: RunDocumentCommandOptions): Promise<TResult> {
  if (!isTauriRuntime()) {
    throw new Error("Document operations are only available in the desktop app.");
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");

  let unlisten: (() => void) | undefined;
  if (onProgress) {
    unlisten = await listen<ProgressPayload>(PROGRESS_EVENT, (event) => {
      const { jobId: incoming, done, total } = event.payload;
      if (incoming === jobId && total > 0) {
        onProgress(Math.min(done / total, 1));
      }
    });
  }

  const forwardCancel = () => {
    void invoke("doc_cancel", { jobId });
  };
  signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TResult>(command, { jobId, ...args });
  } finally {
    unlisten?.();
    signal?.removeEventListener("abort", forwardCancel);
  }
}

/** Counts reported by a conversion run. */
export interface ConvertResult {
  /** Absolute path of the written file. */
  output: string;
  /** Number of records (rows / array items) converted. */
  recordCount: number;
}

export interface ConvertFileParams {
  /** Absolute path of the source file. */
  input: string;
  /** Absolute destination path for the converted file. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Converts a CSV file into a JSON array of objects (desktop only). */
export function csvToJson(params: ConvertFileParams): Promise<ConvertResult> {
  return runDocumentCommand<ConvertResult>({
    command: "doc_csv_to_json",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Converts a JSON array of objects into a CSV file (desktop only). */
export function jsonToCsv(params: ConvertFileParams): Promise<ConvertResult> {
  return runDocumentCommand<ConvertResult>({
    command: "doc_json_to_csv",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
