import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import type { Result } from "@/types";

export interface OpenAIConfig {
  apiKey?: string;
  model?: string;
}

/**
 * LLM-backed translation. Excels at preserving tone, formatting and structure
 * (lists/tables) because we can prompt it explicitly. Shares the AI credentials
 * with the future AI features (summaries, chat-over-document).
 */
export class OpenAIProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "openai",
    name: "OpenAI",
    requiresApiKey: true,
    offline: false,
  };

  constructor(private readonly config: OpenAIConfig = {}) {
    super();
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey);
  }

  async translate(
    _request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    if (!this.isConfigured()) return this.notConfigured();
    // Phase 2: call the chat completions endpoint via the Rust HTTP client.
    return this.notConfigured();
  }
}
