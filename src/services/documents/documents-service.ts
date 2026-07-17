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

/** Converts a CSV file into the structured XML shape (desktop only). */
export function csvToXml(params: ConvertFileParams): Promise<ConvertResult> {
  return runDocumentCommand<ConvertResult>({
    command: "doc_csv_to_xml",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Converts structured XML into a CSV file (desktop only). */
export function xmlToCsv(params: ConvertFileParams): Promise<ConvertResult> {
  return runDocumentCommand<ConvertResult>({
    command: "doc_xml_to_csv",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Result of a text-oriented conversion (Markdown / HTML / plain text). */
export interface TextResult {
  /** Absolute path of the written file. */
  output: string;
  /** Number of characters written. */
  charCount: number;
}

/** Converts a Markdown file into a standalone HTML document (desktop only). */
export function markdownToHtml(params: ConvertFileParams): Promise<TextResult> {
  return runDocumentCommand<TextResult>({
    command: "doc_markdown_to_html",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Converts an HTML file into Markdown (desktop only). */
export function htmlToMarkdown(params: ConvertFileParams): Promise<TextResult> {
  return runDocumentCommand<TextResult>({
    command: "doc_html_to_markdown",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Target line-ending style applied by the text cleanup tool. */
export type LineEnding = "lf" | "crlf" | "cr";

/** Which cleanups the text tool should apply (mirrors the Rust payload). */
export interface TextTransformOptions {
  lineEnding: LineEnding;
  trimTrailingWhitespace: boolean;
  ensureFinalNewline: boolean;
  stripBom: boolean;
  /** When set, replace each tab with this many spaces. */
  tabsToSpaces: number | null;
}

export interface TransformTextParams extends ConvertFileParams {
  options: TextTransformOptions;
}

/** Applies text cleanups (line endings, whitespace, BOM, tabs) (desktop only). */
export function transformText(params: TransformTextParams): Promise<TextResult> {
  return runDocumentCommand<TextResult>({
    command: "doc_text_transform",
    args: { input: params.input, output: params.output, options: params.options },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Counts reported by an Excel workbook merge. */
export interface MergeResult {
  /** Absolute path of the written workbook. */
  output: string;
  /** Number of worksheets written. */
  sheetCount: number;
  /** Total data rows copied across all sheets. */
  rowCount: number;
}

export interface MergeExcelParams {
  /** Absolute paths of the workbooks to merge, in order. */
  inputs: string[];
  /** Absolute destination path for the merged .xlsx. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Merges every sheet of every input workbook into one .xlsx (desktop only). */
export function mergeExcel(params: MergeExcelParams): Promise<MergeResult> {
  return runDocumentCommand<MergeResult>({
    command: "doc_excel_merge",
    args: { inputs: params.inputs, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Counts reported by a Word document merge. */
export interface WordMergeResult {
  /** Absolute path of the written .docx. */
  output: string;
  /** Number of source documents merged. */
  documentCount: number;
  /** Total paragraphs written across all documents. */
  paragraphCount: number;
}

export interface MergeWordParams {
  /** Absolute paths of the .docx files to merge, in order. */
  inputs: string[];
  /** Absolute destination path for the merged .docx. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Merges every input .docx into one .docx, page-break separated (desktop only). */
export function mergeWord(params: MergeWordParams): Promise<WordMergeResult> {
  return runDocumentCommand<WordMergeResult>({
    command: "doc_word_merge",
    args: { inputs: params.inputs, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface SplitWordParams {
  /** Absolute path of the .docx to split. */
  input: string;
  /** Absolute destination directory for the produced section documents. */
  outputDir: string;
  /** Split at every heading whose level is at or above this value (1-based). */
  headingLevel: number;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/**
 * Splits a .docx into one document per heading-delimited section (desktop only),
 * returning the created file paths.
 */
export function splitWord(params: SplitWordParams): Promise<string[]> {
  return runDocumentCommand<string[]>({
    command: "doc_word_split",
    args: {
      input: params.input,
      outputDir: params.outputDir,
      headingLevel: params.headingLevel,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
