import { useState } from "react";
import { PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { extractArchive } from "@/services/archive/archive-service";
import { runJob } from "@/services/queue/run-job";
import { FileStager } from "@/components/common/FileStager";
import { resolveOutputDir } from "../lib/output";
import type { ManagedFile } from "@/types";

/**
 * Unpack a single archive (ZIP, 7Z, TAR, TAR.GZ, GZIP) into a chosen folder via
 * the native engine. The format is detected from the file extension.
 */
export default function ExtractArchivePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const archive = files[0];

  const extract = async () => {
    if (!archive) return;
    const outputDir = await resolveOutputDir();
    if (!outputDir) return;

    const jobId = crypto.randomUUID();

    await runJob({
      toolId: "compress.extract",
      title: `Extract ${archive.name}`,
      inputPaths: [archive.path],
      work: async ({ onProgress, signal }) => {
        const outputs = await extractArchive({
          input: archive.path,
          outputDir,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Extracted ${outputs.length} file${outputs.length > 1 ? "s" : ""}`);
        return { outputPaths: outputs };
      },
    });
  };

  return (
    <div className="space-y-4">
      <FileStager
        files={files}
        onChange={setFiles}
        hint="Add an archive to extract (ZIP, 7Z, TAR, TAR.GZ, GZIP)"
        accept={["archive"]}
        single
        archive
      />

      <div className="flex items-center gap-2">
        <Button onClick={extract} disabled={!archive}>
          <PackageOpen className="h-4 w-4" />
          Extract
        </Button>
        <p className="text-xs text-muted-foreground">
          Files are written to your output folder. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
