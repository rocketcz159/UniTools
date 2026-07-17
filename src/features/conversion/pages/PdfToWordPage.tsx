import { useState } from "react";
import { FileType2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { pdfToWord } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/**
 * PDF → Word workspace: extracts a document's existing text layer and writes it
 * as an editable .docx via the native Rust engine. Text-only — layout, images
 * and exact positioning are not reproduced, and scanned/image-only PDFs need OCR
 * (a future tool) and will yield little or no text.
 */
export default function PdfToWordPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<ManagedFile | null>(null);

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const baseName = () => {
    if (!file) return "converted";
    return file.name.replace(/\.pdf$/i, "") || "converted";
  };

  const convert = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${baseName()}.docx`,
      filters: [{ name: "Word document", extensions: ["docx"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "convert.pdf-to-word",
      title: t("pages.convert.pdfToWord.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await pdfToWord({
          input: file.path,
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.convert.pdfToWord.done", { count: result.pageCount }), {
          description: t("pages.convert.pdfToWord.doneDesc", {
            count: result.charCount.toLocaleString(),
          }),
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint={t("pages.convert.pdfToWord.dropHint")} onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileType2 className="h-5 w-5" />}
              title={t("pages.pdf.noPdfTitle")}
              description={t("pages.convert.pdfToWord.emptyDesc")}
            />
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
                <FileType2 className="h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{file.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {fileService.formatSize(file.size)}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setFile(null)}>
                  {t("pages.common.remove")}
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                {t("pages.convert.pdfToWord.note")}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={convert} disabled={!file}>
          <Play className="h-4 w-4" />
          {t("pages.convert.pdfToWord.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
