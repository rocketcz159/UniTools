import { useState } from "react";
import { FileText, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { transformText, type LineEnding } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

const LINE_ENDINGS: { value: LineEnding; label: string; hint: string }[] = [
  { value: "lf", label: "LF", hint: "Unix" },
  { value: "crlf", label: "CRLF", hint: "Windows" },
  { value: "cr", label: "CR", hint: "Classic Mac" },
];

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  children?: React.ReactNode;
}

function ToggleRow({ label, description, checked, onCheckedChange, children }: ToggleRowProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

/**
 * Text cleanup workspace: normalises line endings and optionally trims trailing
 * whitespace, strips a BOM, expands tabs and guarantees a final newline. The
 * single-pass transform runs in the native Rust engine; this screen only stages
 * the file, gathers options and picks the destination.
 */
export default function TextToolsPage() {
  const { t } = useI18n();
  const [file, setFile] = useState<ManagedFile | null>(null);
  const [lineEnding, setLineEnding] = useState<LineEnding>("lf");
  const [trimTrailingWhitespace, setTrimTrailingWhitespace] = useState(true);
  const [ensureFinalNewline, setEnsureFinalNewline] = useState(true);
  const [stripBom, setStripBom] = useState(false);
  const [expandTabs, setExpandTabs] = useState(false);
  const [tabWidth, setTabWidth] = useState(4);

  const selectFile = (incoming: ManagedFile[]) => {
    if (incoming.length > 0) setFile(incoming[0]);
  };

  const extension = () => file?.extension || "txt";

  const baseName = () => {
    if (!file) return "cleaned";
    return file.name.replace(/\.[^.]+$/, "") || "cleaned";
  };

  const run = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${baseName()}.cleaned.${extension()}`,
      filters: [{ name: "Text", extensions: [extension()] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "doc.txt",
      title: t("pages.doc.text.jobTitle", { name: file.name }),
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await transformText({
          input: file.path,
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
          options: {
            lineEnding,
            trimTrailingWhitespace,
            ensureFinalNewline,
            stripBom,
            tabsToSpaces: expandTabs ? tabWidth : null,
          },
        });
        toast.success(t("pages.doc.text.done"), {
          description: t("pages.doc.charsWritten", {
            count: result.charCount.toLocaleString(),
          }),
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Dropzone hint={t("pages.doc.text.dropHint")} onFiles={selectFile} />

      <Card>
        <CardContent className="space-y-5 p-4">
          {!file ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={t("pages.doc.noFile")}
              description={t("pages.doc.text.emptyDesc")}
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
                <Label>{t("pages.doc.text.lineEndings")}</Label>
                <div className="grid grid-cols-3 gap-2">
                  {LINE_ENDINGS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setLineEnding(option.value)}
                      className={cn(
                        "flex flex-col items-center gap-0.5 rounded-lg border p-2.5 text-sm font-medium transition-colors",
                        lineEnding === option.value
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-accent",
                      )}
                    >
                      {option.label}
                      <span className="text-xs text-muted-foreground">{option.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <ToggleRow
                  label={t("pages.doc.text.trimTitle")}
                  description={t("pages.doc.text.trimDesc")}
                  checked={trimTrailingWhitespace}
                  onCheckedChange={setTrimTrailingWhitespace}
                />
                <ToggleRow
                  label={t("pages.doc.text.finalNewlineTitle")}
                  description={t("pages.doc.text.finalNewlineDesc")}
                  checked={ensureFinalNewline}
                  onCheckedChange={setEnsureFinalNewline}
                />
                <ToggleRow
                  label={t("pages.doc.text.bomTitle")}
                  description={t("pages.doc.text.bomDesc")}
                  checked={stripBom}
                  onCheckedChange={setStripBom}
                />
                <ToggleRow
                  label={t("pages.doc.text.expandTabsTitle")}
                  description={t("pages.doc.text.expandTabsDesc")}
                  checked={expandTabs}
                  onCheckedChange={setExpandTabs}
                >
                  {expandTabs && (
                    <Input
                      type="number"
                      min={1}
                      max={16}
                      value={tabWidth}
                      onChange={(event) =>
                        setTabWidth(Math.min(16, Math.max(1, Number(event.target.value) || 1)))
                      }
                      className="h-8 w-16"
                      aria-label={t("pages.doc.text.spacesPerTab")}
                    />
                  )}
                </ToggleRow>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={run} disabled={!file}>
          <Play className="h-4 w-4" />
          {t("pages.doc.text.run")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
