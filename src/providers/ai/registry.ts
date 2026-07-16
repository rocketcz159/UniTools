import type { AIProvider } from "./types";
import { createToken } from "@/core/di/container";

export const AI_PROVIDER = createToken<AIProvider>("AIProvider");

/** Tracks available AI backends and the active selection. Mirrors the translation registry. */
export class AIProviderRegistry {
  private readonly providers = new Map<string, AIProvider>();
  private activeId?: string;

  register(provider: AIProvider): void {
    this.providers.set(provider.info.id, provider);
    if (!this.activeId) this.activeId = provider.info.id;
  }

  list(): AIProvider[] {
    return [...this.providers.values()];
  }

  setActive(id: string): void {
    if (!this.providers.has(id)) throw new Error(`Unknown AI provider: ${id}`);
    this.activeId = id;
  }

  getActive(): AIProvider | undefined {
    return this.activeId ? this.providers.get(this.activeId) : undefined;
  }
}

export const aiRegistry = new AIProviderRegistry();
