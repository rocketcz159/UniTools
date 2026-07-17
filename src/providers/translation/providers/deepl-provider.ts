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
 * DeepL backend — the highest-quality option for CS<->EN and the default for
 * documents. Requires an API key, which is read from Settings and sent only to
 * the Rust HTTP client (never exposed to the webview).
 */
export class DeepLProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "deepl",
    name: "DeepL",
    requiresApiKey: true,
    offline: false,
  };

  isConfigured(): boolean {
    return Boolean(useSettingsStore.getState().deeplApiKey);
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
