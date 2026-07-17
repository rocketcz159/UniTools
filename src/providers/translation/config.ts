import { useSettingsStore } from "@/store/settings-store";
import { ok, err, type Result } from "@/types";
import type { TranslateBackendConfig } from "@/services/translation/translation-service";

/**
 * Resolves the native backend configuration for a translation provider from the
 * live settings store. Centralising this keeps every caller — the text and
 * document translation tools and each provider — in sync, and returns a clear
 * "not configured" error when a required endpoint/model/key is missing.
 */
export function resolveTranslateConfig(
  providerId: string,
): Result<TranslateBackendConfig> {
  const settings = useSettingsStore.getState();

  switch (providerId) {
    case "mymemory":
      return ok({ provider: "mymemory" });
    case "ollama":
      if (!settings.ollamaModel) {
        return err({
          code: "provider/not-configured",
          message: "Set an Ollama model in Settings (e.g. llama3.1).",
        });
      }
      return ok({
        provider: "ollama",
        endpoint: settings.ollamaEndpoint,
        model: settings.ollamaModel,
      });
    case "deepl":
      if (!settings.deeplKeySet) {
        return err({
          code: "provider/not-configured",
          message: "DeepL is not configured. Add an API key in Settings.",
        });
      }
      // The API key is resolved from the OS keychain in Rust, so it is never
      // included here.
      return ok({
        provider: "deepl",
        plan: settings.deeplPlan,
      });
    case "libretranslate":
      if (!settings.libreEndpoint) {
        return err({
          code: "provider/not-configured",
          message: "Set the LibreTranslate server URL in Settings.",
        });
      }
      // An optional API key is resolved from the keychain in Rust.
      return ok({
        provider: "libretranslate",
        endpoint: settings.libreEndpoint,
      });
    default:
      return err({
        code: "provider/not-configured",
        message: `Unknown translation provider: ${providerId}.`,
      });
  }
}
