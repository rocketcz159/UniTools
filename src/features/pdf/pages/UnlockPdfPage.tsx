import { useState } from "react";
import { FileText, Play, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { unlockPdf } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

/**
 * Unlock workspace: remove password protection from an encrypted PDF via the
 * native Rust engine. Runs as a tracked, cancellable job.
 */
export default function UnlockPdfPage() {
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [password, setPassword] = useState("");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const unlock = async () => {
    if (!file) return;
    if (!password) {
      toast.error("Enter the PDF password.");
      return;
    }

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "unlocked.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.unlock",
      title: `Unlock ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPath = await unlockPdf({
          input: file.path,
          output,
          password,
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
      <Dropzone hint="Add a password-protected PDF" onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No PDF selected"
              description="Drop a file above or browse to choose the document to unlock."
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
                <Label htmlFor="unlock-password">Password</Label>
                <Input
                  id="unlock-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter the PDF password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  The unlocked copy is saved without encryption — anyone will be
                  able to open it.
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={unlock} disabled={!file}>
          <Play className="h-4 w-4" />
          <Unlock className="h-4 w-4" />
          Save unlocked PDF
        </Button>
        <p className="text-xs text-muted-foreground">
          You'll choose where to save next. Progress appears in the queue.
        </p>
      </div>
    </div>
  );
}
