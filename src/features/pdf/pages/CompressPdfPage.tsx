import { useState } from "react";
import { FileText, Minimize2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { compressPdf, type CompressLevel } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import type { ManagedFile } from "@/types";

const LEVELS: { value: CompressLevel; labelKey: string; hintKey: string }[] = [
  { value: "low", labelKey: "pages.pdf.compress.low", hintKey: "pages.pdf.compress.lowHint" },
  { value: "medium", labelKey: "pages.pdf.compress.medium", hintKey: "pages.pdf.compress.mediumHint" },
  { value: "high", labelKey: "pages.pdf.compress.high", hintKey: "pages.pdf.compress.highHint" },
];

/**
 * Compress PDF workspace: losslessly optimise a document (stream recompression,
 * pruning unused objects) at a chosen level via the native Rust engine, and
 * report the real size reduction. Output is never larger than the input.
 */
export default function CompressPdfPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [level, setLevel] = useState<CompressLevel>("medium");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const reportResult = (inputBytes: number, outputBytes: number) => {
    const saved = inputBytes - outputBytes;
    if (saved <= 0) {
      toast.info(t("pages.pdf.compress.alreadyOptimised"), {
        description: t("pages.pdf.compress.alreadyOptimisedDesc"),
      });
      return;
    }
    const percent = Math.round((saved / inputBytes) * 100);
    toast.success(t("pages.pdf.compress.reducedBy", { percent }), {
      description: `${fileService.formatSize(inputBytes)} → ${fileService.formatSize(outputBytes)}`,
    });
  };

  const compress = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "compressed.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.compress",
      title: t("pages.pdf.compress.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await compressPdf({
          input: file.path,
          output,
          level,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        reportResult(result.inputBytes, result.outputBytes);
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint={t("pages.pdf.compress.dropHint")} onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={t("pages.pdf.noPdfTitle")}
              description={t("pages.pdf.compress.emptyDesc")}
            />
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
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

              <div className="space-y-2">
                <Label>{t("pages.pdf.compress.level")}</Label>
                <div className="grid grid-cols-3 gap-2">
                  {LEVELS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setLevel(option.value)}
                      className={cn(
                        "flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors",
                        level === option.value
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-accent",
                      )}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <Minimize2 className="h-3.5 w-3.5" />
                        {t(option.labelKey)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(option.hintKey)}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("pages.pdf.compress.levelHint")}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={compress} disabled={!file}>
          <Play className="h-4 w-4" />
          {t("pages.pdf.compress.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
