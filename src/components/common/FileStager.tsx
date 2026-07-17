import { AnimatePresence, motion } from "framer-motion";
import { FileArchive, FileIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { fileService } from "@/services/file/file-service";
import { useI18n } from "@/hooks/use-i18n";
import type { FileKind, ManagedFile } from "@/types";

interface FileStagerProps {
  files: ManagedFile[];
  onChange: (files: ManagedFile[]) => void;
  hint?: string;
  /** When set, only files of these kinds are accepted; others are ignored. */
  accept?: FileKind[];
  /** When true, only the most recently added file is kept (single-file tools). */
  single?: boolean;
  /** Icon shown per row and in the empty state. */
  archive?: boolean;
}

/**
 * Reusable staging area: a dropzone plus the list of added files with per-item
 * removal. Accepts any file kind (optionally filtered via `accept`), so it can
 * pack arbitrary files, take a single archive to unpack, or gather workbooks to
 * merge. Shared across the compression and documents features.
 */
export function FileStager({ files, onChange, hint, accept, single, archive }: FileStagerProps) {
  const { t } = useI18n();
  const addFiles = (incoming: ManagedFile[]) => {
    const filtered = accept ? incoming.filter((file) => accept.includes(file.kind)) : incoming;
    if (filtered.length === 0) return;
    onChange(single ? [filtered[filtered.length - 1]] : [...files, ...filtered]);
  };

  const remove = (id: string) => onChange(files.filter((file) => file.id !== id));

  const RowIcon = archive ? FileArchive : FileIcon;

  return (
    <div className="space-y-4">
      <Dropzone hint={hint ?? t("fileStager.hint")} onFiles={addFiles} />

      <Card>
        <CardContent className="p-4">
          {files.length === 0 ? (
            <EmptyState
              icon={<RowIcon className="h-5 w-5" />}
              title={t("fileStager.emptyTitle")}
              description={t("fileStager.emptyDesc")}
            />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {t("fileStager.count", { count: files.length })}
                </p>
                <Button variant="ghost" size="sm" onClick={() => onChange([])}>
                  {t("common.clear")}
                </Button>
              </div>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {files.map((file) => (
                    <motion.li
                      key={file.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
                    >
                      <RowIcon className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{file.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {fileService.formatSize(file.size)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => remove(file.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
