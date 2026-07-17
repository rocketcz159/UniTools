import { useEffect, useMemo } from "react";
import { useSettingsStore } from "@/store/settings-store";
import { resolveLocale, translate, toolText, type Locale } from "@/i18n";
import type { ToolDescriptor } from "@/types";

export interface Translator {
  locale: Locale;
  /** Translates a dot-path key, e.g. `t("settings.theme")`. */
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Localized title/description for a tool descriptor. */
  tool: (tool: ToolDescriptor) => { title: string; description: string };
}

/**
 * Reactive translator bound to the language chosen in Settings. Because the
 * language lives in the Zustand settings store, consuming components re-render
 * automatically when it changes — no extra context/provider needed.
 */
export function useI18n(): Translator {
  const language = useSettingsStore((state) => state.language);
  const locale = resolveLocale(language);

  return useMemo(
    () => ({
      locale,
      t: (key, vars) => translate(locale, key, vars),
      tool: (tool) =>
        toolText(locale, tool.id, {
          title: tool.title,
          description: tool.description,
        }),
    }),
    [locale],
  );
}

/** Keeps `<html lang>` in sync with the resolved locale for a11y/spellcheck. */
export function useDocumentLanguage(): void {
  const language = useSettingsStore((state) => state.language);
  const locale = resolveLocale(language);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
