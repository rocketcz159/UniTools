import { isTauriRuntime } from "@/services/platform";

/**
 * Frontend seam for secure secret storage. API keys are kept in the OS keychain
 * (Windows Credential Manager / macOS Keychain / Linux Secret Service) by the
 * Rust backend — never persisted in the webview. This module can store, delete
 * or check the *presence* of a secret; it deliberately cannot read a value back
 * (the Rust translation / AI command layer resolves the value at call time).
 */

/** The fixed set of secrets the app manages (must match the Rust allowlist). */
export type SecretId = "deepl" | "libretranslate" | "ai";

/** Stores (or overwrites) the secret for `id`. Desktop only. */
export async function setSecret(id: SecretId, value: string): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("Saving keys is only available in the desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("secret_set", { id, value });
}

/** Reports whether a non-empty secret is stored for `id`. */
export async function hasSecret(id: SecretId): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<boolean>("secret_has", { id });
}

/** Deletes the secret for `id` (a missing secret is treated as success). */
export async function deleteSecret(id: SecretId): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("Removing keys is only available in the desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("secret_delete", { id });
}

/** Persisted settings key holding the (legacy) plain-text keys, if any. */
const SETTINGS_STORAGE_KEY = "unitools.settings";

/** Legacy settings field → keychain id, for the one-time migration. */
const LEGACY_KEY_FIELDS: Record<string, SecretId> = {
  deeplApiKey: "deepl",
  aiApiKey: "ai",
  libreApiKey: "libretranslate",
};

/**
 * Moves any API keys left over from the old plain-text `localStorage` settings
 * into the OS keychain, then strips them from persisted storage. Runs once — on
 * later launches there is nothing left to migrate.
 */
async function migrateLegacyKeys(): Promise<void> {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
  if (!raw) return;

  let parsed: { state?: Record<string, unknown> };
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  const state = parsed.state;
  if (!state) return;

  let changed = false;
  for (const [field, id] of Object.entries(LEGACY_KEY_FIELDS)) {
    const value = state[field];
    if (typeof value === "string" && value) {
      try {
        await setSecret(id, value);
      } catch {
        // Keep the legacy value if the keychain write fails, so it isn't lost.
        continue;
      }
    }
    if (field in state) {
      delete state[field];
      changed = true;
    }
  }

  if (changed) {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(parsed));
  }
}

/**
 * Reconciles the settings store's key-presence flags with the keychain (the
 * source of truth) at startup, after migrating any legacy plain-text keys. This
 * keeps the synchronous `isConfigured()` checks accurate even if a key was added
 * or removed outside the app.
 */
export async function syncSecretPresence(): Promise<void> {
  if (!isTauriRuntime()) return;

  await migrateLegacyKeys();

  const { useSettingsStore } = await import("@/store/settings-store");
  const [ai, deepl, libretranslate] = await Promise.all([
    hasSecret("ai"),
    hasSecret("deepl"),
    hasSecret("libretranslate"),
  ]);

  const store = useSettingsStore.getState();
  store.setAiKeySet(ai);
  store.setDeeplKeySet(deepl);
  store.setLibreKeySet(libretranslate);
}
