import { pluginRegistry } from "@/core/plugins/registry";
import { container } from "@/core/di/container";
import { PLATFORM, createPlatform } from "@/services/platform";
import { syncSecretPresence } from "@/services/secrets/secrets-service";
import { maybeAutoCheckForUpdate } from "@/services/update/update-service";
import { pdfPlugin } from "@/features/pdf/plugin";
import { imagePlugin } from "@/features/images/plugin";
import { documentPlugin } from "@/features/documents/plugin";
import { translatePlugin } from "@/features/translation/plugin";
import { compressPlugin } from "@/features/compression/plugin";
import { converterPlugin } from "@/features/conversion/plugin";
import { aiPlugin } from "@/features/ai/plugin";

/**
 * The set of plugins bundled with the app. In a later phase this list can be
 * augmented at runtime by discovering external plugins on disk — the registry
 * and DI container already support dynamic registration.
 */
const BUILTIN_PLUGINS = [
  pdfPlugin,
  imagePlugin,
  documentPlugin,
  translatePlugin,
  compressPlugin,
  converterPlugin,
  aiPlugin,
];

let bootstrapped: Promise<void> | null = null;

/** Idempotent app bootstrap: wire platform services and load all plugins. */
export function bootstrapApp(): Promise<void> {
  if (bootstrapped) return bootstrapped;
  bootstrapped = (async () => {
    const platform = await createPlatform();
    container.registerValue(PLATFORM, platform);
    await pluginRegistry.load(BUILTIN_PLUGINS);
    // Reconcile API-key presence flags with the OS keychain (and migrate any
    // legacy plain-text keys). Non-blocking for the rest of the app.
    void syncSecretPresence();
    // Check for a newer signed release in the background when auto-update is on.
    void maybeAutoCheckForUpdate();
  })();
  return bootstrapped;
}
