import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { fileService } from "@/services/file/file-service";
import { pdfToImages, type RasterFormat } from "@/services/image/image-service";
import { runJob } from "@/services/queue/run-job";
import { QualitySlider } from "../components/QualitySlider";
import { resolveOutputDir } from "../lib/output";
import type { ManagedFile } from "@/types";

const FORMATS: { id: RasterFormat; label: string }[] = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPEG" },
];

const RESOLUTIONS: { dpi: number; label: string }[] = [
  { dpi: 96, label: "96 DPI" },
  { dpi: 150, label: "150 DPI" },
  { dpi: 300, label: "300 DPI" },
];

/**
 * PDF to Image workspace: rasterise each PDF page to a PNG/JPEG at a chosen
 * resolution via the native Pdfium-backed Rust engine. Runs as a tracked,
 * cancellable job.
 */
export default function FromPdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [format, setFormat] = useState<RasterFormat>("png");
  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(90);

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const rasterise = async () => {
    if (!file) return;
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "image.from-pdf",
      title: `Export ${file.name} to ${format.toUpperCase()}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputs = await pdfToImages({
          input: file.path,
          outputDir,
          format,
          dpi,
          quality: format === "jpeg" ? quality : undefined,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Exported ${outputs.length} page${outputs.length > 1 ? "s" : ""}`);
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a PDF to export as images" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to export."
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
                <Label>Format</Label>
                <div className="flex gap-2">
                  {FORMATS.map((option) => (
                    <Button
                      key={option.id}
                      variant={format === option.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFormat(option.id)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Resolution</Label>
                <div className="flex gap-2">
                  {RESOLUTIONS.map((option) => (
                    <Button
                      key={option.dpi}
                      variant={dpi === option.dpi ? "default" : "outline"}
                      size="sm"
                      onClick={() => setDpi(option.dpi)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Higher resolution means sharper, larger images.
                </p>
              </div>

              {format === "jpeg" ? (
                <QualitySlider
                  value={quality}
                  onChange={setQuality}
                  hint="Higher quality means larger files."
                />
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={rasterise} disabled={!file}>
          <Play className="h-4 w-4" />
          Export pages
        </Button>
        <p className="text-xs text-muted-foreground">
          One image per page is written to your output folder. Progress appears in
          the queue.
        </p>
      </div>
    </div>
  );
}
