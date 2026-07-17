import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, ImageIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dropzone } from "@/components/common/Dropzone";
import { EmptyState } from "@/components/common/EmptyState";
import { fileService } from "@/services/file/file-service";
import { useI18n } from "@/hooks/use-i18n";
import type { ManagedFile } from "@/types";

interface ImageStagerProps {
  files: ManagedFile[];
  onChange: (files: ManagedFile[]) => void;
  hint?: string;
  /** When true, only the most recently added image is kept (single-file tools). */
  single?: boolean;
  /** When true, show a position badge and up/down controls to reorder images. */
  reorderable?: boolean;
}

/**
 * Reusable staging area for image tools: a dropzone plus the list of added
 * images with per-item removal and optional reordering. Only image files are
 * accepted; other kinds are ignored so mixed drops behave predictably.
 */
export function ImageStager({ files, onChange, hint, single, reorderable }: ImageStagerProps) {
  const { t } = useI18n();
  const addFiles = (incoming: ManagedFile[]) => {
    const images = incoming.filter((file) => file.kind === "image");
    if (images.length === 0) return;
    onChange(single ? [images[images.length - 1]] : [...files, ...images]);
  };

  const remove = (id: string) => onChange(files.filter((file) => file.id !== id));

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= files.length) return;
    const next = [...files];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <Dropzone hint={hint ?? t("pages.image.stagerHint")} onFiles={addFiles} />

      <Card>
        <CardContent className="p-4">
          {files.length === 0 ? (
            <EmptyState
              icon={<ImageIcon className="h-5 w-5" />}
              title={t("pages.image.stagerEmptyTitle")}
              description={t("pages.image.stagerEmptyDesc")}
            />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {t("pages.image.stagerCount", { count: files.length })}
                </p>
                <Button variant="ghost" size="sm" onClick={() => onChange([])}>
                  {t("common.clear")}
                </Button>
              </div>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {files.map((file, index) => (
                    <motion.li
                      key={file.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
                    >
                      {reorderable ? (
                        <Badge variant="secondary" className="tabular-nums">
                          {index + 1}
                        </Badge>
                      ) : null}
                      <ImageIcon className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{file.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {fileService.formatSize(file.size)}
                        </p>
                      </div>
                      <div className="flex items-center">
                        {reorderable ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => move(index, -1)}
                              disabled={index === 0}
                            >
                              <ArrowUp className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => move(index, 1)}
                              disabled={index === files.length - 1}
                            >
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                          </>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          onClick={() => remove(file.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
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
