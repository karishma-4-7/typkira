import { useEffect, useState } from "react";

export type ThemePreference = "light" | "dark" | "system";
const STORAGE_KEY = "typeforge-theme";
const THEME_EVENT = "typeforge-theme-change";

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // The default theme still works when browser storage is unavailable.
  }
  return "system";
}

function applyTheme(preference: ThemePreference) {
  const dark = preference === "dark" || (preference === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);

  useEffect(() => {
    applyTheme(preference);
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onSystemTheme = () => { if (readPreference() === "system") applyTheme("system"); };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readPreference();
      setPreference(next);
      applyTheme(next);
    };
    const onThemeChange = (event: Event) => {
      const next = (event as CustomEvent<ThemePreference>).detail;
      if (next !== "light" && next !== "dark" && next !== "system") return;
      setPreference(next);
      applyTheme(next);
    };
    media?.addEventListener?.("change", onSystemTheme);
    window.addEventListener("storage", onStorage);
    window.addEventListener(THEME_EVENT, onThemeChange);
    return () => {
      media?.removeEventListener?.("change", onSystemTheme);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(THEME_EVENT, onThemeChange);
    };
  }, [preference]);

  const updatePreference = (next: ThemePreference) => {
    setPreference(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* Theme selection remains active for this page. */ }
    applyTheme(next);
    window.dispatchEvent(new CustomEvent<ThemePreference>(THEME_EVENT, { detail: next }));
  };

  return [preference, updatePreference] as const;
}
