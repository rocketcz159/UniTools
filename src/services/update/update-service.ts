import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for the native self-updater. The check, signed download and
 * install all happen in Rust (see `src-tauri/src/updater`); this module invokes
 * those commands and bridges download progress into `onProgress`. In the web
 * preview there is nothing to update, so the calls no-op.
 */

/** Metadata about an available update (camelCase ← Rust). */
export interface UpdateInfo {
  /** Version offered by the update server. */
  version: string;
  /** Version currently running. */
  currentVersion: string;
  /** Optional release notes / changelog. */
  notes?: string;
}

interface ProgressPayload {
  jobId: string;
  done: number;
  total: number;
}

const PROGRESS_EVENT = "update:progress";

/** Fallback version used in the web preview (mirrors `tauri.conf.json`). */
const FALLBACK_VERSION = "0.1.0";

/** Reads the running app version from the backend (falls back on web). */
export async function getAppVersion(): Promise<string> {
  if (!isTauriRuntime()) return FALLBACK_VERSION;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const info = await invoke<{ version: string }>("app_info");
    return info.version || FALLBACK_VERSION;
  } catch {
    return FALLBACK_VERSION;
  }
}

/**
 * Checks the update endpoint for a newer signed release. Resolves to `null`
 * when the app is up to date or when not running in the desktop app.
 */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<UpdateInfo | null>("update_check");
}

export interface InstallUpdateParams {
  onProgress?: (ratio: number) => void;
}

/**
 * Downloads, verifies and installs the pending update, then restarts the app.
 * On success this never resolves (the process relaunches). Desktop only.
 */
export async function installUpdate(
  params: InstallUpdateParams = {},
): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("Updates are only available in the desktop app.");
  }

  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");

  let unlisten: (() => void) | undefined;
  if (params.onProgress) {
    unlisten = await listen<ProgressPayload>(PROGRESS_EVENT, (event) => {
      const { done, total } = event.payload;
      if (total > 0) params.onProgress?.(Math.min(done / total, 1));
    });
  }

  try {
    await invoke<void>("update_install");
  } finally {
    unlisten?.();
  }
}

/**
 * A startup auto-check may find an update before the About page mounts. It
 * stashes the result here so the update panel can surface it without a second
 * network round-trip.
 */
let pendingStartupUpdate: UpdateInfo | null = null;

/** Consumes and clears any update found by the startup auto-check. */
export function takePendingStartupUpdate(): UpdateInfo | null {
  const value = pendingStartupUpdate;
  pendingStartupUpdate = null;
  return value;
}

/**
 * Best-effort background check run at startup when automatic updates are on.
 * Never throws: a failed check (e.g. offline, endpoint not yet configured) is
 * silently ignored so it can never block or disrupt launch.
 */
export async function maybeAutoCheckForUpdate(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { useSettingsStore } = await import("@/store/settings-store");
    if (!useSettingsStore.getState().autoUpdate) return;

    const found = await checkForUpdate();
    if (!found) return;
    pendingStartupUpdate = found;

    const { toast } = await import("sonner");
    const { resolveLocale, translate } = await import("@/i18n");
    const locale = resolveLocale(useSettingsStore.getState().language);
    toast(translate(locale, "update.available", { version: found.version }), {
      description: translate(locale, "update.toastHint"),
    });
  } catch {
    // Startup update checks are advisory — ignore all failures.
  }
}
