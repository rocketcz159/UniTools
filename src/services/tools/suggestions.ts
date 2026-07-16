import { pluginRegistry } from "@/core/plugins/registry";
import type { FileKind, ManagedFile, ToolDescriptor } from "@/types";

/**
 * Given a set of files, suggest the tools that best fit them. This powers the
 * "drop a file → pick an action" flow. Tools are ranked by how many of the
 * dropped file kinds they accept and whether they are already available.
 */
export function suggestToolsForFiles(files: ManagedFile[]): ToolDescriptor[] {
  if (files.length === 0) return [];
  const kinds = new Set<FileKind>(files.map((f) => f.kind));

  const scored = pluginRegistry
    .getTools()
    .map((tool) => {
      const matches = tool.accepts.filter((k) => kinds.has(k)).length;
      return { tool, matches };
    })
    .filter((entry) => entry.matches > 0)
    .sort((a, b) => {
      // Available tools first, then by match strength, then featured.
      const availA = a.tool.status !== "planned" ? 1 : 0;
      const availB = b.tool.status !== "planned" ? 1 : 0;
      if (availA !== availB) return availB - availA;
      if (a.matches !== b.matches) return b.matches - a.matches;
      return Number(b.tool.featured ?? false) - Number(a.tool.featured ?? false);
    });

  return scored.map((s) => s.tool);
}
