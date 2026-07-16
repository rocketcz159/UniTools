import type { ID } from "./common";

/** High level classification used to suggest relevant tools on drop. */
export type FileKind =
  | "pdf"
  | "image"
  | "document"
  | "spreadsheet"
  | "presentation"
  | "text"
  | "archive"
  | "unknown";

/**
 * A file the user has brought into the app (via drag & drop, picker or history).
 * Note: in the Tauri runtime `path` is an absolute filesystem path. In the browser
 * dev environment it may be a synthetic path derived from the `File` object.
 */
export interface ManagedFile {
  id: ID;
  name: string;
  path: string;
  /** Lowercased extension without the dot, e.g. "pdf". */
  extension: string;
  kind: FileKind;
  /** Size in bytes, when known. */
  size?: number;
  mimeType?: string;
  addedAt: number;
}

/** Maps a file extension to its high level {@link FileKind}. */
export const EXTENSION_KIND: Record<string, FileKind> = {
  pdf: "pdf",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  bmp: "image",
  tiff: "image",
  tif: "image",
  gif: "image",
  heic: "image",
  doc: "document",
  docx: "document",
  odt: "document",
  rtf: "document",
  xls: "spreadsheet",
  xlsx: "spreadsheet",
  csv: "spreadsheet",
  ods: "spreadsheet",
  ppt: "presentation",
  pptx: "presentation",
  txt: "text",
  md: "text",
  markdown: "text",
  json: "text",
  xml: "text",
  html: "text",
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",
};

export function classifyExtension(extension: string): FileKind {
  return EXTENSION_KIND[extension.toLowerCase()] ?? "unknown";
}
