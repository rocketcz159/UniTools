import { useState } from "react";
import { Play, Table } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { FileStager } from "@/components/common/FileStager";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { mergeExcel } from "@/services/documents/documents-service";
import { runJob } from "@/services/queue/run-job";
import type { ManagedFile } from "@/types";

const EXCEL_EXTENSIONS = ["xlsx", "xls", "ods"];

/**
 * Excel merge workspace: combines every worksheet of every added workbook into a
 * single .xlsx via the native Rust engine. Value-level merge (styles, formulas,
 * charts and images are not preserved). Reading and writing happen in Rust; this
 * screen only stages the workbooks and picks the destination.
 */
export default function ExcelMergePage() {
  const [files, setFiles] = useState<ManagedFile[]>([]);

  const changeFiles = (incoming: ManagedFile[]) => {
    const excel = incoming.filter((file) => EXCEL_EXTENSIONS.includes(file.extension));
    if (excel.length < incoming.length) {
      toast.error("Only .xlsx, .xls or .ods workbooks can be merged.");
    }
    setFiles(excel);
  };

  const merge = async () => {
    if (files.length === 0) return;
    const platform = container.resolve(PLATFORM);
    const output = await platform.saveFileDialog({
      defaultPath: "merged.xlsx",
      filters: [{ name: "Excel workbook", extensions: ["xlsx"] }],
    });
    if (!output) return;

    const jobId = crypto.randomUUID();
    await runJob({
      toolId: "doc.excel-merge",
      title: `Merge ${files.length} workbook(s)`,
      inputPaths: files.map((file) => file.path),
      work: async ({ onProgress, signal }) => {
        const result = await mergeExcel({
          inputs: files.map((file) => file.path),
          output,
          jobId,
          onProgress: (ratio) => onProgress({ ratio }),
          signal,
        });
        toast.success(`Merged ${result.sheetCount} sheet(s)`, {
          description: `${result.rowCount.toLocaleString()} rows written to one workbook.`,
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
        accept={["spreadsheet"]}
        hint="Add Excel workbooks (.xlsx, .xls, .ods) to merge"
      />

      <div className="flex items-center gap-2">
        <Button onClick={merge} disabled={files.length === 0}>
          <Play className="h-4 w-4" />
          Merge workbooks
        </Button>
        <p className="text-xs text-muted-foreground">
          Every sheet is copied into one .xlsx. Values only — styles, formulas and
          charts are not preserved. You'll choose where to save next.
        </p>
      </div>

      {files.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Table className="h-3.5 w-3.5" />
          Sheets keep their names; duplicates get a numeric suffix.
        </p>
      )}
    </div>
  );
}
