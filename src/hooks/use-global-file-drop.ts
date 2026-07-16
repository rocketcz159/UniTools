import { useEffect, useState } from "react";
import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { useImportFiles } from "@/hooks/use-import-files";

/**
 * Wires OS-level (Tauri) and DOM-level (browser) file drops into the app.
 * Returns whether a drag is currently hovering, so the shell can show a
 * full-window drop overlay.
 */
export function useGlobalFileDrop() {
  const [isDragging, setDragging] = useState(false);
  const { ingestPaths, ingestFiles } = useImportFiles();

  // Native Tauri drag & drop (provides real filesystem paths).
  useEffect(() => {
    const platform = container.resolve(PLATFORM);
    if (!platform.isTauri) return;
    const off = platform.onFileDrop((paths) => {
      setDragging(false);
      ingestPaths(paths);
    });
    return off;
  }, [ingestPaths]);

  // Browser drag & drop (dev preview).
  useEffect(() => {
    const platform = container.resolve(PLATFORM);
    if (platform.isTauri) return;

    let depth = 0;
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      depth++;
      setDragging(true);
    };
    const onLeave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length) ingestFiles(files);
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [ingestFiles]);

  return { isDragging };
}
