import { useState } from "react";
import { FileText, Lock, Play } from "lucide-react";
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
import { protectPdf } from "@/services/pdf/pdf-service";
import { runJob } from "@/services/queue/run-job";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/**
 * Password-protect workspace: encrypt a PDF with AES-128 via the native Rust
 * engine so it requires a password to open. Runs as a tracked, cancellable job.
 */
export default function ProtectPdfPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const selectFile = (incoming: ManagedFile[]) => {
    const pdf = incoming.find((candidate) => candidate.kind === "pdf");
    if (pdf) setFile(pdf);
  };

  const protect = async () => {
    if (!file) return;
    if (!password) {
      toast.error(t("pages.pdf.protect.enterPassword"));
      return;
    }
    if (password !== confirm) {
      toast.error(t("pages.pdf.protect.passwordsNoMatch"));
      return;
    }

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "protected.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "pdf.protect",
      title: t("pages.pdf.protect.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const outputPath = await protectPdf({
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
      <Dropzone hint={t("pages.pdf.protect.dropHint")} onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={t("pages.pdf.noPdfTitle")}
              description={t("pages.pdf.protect.emptyDesc")}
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
                  {t("pages.common.remove")}
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="protect-password">
                  {t("pages.common.password")}
                </Label>
                <Input
                  id="protect-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("pages.pdf.protect.passwordPlaceholder")}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="protect-confirm">
                  {t("pages.pdf.protect.confirm")}
                </Label>
                <Input
                  id="protect-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("pages.pdf.protect.confirmPlaceholder")}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t("pages.pdf.protect.protectHint")}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={protect} disabled={!file}>
          <Play className="h-4 w-4" />
          <Lock className="h-4 w-4" />
          {t("pages.pdf.protect.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
