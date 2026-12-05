import { create } from "zustand";
import type { AppSettings, EditorSettings, AppearanceSettings, GeneralSettings, ShortcutConfig } from "@/types/settings";

const STORAGE_KEY = "linkdit-pad-settings";

const DEFAULT_SHORTCUTS: ShortcutConfig[] = [
  { key: "n", ctrl: true, command: "file.new", label: "New File", labelKey: "commands.newFile" },
  { key: "o", ctrl: true, command: "file.open", label: "Open File", labelKey: "commands.openFile" },
  { key: "s", ctrl: true, command: "file.save", label: "Save", labelKey: "commands.save" },
  { key: "s", ctrl: true, shift: true, command: "file.saveAs", label: "Save As", labelKey: "commands.saveAs" },
  { key: "p", ctrl: true, command: "file.print", label: "Print", labelKey: "commands.print" },
  { key: "z", ctrl: true, command: "edit.undo", label: "Undo", labelKey: "commands.undo" },
  { key: "y", ctrl: true, command: "edit.redo", label: "Redo", labelKey: "commands.redo" },
  { key: "x", ctrl: true, command: "edit.cut", label: "Cut", labelKey: "commands.cut" },
  { key: "c", ctrl: true, command: "edit.copy", label: "Copy", labelKey: "commands.copy" },
  { key: "v", ctrl: true, command: "edit.paste", label: "Paste", labelKey: "commands.paste" },
  { key: "a", ctrl: true, command: "edit.selectAll", label: "Select All", labelKey: "commands.selectAll" },
  { key: "f", ctrl: true, command: "search.find", label: "Find", labelKey: "commands.find" },
  { key: "h", ctrl: true, command: "search.replace", label: "Replace", labelKey: "commands.replace" },
  { key: "b", ctrl: true, command: "format.bold", label: "Bold", labelKey: "commands.bold" },
  { key: "i", ctrl: true, command: "format.italic", label: "Italic", labelKey: "commands.italic" },
  { key: "u", ctrl: true, command: "format.underline", label: "Underline", labelKey: "commands.underline" },
  { key: "k", ctrl: true, command: "format.strikethrough", label: "Strikethrough", labelKey: "commands.strikethrough" },
  { key: "p", ctrl: true, shift: true, command: "commandPalette.open", label: "Command Palette", labelKey: "commands.commandPalette" },
  { key: "d", ctrl: true, shift: true, command: "editor.duplicateLine", label: "Duplicate Line", labelKey: "commands.duplicateLine" },
  { key: "/", ctrl: true, command: "editor.toggleComment", label: "Toggle Comment", labelKey: "commands.toggleComment" },
  { key: "ArrowUp", ctrl: true, alt: true, command: "editor.moveLineUp", label: "Move Line Up", labelKey: "commands.moveLineUp" },
  { key: "ArrowDown", ctrl: true, alt: true, command: "editor.moveLineDown", label: "Move Line Down", labelKey: "commands.moveLineDown" },
  { key: "b", ctrl: true, shift: true, command: "sidebar.toggle", label: "Toggle Sidebar", labelKey: "commands.toggleSidebar" },
  { key: "`", ctrl: true, command: "terminal.toggle", label: "Toggle Terminal", labelKey: "commands.toggleTerminal" },
];

const DEFAULT_EDITOR: EditorSettings = {
  fontSize: 16,
  fontFamily: "Segoe UI Variable Text",
  lineHeight: 1.7,
  letterSpacing: 0,
  tabSize: 4,
  wordWrap: true,
  lineNumbers: true,
  minimap: false,
  autoSave: true,
  autoSaveDelay: 3000,
  spellCheck: true,
  defaultMode: "plain",
  smoothCursor: true,
  currentLineHighlight: true,
  bracketPair: true,
  formatOnSave: false,
};

const DEFAULT_APPEARANCE: AppearanceSettings = {
  themeMode: "system",
  accentColor: "#2563EB",
  cornerRadius: 14,
  animationSpeed: "normal",
  sidebarWidth: 280,
  showStatusBar: true,
  showMinimap: false,
  uiFont: "Segoe UI Variable",
  editorFont: "Segoe UI Variable Text",
  monoFont: "Cascadia Code",
};

const DEFAULT_GENERAL: GeneralSettings = {
  language: "en",
  autoUpdate: true,
  telemetry: false,
  startupBehavior: "new-document",
};

function loadPersisted<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { ...fallback, ...parsed };
      }
      if (Array.isArray(parsed) && Array.isArray(fallback)) {
        return parsed as T;
      }
    }
  } catch {}
  return fallback;
}

function persist(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

interface SettingsState extends AppSettings {
  isOpen: boolean;
  setGeneral: (general: Partial<GeneralSettings>) => void;
  setAppearance: (appearance: Partial<AppearanceSettings>) => void;
  setEditor: (editor: Partial<EditorSettings>) => void;
  setShortcuts: (shortcuts: ShortcutConfig[]) => void;
  resetSettings: () => void;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  isOpen: false,
  general: loadPersisted(`${STORAGE_KEY}.general`, DEFAULT_GENERAL),
  appearance: loadPersisted(`${STORAGE_KEY}.appearance`, DEFAULT_APPEARANCE),
  editor: loadPersisted(`${STORAGE_KEY}.editor`, DEFAULT_EDITOR),
  shortcuts: loadPersisted(`${STORAGE_KEY}.shortcuts`, DEFAULT_SHORTCUTS),

  setGeneral: (general) =>
    set((s) => {
      const next = { ...s.general, ...general };
      persist(`${STORAGE_KEY}.general`, next);
      return { general: next };
    }),

  setAppearance: (appearance) =>
    set((s) => {
      const next = { ...s.appearance, ...appearance };
      persist(`${STORAGE_KEY}.appearance`, next);
      return { appearance: next };
    }),

  setEditor: (editor) =>
    set((s) => {
      const next = { ...s.editor, ...editor };
      persist(`${STORAGE_KEY}.editor`, next);
      return { editor: next };
    }),

  setShortcuts: (shortcuts) => {
    persist(`${STORAGE_KEY}.shortcuts`, shortcuts);
    set({ shortcuts });
  },
  resetSettings: () => {
    persist(`${STORAGE_KEY}.general`, DEFAULT_GENERAL);
    persist(`${STORAGE_KEY}.appearance`, DEFAULT_APPEARANCE);
    persist(`${STORAGE_KEY}.editor`, DEFAULT_EDITOR);
    persist(`${STORAGE_KEY}.shortcuts`, DEFAULT_SHORTCUTS);
    set({
      general: DEFAULT_GENERAL,
      appearance: DEFAULT_APPEARANCE,
      editor: DEFAULT_EDITOR,
      shortcuts: DEFAULT_SHORTCUTS,
    });
  },
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  toggle: () => set((s) => ({ isOpen: !s.isOpen })),
}));
