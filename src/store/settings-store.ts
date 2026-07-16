import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";
export type UILanguage = "system" | "cs" | "en";

export interface SettingsState {
  theme: ThemeMode;
  language: UILanguage;
  /** Default folder for produced files (empty => ask each time). */
  defaultOutputDir: string;
  autoUpdate: boolean;
  hardwareAcceleration: boolean;
  /** Number of jobs the queue runs concurrently. */
  maxConcurrentJobs: number;
  translationProviderId: string;
  aiProviderId: string;
  /** Keyboard shortcuts keyed by command id. */
  shortcuts: Record<string, string>;

  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: UILanguage) => void;
  setDefaultOutputDir: (dir: string) => void;
  setAutoUpdate: (value: boolean) => void;
  setHardwareAcceleration: (value: boolean) => void;
  setMaxConcurrentJobs: (value: number) => void;
  setTranslationProvider: (id: string) => void;
  setAiProvider: (id: string) => void;
  setShortcut: (commandId: string, keys: string) => void;
}

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  "command-palette": "Ctrl+K",
  "toggle-theme": "Ctrl+J",
  "toggle-sidebar": "Ctrl+B",
  notifications: "Ctrl+Shift+N",
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      language: "system",
      defaultOutputDir: "",
      autoUpdate: true,
      hardwareAcceleration: true,
      maxConcurrentJobs: 2,
      translationProviderId: "mock",
      aiProviderId: "",
      shortcuts: DEFAULT_SHORTCUTS,

      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setDefaultOutputDir: (defaultOutputDir) => set({ defaultOutputDir }),
      setAutoUpdate: (autoUpdate) => set({ autoUpdate }),
      setHardwareAcceleration: (hardwareAcceleration) =>
        set({ hardwareAcceleration }),
      setMaxConcurrentJobs: (maxConcurrentJobs) => set({ maxConcurrentJobs }),
      setTranslationProvider: (translationProviderId) =>
        set({ translationProviderId }),
      setAiProvider: (aiProviderId) => set({ aiProviderId }),
      setShortcut: (commandId, keys) =>
        set((s) => ({ shortcuts: { ...s.shortcuts, [commandId]: keys } })),
    }),
    { name: "unitools.settings" },
  ),
);
