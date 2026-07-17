import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import { ok, err, type Result } from "@/types";
import { useSettingsStore } from "@/store/settings-store";
import { translateText } from "@/services/translation/translation-service";

/**
 * Local LLM backend served by Ollama. Runs fully offline and free once a model
 * is pulled; it follows instructions so it preserves markdown/layout better than
 * classic MT. The actual HTTP call happens in Rust to sidestep CORS on the
 * local server.
 */
export class OllamaProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "ollama",
    name: "Ollama (local)",
    requiresApiKey: false,
    offline: true,
  };

  isConfigured(): boolean {
    return Boolean(useSettingsStore.getState().ollamaModel);
  }

  async translate(
    request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    const settings = useSettingsStore.getState();
    if (!settings.ollamaModel) {
      return err({
        code: "provider/not-configured",
        message: "Set an Ollama model in Settings (e.g. llama3.1).",
      });
    }
    try {
      const output = await translateText({
        config: {
          provider: "ollama",
          endpoint: settings.ollamaEndpoint,
          model: settings.ollamaModel,
        },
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
