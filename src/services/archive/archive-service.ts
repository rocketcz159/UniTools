import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native archive engine. Every operation is a Rust
 * `#[tauri::command]` invoked here; this module bridges backend progress events
 * into the caller's `onProgress` callback and forwards cancellation.
 *
 * Archive work requires the desktop runtime, so calls throw a clear error in
 * the browser preview instead of silently doing nothing.
 */

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "archive:progress";

interface RunArchiveCommandOptions {
  command: string;
  args: Record<string, unknown>;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

async function runArchiveCommand<TResult>({
  command,
  args,
  jobId,
  onProgress,
  signal,
}: RunArchiveCommandOptions): Promise<TResult> {
  if (!isTauriRuntime()) {
    throw new Error("Archive operations are only available in the desktop app.");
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
    void invoke("archive_cancel", { jobId });
  };
  signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TResult>(command, { jobId, ...args });
  } finally {
    unlisten?.();
    signal?.removeEventListener("abort", forwardCancel);
  }
}

/** Archive formats the native engine can create. */
export type ArchiveFormat = "zip" | "7z" | "tar" | "targz" | "gz";

/** Byte sizes and entry count reported after creating an archive. */
export interface ArchiveResult {
  path: string;
  inputBytes: number;
  outputBytes: number;
  entryCount: number;
}

export interface CreateArchiveParams {
  /** Absolute input file/folder paths to pack. */
  inputs: string[];
  /** Absolute destination path for the produced archive. */
  output: string;
  format: ArchiveFormat;
  /** Deflate/gzip level 0–9 (ignored by TAR and 7Z). */
  level?: number;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Packs `inputs` into a single archive, returning size/entry stats. */
export function createArchive(params: CreateArchiveParams): Promise<ArchiveResult> {
  return runArchiveCommand<ArchiveResult>({
    command: "archive_create",
    args: {
      inputs: params.inputs,
      output: params.output,
      format: params.format,
      level: params.level,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface ExtractArchiveParams {
  /** Absolute path to the archive to unpack. */
  input: string;
  /** Absolute destination directory for the extracted files. */
  outputDir: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Unpacks an archive into `outputDir`, returning the extracted file paths. */
export function extractArchive(params: ExtractArchiveParams): Promise<string[]> {
  return runArchiveCommand<string[]>({
    command: "archive_extract",
    args: { input: params.input, outputDir: params.outputDir },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
