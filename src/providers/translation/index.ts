export * from "./types";
export * from "./registry";
export * from "./providers/base-provider";
export * from "./providers/mock-provider";
export * from "./providers/deepl-provider";
export * from "./providers/openai-provider";
export * from "./providers/google-provider";
export * from "./providers/libretranslate-provider";

import { translationRegistry } from "./registry";
import { MockTranslationProvider } from "./providers/mock-provider";

/** Register the providers available at startup. Real backends are added once configured. */
export function bootstrapTranslationProviders(): void {
  translationRegistry.register(new MockTranslationProvider());
}
