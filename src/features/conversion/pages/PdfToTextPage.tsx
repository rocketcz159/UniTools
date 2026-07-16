import { useState } from "react";
import { FileText, FileCode, FileType, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { pdfToText, type TextFormat } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ManagedFile } from "@/types";

interface FormatOption {
  value: TextFormat;
  label: string;
  hint: string;
  extension: string;
  icon: LucideIcon;
}

const FORMATS: FormatOption[] = [
  { value: "txt", label: "Plain text", hint: "One .txt file", extension: "txt", icon: FileText },
  { value: "markdown", label: "Markdown", hint: "Page headings", extension: "md", icon: FileType },
  { value: "html", label: "HTML", hint: "Web document", extension: "html", icon: FileCode },
];

/**
 * PDF → Text workspace: extracts a document's existing text layer and writes it
 * as plain text, Markdown or HTML via the native Rust engine. Text-only: scanned
 * (image) PDFs yield little text and need OCR (a future tool).
 */
export default function PdfToTextPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [format, setFormat] = useState<TextFormat>("txt");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const activeFormat = FORMATS.find((option) => option.value === format)!;

  const baseName = () => {
    if (!file) return "extracted";
    return file.name.replace(/\.pdf$/i, "") || "extracted";
  };

  const extract = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${baseName()}.${activeFormat.extension}`,
      filters: [{ name: activeFormat.label, extensions: [activeFormat.extension] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "convert.pdf-to-text",
      title: `Extract text from ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await pdfToText({
          input: file.path,
          output,
          format,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Extracted ${result.pageCount} page(s)`, {
          description: `${result.charCount.toLocaleString()} characters written.`,
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a PDF to extract text from" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to read."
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
                <Label>Output format</Label>
                <div className="grid grid-cols-3 gap-2">
                  {FORMATS.map((option) => {
                    const OptionIcon = option.icon;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFormat(option.value)}
                        className={cn(
                          "flex flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-colors",
                          format === option.value
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-accent",
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <OptionIcon className="h-3.5 w-3.5" />
                          {option.label}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {option.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Reads the existing text layer only. Scanned or image-only PDFs
                  need OCR (coming soon) and will yield little or no text.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={extract} disabled={!file}>
          <Play className="h-4 w-4" />
          Extract text
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
