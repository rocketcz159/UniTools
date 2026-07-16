import { container } from "@/core/di/container";
import { PLATFORM } from "@/services/platform";
import { useSettingsStore } from "@/store/settings-store";

/**
 * Resolves where batch image results should be written: the configured default
 * output folder when set, otherwise a folder the user picks. Returns `null` if
 * the user cancels the picker.
 */
export async function resolveOutputDir(): Promise<string | null> {
  const configured = useSettingsStore.getState().defaultOutputDir;
  if (configured) return configured;

  const platform = container.resolve(PLATFORM);
  const picked = await platform.openFileDialog({ directory: true });
  return picked[0] ?? null;
}
