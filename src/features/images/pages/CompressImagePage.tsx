import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { fileService } from "@/services/file/file-service";
import { compressImages, type ImageCompressResult } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import { QualitySlider } from "../components/QualitySlider";
import { resolveOutputDir } from "../lib/output";
import { useI18n, type Translator } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/** Sums input/output bytes and reports the achieved reduction as a toast. */
function reportSavings(results: ImageCompressResult[], t: Translator["t"]) {
  const inputTotal = results.reduce((sum, item) => sum + item.inputBytes, 0);
  const outputTotal = results.reduce((sum, item) => sum + item.outputBytes, 0);
  const saved = inputTotal - outputTotal;
  if (saved <= 0) {
    toast.info(t("pages.image.compress.alreadyOptimised"), {
      description: t("pages.image.compress.alreadyOptimisedDesc"),
    });
    return;
  }
  const percent = Math.round((saved / inputTotal) * 100);
  toast.success(t("pages.image.compress.reducedBy", { percent }), {
    description: `${fileService.formatSize(inputTotal)} → ${fileService.formatSize(outputTotal)}`,
  });
}

/**
 * Compress images by re-encoding them at a chosen quality, as a batch via the
 * native Rust engine. The source format is preserved; savings are most
 * significant for JPEG and WebP sources.
 */
export default function CompressImagePage() {
  const { t } = useI18n();
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [quality, setQuality] = useState(70);

  const compress = async () => {
    if (files.length === 0) return;
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "image.compress",
      title: t("pages.image.compress.jobTitle", { count: files.length }),
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const results = await compressImages({
          inputs: inputPaths,
          outputDir,
          quality,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        reportSavings(results, t);
        return { output: results, outputPaths: results.map((item) => item.path) };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager
        files={files}
        onChange={setFiles}
        hint={t("pages.image.compress.dropHint")}
      />

      <Card>
        <CardContent className="space-y-5 p-4">
          <QualitySlider
            value={quality}
            onChange={setQuality}
            label={t("pages.image.compress.targetQuality")}
            hint={t("pages.image.compress.qualityHint")}
          />
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={compress} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          {t("pages.image.compress.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.outputHint")}
        </p>
      </div>
    </div>
  );
}
