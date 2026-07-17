import type {
  AIProvider,
  AIProviderInfo,
  ChatRequest,
  ExtractTablesRequest,
  OcrRequest,
  SummarizeRequest,
} from "../types";
import { err, type Result } from "@/types";

/**
 * Shared skeleton for AI providers. Concrete providers override the operations
 * they support; unsupported capabilities degrade gracefully to a friendly
 * error so features can query {@link AIProviderInfo.capabilities} and hide UI.
 */
export abstract class BaseAIProvider implements AIProvider {
  abstract readonly info: AIProviderInfo;

  isConfigured(): boolean {
    return true;
  }

  abstract summarize(req: SummarizeRequest): Promise<Result<string>>;

  async chat(_req: ChatRequest): Promise<Result<string>> {
    return this.notSupported("chat");
  }

  async ocr(_req: OcrRequest): Promise<Result<string>> {
    return this.notSupported("OCR");
  }

  async extractTables(_req: ExtractTablesRequest): Promise<Result<string>> {
    return this.notSupported("table extraction");
  }

  protected notConfigured(): Result<string> {
    return err({
      code: "provider/not-configured",
      message: `${this.info.name} is not configured. Add an API key or a local server URL in Settings.`,
    });
  }

  protected notSupported(capability: string): Result<string> {
    return err({
      code: "provider/not-supported",
      message: `${this.info.name} does not support ${capability} yet.`,
    });
  }
}
