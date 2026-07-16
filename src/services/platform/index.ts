import { createToken } from "@/core/di/container";
import type { PlatformBridge } from "./types";
import { WebPlatform } from "./web-platform";

export * from "./types";

export const PLATFORM = createToken<PlatformBridge>("PlatformBridge");

/** Detect the Tauri runtime without importing native modules in the browser. */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Build the appropriate platform bridge. The Tauri implementation is imported
 * lazily so the native plugin code never loads in the browser preview.
 */
export async function createPlatform(): Promise<PlatformBridge> {
  if (isTauriRuntime()) {
    const { TauriPlatform } = await import("./tauri-platform");
    return new TauriPlatform();
  }
  return new WebPlatform();
}
