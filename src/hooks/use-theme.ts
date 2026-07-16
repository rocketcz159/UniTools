import { useEffect } from "react";
import { useSettingsStore, type ThemeMode } from "@/store/settings-store";

export type ResolvedTheme = "light" | "dark";

function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === "system") return systemPrefersDark() ? "dark" : "light";
  return mode;
}

/**
 * Applies the current theme to the document root and keeps it in sync with the
 * OS when the user picks "system". Mount once, near the app root.
 */
export function useThemeController(): ResolvedTheme {
  const theme = useSettingsStore((s) => s.theme);
  const resolved = resolveTheme(theme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.style.colorScheme = resolved;
  }, [resolved]);

  useEffect(() => {
    if (theme !== "system") return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const next = mql.matches ? "dark" : "light";
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.style.colorScheme = next;
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [theme]);

  return resolved;
}

export function useResolvedTheme(): ResolvedTheme {
  const theme = useSettingsStore((s) => s.theme);
  return resolveTheme(theme);
}
