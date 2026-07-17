import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { FileStager } from "@/components/common/FileStager";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { mergeWord } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

const WORD_EXTENSIONS = ["docx"];

/**
 * Word merge workspace: concatenates every added .docx into a single document
 * (page-break separated) via the native Rust engine. Text-level merge — styles,
 * images, tables and exact formatting are not preserved. Reading and writing
 * happen in Rust; this screen only stages the documents and picks the output.
 */
export default function WordMergePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);

  const changeFiles = (incoming: ManagedFile[]) => {
    const documents = incoming.filter((file) => WORD_EXTENSIONS.includes(file.extension));
    if (documents.length < incoming.length) {
      toast.error("Only .docx documents can be merged.");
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
      title: `Merge ${files.length} document(s)`,
      inputPaths: files.map((file) => file.path),
      work: async ({ onProgress, signal }) => {
        const result = await mergeWord({
          inputs: files.map((file) => file.path),
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Merged ${result.documentCount} document(s)`, {
          description: `${result.paragraphCount.toLocaleString()} paragraphs written to one document.`,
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
        hint="Add Word documents (.docx) to merge, in order"
      />

      <div className="flex items-center gap-2">
        <Button onClick={merge} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          Merge documents
        </Button>
        <p className="text-xs text-muted-foreground">
          Documents are concatenated in order, separated by page breaks. Text only
          — styles, images and tables are not preserved. You'll choose where to save
          next.
        </p>
      </div>

      {files.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          Only .docx is supported; legacy .doc files cannot be read.
        </p>
      )}
    </div>
  );
}
