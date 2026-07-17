import { lazy } from "react";
import {
  Combine,
  Scissors,
  Table,
  FileJson,
  FileCode,
  FileCode2,
  FileText,
} from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

const CsvJsonPage = lazy(() => import("./pages/CsvJsonPage"));
const CsvXmlPage = lazy(() => import("./pages/CsvXmlPage"));
const ExcelMergePage = lazy(() => import("./pages/ExcelMergePage"));
const MarkdownPage = lazy(() => import("./pages/MarkdownPage"));
const TextToolsPage = lazy(() => import("./pages/TextToolsPage"));
const WordMergePage = lazy(() => import("./pages/WordMergePage"));
const WordSplitPage = lazy(() => import("./pages/WordSplitPage"));

const tools: ToolDescriptor[] = [
  {
    id: "doc.word-merge",
    title: "Word merge",
    description: "Combine multiple Word documents.",
    category: "documents",
    icon: Combine,
    route: "/documents/word-merge",
    accepts: ["document"],
    keywords: ["word", "docx", "merge", "combine"],
    status: "available",
    component: WordMergePage,
  },
  {
    id: "doc.word-split",
    title: "Word split",
    description: "Split a Word document into sections.",
    category: "documents",
    icon: Scissors,
    route: "/documents/word-split",
    accepts: ["document"],
    keywords: ["word", "docx", "split", "sections", "headings"],
    status: "available",
    component: WordSplitPage,
  },
  {
    id: "doc.excel-merge",
    title: "Excel merge",
    description: "Combine sheets from multiple workbooks.",
    category: "documents",
    icon: Table,
    route: "/documents/excel-merge",
    accepts: ["spreadsheet"],
    keywords: ["excel", "xlsx", "merge", "workbook"],
    status: "available",
    component: ExcelMergePage,
  },
  {
    id: "doc.csv",
    title: "CSV ⇄ JSON",
    description: "Convert CSV to JSON and back.",
    category: "documents",
    icon: FileJson,
    route: "/documents/csv",
    accepts: ["spreadsheet", "text"],
    keywords: ["json", "csv", "convert"],
    status: "available",
    component: CsvJsonPage,
  },
  {
    id: "doc.xml",
    title: "CSV ⇄ XML",
    description: "Convert CSV to structured XML and back.",
    category: "documents",
    icon: FileCode2,
    route: "/documents/xml",
    accepts: ["spreadsheet", "text"],
    keywords: ["xml", "csv", "convert"],
    status: "available",
    component: CsvXmlPage,
  },
  {
    id: "doc.markdown",
    title: "Markdown ⇄ HTML",
    description: "Convert Markdown to HTML and back.",
    category: "documents",
    icon: FileCode,
    route: "/documents/markdown",
    accepts: ["text"],
    keywords: ["markdown", "md", "html", "convert"],
    status: "available",
    component: MarkdownPage,
  },
  {
    id: "doc.txt",
    title: "Text tools",
    description: "Line endings, whitespace, BOM and tab cleanup.",
    category: "documents",
    icon: FileText,
    route: "/documents/txt",
    accepts: ["text"],
    keywords: ["text", "line endings", "whitespace", "cleanup"],
    status: "available",
    component: TextToolsPage,
  },
];

export const documentPlugin: Plugin = {
  manifest: {
    id: "document-plugin",
    name: "Document Tools",
    version: "0.1.0",
    description: "Work with Word, Excel, CSV, JSON, XML and Markdown.",
    category: "documents",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
