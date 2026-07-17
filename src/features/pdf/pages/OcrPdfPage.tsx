import { useState } from "react";
import { FileText, Play, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { ocrPdf, type OcrMode } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

const MODES: { id: OcrMode; labelKey: string; hintKey: string }[] = [
  { id: "pdf", labelKey: "pages.pdf.ocr.searchablePdf", hintKey: "pages.pdf.ocr.searchablePdfHint" },
  { id: "text", labelKey: "pages.pdf.ocr.plainText", hintKey: "pages.pdf.ocr.plainTextHint" },
];

const LANGUAGES: { code: string; label: string }[] = [
  { code: "eng", label: "English" },
  { code: "ces", label: "Čeština" },
  { code: "deu", label: "Deutsch" },
  { code: "fra", label: "Français" },
  { code: "spa", label: "Español" },
];

/**
 * OCR workspace: turn a scanned PDF into a searchable PDF or plain text via the
 * native Pdfium + Tesseract pipeline. Runs as a tracked, cancellable job.
 */
export default function OcrPdfPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [mode, setMode] = useState<OcrMode>("pdf");
  const [lang, setLang] = useState("eng");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const recognise = async () => {
    if (!file) return;

    const extension = mode === "pdf" ? "pdf" : "txt";
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${file.name.replace(/\.pdf$/i, "")}-ocr.${extension}`,
      filters: [
        mode === "pdf"
          ? { name: "PDF", extensions: ["pdf"] }
          : { name: "Text", extensions: ["txt"] },
      ],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.ocr",
      title: t("pages.pdf.ocr.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await ocrPdf({
          input: file.path,
          output,
          lang,
          mode,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.pdf.ocr.recognised", { count: result.pageCount }));
        return { outputPaths: [result.output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint={t("pages.pdf.ocr.dropHint")} onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={t("pages.pdf.noPdfTitle")}
              description={t("pages.pdf.ocr.emptyDesc")}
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
                <Label>{t("pages.pdf.ocr.output")}</Label>
                <div className="flex gap-2">
                  {MODES.map((option) => (
                    <Button
                      key={option.id}
                      variant={mode === option.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setMode(option.id)}
                    >
                      {t(option.labelKey)}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t(
                    MODES.find((option) => option.id === mode)?.hintKey ?? "",
                  )}
                </p>
              </div>

              <div className="space-y-2">
                <Label>{t("pages.pdf.ocr.language")}</Label>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGES.map((option) => (
                    <Button
                      key={option.code}
                      variant={lang === option.code ? "default" : "outline"}
                      size="sm"
                      onClick={() => setLang(option.code)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("pages.pdf.ocr.langHint")}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={recognise} disabled={!file}>
          <Play className="h-4 w-4" />
          <ScanText className="h-4 w-4" />
          {t("pages.pdf.ocr.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
