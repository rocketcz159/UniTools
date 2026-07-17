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
  /** Base URL of the OpenAI-compatible AI endpoint. */
  aiEndpoint: string;
  /** Model used for AI features (e.g. `gpt-4o-mini`). */
  aiModel: string;
  /** API key for hosted AI backends (empty for keyless local servers). */
  aiApiKey: string;
  /** Base URL of the local Ollama server. */
  ollamaEndpoint: string;
  /** Ollama model used for translation (e.g. `llama3.1`). */
  ollamaModel: string;
  /** DeepL API key (empty => DeepL unavailable). */
  deeplApiKey: string;
  /** DeepL plan selecting the API host. */
  deeplPlan: "free" | "pro";
  /** Base URL of a self-hosted LibreTranslate server. */
  libreEndpoint: string;
  /** Optional LibreTranslate API key. */
  libreApiKey: string;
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
  setAiEndpoint: (value: string) => void;
  setAiModel: (value: string) => void;
  setAiApiKey: (value: string) => void;
  setOllamaEndpoint: (value: string) => void;
  setOllamaModel: (value: string) => void;
  setDeeplApiKey: (value: string) => void;
  setDeeplPlan: (value: "free" | "pro") => void;
  setLibreEndpoint: (value: string) => void;
  setLibreApiKey: (value: string) => void;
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
      translationProviderId: "mymemory",
      aiProviderId: "openai",
      aiEndpoint: "https://api.openai.com/v1",
      aiModel: "gpt-4o-mini",
      aiApiKey: "",
      ollamaEndpoint: "http://127.0.0.1:11434",
      ollamaModel: "llama3.1",
      deeplApiKey: "",
      deeplPlan: "free",
      libreEndpoint: "http://127.0.0.1:5000",
      libreApiKey: "",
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
      setAiEndpoint: (aiEndpoint) => set({ aiEndpoint }),
      setAiModel: (aiModel) => set({ aiModel }),
      setAiApiKey: (aiApiKey) => set({ aiApiKey }),
      setOllamaEndpoint: (ollamaEndpoint) => set({ ollamaEndpoint }),
      setOllamaModel: (ollamaModel) => set({ ollamaModel }),
      setDeeplApiKey: (deeplApiKey) => set({ deeplApiKey }),
      setDeeplPlan: (deeplPlan) => set({ deeplPlan }),
      setLibreEndpoint: (libreEndpoint) => set({ libreEndpoint }),
      setLibreApiKey: (libreApiKey) => set({ libreApiKey }),
      setShortcut: (commandId, keys) =>
        set((s) => ({ shortcuts: { ...s.shortcuts, [commandId]: keys } })),
    }),
    { name: "unitools.settings" },
  ),
);
