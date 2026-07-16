import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/sonner";
import { resizeImages, type ImageFormat, type ResizeSpec } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import { FormatPicker } from "../components/FormatPicker";
import { resolveOutputDir } from "../lib/output";
import type { ManagedFile } from "@/types";

type ResizeMode = "dimensions" | "percent";

/** Parses a positive integer from a text field, or `undefined` when empty/invalid. */
function toDimension(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
}

/**
 * Resize images by explicit width/height (optionally keeping aspect ratio) or
 * by a percentage of their original size, as a batch via the native Rust
 * engine.
 */
export default function ResizeImagePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [mode, setMode] = useState<ResizeMode>("dimensions");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [keepAspect, setKeepAspect] = useState(true);
  const [percent, setPercent] = useState("50");
  const [format, setFormat] = useState<ImageFormat>("png");

  const buildSpec = (): ResizeSpec | null => {
    if (mode === "percent") {
      const value = Number(percent);
      if (!Number.isFinite(value) || value <= 0) return null;
      return { percent: value };
    }
    const targetWidth = toDimension(width);
    const targetHeight = toDimension(height);
    if (!targetWidth && !targetHeight) return null;
    return { width: targetWidth, height: targetHeight, keepAspect };
  };

  const resize = async () => {
    if (files.length === 0) return;
    const spec = buildSpec();
    if (!spec) {
      toast.error("Enter a valid size", {
        description: "Provide a width, a height or a percentage greater than zero.",
      });
      return;
    }
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "image.resize",
      title: `Resize ${files.length} image${files.length > 1 ? "s" : ""}`,
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const outputs = await resizeImages({
          inputs: inputPaths,
          outputDir,
          format,
          quality: format === "jpeg" ? 85 : undefined,
          spec,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Resized ${outputs.length} image${outputs.length > 1 ? "s" : ""}`);
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager files={files} onChange={setFiles} hint="Add images to resize" />

      <Card>
        <CardContent className="space-y-5 p-4">
          <Tabs value={mode} onValueChange={(value) => setMode(value as ResizeMode)}>
            <TabsList>
              <TabsTrigger value="dimensions">By dimensions</TabsTrigger>
              <TabsTrigger value="percent">By percentage</TabsTrigger>
            </TabsList>

            <TabsContent value="dimensions" className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="width">Width (px)</Label>
                  <Input
                    id="width"
                    inputMode="numeric"
                    placeholder="auto"
                    value={width}
                    onChange={(event) => setWidth(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="height">Height (px)</Label>
                  <Input
                    id="height"
                    inputMode="numeric"
                    placeholder="auto"
                    value={height}
                    onChange={(event) => setHeight(event.target.value)}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch id="aspect" checked={keepAspect} onCheckedChange={setKeepAspect} />
                <Label htmlFor="aspect">Keep aspect ratio</Label>
              </div>
            </TabsContent>

            <TabsContent value="percent" className="space-y-2">
              <Label htmlFor="percent">Scale (%)</Label>
              <Input
                id="percent"
                inputMode="numeric"
                value={percent}
                onChange={(event) => setPercent(event.target.value)}
              />
            </TabsContent>
          </Tabs>

          <FormatPicker value={format} onChange={setFormat} />
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={resize} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          Resize
        </Button>
        <p className="text-xs text-muted-foreground">
          Files are written to your output folder. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
