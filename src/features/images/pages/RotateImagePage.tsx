import { useState } from "react";
import { FlipHorizontal, FlipVertical, Play, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { transformImages, type ImageFormat } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import { FormatPicker } from "../components/FormatPicker";
import { resolveOutputDir } from "../lib/output";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

const ANGLES = [0, 90, 180, 270] as const;

/**
 * Rotate images by 90° increments and optionally mirror them horizontally or
 * vertically, as a batch via the native Rust engine.
 */
export default function RotateImagePage() {
  const { t } = useI18n();
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [angle, setAngle] = useState<number>(90);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);
  const [format, setFormat] = useState<ImageFormat>("png");

  const hasChange = angle !== 0 || flipHorizontal || flipVertical;

  const apply = async () => {
    if (files.length === 0) return;
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "image.rotate",
      title: t("pages.image.rotate.jobTitle", { count: files.length }),
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const outputs = await transformImages({
          inputs: inputPaths,
          outputDir,
          format,
          quality: format === "jpeg" ? 85 : undefined,
          spec: { angle, flipHorizontal, flipVertical },
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.image.rotate.done", { count: outputs.length }));
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager
        files={files}
        onChange={setFiles}
        hint={t("pages.image.rotate.dropHint")}
      />

      <Card>
        <CardContent className="space-y-5 p-4">
          <div className="space-y-2">
            <Label>{t("pages.image.rotate.rotation")}</Label>
            <div className="grid grid-cols-4 gap-2">
              {ANGLES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setAngle(option)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg border py-2 text-sm font-medium transition-colors",
                    angle === option
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border hover:bg-accent",
                  )}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {option}°
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-3">
              <Switch
                id="flip-h"
                checked={flipHorizontal}
                onCheckedChange={setFlipHorizontal}
              />
              <Label htmlFor="flip-h" className="flex items-center gap-1.5">
                <FlipHorizontal className="h-4 w-4" />
                {t("pages.image.rotate.flipH")}
              </Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="flip-v" checked={flipVertical} onCheckedChange={setFlipVertical} />
              <Label htmlFor="flip-v" className="flex items-center gap-1.5">
                <FlipVertical className="h-4 w-4" />
                {t("pages.image.rotate.flipV")}
              </Label>
            </div>
          </div>

          <FormatPicker value={format} onChange={setFormat} />
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={apply} disabled={files.length === 0 || !hasChange}>
          <Play className="h-4 w-4" />
          {t("pages.image.rotate.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.outputHint")}
        </p>
      </div>
    </div>
  );
}
