import type { Progress, Result } from "@/types";

/** BCP-ish language code or "auto" for automatic detection. */
export type LanguageCode = "auto" | "cs" | "en" | (string & {});

export interface Language {
  code: LanguageCode;
  /** Human readable name in the current UI locale. */
  label: string;
}

export interface TranslateRequest {
  text: string;
  source: LanguageCode;
  target: LanguageCode;
  /**
   * Format hint so providers/pre-processors can preserve structure
   * (paragraphs, lists, tables) instead of flattening to plain text.
   */
  format?: "plain" | "html" | "markdown";
  onProgress?: (progress: Progress) => void;
  signal?: AbortSignal;
}

export interface TranslateResponse {
  text: string;
  detectedSource?: LanguageCode;
  /** Provider that fulfilled the request. */
  provider: string;
}

export interface TranslationProviderInfo {
  id: string;
  name: string;
  /** Whether this provider needs an API key / network. */
  requiresApiKey: boolean;
  /** Works fully offline (e.g. bundled model). */
  offline: boolean;
}

/**
 * Contract every translation backend implements. Swapping DeepL for OpenAI,
 * Google, LibreTranslate or a local model is purely a matter of registering a
 * different implementation — nothing in the UI changes.
 */
export interface TranslationProvider {
  readonly info: TranslationProviderInfo;
  /** Returns true when the provider is ready to use (configured, reachable…). */
  isConfigured(): boolean;
  listLanguages(): Promise<Language[]>;
  translate(request: TranslateRequest): Promise<Result<TranslateResponse>>;
}
