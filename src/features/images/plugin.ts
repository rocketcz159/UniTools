import { lazy } from "react";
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

const ConvertImagePage = lazy(() => import("./pages/ConvertImagePage"));
const ResizeImagePage = lazy(() => import("./pages/ResizeImagePage"));
const CropImagePage = lazy(() => import("./pages/CropImagePage"));
const RotateImagePage = lazy(() => import("./pages/RotateImagePage"));
const CompressImagePage = lazy(() => import("./pages/CompressImagePage"));
const ImageToPdfPage = lazy(() => import("./pages/ImageToPdfPage"));
const FromPdfPage = lazy(() => import("./pages/FromPdfPage"));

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
    status: "available",
    component: CompressImagePage,
  },
  {
    id: "image.resize",
    title: "Resize",
    description: "Change dimensions by pixels or percentage.",
    category: "images",
    icon: Scaling,
    route: "/images/resize",
    accepts: ["image"],
    status: "available",
    component: ResizeImagePage,
  },
  {
    id: "image.crop",
    title: "Crop",
    description: "Crop to a selection or aspect ratio.",
    category: "images",
    icon: Crop,
    route: "/images/crop",
    accepts: ["image"],
    status: "available",
    component: CropImagePage,
  },
  {
    id: "image.rotate",
    title: "Rotate",
    description: "Rotate and flip images.",
    category: "images",
    icon: RotateCw,
    route: "/images/rotate",
    accepts: ["image"],
    status: "available",
    component: RotateImagePage,
  },
  {
    id: "image.convert",
    title: "Convert",
    description: "PNG, JPEG, WEBP, BMP, TIFF, GIF.",
    category: "images",
    icon: Repeat,
    route: "/images/convert",
    accepts: ["image"],
    keywords: ["png", "jpeg", "webp", "gif"],
    featured: true,
    status: "available",
    component: ConvertImagePage,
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
    status: "available",
    component: ImageToPdfPage,
  },
  {
    id: "image.from-pdf",
    title: "PDF to Image",
    description: "Export PDF pages as images.",
    category: "images",
    icon: Images,
    route: "/images/from-pdf",
    accepts: ["pdf"],
    keywords: ["rasterize", "render", "png", "jpeg", "pages"],
    status: "available",
    component: FromPdfPage,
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
