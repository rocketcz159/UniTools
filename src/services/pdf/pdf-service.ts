import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native PDF engine. Every operation is a Rust
 * `#[tauri::command]` invoked here; this module also bridges backend progress
 * events into the caller's `onProgress` callback and forwards cancellation.
 *
 * PDF work requires the desktop runtime, so calls throw a clear error in the
 * browser preview instead of silently doing nothing.
 */

/** Payload emitted by the backend on the shared `pdf:progress` channel. */
interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "pdf:progress";

interface RunPdfCommandOptions {
  command: string;
  /** Command-specific arguments (merged with `jobId`). */
  args: Record<string, unknown>;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

async function runPdfCommand<TResult>({
  command,
  args,
  jobId,
  onProgress,
  signal,
}: RunPdfCommandOptions): Promise<TResult> {
  if (!isTauriRuntime()) {
    throw new Error("PDF operations are only available in the desktop app.");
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
    void invoke("pdf_cancel", { jobId });
  };
  signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TResult>(command, { jobId, ...args });
  } finally {
    unlisten?.();
    signal?.removeEventListener("abort", forwardCancel);
  }
}

export interface MergePdfParams {
  /** Absolute input paths, in the desired output order. */
  inputs: string[];
  /** Absolute destination path for the merged document. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Merges the given PDFs into one document, returning the output path. */
export function mergePdf(params: MergePdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_merge",
    args: { inputs: params.inputs, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
