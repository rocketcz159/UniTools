import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { HistoryEntry, ManagedFile } from "@/types";

interface HistoryState {
  entries: HistoryEntry[];
  recentFiles: ManagedFile[];
  addEntry: (entry: HistoryEntry) => void;
  addRecentFiles: (files: ManagedFile[]) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const MAX_ENTRIES = 200;
const MAX_RECENT = 30;

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      entries: [],
      recentFiles: [],
      addEntry: (entry) =>
        set((s) => ({ entries: [entry, ...s.entries].slice(0, MAX_ENTRIES) })),
      addRecentFiles: (files) =>
        set((s) => {
          const merged = [...files, ...s.recentFiles];
          const seen = new Set<string>();
          const deduped = merged.filter((f) => {
            if (seen.has(f.path)) return false;
            seen.add(f.path);
            return true;
          });
          return { recentFiles: deduped.slice(0, MAX_RECENT) };
        }),
      remove: (id) =>
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
      clear: () => set({ entries: [] }),
    }),
    { name: "unitools.history" },
  ),
);
