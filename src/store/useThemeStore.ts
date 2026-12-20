import { create } from "zustand";
import type { ThemeMode } from "@/types/theme";

const MODE_KEY = "linkdit-pad-theme-mode";

interface ThemeState {
  themeMode: ThemeMode;
  resolvedMode: "light";
  setThemeMode: (mode: ThemeMode) => void;
  applyResolvedMode: () => void;
}

/** TypoDocs uses a single fixed white and neutral-grey workspace. */
export const useThemeStore = create<ThemeState>((set) => ({
  themeMode: "light",
  resolvedMode: "light",

  setThemeMode: (_mode) => {
    try {
      localStorage.setItem(MODE_KEY, "light");
    } catch {}
    set({ themeMode: "light", resolvedMode: "light" });
    document.documentElement.classList.remove("dark");
  },

  applyResolvedMode: () => {
    try {
      localStorage.setItem(MODE_KEY, "light");
    } catch {}
    const root = document.documentElement;
    root.classList.remove("dark");
    root.setAttribute("data-layout-theme", "creative-pro");
    set({ themeMode: "light", resolvedMode: "light" });
  },
}));
