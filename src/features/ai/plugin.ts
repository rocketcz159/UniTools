import { lazy } from "react";
import { FileText, MessageSquare, Table } from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";
import { bootstrapAiProviders } from "@/providers/ai";

const SummarizePage = lazy(() => import("./pages/SummarizePage"));
const ChatPage = lazy(() => import("./pages/ChatPage"));
const ExtractTablesPage = lazy(() => import("./pages/ExtractTablesPage"));

const tools: ToolDescriptor[] = [
  {
    id: "ai.summarize",
    title: "Summarize",
    description: "Condense long text into a short, faithful summary.",
    category: "ai",
    icon: FileText,
    route: "/ai/summarize",
    accepts: ["text", "document"],
    keywords: ["summary", "summarize", "shrnutí", "tldr", "abstract", "gpt", "ollama"],
    featured: true,
    status: "available",
    component: SummarizePage,
  },
  {
    id: "ai.chat",
    title: "Chat over document",
    description: "Ask questions about a document and get grounded answers.",
    category: "ai",
    icon: MessageSquare,
    route: "/ai/chat",
    accepts: ["text", "document", "pdf"],
    keywords: ["chat", "ask", "questions", "qa", "conversation"],
    featured: true,
    status: "available",
    component: ChatPage,
  },
  {
    id: "ai.extract-tables",
    title: "Extract tables",
    description: "Pull structured tables out of text into CSV.",
    category: "ai",
    icon: Table,
    route: "/ai/extract-tables",
    accepts: ["text", "document"],
    keywords: ["tables", "extract", "csv", "structured", "table"],
    status: "available",
    component: ExtractTablesPage,
  },
];

export const aiPlugin: Plugin = {
  manifest: {
    id: "ai-plugin",
    name: "AI",
    version: "0.1.0",
    description: "AI-powered summaries and document intelligence (OpenAI-compatible).",
    category: "ai",
  },
  setup: ({ registerTool, logger }) => {
    bootstrapAiProviders();
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
