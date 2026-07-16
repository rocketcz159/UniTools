import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import { ok, err, type Result } from "@/types";

export interface LibreTranslateConfig {
  endpoint: string;
  apiKey?: string;
}

/**
 * Open-source, self-hostable translation backend. A good default because it can
 * run fully offline against a local server.
 */
export class LibreTranslateProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "libretranslate",
    name: "LibreTranslate",
    requiresApiKey: false,
    offline: true,
  };

  constructor(private readonly config: LibreTranslateConfig) {
    super();
  }

  isConfigured(): boolean {
    return Boolean(this.config.endpoint);
  }

  async translate(
    request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    if (!this.isConfigured()) return this.notConfigured();
    try {
      const res = await fetch(`${this.config.endpoint}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: request.text,
          source: request.source,
          target: request.target,
          format: request.format === "html" ? "html" : "text",
          api_key: this.config.apiKey,
        }),
        signal: request.signal,
      });
      if (!res.ok) {
        return err({
          code: "provider/http-error",
          message: `LibreTranslate returned ${res.status}`,
        });
      }
      const data = (await res.json()) as {
        translatedText: string;
        detectedLanguage?: { language: string };
      };
      return ok({
        text: data.translatedText,
        detectedSource: data.detectedLanguage?.language,
        provider: this.info.id,
      });
    } catch (cause) {
      return err({
        code: "provider/network",
        message: "Failed to reach LibreTranslate.",
        cause,
      });
    }
  }
}
