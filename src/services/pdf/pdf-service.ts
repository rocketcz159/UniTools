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

/** An inclusive, 1-based page range. */
export interface PageRange {
  start: number;
  end: number;
}

/**
 * Parses a page-range expression like `"1-3, 5, 8-10"` into structured ranges.
 * Throws on malformed tokens; out-of-bounds ranges are validated by the backend
 * against the document's real page count.
 */
export function parsePageRanges(expression: string): PageRange[] {
  const tokens = expression
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean);

  return tokens.map((token) => {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!match) {
      throw new Error(`Invalid page range: "${token}".`);
    }
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < start) {
      throw new Error(`Invalid page range: "${token}".`);
    }
    return { start, end };
  });
}

export interface SplitPdfParams {
  /** Absolute path of the PDF to split. */
  input: string;
  /** Absolute destination directory for the produced files. */
  outputDir: string;
  /** Ranges to extract; an empty list splits every page into its own file. */
  ranges: PageRange[];
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Splits a PDF into one file per range, returning the created paths. */
export function splitPdf(params: SplitPdfParams): Promise<string[]> {
  return runPdfCommand<string[]>({
    command: "pdf_split",
    args: {
      input: params.input,
      outputDir: params.outputDir,
      ranges: params.ranges,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface ExtractPdfParams {
  /** Absolute path of the PDF to extract from. */
  input: string;
  /** Absolute destination path for the extracted document. */
  output: string;
  /** Ranges of pages to pull into the new PDF (must not be empty). */
  ranges: PageRange[];
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/**
 * Pulls the selected page ranges into a single new PDF (kept in document order),
 * returning the output path.
 */
export function extractPdf(params: ExtractPdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_extract",
    args: { input: params.input, output: params.output, ranges: params.ranges },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface WatermarkPdfParams {
  /** Absolute path of the PDF to watermark. */
  input: string;
  /** Absolute destination path for the watermarked document. */
  output: string;
  /** The watermark text stamped diagonally across every page. */
  text: string;
  /** Stamp opacity from 0 (transparent) to 1 (opaque). */
  opacity: number;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Stamps diagonal text across every page of a PDF, returning the output path. */
export function watermarkPdf(params: WatermarkPdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_watermark",
    args: {
      input: params.input,
      output: params.output,
      text: params.text,
      opacity: params.opacity,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface ProtectPdfParams {
  /** Absolute path of the PDF to protect. */
  input: string;
  /** Absolute destination path for the protected document. */
  output: string;
  /** Password required to open the resulting PDF. */
  password: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Encrypts a PDF with a password (AES-128), returning the output path. */
export function protectPdf(params: ProtectPdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_protect",
    args: {
      input: params.input,
      output: params.output,
      password: params.password,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface UnlockPdfParams {
  /** Absolute path of the password-protected PDF. */
  input: string;
  /** Absolute destination path for the unlocked document. */
  output: string;
  /** Password that opens the source PDF. */
  password: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Removes password protection from a PDF, returning the output path. */
export function unlockPdf(params: UnlockPdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_unlock",
    args: {
      input: params.input,
      output: params.output,
      password: params.password,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface RotatePdfParams {
  /** Absolute path of the PDF to rotate. */
  input: string;
  /** Absolute destination path for the rotated document. */
  output: string;
  /** Clockwise angle in degrees; must be a multiple of 90 (negatives allowed). */
  angle: number;
  /** Pages to rotate; an empty list rotates every page. */
  ranges: PageRange[];
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Rotates the selected pages of a PDF, returning the output path. */
export function rotatePdf(params: RotatePdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_rotate",
    args: {
      input: params.input,
      output: params.output,
      angle: params.angle,
      ranges: params.ranges,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/**
 * Parses a page-order expression like `"3, 1, 4"` into an ordered list of
 * 1-based page numbers. Duplicates and out-of-range values are rejected by the
 * backend against the document's real page count.
 */
export function parsePageOrder(expression: string): number[] {
  return expression
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => {
      if (!/^\d+$/.test(token)) {
        throw new Error(`Invalid page number: "${token}".`);
      }
      const page = Number(token);
      if (page < 1) {
        throw new Error(`Invalid page number: "${token}".`);
      }
      return page;
    });
}

export type CompressLevel = "low" | "medium" | "high";

/** Byte sizes reported by a compression run. */
export interface CompressResult {
  inputBytes: number;
  outputBytes: number;
}

export interface CompressPdfParams {
  /** Absolute path of the PDF to optimise. */
  input: string;
  /** Absolute destination path for the optimised document. */
  output: string;
  level: CompressLevel;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Losslessly optimises a PDF, returning the achieved byte sizes. */
export function compressPdf(params: CompressPdfParams): Promise<CompressResult> {
  return runPdfCommand<CompressResult>({
    command: "pdf_compress",
    args: { input: params.input, output: params.output, level: params.level },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export type TextFormat = "txt" | "markdown" | "html";

/** Counts reported by a text-extraction run. */
export interface ExtractTextResult {
  /** Absolute path of the written file. */
  output: string;
  /** Number of pages processed. */
  pageCount: number;
  /** Total characters written to the output file. */
  charCount: number;
}

export interface PdfToTextParams {
  /** Absolute path of the PDF to read. */
  input: string;
  /** Absolute destination path for the extracted text file. */
  output: string;
  /** Output text format. */
  format: TextFormat;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Extracts a PDF's text layer to a TXT/Markdown/HTML file (desktop only). */
export function pdfToText(params: PdfToTextParams): Promise<ExtractTextResult> {
  return runPdfCommand<ExtractTextResult>({
    command: "pdf_to_text",
    args: { input: params.input, output: params.output, format: params.format },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Counts reported by a PDF → Word conversion run. */
export interface WordResult {
  /** Absolute path of the written .docx file. */
  output: string;
  /** Number of pages processed. */
  pageCount: number;
  /** Total text characters written. */
  charCount: number;
}

export interface PdfToWordParams {
  /** Absolute path of the PDF to read. */
  input: string;
  /** Absolute destination path for the .docx file. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Extracts a PDF's text layer into a Word (.docx) document (desktop only). */
export function pdfToWord(params: PdfToWordParams): Promise<WordResult> {
  return runPdfCommand<WordResult>({
    command: "pdf_to_word",
    args: { input: params.input, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** OCR output: a searchable PDF (`pdf`) or a plain-text file (`text`). */
export type OcrMode = "pdf" | "text";

/** Counts reported by an OCR run. */
export interface OcrResult {
  /** Absolute path of the written file. */
  output: string;
  /** Number of pages processed. */
  pageCount: number;
}

export interface OcrPdfParams {
  /** Absolute path of the (typically scanned) PDF to OCR. */
  input: string;
  /** Absolute destination path for the searchable PDF or text file. */
  output: string;
  /** Tesseract language code (e.g. `eng`, `ces`, `deu`). */
  lang: string;
  /** Whether to produce a searchable PDF or extract plain text. */
  mode: OcrMode;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/**
 * Runs OCR over a PDF via the native Pdfium + Tesseract pipeline, producing a
 * searchable PDF or a text file (desktop only). Requires Tesseract to be
 * installed on the system PATH (or bundled with the app).
 */
export function ocrPdf(params: OcrPdfParams): Promise<OcrResult> {
  return runPdfCommand<OcrResult>({
    command: "pdf_ocr",
    args: {
      input: params.input,
      output: params.output,
      lang: params.lang,
      mode: params.mode,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Returns the number of pages in a PDF (desktop only). */
export async function pdfPageCount(input: string): Promise<number> {
  if (!isTauriRuntime()) {
    throw new Error("PDF operations are only available in the desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<number>("pdf_page_count", { input });
}

export interface OrganizePdfParams {
  /** Absolute path of the PDF to organise. */
  input: string;
  /** Absolute destination path for the organised document. */
  output: string;
  /** Ordered 1-based page numbers to keep (covers delete/extract/rearrange). */
  order: number[];
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/**
 * Rewrites a PDF keeping only `order` (in that order), returning the output
 * path. A subset deletes/extracts pages; a permutation rearranges them.
 */
export function organizePdf(params: OrganizePdfParams): Promise<string> {
  return runPdfCommand<string>({
    command: "pdf_organize",
    args: { input: params.input, output: params.output, order: params.order },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
