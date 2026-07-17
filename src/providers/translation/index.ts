export * from "./types";
export * from "./registry";
export * from "./config";
export * from "./providers/base-provider";
export * from "./providers/mock-provider";
export * from "./providers/deepl-provider";
export * from "./providers/openai-provider";
export * from "./providers/google-provider";
export * from "./providers/libretranslate-provider";

import { translationRegistry } from "./registry";
import { MockTranslationProvider } from "./providers/mock-provider";
import { MyMemoryProvider } from "./providers/mymemory-provider";
import { OllamaProvider } from "./providers/ollama-provider";
import { DeepLProvider } from "./providers/deepl-provider";
import { LibreTranslateProvider } from "./providers/libretranslate-provider";
import { useSettingsStore } from "@/store/settings-store";

/**
 * Register the translation backends and activate the one saved in Settings.
 * Backends read their live configuration (endpoints, model, API keys) from the
 * settings store at call time, so switching or reconfiguring takes effect
 * immediately without re-registering.
 */
export function bootstrapTranslationProviders(): void {
  translationRegistry.register(new MyMemoryProvider());
  translationRegistry.register(new OllamaProvider());
  translationRegistry.register(new DeepLProvider());
  translationRegistry.register(new LibreTranslateProvider());
  translationRegistry.register(new MockTranslationProvider());

  const savedId = useSettingsStore.getState().translationProviderId;
  if (translationRegistry.list().some((provider) => provider.info.id === savedId)) {
    translationRegistry.setActive(savedId);
  }
}
