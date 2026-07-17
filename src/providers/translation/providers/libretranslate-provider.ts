import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import { ok, err, type Result } from "@/types";
import { useSettingsStore } from "@/store/settings-store";
import { translateText } from "@/services/translation/translation-service";
import { resolveTranslateConfig } from "../config";

/**
 * Open-source, self-hostable translation backend. A lightweight, CPU-only
 * option that runs fully offline against a local server. The HTTP call is made
 * in Rust to avoid CORS on the local endpoint.
 */
export class LibreTranslateProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "libretranslate",
    name: "LibreTranslate",
    requiresApiKey: false,
    offline: true,
  };

  isConfigured(): boolean {
    return Boolean(useSettingsStore.getState().libreEndpoint);
  }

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
