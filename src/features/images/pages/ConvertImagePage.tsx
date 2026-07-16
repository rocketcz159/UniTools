import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { convertImages, type ImageFormat } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import { FormatPicker } from "../components/FormatPicker";
import { QualitySlider } from "../components/QualitySlider";
import { resolveOutputDir } from "../lib/output";
import type { ManagedFile } from "@/types";

/**
 * Convert images between formats (PNG, JPEG, WebP, BMP, TIFF, GIF) as a batch
 * via the native Rust engine. JPEG uses the quality slider; other formats are
 * encoded losslessly.
 */
export default function ConvertImagePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [quality, setQuality] = useState(85);

  const convert = async () => {
    if (files.length === 0) return;
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "image.convert",
      title: `Convert ${files.length} image${files.length > 1 ? "s" : ""} to ${format.toUpperCase()}`,
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const outputs = await convertImages({
          inputs: inputPaths,
          outputDir,
          format,
          quality: format === "jpeg" ? quality : undefined,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Converted ${outputs.length} image${outputs.length > 1 ? "s" : ""}`);
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager files={files} onChange={setFiles} hint="Add images to convert" />

      <Card>
        <CardContent className="space-y-5 p-4">
          <FormatPicker value={format} onChange={setFormat} />
          {format === "jpeg" ? (
            <QualitySlider
              value={quality}
              onChange={setQuality}
              hint="Higher quality means larger files."
            />
          ) : null}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={convert} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          Convert
        </Button>
        <p className="text-xs text-muted-foreground">
          Files are written to your output folder. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
