import { lazy } from "react";
import { Archive, FolderArchive, PackageOpen, FileArchive } from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

const CreateZipPage = lazy(() => import("./pages/CreateZipPage"));
const Create7zPage = lazy(() => import("./pages/Create7zPage"));
const CreateTarPage = lazy(() => import("./pages/CreateTarPage"));
const ExtractArchivePage = lazy(() => import("./pages/ExtractArchivePage"));

const tools: ToolDescriptor[] = [
  {
    id: "compress.zip",
    title: "Create ZIP",
    description: "Compress files and folders into a ZIP archive.",
    category: "compression",
    icon: FolderArchive,
    route: "/compression/zip",
    accepts: ["unknown", "pdf", "image", "document", "text"],
    keywords: ["archive", "zip", "compress"],
    featured: true,
    status: "available",
    component: CreateZipPage,
  },
  {
    id: "compress.extract",
    title: "Extract archive",
    description: "Unpack ZIP, 7Z, TAR, TAR.GZ and GZIP.",
    category: "compression",
    icon: PackageOpen,
    route: "/compression/extract",
    accepts: ["archive"],
    keywords: ["unzip", "un7z", "untar", "rozbalit"],
    featured: true,
    status: "available",
    component: ExtractArchivePage,
  },
  {
    id: "compress.7z",
    title: "Create 7Z",
    description: "High-ratio 7Z archives.",
    category: "compression",
    icon: Archive,
    route: "/compression/7z",
    accepts: ["unknown", "pdf", "image", "document", "text"],
    keywords: ["7zip", "lzma"],
    status: "available",
    component: Create7zPage,
  },
  {
    id: "compress.tar",
    title: "Create TAR / GZIP",
    description: "Create TAR, TAR.GZ and GZIP archives.",
    category: "compression",
    icon: FileArchive,
    route: "/compression/tar",
    accepts: ["unknown", "pdf", "image", "document", "text"],
    keywords: ["tar", "gzip", "tgz"],
    status: "available",
    component: CreateTarPage,
  },
];

export const compressPlugin: Plugin = {
  manifest: {
    id: "compress-plugin",
    name: "Compression",
    version: "0.1.0",
    description: "Create and extract ZIP, 7Z, TAR and GZIP archives.",
    category: "compression",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
