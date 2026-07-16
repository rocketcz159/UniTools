import {
  Minimize2,
  Scaling,
  Crop,
  RotateCw,
  Repeat,
  FileImage,
  Images,
} from "lucide-react";
import type { Plugin, ToolDescriptor } from "@/types";

const tools: ToolDescriptor[] = [
  {
    id: "image.compress",
    title: "Compress Image",
    description: "Reduce image size while keeping quality.",
    category: "images",
    icon: Minimize2,
    route: "/images/compress",
    accepts: ["image"],
    keywords: ["shrink", "optimize"],
    featured: true,
    status: "planned",
  },
  {
    id: "image.resize",
    title: "Resize",
    description: "Change dimensions by pixels or percentage.",
    category: "images",
    icon: Scaling,
    route: "/images/resize",
    accepts: ["image"],
    status: "planned",
  },
  {
    id: "image.crop",
    title: "Crop",
    description: "Crop to a selection or aspect ratio.",
    category: "images",
    icon: Crop,
    route: "/images/crop",
    accepts: ["image"],
    status: "planned",
  },
  {
    id: "image.rotate",
    title: "Rotate",
    description: "Rotate and flip images.",
    category: "images",
    icon: RotateCw,
    route: "/images/rotate",
    accepts: ["image"],
    status: "planned",
  },
  {
    id: "image.convert",
    title: "Convert",
    description: "PNG, JPEG, WEBP, BMP, TIFF, HEIC.",
    category: "images",
    icon: Repeat,
    route: "/images/convert",
    accepts: ["image"],
    keywords: ["png", "jpeg", "webp", "heic"],
    featured: true,
    status: "planned",
  },
  {
    id: "image.to-pdf",
    title: "Image to PDF",
    description: "Bundle images into a single PDF.",
    category: "images",
    icon: FileImage,
    route: "/images/to-pdf",
    accepts: ["image"],
    featured: true,
    status: "planned",
  },
  {
    id: "image.from-pdf",
    title: "PDF to Image",
    description: "Export PDF pages as images.",
    category: "images",
    icon: Images,
    route: "/images/from-pdf",
    accepts: ["pdf"],
    status: "planned",
  },
];

export const imagePlugin: Plugin = {
  manifest: {
    id: "image-plugin",
    name: "Image Tools",
    version: "0.1.0",
    description: "Compress, resize, crop and convert images.",
    category: "images",
  },
  setup: ({ registerTool, logger }) => {
    tools.forEach(registerTool);
    logger.info(`registered ${tools.length} tools`);
  },
};
