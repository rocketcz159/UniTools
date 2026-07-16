import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { cropImage, imageDimensions, type CropRect } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import type { ManagedFile } from "@/types";

/** Clamps a parsed integer to `[0, max]`, defaulting to `fallback` when blank. */
function toPixel(value: string, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.round(parsed), 0), max);
}

/**
 * Crop a single image to a pixel rectangle via the native Rust engine. The
 * source dimensions are read from the backend and seed a full-image rectangle
 * that the user narrows with the numeric fields.
 */
export default function CropImagePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [rect, setRect] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });

  const file = files[0] ?? null;

  useEffect(() => {
    setDimensions(null);
    setRect({ x: 0, y: 0, width: 0, height: 0 });
    if (!file) return;
    let cancelled = false;
    void imageDimensions(file.path)
      .then((size) => {
        if (cancelled) return;
        setDimensions(size);
        setRect({ x: 0, y: 0, width: size.width, height: size.height });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error("Could not read image", {
            description: error instanceof Error ? error.message : undefined,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  const crop = async () => {
    if (!file) return;
    if (rect.width === 0 || rect.height === 0) {
      toast.error("Set a crop area", { description: "Width and height must be greater than zero." });
      return;
    }
    const platform = container.resolve(PLATFORM);
    const extension = file.extension || "png";
    const output = await platform.saveFileDialog({
      defaultPath: `cropped.${extension}`,
      filters: [{ name: "Image", extensions: [extension] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "image.crop",
      title: `Crop ${file.name}`,
      inputPaths: [file.path],
      work: async ({ signal }) => {
        const result = await cropImage({ input: file.path, output, rect, jobId, signal });
        toast.success("Image cropped");
        return { outputPaths: [result] };
      },
    });
  };

  const setField = (key: keyof CropRect) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const max = dimensions?.[key === "x" || key === "width" ? "width" : "height"] ?? Number.MAX_SAFE_INTEGER;
    setRect((previous) => ({ ...previous, [key]: toPixel(event.target.value, max, previous[key]) }));
  };

  return (
    <div className="space-y-4">
      <ImageStager files={files} onChange={setFiles} hint="Add an image to crop" single />

      {file ? (
        <Card>
          <CardContent className="space-y-5 p-4">
            {dimensions ? (
              <p className="text-xs text-muted-foreground">
                Source dimensions: {dimensions.width} × {dimensions.height} px
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="crop-x">X</Label>
                <Input id="crop-x" inputMode="numeric" value={rect.x} onChange={setField("x")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="crop-y">Y</Label>
                <Input id="crop-y" inputMode="numeric" value={rect.y} onChange={setField("y")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="crop-w">Width</Label>
                <Input id="crop-w" inputMode="numeric" value={rect.width} onChange={setField("width")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="crop-h">Height</Label>
                <Input id="crop-h" inputMode="numeric" value={rect.height} onChange={setField("height")} />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-center gap-2">
        <Button onClick={crop} disabled={!file}>
          <Play className="h-4 w-4" />
          Crop
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
