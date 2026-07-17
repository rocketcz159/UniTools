import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, FileText, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { mergePdf } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/**
 * Merge PDF workspace: stage, reorder and remove PDFs, then combine them into a
 * single document via the native Rust engine. The operation runs as a tracked
 * job (live progress, cancellable) and writes to a user-chosen destination.
 */
export default function MergePdfPage() {
  const { t } = useI18n();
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

  const merge = async () => {
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "merged.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const inputPaths = files.map((f) => f.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "pdf.merge",
      title: t("pages.pdf.merge.jobTitle", { count: files.length }),
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const outputPath = await mergePdf({
          inputs: inputPaths,
          output,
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
      <Dropzone hint={t("pages.pdf.merge.dropHint")} onFiles={addFiles} />

      <Card>
        <CardContent className="p-4">
          {files.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={t("pages.pdf.merge.emptyTitle")}
              description={t("pages.pdf.merge.emptyDesc")}
            />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {t("pages.pdf.merge.filesOrder", { count: files.length })}
                </p>
                <Button variant="ghost" size="sm" onClick={() => setFiles([])}>
                  {t("common.clear")}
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
          {t("pages.pdf.merge.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.pdf.merge.hint")}
        </p>
      </div>
    </div>
  );
}
