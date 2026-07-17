import {
  LayoutDashboard,
  FileText,
  Image,
  Files,
  Languages,
  Archive,
  Repeat,
  Sparkles,
  Settings,
  Info,
  type LucideIcon,
} from "lucide-react";
import type { ToolCategory } from "@/types";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  route: string;
  /** Links to a plugin category so the sidebar count stays data-driven. */
  category?: ToolCategory;
}

export interface NavSection {
  id: string;
  label?: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: "main",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        route: "/",
      },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    items: [
      {
        id: "pdf",
        label: "PDF",
        icon: FileText,
        route: "/pdf",
        category: "pdf",
      },
      {
        id: "images",
        label: "Images",
        icon: Image,
        route: "/images",
        category: "images",
      },
      {
        id: "documents",
        label: "Documents",
        icon: Files,
        route: "/documents",
        category: "documents",
      },
      {
        id: "translation",
        label: "Translation",
        icon: Languages,
        route: "/translation",
        category: "translation",
      },
      {
        id: "compression",
        label: "Compression",
        icon: Archive,
        route: "/compression",
        category: "compression",
      },
      {
        id: "conversion",
        label: "Conversion",
        icon: Repeat,
        route: "/conversion",
        category: "conversion",
      },
      {
        id: "ai",
        label: "AI",
        icon: Sparkles,
        route: "/ai",
        category: "ai",
      },
    ],
  },
  {
    id: "system",
    items: [
      { id: "settings", label: "Settings", icon: Settings, route: "/settings" },
      { id: "about", label: "About", icon: Info, route: "/about" },
    ],
  },
];

export const CATEGORY_META: Record<
  ToolCategory,
  { label: string; description: string }
> = {
  pdf: {
    label: "PDF",
    description: "Merge, split, compress, organise and secure PDF documents.",
  },
  images: {
    label: "Images",
    description: "Compress, resize, crop, rotate and convert images.",
  },
  documents: {
    label: "Documents",
    description: "Work with Word, Excel, CSV, JSON, XML and Markdown files.",
  },
  translation: {
    label: "Translation",
    description: "Provider-agnostic translation that preserves formatting.",
  },
  compression: {
    label: "Compression",
    description: "Create and extract ZIP, RAR, 7Z, TAR and GZIP archives.",
  },
  conversion: {
    label: "Conversion",
    description: "Convert between PDF, Office formats, images and text.",
  },
  ai: {
    label: "AI",
    description: "Summaries, chat-over-document and more with your chosen model.",
  },
};
