import { BaseTranslationProvider } from "./base-provider";
import type {
  TranslateRequest,
  TranslateResponse,
  TranslationProviderInfo,
} from "../types";
import { ok, type Result } from "@/types";

/**
 * Offline development provider. Does not really translate; it simulates latency
 * and streams progress so the UI, queue and progress reporting can be built and
 * demonstrated before real backends are connected.
 */
export class MockTranslationProvider extends BaseTranslationProvider {
  readonly info: TranslationProviderInfo = {
    id: "mock",
    name: "Built-in (demo)",
    requiresApiKey: false,
    offline: true,
  };

  async translate(
    request: TranslateRequest,
  ): Promise<Result<TranslateResponse>> {
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, 120));
      request.onProgress?.({ ratio: i / steps });
      if (request.signal?.aborted) break;
    }
    const detected = request.source === "auto" ? "en" : request.source;
    return ok({
      text: request.text,
      detectedSource: detected,
      provider: this.info.id,
    });
  }
}
