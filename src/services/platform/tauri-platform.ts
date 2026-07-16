import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { platform, version, arch } from "@tauri-apps/plugin-os";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type {
  OpenDialogOptions,
  OsInfo,
  PlatformBridge,
  SaveDialogOptions,
} from "./types";

/** Native implementation backed by Tauri v2 plugins. */
export class TauriPlatform implements PlatformBridge {
  readonly isTauri = true;

  async openFileDialog(options?: OpenDialogOptions): Promise<string[]> {
    const selection = await open({
      multiple: options?.multiple ?? false,
      directory: options?.directory ?? false,
      filters: options?.filters,
    });
    if (selection == null) return [];
    return Array.isArray(selection) ? selection : [selection];
  }

  async saveFileDialog(options?: SaveDialogOptions): Promise<string | null> {
    const result = await save({
      defaultPath: options?.defaultPath,
      filters: options?.filters,
    });
    return result ?? null;
  }

  async readFileBytes(path: string): Promise<Uint8Array> {
    return readFile(path);
  }

  async writeFileBytes(path: string, data: Uint8Array): Promise<void> {
    await writeFile(path, data);
  }

  async revealInFolder(_path: string): Promise<void> {
    // Wired to a Rust command (opener plugin) in a later phase.
  }

  async getOsInfo(): Promise<OsInfo> {
    return { platform: platform(), version: version(), arch: arch() };
  }

  onFileDrop(handler: (paths: string[]) => void): () => void {
    let dispose = () => {};
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "drop") {
          handler(event.payload.paths);
        }
      })
      .then((unlisten) => {
        dispose = unlisten;
      });
    return () => dispose();
  }
}
