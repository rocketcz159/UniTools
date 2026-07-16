import type {
  Language,
  TranslateRequest,
  TranslateResponse,
  TranslationProvider,
  TranslationProviderInfo,
} from "../types";
import type { Result } from "@/types";
import { err } from "@/types";

/** Languages guaranteed to be supported by every provider in v1. */
export const CORE_LANGUAGES: Language[] = [
  { code: "auto", label: "Detect language" },
  { code: "cs", label: "Čeština" },
  { code: "en", label: "English" },
];

/**
 * Shared skeleton for translation providers. Concrete providers override
 * {@link translate} and (optionally) {@link listLanguages}. This removes
 * boilerplate and keeps the implementations focused (DRY).
 */
export abstract class BaseTranslationProvider implements TranslationProvider {
  abstract readonly info: TranslationProviderInfo;

  isConfigured(): boolean {
    return true;
  }

  async listLanguages(): Promise<Language[]> {
    return CORE_LANGUAGES;
  }

  abstract translate(
    request: TranslateRequest,
  ): Promise<Result<TranslateResponse>>;

  protected notConfigured(): Result<TranslateResponse> {
    return err({
      code: "provider/not-configured",
      message: `${this.info.name} is not configured. Add an API key in Settings.`,
    });
  }
}
