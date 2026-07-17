import { useState } from "react";
import { ArrowRight, FileCode, Play, Table } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { csvToXml, xmlToCsv } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

type Direction = "csv-to-xml" | "xml-to-csv";

interface DirectionConfig {
  value: Direction;
  label: string;
  sourceExt: string;
  targetExt: string;
  targetName: string;
}

const DIRECTIONS: DirectionConfig[] = [
  {
    value: "csv-to-xml",
    label: "CSV → XML",
    sourceExt: "csv",
    targetExt: "xml",
    targetName: "XML",
  },
  {
    value: "xml-to-csv",
    label: "XML → CSV",
    sourceExt: "xml",
    targetExt: "csv",
    targetName: "CSV",
  },
];

/**
 * CSV ⇄ XML workspace. Converts a spreadsheet-style CSV to a structured XML
 * document (`<rows>` / `<row>` / `<field name="…">`) and back. Values round-trip
 * as strings, so no data is lost. Parsing and file I/O run in the native Rust
 * engine; this screen only stages the input and picks the destination.
 */
export default function CsvXmlPage() {
  const { t } = useI18n();
  const [direction, setDirection] = useState<Direction>("csv-to-xml");
  const [file, setFile] = useState<ManagedFile | null>(null);

  const config = DIRECTIONS.find((option) => option.value === direction)!;

  const changeDirection = (next: Direction) => {
    setDirection(next);
    const nextConfig = DIRECTIONS.find((option) => option.value === next)!;
    if (file && file.extension !== nextConfig.sourceExt) setFile(null);
  };

  const selectFile = (incoming: ManagedFile[]) => {
    const match = incoming.find((candidate) => candidate.extension === config.sourceExt);
    if (match) {
      setFile(match);
    } else if (incoming.length > 0) {
      toast.error(
        t("pages.doc.pleaseAddExt", { ext: config.sourceExt, label: config.label }),
      );
    }
  };

  const baseName = () => {
    if (!file) return "converted";
    return file.name.replace(/\.[^.]+$/, "") || "converted";
  };

  const convert = async () => {
    if (!file) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: `${baseName()}.${config.targetExt}`,
      filters: [{ name: config.targetName, extensions: [config.targetExt] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    const run = direction === "csv-to-xml" ? csvToXml : xmlToCsv;

    await runJob({
      toolId: "doc.xml",
      title: `${config.label}: ${file.name}`,
      inputPaths: [file.path],
      work: async ({ onProgress, signal }) => {
        const result = await run({
          input: file.path,
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(t("pages.doc.convertedRecords", { count: result.recordCount }), {
          description: t("pages.doc.savedAs", { name: config.targetName }),
        });
        return { output: result, outputPaths: [output] };
      },
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-2 p-4">
          <Label>{t("pages.doc.direction")}</Label>
          <div className="grid grid-cols-2 gap-2">
            {DIRECTIONS.map((option) => {
              const Icon = option.value === "csv-to-xml" ? Table : FileCode;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => changeDirection(option.value)}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium transition-colors",
                    direction === option.value
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-accent",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Dropzone
        hint={t("pages.doc.addFileExt", { ext: config.sourceExt })}
        onFiles={selectFile}
      />

      <Card>
        <CardContent className="p-4">
          {!file ? (
            <EmptyState
              icon={
                direction === "csv-to-xml" ? (
                  <Table className="h-5 w-5" />
                ) : (
                  <FileCode className="h-5 w-5" />
                )
              }
              title={t("pages.doc.noFile")}
              description={t("pages.doc.dropFileExt", { ext: config.sourceExt })}
            />
          ) : (
            <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs font-medium uppercase text-muted-foreground">
                {config.sourceExt}
                <ArrowRight className="h-3.5 w-3.5" />
                {config.targetExt}
              </div>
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
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2">
        <Button onClick={convert} disabled={!file}>
          <Play className="h-4 w-4" />
          {t("pages.doc.convertTo", { name: config.targetName })}
        </Button>
        <p className="text-xs text-muted-foreground">
          {t("pages.common.saveHint")}
        </p>
      </div>
    </div>
  );
}
