import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { extractPdf, parsePageRanges, pdfPageCount } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

/**
 * Extract PDF workspace: pull selected page ranges into a single new PDF, kept
 * in document order. Runs via the native Rust engine as a tracked, cancellable
 * job.
 */
export default function ExtractPdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [rangeText, setRangeText] = useState("");

  const selectFile = async (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (!pdf) return;
    setFile(pdf);
    setPageCount(null);
    setRangeText("");
    try {
      const count = await pdfPageCount(pdf.path);
      setPageCount(count);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the PDF.");
    }
  };

  const extract = async () => {
    if (!file) return;
    let ranges;
    try {
      ranges = parsePageRanges(rangeText);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid page ranges.");
      return;
    }
    if (ranges.length === 0) {
      toast.error("Enter at least one page or range to extract.");
      return;
    }

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "extracted.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.extract",
      title: `Extract from ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPath = await extractPdf({
          input: file.path,
          output,
          ranges,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        return { outputPaths: [outputPath] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a PDF to extract pages from" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to extract from."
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
                {pageCount != null && (
                  <Badge variant="secondary" className="tabular-nums">
                    {pageCount} page{pageCount > 1 ? "s" : ""}
                  </Badge>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="extract-ranges">Pages to extract</Label>
                <Input
                  id="extract-ranges"
                  placeholder="e.g. 1-3, 5, 8-10"
                  value={rangeText}
                  onChange={(event) => setRangeText(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  List individual pages or ranges. The selected pages are pulled
                  into one new PDF, in their original order.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={extract} disabled={!file}>
          <Play className="h-4 w-4" />
          Save extracted PDF
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
