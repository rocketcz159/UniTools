import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { FileKind } from "./files";

/** Top level navigation categories shown in the sidebar. */
export type ToolCategory =
  | "pdf"
  | "images"
  | "documents"
  | "translation"
  | "compression"
  | "conversion"
  | "ai";

/**
 * A single user-facing capability (e.g. "Merge PDF"). Tools are contributed
 * by plugins and aggregated by the {@link PluginRegistry}. The UI (dashboard,
 * search palette, drop suggestions) is generated entirely from these descriptors,
 * so adding a tool never requires touching the shell.
 */
export interface ToolDescriptor {
  /** Globally unique, namespaced id, e.g. "pdf.merge". */
  id: string;
  title: string;
  /** Short one-line description shown on cards and in search. */
  description: string;
  category: ToolCategory;
  icon: LucideIcon;
  /** Route path this tool opens, e.g. "/pdf/merge". */
  route: string;
  /** File kinds this tool can act on — powers drag & drop suggestions. */
  accepts: FileKind[];
  /** Keywords to improve search recall (PowerToys Run style). */
  keywords?: string[];
  /** When true the tool is surfaced on the dashboard "most used" grid. */
  featured?: boolean;
  /** Lifecycle flag for tools that are designed but not yet implemented. */
  status: "available" | "beta" | "planned";
  /** Lazily loaded screen for the tool. */
  component?: ComponentType;
}
