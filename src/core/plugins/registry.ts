import type {
  Plugin,
  PluginContext,
  PluginLogger,
  ToolDescriptor,
} from "@/types";
import { container, type ServiceToken } from "@/core/di/container";

/**
 * Central registry that loads plugins, runs their `setup`, and aggregates the
 * tools they contribute. The shell (sidebar, dashboard, router, search) reads
 * exclusively from here, so the feature set is fully data-driven.
 */
export class PluginRegistry {
  private readonly plugins = new Map<string, Plugin>();
  private readonly tools = new Map<string, ToolDescriptor>();
  private loaded = false;

  private createLogger(pluginId: string): PluginLogger {
    const prefix = `[plugin:${pluginId}]`;
    return {
      info: (m, ...a) => console.info(prefix, m, ...a),
      warn: (m, ...a) => console.warn(prefix, m, ...a),
      error: (m, ...a) => console.error(prefix, m, ...a),
    };
  }

  private createContext(plugin: Plugin): PluginContext {
    return {
      registerTool: (tool) => {
        if (this.tools.has(tool.id)) {
          console.warn(
            `[plugins] duplicate tool id "${tool.id}" from ${plugin.manifest.id}`,
          );
        }
        this.tools.set(tool.id, tool);
      },
      registerService: <T>(token: symbol, factory: () => T) => {
        container.register(token as ServiceToken<T>, factory);
      },
      logger: this.createLogger(plugin.manifest.id),
    };
  }

  /**
   * Load a set of plugins. Dependencies declared in the manifest are resolved
   * with a topological sort so a plugin's services exist before dependents run.
   */
  async load(plugins: Plugin[]): Promise<void> {
    const ordered = this.topoSort(plugins);
    for (const plugin of ordered) {
      if (this.plugins.has(plugin.manifest.id)) continue;
      this.plugins.set(plugin.manifest.id, plugin);
      await plugin.setup(this.createContext(plugin));
    }
    this.loaded = true;
  }

  private topoSort(plugins: Plugin[]): Plugin[] {
    const byId = new Map(plugins.map((p) => [p.manifest.id, p]));
    const visited = new Set<string>();
    const result: Plugin[] = [];

    const visit = (plugin: Plugin, stack: Set<string>) => {
      if (visited.has(plugin.manifest.id)) return;
      if (stack.has(plugin.manifest.id)) {
        throw new Error(
          `Circular plugin dependency detected at "${plugin.manifest.id}"`,
        );
      }
      stack.add(plugin.manifest.id);
      for (const dep of plugin.manifest.dependencies ?? []) {
        const depPlugin = byId.get(dep);
        if (depPlugin) visit(depPlugin, stack);
        else console.warn(`[plugins] missing dependency "${dep}"`);
      }
      stack.delete(plugin.manifest.id);
      visited.add(plugin.manifest.id);
      result.push(plugin);
    };

    for (const plugin of plugins) visit(plugin, new Set());
    return result;
  }

  isLoaded(): boolean {
    return this.loaded;
  }

  getPlugins(): Plugin[] {
    return [...this.plugins.values()];
  }

  getTools(): ToolDescriptor[] {
    return [...this.tools.values()];
  }

  getTool(id: string): ToolDescriptor | undefined {
    return this.tools.get(id);
  }

  getToolsByCategory(category: ToolDescriptor["category"]): ToolDescriptor[] {
    return this.getTools().filter((t) => t.category === category);
  }

  getFeaturedTools(): ToolDescriptor[] {
    return this.getTools().filter((t) => t.featured);
  }
}

export const pluginRegistry = new PluginRegistry();
