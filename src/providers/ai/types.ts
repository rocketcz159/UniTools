import type { Progress, Result } from "@/types";

/**
 * Capabilities an AI backend may expose. Features query these flags to decide
 * what UI to show, so partially-capable providers degrade gracefully.
 */
export interface AICapabilities {
  summarize: boolean;
  chat: boolean;
  ocr: boolean;
  extractTables: boolean;
  /** Semantic search / embeddings over documents. */
  search: boolean;
  imageToText: boolean;
}

export interface AIProviderInfo {
  id: string;
  name: string;
  requiresApiKey: boolean;
  offline: boolean;
  capabilities: AICapabilities;
}

export interface SummarizeRequest {
  text: string;
  /** Desired length as a rough guide. */
  length?: "short" | "medium" | "long";
  language?: string;
  onProgress?: (p: Progress) => void;
  signal?: AbortSignal;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  /** Optional document context for "chat over document". */
  context?: string;
  /** Desired reply language (`auto` mirrors the question). */
  language?: string;
  signal?: AbortSignal;
}

export interface OcrRequest {
  /** Absolute path to an image or scanned PDF. */
  path: string;
  language?: string;
}

export interface ExtractTablesRequest {
  text: string;
  signal?: AbortSignal;
}

/**
 * The single seam through which every AI feature (summaries, chat-over-doc,
 * OCR, table extraction, semantic search, image-to-text) is delivered. Keeping
 * these behind one interface means the app never hard-codes a vendor.
 */
export interface AIProvider {
  readonly info: AIProviderInfo;
  isConfigured(): boolean;
  summarize(req: SummarizeRequest): Promise<Result<string>>;
  chat(req: ChatRequest): Promise<Result<string>>;
  ocr(req: OcrRequest): Promise<Result<string>>;
  /** Extracts tabular data from text, returning CSV. */
  extractTables(req: ExtractTablesRequest): Promise<Result<string>>;
}
