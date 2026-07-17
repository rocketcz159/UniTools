import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { createArchive, type ArchiveFormat } from "@/services/archive/archive-service";
import { fileService } from "@/services/file/file-service";
import { runJob } from "@/services/queue/run-job";
import { FileStager } from "@/components/common/FileStager";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

/** A selectable archive format with its display label and file extension. */
export interface ArchiveFormatOption {
  value: ArchiveFormat;
  label: string;
  extension: string;
}

interface ArchiveBuilderProps {
  toolId: string;
  formats: ArchiveFormatOption[];
  defaultFormat: ArchiveFormat;
}

const LEVELS: { value: number; labelKey: string }[] = [
  { value: 1, labelKey: "pages.compress.levelFast" },
  { value: 6, labelKey: "pages.compress.levelNormal" },
  { value: 9, labelKey: "pages.compress.levelMax" },
];

/** TAR and 7Z do not expose a deflate level in this engine. */
function supportsLevel(format: ArchiveFormat): boolean {
  return format === "zip" || format === "targz" || format === "gz";
}

/**
 * Shared UI for the "create archive" tools. Stages arbitrary files, lets the
 * user pick a format (when several are offered) and compression level, then
 * runs the native engine as a tracked job.
 */
export function ArchiveBuilder({ toolId, formats, defaultFormat }: ArchiveBuilderProps) {
  const { t } = useI18n();
  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [format, setFormat] = useState<ArchiveFormat>(defaultFormat);
  const [level, setLevel] = useState(6);

  const option = useMemo(
    () => formats.find((entry) => entry.value === format) ?? formats[0],
    [formats, format],
  );

  const defaultName = useMemo(() => {
    if (format === "gz" && files[0]) return `${files[0].name}.gz`;
    return `archive.${option.extension}`;
  }, [format, files, option.extension]);

  const create = async () => {
    if (files.length === 0) return;
    if (format === "gz" && files.length !== 1) {
      toast.error(t("pages.compress.gzSingle"));
      return;
    }

    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: defaultName,
      filters: [{ name: option.label, extensions: [option.extension] }],
    });
    if (!output) return;

    const inputPaths = files.map((file) => file.path);
    const jobId = crypto.randomUUID();

    await runJob({
      toolId,
      title: t("pages.compress.jobTitle", {
        format: option.label,
        count: files.length,
      }),
      inputPaths,
      work: async ({ onProgress, signal }) => {
        const result = await createArchive({
          inputs: inputPaths,
          output,
          format,
          level: supportsLevel(format) ? level : undefined,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        const saved = result.inputBytes - result.outputBytes;
        const ratio = result.inputBytes > 0 ? Math.round((saved / result.inputBytes) * 100) : 0;
        const size = fileService.formatSize(result.outputBytes);
        toast.success(
          saved > 0
            ? t("pages.compress.createdSmaller", { size, ratio })
            : t("pages.compress.created", { size }),
        );
        return { outputPaths: [result.path] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <FileStager
        files={files}
        onChange={setFiles}
        hint={t("pages.compress.stagerHint")}
      />

      <Card>
        <CardContent className="space-y-5 p-4">
          {formats.length > 1 ? (
            <div className="space-y-2">
              <Label>{t("pages.compress.format")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {formats.map((entry) => (
                  <button
                    key={entry.value}
                    type="button"
                    onClick={() => setFormat(entry.value)}
                    className={cn(
                      "rounded-lg border py-2 text-sm font-medium transition-colors",
                      format === entry.value
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border hover:bg-accent",
                    )}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {supportsLevel(format) ? (
            <div className="space-y-2">
              <Label>{t("pages.compress.level")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {LEVELS.map((entry) => (
                  <button
                    key={entry.value}
                    type="button"
                    onClick={() => setLevel(entry.value)}
                    className={cn(
                      "rounded-lg border py-2 text-sm font-medium transition-colors",
                      level === entry.value
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border hover:bg-accent",
                    )}
                  >
                    {t(entry.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={create} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          {t("pages.compress.create", { name: option.label })}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
