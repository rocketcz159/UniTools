import { create } from "zustand";
import type { ManagedFile } from "@/types";

interface FilesState {
  /** Files currently staged for an action (e.g. after a global drop). */
  staged: ManagedFile[];
  /** Whether the "what do you want to do?" action sheet is open. */
  actionSheetOpen: boolean;
  addFiles: (files: ManagedFile[]) => void;
  removeFile: (id: string) => void;
  reorder: (from: number, to: number) => void;
  clear: () => void;
  setActionSheetOpen: (open: boolean) => void;
}

export const useFilesStore = create<FilesState>((set) => ({
  staged: [],
  actionSheetOpen: false,
  addFiles: (files) =>
    set((s) => ({ staged: [...s.staged, ...files], actionSheetOpen: true })),
  removeFile: (id) =>
    set((s) => ({ staged: s.staged.filter((f) => f.id !== id) })),
  reorder: (from, to) =>
    set((s) => {
      const next = [...s.staged];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { staged: next };
    }),
  clear: () => set({ staged: [], actionSheetOpen: false }),
  setActionSheetOpen: (actionSheetOpen) => set({ actionSheetOpen }),
}));
