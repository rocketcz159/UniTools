import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native image engine. Every operation is a Rust
 * `#[tauri::command]` invoked here; this module bridges backend progress events
 * into the caller's `onProgress` callback and forwards cancellation.
 *
 * Image work requires the desktop runtime, so calls throw a clear error in the
 * browser preview instead of silently doing nothing.
 */

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "image:progress";

interface RunImageCommandOptions {
  command: string;
  args: Record<string, unknown>;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

async function runImageCommand<TResult>({
  command,
  args,
  jobId,
  onProgress,
  signal,
}: RunImageCommandOptions): Promise<TResult> {
  if (!isTauriRuntime()) {
    throw new Error("Image operations are only available in the desktop app.");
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
    void invoke("image_cancel", { jobId });
  };
  signal?.addEventListener("abort", forwardCancel);

  try {
    return await invoke<TResult>(command, { jobId, ...args });
  } finally {
    unlisten?.();
    signal?.removeEventListener("abort", forwardCancel);
  }
}

/** Output formats the native engine can encode to. */
export type ImageFormat = "png" | "jpeg" | "webp" | "bmp" | "tiff" | "gif";

interface BatchImageParams {
  /** Absolute input image paths. */
  inputs: string[];
  /** Absolute destination directory for the produced files. */
  outputDir: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

export interface ConvertImageParams extends BatchImageParams {
  format: ImageFormat;
  /** JPEG quality (1–100); ignored by lossless formats. */
  quality?: number;
}

/** Converts each image to `format`, returning the created paths. */
export function convertImages(params: ConvertImageParams): Promise<string[]> {
  return runImageCommand<string[]>({
    command: "image_convert",
    args: {
      inputs: params.inputs,
      outputDir: params.outputDir,
      format: params.format,
      quality: params.quality,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** How to resize; `percent` takes precedence over explicit width/height. */
export interface ResizeSpec {
  width?: number;
  height?: number;
  percent?: number;
  keepAspect?: boolean;
}

export interface ResizeImageParams extends BatchImageParams {
  format: ImageFormat;
  quality?: number;
  spec: ResizeSpec;
}

/** Resizes each image per `spec`, returning the created paths. */
export function resizeImages(params: ResizeImageParams): Promise<string[]> {
  return runImageCommand<string[]>({
    command: "image_resize",
    args: {
      inputs: params.inputs,
      outputDir: params.outputDir,
      format: params.format,
      quality: params.quality,
      spec: params.spec,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** A clockwise rotation (multiple of 90°) plus optional mirror flips. */
export interface TransformSpec {
  angle?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
}

export interface TransformImageParams extends BatchImageParams {
  format: ImageFormat;
  quality?: number;
  spec: TransformSpec;
}

/** Rotates and/or flips each image, returning the created paths. */
export function transformImages(params: TransformImageParams): Promise<string[]> {
  return runImageCommand<string[]>({
    command: "image_transform",
    args: {
      inputs: params.inputs,
      outputDir: params.outputDir,
      format: params.format,
      quality: params.quality,
      spec: params.spec,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** A crop rectangle in pixels from the top-left corner. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropImageParams {
  input: string;
  /** Absolute destination path; the format is inferred from its extension. */
  output: string;
  rect: CropRect;
  quality?: number;
  jobId: string;
  signal?: AbortSignal;
}

/** Crops a single image to `rect`, returning the output path. */
export function cropImage(params: CropImageParams): Promise<string> {
  return runImageCommand<string>({
    command: "image_crop",
    args: { input: params.input, output: params.output, rect: params.rect, quality: params.quality },
    jobId: params.jobId,
    signal: params.signal,
  });
}

/** Byte sizes reported after re-encoding one image during compression. */
export interface ImageCompressResult {
  path: string;
  inputBytes: number;
  outputBytes: number;
}

export interface CompressImageParams extends BatchImageParams {
  /** Target quality (1–100); lower means smaller files. */
  quality: number;
}

/** Re-encodes each image at `quality`, returning per-file byte sizes. */
export function compressImages(params: CompressImageParams): Promise<ImageCompressResult[]> {
  return runImageCommand<ImageCompressResult[]>({
    command: "image_compress",
    args: {
      inputs: params.inputs,
      outputDir: params.outputDir,
      quality: params.quality,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

export interface ImageToPdfParams {
  inputs: string[];
  /** Absolute destination path for the produced PDF. */
  output: string;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Bundles images into a single PDF (one page each), returning the path. */
export function imagesToPdf(params: ImageToPdfParams): Promise<string> {
  return runImageCommand<string>({
    command: "image_to_pdf",
    args: { inputs: params.inputs, output: params.output },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Raster output format for exported PDF pages. */
export type RasterFormat = "png" | "jpeg";

export interface PdfToImageParams {
  /** Absolute path of the PDF to rasterise. */
  input: string;
  /** Absolute destination directory for the produced page images. */
  outputDir: string;
  /** Output raster format. */
  format: RasterFormat;
  /** Render resolution in dots per inch (clamped 36–600 by the backend). */
  dpi: number;
  /** JPEG quality (1–100); ignored for PNG. */
  quality?: number;
  jobId: string;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

/** Renders every PDF page to an image at `dpi`, returning the created paths. */
export function pdfToImages(params: PdfToImageParams): Promise<string[]> {
  return runImageCommand<string[]>({
    command: "image_from_pdf",
    args: {
      input: params.input,
      outputDir: params.outputDir,
      format: params.format,
      dpi: params.dpi,
      quality: params.quality,
    },
    jobId: params.jobId,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}

/** Reads an image's pixel dimensions without fully decoding it (desktop only). */
export async function imageDimensions(
  input: string,
): Promise<{ width: number; height: number }> {
  if (!isTauriRuntime()) {
    throw new Error("Image operations are only available in the desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  const [width, height] = await invoke<[number, number]>("image_dimensions", { input });
  return { width, height };
}
