import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import type { Result } from "@/types";

export interface DeepLConfig {
  apiKey?: string;
  /** Free tier uses api-free.deepl.com, Pro uses api.deepl.com. */
  plan?: "free" | "pro";
}

/**
 * DeepL backend. High quality for CS<->EN. Implementation is intentionally a
 * thin, well-typed stub: the network call is wired in a future phase behind the
 * Tauri HTTP client to avoid exposing the key to the webview.
 */
export class DeepLProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "deepl",
    name: "DeepL",
    requiresApiKey: true,
    offline: false,
  };

  constructor(private readonly config: DeepLConfig = {}) {
    super();
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  async translate(
    _request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    if (!this.isConfigured()) return this.notConfigured();
    // Phase 2: perform the request via the Rust HTTP client.
    return this.notConfigured();
  }
}
