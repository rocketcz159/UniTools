import { BaseAIProvider } from "./base-ai-provider";
import type { AIProviderInfo, SummarizeRequest } from "../types";
import { ok, err, type Result } from "@/types";
import { useSettingsStore } from "@/store/settings-store";
import { summarizeText } from "@/services/ai/ai-service";

/** True when an endpoint points at a local server (which needs no API key). */
function isLocalEndpoint(endpoint: string): boolean {
  return /127\.0\.0\.1|localhost|\[::1\]/.test(endpoint);
}

/**
 * OpenAI-compatible backend. A single chat completions protocol covers hosted
 * OpenAI, a local Ollama server (`http://127.0.0.1:11434/v1`), LM Studio and
 * any other compatible endpoint — configured in Settings. The actual HTTP call
 * happens in Rust to keep keys off the frontend and dodge CORS on local servers.
 */
export class OpenAIProvider extends BaseAIProvider {
  readonly info: AIProviderInfo = {
    id: "openai",
    name: "OpenAI-compatible",
    requiresApiKey: true,
    offline: false,
    capabilities: {
      summarize: true,
      chat: false,
      ocr: false,
      extractTables: false,
      search: false,
      imageToText: false,
    },
  };

  isConfigured(): boolean {
    const settings = useSettingsStore.getState();
    if (!settings.aiModel) return false;
    return Boolean(settings.aiApiKey) || isLocalEndpoint(settings.aiEndpoint);
  }

  async summarize(req: SummarizeRequest): Promise<Result<string>> {
    if (!this.isConfigured()) return this.notConfigured();
    const settings = useSettingsStore.getState();
    try {
      const output = await summarizeText({
        config: {
          provider: "openai",
          endpoint: settings.aiEndpoint,
          model: settings.aiModel,
          apiKey: settings.aiApiKey,
        },
        text: req.text,
        length: req.length,
        language: req.language,
        onProgress: (ratio) => req.onProgress?.({ ratio }),
        signal: req.signal,
      });
      return ok(output.text);
    } catch (cause) {
      return err({
        code: "provider/summarize",
        message: cause instanceof Error ? cause.message : "Summarization failed.",
        cause,
      });
    }
  }
}
