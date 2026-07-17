import { BaseAIProvider } from "./base-ai-provider";
import type {
  AIProviderInfo,
  ChatRequest,
  ExtractTablesRequest,
  SummarizeRequest,
} from "../types";
import { ok, err, type Result } from "@/types";
import { useSettingsStore } from "@/store/settings-store";
import {
  chatOverDocument,
  extractTables,
  summarizeText,
  type AiBackendConfig,
  type ChatTurn,
} from "@/services/ai/ai-service";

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
      chat: true,
      ocr: false,
      extractTables: true,
      search: false,
      imageToText: false,
    },
  };

  isConfigured(): boolean {
    const settings = useSettingsStore.getState();
    if (!settings.aiModel) return false;
    return settings.aiKeySet || isLocalEndpoint(settings.aiEndpoint);
  }

  private backendConfig(): AiBackendConfig {
    const settings = useSettingsStore.getState();
    // The API key is resolved from the OS keychain in Rust, so it is never
    // included here.
    return {
      provider: "openai",
      endpoint: settings.aiEndpoint,
      model: settings.aiModel,
    };
  }

  async summarize(req: SummarizeRequest): Promise<Result<string>> {
    if (!this.isConfigured()) return this.notConfigured();
    try {
      const output = await summarizeText({
        config: this.backendConfig(),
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

  async chat(req: ChatRequest): Promise<Result<string>> {
    if (!this.isConfigured()) return this.notConfigured();
    try {
      const messages: ChatTurn[] = req.messages
        .filter((message) => message.role !== "system")
        .map((message) => ({
          role: message.role as "user" | "assistant",
          content: message.content,
        }));
      const output = await chatOverDocument({
        config: this.backendConfig(),
        messages,
        context: req.context,
        language: req.language,
        signal: req.signal,
      });
      return ok(output.text);
    } catch (cause) {
      return err({
        code: "provider/chat",
        message: cause instanceof Error ? cause.message : "Chat failed.",
        cause,
      });
    }
  }

  async extractTables(req: ExtractTablesRequest): Promise<Result<string>> {
    if (!this.isConfigured()) return this.notConfigured();
    try {
      const output = await extractTables({
        config: this.backendConfig(),
        text: req.text,
        signal: req.signal,
      });
      return ok(output.csv);
    } catch (cause) {
      return err({
        code: "provider/extract-tables",
        message:
          cause instanceof Error ? cause.message : "Table extraction failed.",
        cause,
      });
    }
  }
}
