import { Archive, FolderArchive, PackageOpen, FileArchive } from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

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
    status: "planned",
  },
  {
    id: "compress.extract",
    title: "Extract archive",
    description: "Unpack ZIP, RAR, 7Z, TAR, GZIP.",
    category: "compression",
    icon: PackageOpen,
    route: "/compression/extract",
    accepts: ["archive"],
    keywords: ["unzip", "unrar", "rozbalit"],
    featured: true,
    status: "planned",
  },
  {
    id: "compress.7z",
    title: "Create 7Z",
    description: "High-ratio 7Z archives.",
    category: "compression",
    icon: Archive,
    route: "/compression/7z",
    accepts: ["unknown", "pdf", "image", "document", "text"],
    status: "planned",
  },
  {
    id: "compress.tar",
    title: "Create TAR / GZIP",
    description: "Create TAR and GZIP archives.",
    category: "compression",
    icon: FileArchive,
    route: "/compression/tar",
    accepts: ["unknown", "pdf", "image", "document", "text"],
    status: "planned",
  },
];

export const compressPlugin: Plugin = {
  manifest: {
    id: "compress-plugin",
    name: "Compression",
    version: "0.1.0",
    description: "Create and extract ZIP, RAR, 7Z, TAR and GZIP archives.",
    category: "compression",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
