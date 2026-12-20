import { create } from "zustand";
import type { AccentId, LayoutThemeId, ThemeId, ThemeMode } from "@/types/theme";
import { useAuthStore } from "@/store/useAuthStore";

const MODE_KEY = "linkdit-pad-theme-mode";
const THEME_KEY = "linkdit-pad-theme";
const ACCENT_KEY = "linkdit-pad-accent";
const LAYOUT_THEME_KEY = "typodocs-layout-theme";

const MODES: readonly ThemeMode[] = ["light", "dark", "system"];
const THEMES: readonly ThemeId[] = ["midnight", "obsidian", "slate", "arctic", "paper", "forest"];
const LAYOUT_THEMES: readonly LayoutThemeId[] = ["workspace", "cloud", "obsidian-glass", "studio", "aurora-glass", "creative-pro"];
const ACCENTS: readonly AccentId[] = ["blue", "purple", "cyan", "green", "orange", "pink"];

interface ThemeState {
  themeMode: ThemeMode;
  themeId: ThemeId;
  accentId: AccentId;
  layoutThemeId: LayoutThemeId;
  resolvedMode: "light" | "dark";
  setThemeMode: (mode: ThemeMode) => void;
  setTheme: (id: ThemeId) => void;
  setAccent: (id: AccentId) => void;
  setLayoutTheme: (id: LayoutThemeId) => void;
  applyResolvedMode: () => void;
}

function resolveSystemPreference(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function load<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored && (allowed as readonly string[]).includes(stored)) return stored as T;
  } catch {}
  return fallback;
}

function loadLayoutTheme(): LayoutThemeId {
  try {
    const stored = localStorage.getItem(LAYOUT_THEME_KEY);
    // Restore the classic TypoDocs writing workspace as the default layout.
    // Existing installs on the recently introduced Creative Pro default are migrated back too.
    if (!stored || stored === "creative-pro") {
      localStorage.setItem(LAYOUT_THEME_KEY, "workspace");
      return "workspace";
    }
    if ((LAYOUT_THEMES as readonly string[]).includes(stored)) return stored as LayoutThemeId;
  } catch {}
  return "workspace";
}

function applyThemeToDom(themeId: ThemeId, accentId: AccentId, resolved: "light" | "dark") {
  const root = document.documentElement;
  root.classList.add("theme-transition");
  root.setAttribute("data-theme", themeId);
  root.setAttribute("data-accent", accentId);
  root.classList.toggle("dark", resolved === "dark");
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove("theme-transition");
    });
  });
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  themeMode: load(MODE_KEY, MODES, "system"),
  themeId: load(THEME_KEY, THEMES, "arctic"),
  accentId: load(ACCENT_KEY, ACCENTS, "blue"),
  layoutThemeId: loadLayoutTheme(),
  resolvedMode: resolveSystemPreference(),

  setThemeMode: (mode) => {
    set({ themeMode: mode });
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {}
    get().applyResolvedMode();
  },

  setTheme: (id) => {
    set({ themeId: id });
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {}
    const { resolvedMode } = get();
    applyThemeToDom(id, get().accentId, resolvedMode);
  },

  setLayoutTheme: (id) => {
    const isVipTheme = ["obsidian-glass", "studio", "aurora-glass"].includes(id);
    if (isVipTheme && !useAuthStore.getState().entitlements.includes("themes.vip")) return;
    set({ layoutThemeId: id });
    try { localStorage.setItem(LAYOUT_THEME_KEY, id); } catch {}
    document.documentElement.setAttribute("data-layout-theme", id);
  },

  setAccent: (id) => {
    set({ accentId: id });
    try {
      localStorage.setItem(ACCENT_KEY, id);
    } catch {}
    const { resolvedMode } = get();
    applyThemeToDom(get().themeId, id, resolvedMode);
  },

  applyResolvedMode: () => {
    const { themeMode, themeId, accentId } = get();
    const storedLayoutTheme = get().layoutThemeId;
    const auth = useAuthStore.getState();
    const hasVipThemes = auth.entitlements.includes("themes.vip");
    const shouldEnforceEntitlement = auth.status !== "loading";
    const layoutThemeId = shouldEnforceEntitlement && !hasVipThemes && ["obsidian-glass", "studio", "aurora-glass"].includes(storedLayoutTheme)
      ? "workspace"
      : storedLayoutTheme;
    if (layoutThemeId !== storedLayoutTheme) {
      set({ layoutThemeId });
      try { localStorage.setItem(LAYOUT_THEME_KEY, layoutThemeId); } catch {}
    }
    const resolved = themeMode === "system" ? resolveSystemPreference() : themeMode;
    set({ resolvedMode: resolved });
    applyThemeToDom(themeId, accentId, resolved);
    document.documentElement.setAttribute("data-layout-theme", layoutThemeId);
  },
}));