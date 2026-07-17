import { lazy } from "react";
import {
  Combine,
  Scissors,
  Minimize2,
  RotateCw,
  Trash2,
  FileOutput,
  Stamp,
  Lock,
  Unlock,
  ScanText,
} from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

const MergePdfPage = lazy(() => import("./pages/MergePdfPage"));
const SplitPdfPage = lazy(() => import("./pages/SplitPdfPage"));
const RotatePdfPage = lazy(() => import("./pages/RotatePdfPage"));
const OrganizePdfPage = lazy(() => import("./pages/OrganizePdfPage"));
const CompressPdfPage = lazy(() => import("./pages/CompressPdfPage"));
const ExtractPdfPage = lazy(() => import("./pages/ExtractPdfPage"));
const WatermarkPdfPage = lazy(() => import("./pages/WatermarkPdfPage"));
const ProtectPdfPage = lazy(() => import("./pages/ProtectPdfPage"));
const UnlockPdfPage = lazy(() => import("./pages/UnlockPdfPage"));
const OcrPdfPage = lazy(() => import("./pages/OcrPdfPage"));

const tools: ToolDescriptor[] = [
  {
    id: "pdf.merge",
    title: "Merge PDF",
    description: "Combine multiple PDFs into a single document.",
    category: "pdf",
    icon: Combine,
    route: "/pdf/merge",
    accepts: ["pdf"],
    keywords: ["combine", "join", "spojit"],
    featured: true,
    status: "available",
    component: MergePdfPage,
  },
  {
    id: "pdf.split",
    title: "Split PDF",
    description: "Split by pages, ranges or bookmarks.",
    category: "pdf",
    icon: Scissors,
    route: "/pdf/split",
    accepts: ["pdf"],
    keywords: ["divide", "ranges", "rozdělit"],
    featured: true,
    status: "available",
    component: SplitPdfPage,
  },
  {
    id: "pdf.compress",
    title: "Compress PDF",
    description: "Reduce file size with Low / Medium / High presets.",
    category: "pdf",
    icon: Minimize2,
    route: "/pdf/compress",
    accepts: ["pdf"],
    keywords: ["shrink", "optimize", "zmenšit"],
    featured: true,
    status: "available",
    component: CompressPdfPage,
  },
  {
    id: "pdf.rotate",
    title: "Rotate pages",
    description: "Rotate selected or all pages.",
    category: "pdf",
    icon: RotateCw,
    route: "/pdf/rotate",
    accepts: ["pdf"],
    keywords: ["turn", "orientation", "otočit"],
    status: "available",
    component: RotatePdfPage,
  },
  {
    id: "pdf.organize",
    title: "Organize pages",
    description: "Delete, extract and rearrange pages.",
    category: "pdf",
    icon: Trash2,
    route: "/pdf/organize",
    accepts: ["pdf"],
    keywords: ["delete", "extract", "rearrange", "reorder"],
    status: "available",
    component: OrganizePdfPage,
  },
  {
    id: "pdf.extract",
    title: "Extract pages",
    description: "Pull selected pages into a new PDF.",
    category: "pdf",
    icon: FileOutput,
    route: "/pdf/extract",
    accepts: ["pdf"],
    keywords: ["extract", "pages", "subset", "pull"],
    status: "available",
    component: ExtractPdfPage,
  },
  {
    id: "pdf.watermark",
    title: "Watermark",
    description: "Stamp diagonal text across every page.",
    category: "pdf",
    icon: Stamp,
    route: "/pdf/watermark",
    accepts: ["pdf"],
    keywords: ["watermark", "stamp", "text", "confidential"],
    status: "available",
    component: WatermarkPdfPage,
  },
  {
    id: "pdf.protect",
    title: "Password protect",
    description: "Encrypt a PDF with a password.",
    category: "pdf",
    icon: Lock,
    route: "/pdf/protect",
    accepts: ["pdf"],
    keywords: ["encrypt", "password", "secure", "lock", "zaheslovat"],
    status: "available",
    component: ProtectPdfPage,
  },
  {
    id: "pdf.unlock",
    title: "Unlock PDF",
    description: "Remove password protection.",
    category: "pdf",
    icon: Unlock,
    route: "/pdf/unlock",
    accepts: ["pdf"],
    keywords: ["decrypt", "password", "remove", "unlock", "odemknout"],
    status: "available",
    component: UnlockPdfPage,
  },
  {
    id: "pdf.ocr",
    title: "OCR",
    description: "Make scanned PDFs searchable or extract their text.",
    category: "pdf",
    icon: ScanText,
    route: "/pdf/ocr",
    accepts: ["pdf"],
    keywords: ["ocr", "scan", "searchable", "recognise", "text", "tesseract"],
    status: "available",
    component: OcrPdfPage,
  },
];

export const pdfPlugin: Plugin = {
  manifest: {
    id: "pdf-plugin",
    name: "PDF Tools",
    version: "0.1.0",
    description: "Merge, split, compress and organise PDF documents.",
    category: "pdf",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
