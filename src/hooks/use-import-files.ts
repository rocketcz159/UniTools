import { useCallback } from "react";
import { container } from "@/core/di/container";
import { PLATFORM, type OpenDialogOptions } from "@/services/platform";
import { fileService } from "@/services/file/file-service";
import { useFilesStore } from "@/store/files-store";
import { useHistoryStore } from "@/store/history-store";
import type { ManagedFile } from "@/types";

/**
 * Central entry point for bringing files into the app. Used by the toolbar,
 * dashboard and every tool screen so the ingestion path stays consistent.
 */
export function useImportFiles() {
  const addFiles = useFilesStore((s) => s.addFiles);
  const addRecent = useHistoryStore((s) => s.addRecentFiles);

  const ingestPaths = useCallback(
    (paths: string[]): ManagedFile[] => {
      const managed = paths.map((p) => fileService.fromPath(p));
      if (managed.length) {
        addFiles(managed);
        addRecent(managed);
      }
      return managed;
    },
    [addFiles, addRecent],
  );

  const ingestFiles = useCallback(
    (files: File[]): ManagedFile[] => {
      const managed = files.map((f) => fileService.fromFile(f));
      if (managed.length) {
        addFiles(managed);
        addRecent(managed);
      }
      return managed;
    },
    [addFiles, addRecent],
  );

  const openPicker = useCallback(
    async (options?: OpenDialogOptions) => {
      const platform = container.resolve(PLATFORM);
      const paths = await platform.openFileDialog({
        multiple: true,
        ...options,
      });
      return ingestPaths(paths);
    },
    [ingestPaths],
  );

  return { openPicker, ingestPaths, ingestFiles };
}
