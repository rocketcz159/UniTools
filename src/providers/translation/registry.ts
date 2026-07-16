import type { TranslationProvider } from "./types";
import { createToken } from "@/core/di/container";

/** DI token used to resolve the active translation provider anywhere in the app. */
export const TRANSLATION_PROVIDER =
  createToken<TranslationProvider>("TranslationProvider");

/**
 * Keeps track of all known translation providers and which one is active.
 * The UI binds to this registry so users can switch backends at runtime.
 */
export class TranslationProviderRegistry {
  private readonly providers = new Map<string, TranslationProvider>();
  private activeId?: string;

  register(provider: TranslationProvider): void {
    this.providers.set(provider.info.id, provider);
    if (!this.activeId) this.activeId = provider.info.id;
  }

  list(): TranslationProvider[] {
    return [...this.providers.values()];
  }

  setActive(id: string): void {
    if (!this.providers.has(id)) {
      throw new Error(`Unknown translation provider: ${id}`);
    }
    this.activeId = id;
  }

  getActive(): TranslationProvider | undefined {
    return this.activeId ? this.providers.get(this.activeId) : undefined;
  }
}

export const translationRegistry = new TranslationProviderRegistry();
