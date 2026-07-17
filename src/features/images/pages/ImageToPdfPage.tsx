import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { imagesToPdf } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { ImageStager } from "../components/ImageStager";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/**
 * Bundle images into a single PDF, one page per image, in the staged order,
 * via the native Rust engine. Each page is sized to its image.
 */
export default function ImageToPdfPage() {
  const { t } = useI18n();
  const [files, setFiles] = useState<ManagedFile[]>([]);

  const convert = async () => {
    if (files.length === 0) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "images.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "image.to-pdf",
      title: t("pages.image.toPdf.jobTitle", { count: files.length }),
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const result = await imagesToPdf({
          inputs: inputPaths,
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.image.toPdf.created"));
        return { outputPaths: [result] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <ImageStager
        files={files}
        onChange={setFiles}
        hint={t("pages.image.toPdf.hint")}
        reorderable
      />

      <div className="flex items-center gap-2">
        <Button onClick={convert} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          {t("pages.image.toPdf.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.image.toPdf.orderHint")}
        </p>
      </div>
    </div>
  );
}
