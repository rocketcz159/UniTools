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
import type { ManagedFile } from "@/types";

const MODES: { id: OcrMode; label: string; hint: string }[] = [
  { id: "pdf", label: "Searchable PDF", hint: "Keeps the page image and adds a selectable text layer." },
  { id: "text", label: "Plain text", hint: "Extracts the recognised text into a .txt file." },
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
      title: `OCR ${file.name}`,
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
        toast.success(`Recognised ${result.pageCount} page${result.pageCount > 1 ? "s" : ""}`);
        return { outputPaths: [result.output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a scanned PDF to make searchable" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to OCR."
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
                  Remove
                </Button>
              </div>

              <div className="space-y-2">
                <Label>Output</Label>
                <div className="flex gap-2">
                  {MODES.map((option) => (
                    <Button
                      key={option.id}
                      variant={mode === option.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setMode(option.id)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {MODES.find((option) => option.id === mode)?.hint}
                </p>
              </div>

              <div className="space-y-2">
                <Label>Language</Label>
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
                  The matching Tesseract language data must be installed.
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
          Run OCR
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
