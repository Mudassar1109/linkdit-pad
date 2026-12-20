import { create } from "zustand";
import type { ThemeMode } from "@/types/theme";

const MODE_KEY = "linkdit-pad-theme-mode";
const MODES: readonly ThemeMode[] = ["light", "dark", "system"];

function resolveSystemPreference(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function loadThemeMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    if (stored && (MODES as readonly string[]).includes(stored)) return stored as ThemeMode;
  } catch {}
  return "system";
}

interface ThemeState {
  resolvedMode: "light" | "dark";
  applyResolvedMode: () => void;
}

/**
 * TypoDocs ships one fixed workspace design. The theme collection and palette
 * selectors are removed; color mode continues to follow the user's saved
 * system preference without exposing a theme customization screen.
 */
export const useThemeStore = create<ThemeState>((set) => ({
  resolvedMode: resolveSystemPreference(),
  applyResolvedMode: () => {
    const mode = loadThemeMode();
    const resolved = mode === "system" ? resolveSystemPreference() : mode;
    set({ resolvedMode: resolved });

    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.setAttribute("data-layout-theme", "creative-pro");
    root.setAttribute("data-theme", "arctic");
    root.setAttribute("data-accent", "purple");
  },
}));
