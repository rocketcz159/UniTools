import { useState } from "react";
import { FileText, Play, RotateCcw, RotateCw } from "lucide-react";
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
  rotatePdf,
  type PageRange,
} from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { cn } from "@/lib/utils";
import type { ManagedFile } from "@/types";

type Scope = "all" | "ranges";

const ANGLES = [
  { value: -90, label: "90° left", icon: RotateCcw },
  { value: 90, label: "90° right", icon: RotateCw },
  { value: 180, label: "180°", icon: RotateCw },
] as const;

/**
 * Rotate PDF workspace: pick a document, choose a rotation angle and whether to
 * apply it to all pages or a custom selection, then write the result via the
 * native Rust engine as a tracked, cancellable job.
 */
export default function RotatePdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [angle, setAngle] = useState<number>(90);
  const [scope, setScope] = useState<Scope>("all");
  const [rangeText, setRangeText] = useState("");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const resolveRanges = (): PageRange[] | null => {
    if (scope === "all") return [];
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

  const rotate = async () => {
    if (!file) return;
    const ranges = resolveRanges();
    if (ranges === null) return;

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "rotated.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.rotate",
      title: `Rotate ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPath = await rotatePdf({
          input: file.path,
          output,
          angle,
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
      <Dropzone hint="Add a PDF to rotate" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to rotate."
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
                <Label>Rotation</Label>
                <div className="flex flex-wrap gap-2">
                  {ANGLES.map(({ value, label, icon: Icon }) => (
                    <Button
                      key={value}
                      type="button"
                      variant={angle === value ? "default" : "outline"}
                      size="sm"
                      className={cn(angle === value && "ring-2 ring-primary/40")}
                      onClick={() => setAngle(value)}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Apply to</Label>
                <Tabs
                  value={scope}
                  onValueChange={(value) => setScope(value as Scope)}
                >
                  <TabsList>
                    <TabsTrigger value="all">All pages</TabsTrigger>
                    <TabsTrigger value="ranges">Specific pages</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {scope === "ranges" && (
                <div className="space-y-2">
                  <Label htmlFor="rotate-ranges">Page ranges</Label>
                  <Input
                    id="rotate-ranges"
                    placeholder="e.g. 1-3, 5, 8-10"
                    value={rangeText}
                    onChange={(event) => setRangeText(event.target.value)}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={rotate} disabled={!file}>
          <Play className="h-4 w-4" />
          Rotate PDF
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
