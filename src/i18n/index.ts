import type { UILanguage } from "@/store/settings-store";
import { en, type Dictionary } from "./en";
import { cs } from "./cs";

export type Locale = "en" | "cs";

const DICTIONARIES: Record<Locale, Dictionary> = { en, cs };

/** Resolves the effective locale, mapping `system` to the OS/browser language. */
export function resolveLocale(language: UILanguage): Locale {
  if (language === "cs" || language === "en") return language;
  const navLang =
    typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "en";
  return navLang.startsWith("cs") ? "cs" : "en";
}

/** Fills `{name}` placeholders in a template with the provided values. */
function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

/** Looks a dot-path (e.g. `settings.theme`) up in a dictionary. */
function lookup(dictionary: Dictionary, key: string): string | undefined {
  const value = key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object"
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
  return typeof value === "string" ? value : undefined;
}

/**
 * Translates a dot-path key for a locale, falling back to English and finally
 * to the key itself so missing entries are visible but never crash the UI.
 */
export function translate(
  locale: Locale,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const raw = lookup(DICTIONARIES[locale], key) ?? lookup(en, key) ?? key;
  return interpolate(raw, vars);
}

/** Localized title/description for a tool id, falling back to the descriptor. */
type ToolEntry = { title: string; description: string };

export function toolText(
  locale: Locale,
  id: string,
  fallback: ToolEntry,
): ToolEntry {
  const tools = DICTIONARIES[locale].tools as Record<string, ToolEntry | undefined>;
  const fallbackTools = en.tools as Record<string, ToolEntry | undefined>;
  const entry = tools[id] ?? fallbackTools[id];
  return {
    title: entry?.title ?? fallback.title,
    description: entry?.description ?? fallback.description,
  };
}

export type { Dictionary };
