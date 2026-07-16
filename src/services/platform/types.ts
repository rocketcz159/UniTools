/**
 * Platform abstraction. The app talks to the OS exclusively through this seam,
 * so the same UI runs in a plain browser (dev) and inside Tauri (production),
 * and could be ported to another shell later without touching features.
 */
export interface OpenDialogOptions {
  multiple?: boolean;
  directory?: boolean;
  filters?: { name: string; extensions: string[] }[];
}

export interface SaveDialogOptions {
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface OsInfo {
  platform: string;
  version: string;
  arch: string;
}

export interface PlatformBridge {
  readonly isTauri: boolean;
  openFileDialog(options?: OpenDialogOptions): Promise<string[]>;
  saveFileDialog(options?: SaveDialogOptions): Promise<string | null>;
  readFileBytes(path: string): Promise<Uint8Array>;
  writeFileBytes(path: string, data: Uint8Array): Promise<void>;
  revealInFolder(path: string): Promise<void>;
  getOsInfo(): Promise<OsInfo>;
  /** Register a handler for OS-level file drops. Returns an unsubscribe fn. */
  onFileDrop(handler: (paths: string[]) => void): () => void;
}
