import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, FileText, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { fileService } from "@/services/file/file-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

/**
 * Merge PDF workspace. The UI is complete (staging, reordering, removing and a
 * tracked job with progress); the actual PDF stitching engine is enabled in a
 * later phase behind the same `runJob` call, so this screen won't change.
 */
export default function MergePdfPage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);

  const addFiles = (incoming: ManagedFile[]) => {
    const pdfs = incoming.filter((f) => f.kind === "pdf");
    setFiles((prev) => [...prev, ...pdfs]);
  };

  const move = (index: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const remove = (id: string) =>
    setFiles((prev) => prev.filter((f) => f.id !== id));

  const merge = () =>
    runJob({
      toolId: "pdf.merge",
      title: `Merge ${files.length} PDFs`,
      inputPaths: files.map((f) => f.path),
      work: async ({ onProgress, signal }) => {
        // Placeholder pipeline: simulate progress until the Rust/pdf engine lands.
        for (let i = 1; i <= 10 && !signal.aborted; i++) {
          await new Promise((r) => setTimeout(r, 150));
          onProgress({ ratio: i / 10 });
        }
        return { outputPaths: ["merged.pdf"] };
      },
    });

  return (
    <div className="space-y-4">
      <Dropzone
        hint="Add PDF files to combine"
        onFiles={addFiles}
      />

      <Card>
        <CardContent className="p-4">
          {files.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDFs added yet"
              description="Drop files above or browse to start building your document."
            />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {files.length} file{files.length > 1 ? "s" : ""} • drag order
                  top → bottom
                </p>
                <Button variant="ghost" size="sm" onClick={() => setFiles([])}>
                  Clear
                </Button>
              </div>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {files.map((file, index) => (
                    <motion.li
                      key={file.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
                    >
                      <Badge variant="secondary" className="tabular-nums">
                        {index + 1}
                      </Badge>
                      <FileText className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{file.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {fileService.formatSize(file.size)}
                        </p>
                      </div>
                      <div className="flex items-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => move(index, -1)}
                          disabled={index === 0}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => move(index, 1)}
                          disabled={index === files.length - 1}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => remove(file.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={merge} disabled={files.length < 2}>
          <Play className="h-4 w-4" />
          Merge PDFs
        </Button>
        <p className="text-xs text-muted-foreground">
          Add at least two files. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
