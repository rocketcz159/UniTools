import type {
  OpenDialogOptions,
  OsInfo,
  PlatformBridge,
  SaveDialogOptions,
} from "./types";

/**
 * Browser fallback used during `vite dev` (no Tauri runtime). Uses the DOM file
 * picker where possible and no-ops for capabilities that require native access,
 * keeping the UI fully explorable without the desktop shell.
 */
export class WebPlatform implements PlatformBridge {
  readonly isTauri = false;

  async openFileDialog(options?: OpenDialogOptions): Promise<string[]> {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = options?.multiple ?? false;
      if (options?.filters?.length) {
        input.accept = options.filters
          .flatMap((f) => f.extensions.map((e) => `.${e}`))
          .join(",");
      }
      input.onchange = () => {
        const files = Array.from(input.files ?? []);
        resolve(files.map((f) => f.name));
      };
      input.click();
    });
  }

  async saveFileDialog(_options?: SaveDialogOptions): Promise<string | null> {
    return null;
  }

  async readFileBytes(_path: string): Promise<Uint8Array> {
    throw new Error("readFileBytes is unavailable in the browser preview.");
  }

  async writeFileBytes(_path: string, _data: Uint8Array): Promise<void> {
    throw new Error("writeFileBytes is unavailable in the browser preview.");
  }

  async revealInFolder(_path: string): Promise<void> {
    /* no-op in the browser */
  }

  async getOsInfo(): Promise<OsInfo> {
    return { platform: "web", version: "-", arch: navigator.platform };
  }

  onFileDrop(handler: (paths: string[]) => void): () => void {
    // The browser provides drop events through the DOM; the global DropZone
    // component handles those directly, so nothing to wire here.
    void handler;
    return () => {};
  }
}
