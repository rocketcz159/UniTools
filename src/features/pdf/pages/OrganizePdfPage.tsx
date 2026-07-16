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
import {
  organizePdf,
  parsePageOrder,
  pdfPageCount,
} from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

/**
 * Organize PDF workspace: delete, extract and rearrange pages in one operation
 * by editing the ordered list of pages to keep. Runs via the native Rust engine
 * as a tracked, cancellable job.
 */
export default function OrganizePdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [orderText, setOrderText] = useState("");

  const selectFile = async (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (!pdf) return;
    setFile(pdf);
    setPageCount(null);
    setOrderText("");
    try {
      const count = await pdfPageCount(pdf.path);
      setPageCount(count);
      setOrderText(Array.from({ length: count }, (_, i) => i + 1).join(", "));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not read the PDF.",
      );
    }
  };

  const organize = async () => {
    if (!file) return;
    let order: number[];
    try {
      order = parsePageOrder(orderText);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Invalid page list.",
      );
      return;
    }
    if (order.length === 0) {
      toast.error("List at least one page to keep.");
      return;
    }

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "organized.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.organize",
      title: `Organize ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPath = await organizePdf({
          input: file.path,
          output,
          order,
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
      <Dropzone hint="Add a PDF to organize" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to organize."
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
                <Label htmlFor="organize-order">Page order</Label>
                <Input
                  id="organize-order"
                  placeholder="e.g. 3, 1, 4"
                  value={orderText}
                  onChange={(event) => setOrderText(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  List the pages to keep, in the order you want them. Omit a page
                  to delete it; reorder to rearrange; keep a subset to extract.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={organize} disabled={!file}>
          <Play className="h-4 w-4" />
          Save organized PDF
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
