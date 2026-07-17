import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { FileStager } from "@/components/common/FileStager";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { mergeWord } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

const WORD_EXTENSIONS = ["docx"];

/**
 * Word merge workspace: concatenates every added .docx into a single document
 * (page-break separated) via the native Rust engine. Text-level merge — styles,
 * images, tables and exact formatting are not preserved. Reading and writing
 * happen in Rust; this screen only stages the documents and picks the output.
 */
export default function WordMergePage() {
  const { t } = useI18n();
  const [files, setFiles] = useState<ManagedFile[]>([]);

  const changeFiles = (incoming: ManagedFile[]) => {
    const documents = incoming.filter((file) => WORD_EXTENSIONS.includes(file.extension));
    if (documents.length < incoming.length) {
      toast.error(t("pages.doc.word.onlyDocx"));
    }
    setFiles(documents);
  };

  const merge = async () => {
    if (files.length === 0) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "merged.docx",
      filters: [{ name: "Word document", extensions: ["docx"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "doc.word-merge",
      title: t("pages.doc.word.jobTitle", { count: files.length }),
      inputPaths: files.map((file) => file.path),
      work: async ({ onProgress, signal }) => {
        const result = await mergeWord({
          inputs: files.map((file) => file.path),
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.doc.word.done", { count: result.documentCount }), {
          description: t("pages.doc.word.doneDesc", {
            count: result.paragraphCount.toLocaleString(),
          }),
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <FileStager
        files={files}
        onChange={changeFiles}
        accept={["document"]}
        hint={t("pages.doc.word.hint")}
      />

      <div className="flex items-center gap-2">
        <Button onClick={merge} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          {t("pages.doc.word.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.doc.word.note")}
        </p>
      </div>

      {files.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          {t("pages.doc.word.tip")}
        </p>
      )}
    </div>
  );
}
