import { lazy } from "react";
import {
  FileType2,
  FileSpreadsheet,
  Presentation,
  FileImage,
  FileText,
} from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

const PdfToTextPage = lazy(() => import("./pages/PdfToTextPage"));
const PdfToWordPage = lazy(() => import("./pages/PdfToWordPage"));

const tools: ToolDescriptor[] = [
  {
    id: "convert.pdf-to-word",
    title: "PDF to Word",
    description: "Extract text into an editable .docx.",
    category: "conversion",
    icon: FileType2,
    route: "/conversion/pdf-to-word",
    accepts: ["pdf"],
    keywords: ["docx", "word"],
    featured: true,
    status: "available",
    component: PdfToWordPage,
  },
  {
    id: "convert.word-to-pdf",
    title: "Word to PDF",
    description: "Convert .doc/.docx into PDF.",
    category: "conversion",
    icon: FileType2,
    route: "/conversion/word-to-pdf",
    accepts: ["document"],
    featured: true,
    status: "planned",
  },
  {
    id: "convert.pdf-to-excel",
    title: "PDF to Excel",
    description: "Extract tables into .xlsx.",
    category: "conversion",
    icon: FileSpreadsheet,
    route: "/conversion/pdf-to-excel",
    accepts: ["pdf"],
    status: "planned",
  },
  {
    id: "convert.pdf-to-ppt",
    title: "PDF to PowerPoint",
    description: "Convert PDF pages into slides.",
    category: "conversion",
    icon: Presentation,
    route: "/conversion/pdf-to-ppt",
    accepts: ["pdf"],
    status: "planned",
  },
  {
    id: "convert.pdf-to-image",
    title: "PDF to Image",
    description: "Export pages as PNG or JPEG.",
    category: "conversion",
    icon: FileImage,
    route: "/conversion/pdf-to-image",
    accepts: ["pdf"],
    status: "planned",
  },
  {
    id: "convert.pdf-to-text",
    title: "PDF to Text / Markdown",
    description: "Extract text as TXT, Markdown or HTML.",
    category: "conversion",
    icon: FileText,
    route: "/conversion/pdf-to-text",
    accepts: ["pdf"],
    keywords: ["txt", "markdown", "html", "rtf"],
    status: "available",
    component: PdfToTextPage,
  },
];

export const converterPlugin: Plugin = {
  manifest: {
    id: "converter-plugin",
    name: "Conversion",
    version: "0.1.0",
    description: "Convert between PDF, Office formats, images and text.",
    category: "conversion",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
