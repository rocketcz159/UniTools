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
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/**
 * Convert images between formats (PNG, JPEG, WebP, BMP, TIFF, GIF) as a batch
 * via the native Rust engine. JPEG uses the quality slider; other formats are
 * encoded losslessly.
 */
export default function ConvertImagePage() {
  const { t } = useI18n();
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
      title: t("pages.image.convert.jobTitle", {
        count: files.length,
        format: format.toUpperCase(),
      }),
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
        toast.success(t("pages.image.convert.done", { count: outputs.length }));
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager
        files={files}
        onChange={setFiles}
        hint={t("pages.image.convert.dropHint")}
      />

      <Card>
        <CardContent className="space-y-5 p-4">
          <FormatPicker value={format} onChange={setFormat} />
          {format === "jpeg" ? (
            <QualitySlider
              value={quality}
              onChange={setQuality}
              hint={t("pages.image.convert.qualityHint")}
            />
          ) : null}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={convert} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          {t("pages.image.convert.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.outputHint")}
        </p>
      </div>
    </div>
  );
}
