import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import type { Result } from "@/types";

export interface GoogleConfig {
  apiKey?: string;
}

/** Google Cloud Translation backend. Broad language coverage. */
export class GoogleProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "google",
    name: "Google Translate",
    requiresApiKey: true,
    offline: false,
  };

  constructor(private readonly config: GoogleConfig = {}) {
    super();
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  async translate(
    _request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    if (!this.isConfigured()) return this.notConfigured();
    // Phase 2: call the v2 translate endpoint via the Rust HTTP client.
    return this.notConfigured();
  }
}
