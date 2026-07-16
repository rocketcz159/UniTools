import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import {
  parsePageRanges,
  splitPdf,
  type PageRange,
} from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

type SplitMode = "each" | "ranges";

/**
 * Split PDF workspace: pick a document, choose to split every page or extract
 * custom ranges, then write one file per range into a chosen folder via the
 * native Rust engine. Runs as a tracked, cancellable job.
 */
export default function SplitPdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [mode, setMode] = useState<SplitMode>("each");
  const [rangeText, setRangeText] = useState("");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const resolveRanges = (): PageRange[] | null => {
    if (mode === "each") return [];
    try {
      const ranges = parsePageRanges(rangeText);
      if (ranges.length === 0) {
        toast.error("Enter at least one page range, e.g. 1-3, 5.");
        return null;
      }
      return ranges;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Invalid page ranges.",
      );
      return null;
    }
  };

  const split = async () => {
    if (!file) return;
    const ranges = resolveRanges();
    if (ranges === null) return;

    const platform = container.resolve(PLATFORM);
    const [outputDir] = await platform.openFileDialog({ directory: true });
    if (!outputDir) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.split",
      title: `Split ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPaths = await splitPdf({
          input: file.path,
          outputDir,
          ranges,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        return { outputPaths };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a PDF to split" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to split."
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
                <Label>Split mode</Label>
                <Tabs
                  value={mode}
                  onValueChange={(value) => setMode(value as SplitMode)}
                >
                  <TabsList>
                    <TabsTrigger value="each">Every page</TabsTrigger>
                    <TabsTrigger value="ranges">Custom ranges</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {mode === "ranges" && (
                <div className="space-y-2">
                  <Label htmlFor="split-ranges">Page ranges</Label>
                  <Input
                    id="split-ranges"
                    placeholder="e.g. 1-3, 5, 8-10"
                    value={rangeText}
                    onChange={(event) => setRangeText(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Each range becomes a separate PDF. Pages are 1-based.
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={split} disabled={!file}>
          <Play className="h-4 w-4" />
          Split PDF
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose an output folder next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
