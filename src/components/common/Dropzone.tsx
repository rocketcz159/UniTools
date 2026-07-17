import { useCallback, useState } from "react";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useImportFiles } from "@/hooks/use-import-files";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

interface DropzoneProps {
  onFiles?: (files: ManagedFile[]) => void;
  hint?: string;
  className?: string;
}

/** Reusable drop area used inside tool screens. */
export function Dropzone({ onFiles, hint, className }: DropzoneProps) {
  const [over, setOver] = useState(false);
  const { openPicker, ingestFiles } = useImportFiles();
  const { t } = useI18n();

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(false);
      const files = Array.from(e.dataTransfer.files ?? []);
      if (files.length) onFiles?.(ingestFiles(files));
    },
    [ingestFiles, onFiles],
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors",
        over ? "border-primary bg-primary/5" : "border-border",
        className,
      )}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <UploadCloud className="h-6 w-6" />
      </div>
      <p className="text-sm font-medium">{t("dropzone.title")}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {hint ?? t("dropzone.hint")}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="mt-4"
        onClick={async () => {
          const files = await openPicker();
          onFiles?.(files);
        }}
      >
        {t("dropzone.browse")}
      </Button>
    </div>
  );
}
