import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import { ok, err, type Result } from "@/types";
import { translateText } from "@/services/translation/translation-service";
import { resolveTranslateConfig } from "../config";

/**
 * Free, keyless online translation (MyMemory). The zero-setup default so
 * translation works for any user out of the box — no server, no key. It is
 * online and rate-limited; Ollama (offline) and DeepL (quality) are the
 * upgrades configured in Settings.
 */
export class MyMemoryProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "mymemory",
    name: "Free online (MyMemory)",
    requiresApiKey: false,
    offline: false,
  };

  async translate(
    request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    const config = resolveTranslateConfig(this.info.id);
    if (!config.ok) return config;
    try {
      const output = await translateText({
        config: config.value,
        text: request.text,
        source: request.source,
        target: request.target,
        format: request.format,
        onProgress: (ratio) => request.onProgress?.({ ratio }),
        signal: request.signal,
      });
      return ok({
        text: output.text,
        detectedSource: output.detectedSource ?? undefined,
        provider: this.info.id,
      });
    } catch (cause) {
      return err({
        code: "provider/translate",
        message: cause instanceof Error ? cause.message : "Translation failed.",
        cause,
      });
    }
  }
}
