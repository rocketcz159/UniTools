import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { splitWord } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

const HEADING_LEVELS = [1, 2, 3] as const;

/**
 * Word split workspace: split a .docx into one document per heading-delimited
 * section via the native Rust engine. Text-level split — styles, images and
 * tables are not preserved. Runs as a tracked, cancellable job.
 */
export default function WordSplitPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [headingLevel, setHeadingLevel] = useState<number>(1);

  const selectFile = (incoming: ManagedFile[]) => {
    const doc = incoming.find((candidate) => candidate.extension === "docx");
    if (!doc) {
      if (incoming.length > 0) toast.error("Only .docx documents can be split.");
      return;
    }
    setFile(doc);
  };

  const split = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const [outputDir] = await platform.openFileDialog({ directory: true });
    if (!outputDir) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "doc.word-split",
      title: `Split ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPaths = await splitWord({
          input: file.path,
          outputDir,
          headingLevel,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Split into ${outputPaths.length} document(s)`);
        return { outputPaths };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint="Add a Word document (.docx) to split" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No document selected"
              description="Drop a .docx above or browse to choose the document to split."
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
                <Label>Split at heading level</Label>
                <Tabs
                  value={String(headingLevel)}
                  onValueChange={(value) => setHeadingLevel(Number(value))}
                >
                  <TabsList>
                    {HEADING_LEVELS.map((level) => (
                      <TabsTrigger key={level} value={String(level)}>
                        Heading {level}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <p className="text-xs text-muted-foreground">
                  A new document starts at every heading of the chosen level (or
                  higher). Content before the first heading becomes its own
                  section.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={split} disabled={!file}>
          <Play className="h-4 w-4" />
          Split document
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose an output folder next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
