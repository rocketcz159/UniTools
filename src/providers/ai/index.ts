export * from "./types";
export * from "./registry";
export * from "./providers/base-ai-provider";
export * from "./providers/openai-provider";

import { aiRegistry } from "./registry";
import { OpenAIProvider } from "./providers/openai-provider";
import { useSettingsStore } from "@/store/settings-store";

/**
 * Register the AI backends and activate the one saved in Settings. Backends
 * read their live configuration (endpoint, model, API key) from the settings
 * store at call time, so switching or reconfiguring takes effect immediately.
 */
export function bootstrapAiProviders(): void {
  aiRegistry.register(new OpenAIProvider());

  const savedId = useSettingsStore.getState().aiProviderId;
  if (aiRegistry.list().some((provider) => provider.info.id === savedId)) {
    aiRegistry.setActive(savedId);
  }
}
