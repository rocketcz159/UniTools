import { lazy } from "react";
import { Languages, FileText } from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";
import { bootstrapTranslationProviders } from "@/providers/translation";

const TranslatePage = lazy(() => import("./pages/TranslatePage"));
const TranslateDocumentPage = lazy(() => import("./pages/TranslateDocumentPage"));

const tools: ToolDescriptor[] = [
  {
    id: "translate.text",
    title: "Translate",
    description: "Smart CS ⇄ EN translation with auto-detect.",
    category: "translation",
    icon: Languages,
    route: "/translation/text",
    accepts: ["text", "document"],
    keywords: ["translate", "překlad", "deepl", "ollama", "libretranslate"],
    featured: true,
    status: "available",
    component: TranslatePage,
  },
  {
    id: "translate.document",
    title: "Translate document",
    description: "Translate files while preserving formatting.",
    category: "translation",
    icon: FileText,
    route: "/translation/document",
    accepts: ["document", "pdf", "text"],
    keywords: ["translate", "document", "docx", "pdf", "překlad", "dokument"],
    status: "available",
    component: TranslateDocumentPage,
  },
];

export const translatePlugin: Plugin = {
  manifest: {
    id: "translate-plugin",
    name: "Translation",
    version: "0.1.0",
    description: "Provider-agnostic translation (Ollama, DeepL, LibreTranslate).",
    category: "translation",
  },
  setup: ({ registerTool, logger }) => {
    bootstrapTranslationProviders();
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
