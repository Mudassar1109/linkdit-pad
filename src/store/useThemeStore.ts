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
  themeMode: ThemeMode;
  resolvedMode: "light" | "dark";
  setThemeMode: (mode: ThemeMode) => void;
  applyResolvedMode: () => void;
}

/**
 * TypoDocs ships one fixed TypoDocs Pro workspace design. Theme collections,
 * layout presets, color palettes and accent selectors are removed. Light,
 * dark and system display modes remain available as accessibility controls.
 */
export const useThemeStore = create<ThemeState>((set, get) => ({
  themeMode: loadThemeMode(),
  resolvedMode: resolveSystemPreference(),

  setThemeMode: (mode) => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {}
    set({ themeMode: mode });
    get().applyResolvedMode();
  },

  applyResolvedMode: () => {
    const { themeMode } = get();
    const resolved = themeMode === "system" ? resolveSystemPreference() : themeMode;
    set({ resolvedMode: resolved });

    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.setAttribute("data-layout-theme", "creative-pro");
  },
}));
