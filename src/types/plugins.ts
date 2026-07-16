import type { ToolCategory, ToolDescriptor } from "./tools";

/** Static, serialisable metadata describing a plugin. */
export interface PluginManifest {
  /** Unique id, e.g. "pdf-plugin". */
  id: string;
  name: string;
  version: string;
  description: string;
  /** The sidebar category this plugin owns (if any). */
  category?: ToolCategory;
  /** Ids of other plugins that must be registered first. */
  dependencies?: string[];
}

/**
 * The surface a plugin uses to contribute functionality to the host during
 * registration. Kept intentionally small so plugins stay decoupled from the shell.
 */
export interface PluginContext {
  /** Register a user-facing tool. */
  registerTool: (tool: ToolDescriptor) => void;
  /** Register any service/provider into the DI container. */
  registerService: <T>(token: symbol, factory: () => T) => void;
  /** Structured logger scoped to the plugin. */
  logger: PluginLogger;
}

export interface PluginLogger {
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, ...args: unknown[]) => void;
}

/**
 * A UniTools plugin. Each feature module (pdf, image, translate, …) ships one.
 * Plugins are pure: `setup` only *describes* contributions; it must not perform
 * side effects such as network or filesystem access.
 */
export interface Plugin {
  manifest: PluginManifest;
  setup: (context: PluginContext) => void | Promise<void>;
}
