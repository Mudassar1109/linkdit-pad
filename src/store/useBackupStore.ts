import { create } from "zustand";
import { generateId } from "@/lib/utils";
import { useEditorStore } from "@/store/useEditorStore";
import { useToastStore } from "@/store/useToastStore";
import { useI18nStore } from "@/store/useI18nStore";
import { useLockStore } from "@/store/useLockStore";
import type { EditorTab } from "@/types/editor";

export interface BackupSettings {
  enabled: boolean;
  intervalMinutes: number;
}

export interface BackupEntry {
  id: string;
  tabId: string;
  title: string;
  content: string;
  mode: string;
  filePath: string | null;
  createdAt: string;
  charCount: number;
}

const SETTINGS_KEY = "linkdit-pad-backup-settings";
const DATA_KEY = "linkdit-pad-backups";
const MAX_BACKUPS_PER_TAB = 5;

function loadSettings(): BackupSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          enabled: parsed.enabled ?? false,
          intervalMinutes: [5, 15, 30, 60].includes(parsed.intervalMinutes)
            ? parsed.intervalMinutes
            : 15,
        };
      }
    }
  } catch {}
  return { enabled: false, intervalMinutes: 15 };
}

function loadBackups(): Record<string, BackupEntry[]> {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) return parseBackupMap(JSON.parse(raw));
  } catch {}
  return {};
}

function persistSettings(settings: BackupSettings, lastBackupAt: number | null): void {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ ...settings, lastBackupAt })
    );
  } catch {}
}

function parseBackupMap(value: unknown): Record<string, BackupEntry[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, BackupEntry[]> = {};
  for (const [tabId, entries] of Object.entries(value)) {
    if (!Array.isArray(entries)) continue;
    result[tabId] = entries.filter((entry): entry is BackupEntry => {
      if (!entry || typeof entry !== "object") return false;
      const item = entry as Partial<BackupEntry>;
      return typeof item.id === "string" && typeof item.tabId === "string" &&
        typeof item.title === "string" && typeof item.content === "string" &&
        ["plain", "rich", "markdown", "code", "reading", "focus", "zen", "typewriter"].includes(item.mode ?? "") &&
        (item.filePath === null || typeof item.filePath === "string") &&
        typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt)) &&
        typeof item.charCount === "number" && Number.isFinite(item.charCount) && item.charCount >= 0;
    });
  }
  return result;
}

function persistBackups(map: Record<string, BackupEntry[]>): void {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(map));
  } catch {}
}

let diskBackupWriteQueue: Promise<void> = Promise.resolve();

async function writeDiskBackup(
  backups: Record<string, BackupEntry[]>,
  settings: BackupSettings
): Promise<void> {
  const write = async () => {
    try {
      if (!("__TAURI_INTERNALS__" in window)) return;
      const { appDataDir } = await import("@tauri-apps/api/path");
      const { mkdir, writeTextFile } = await import("@tauri-apps/plugin-fs");
      const dir = await appDataDir();
      const separator = dir.endsWith("/") || dir.endsWith("\\") ? "" : "/";
      const backupsDir = `${dir}${separator}backups`;
      try {
        await mkdir(backupsDir, { recursive: true });
      } catch (error) {
        if (!(error instanceof Error) || !/exist|already/i.test(error.message)) throw error;
      }
      await writeTextFile(
        `${backupsDir}/typodocs-backups.json`,
        JSON.stringify({ createdAt: new Date().toISOString(), settings, backups })
      );
    } catch {
      // Local browser storage remains available if disk backup cannot be written.
    }
  };
  diskBackupWriteQueue = diskBackupWriteQueue.then(write, write);
  await diskBackupWriteQueue;
}

interface BackupState {
  settings: BackupSettings;
  backups: Record<string, BackupEntry[]>;
  lastBackupAt: number | null;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  setSettings: (partial: Partial<BackupSettings>) => void;
  runBackup: (force?: boolean) => void;
  recoverDiskBackup: () => Promise<void>;
  restoreBackup: (backupId: string) => boolean;
  deleteBackup: (backupId: string) => void;
  getTabBackups: (tabId: string) => BackupEntry[];
}

export const useBackupStore = create<BackupState>((set, get) => ({
  settings: loadSettings(),
  backups: loadBackups(),
  lastBackupAt: (() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return typeof parsed.lastBackupAt === "number" ? parsed.lastBackupAt : null;
      }
    } catch {}
    return null;
  })(),
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),

  setSettings: (partial) =>
    set((s) => {
      const next = { ...s.settings, ...partial };
      persistSettings(next, s.lastBackupAt);
      return { settings: next };
    }),

  runBackup: (force = false) => {
    if (!force && !get().settings.enabled) return;
    useEditorStore.getState().commitFocusedPaneToTab();
    const { tabs } = useEditorStore.getState();
    const now = new Date().toISOString();
    const nowTs = Date.now();
    let created = 0;
    const nextBackups: Record<string, BackupEntry[]> = { ...get().backups };

    for (const [tabId, tab] of Object.entries(tabs)) {
      const content = tab.content ?? "";
      if (content.length === 0) continue;
      const entry: BackupEntry = {
        id: generateId(),
        tabId,
        title: tab.meta.title,
        content,
        mode: tab.mode,
        filePath: tab.meta.filePath,
        createdAt: now,
        charCount: content.length,
      };
      const list = [entry, ...(nextBackups[tabId] ?? [])].slice(0, MAX_BACKUPS_PER_TAB);
      nextBackups[tabId] = list;
      created += 1;
    }

    set({
      backups: nextBackups,
      lastBackupAt: nowTs,
      settings: get().settings,
    });
    persistBackups(nextBackups);
    persistSettings(get().settings, nowTs);
    void writeDiskBackup(nextBackups, get().settings);

    if (created > 0) {
      useToastStore.getState().show("success", useI18nStore.getState().t("settings.backup.savedToast", { count: created }));
    }
  },

  recoverDiskBackup: async () => {
    try {
      if (!("__TAURI_INTERNALS__" in window)) return;
      const { appDataDir } = await import("@tauri-apps/api/path");
      const { readTextFile } = await import("@tauri-apps/plugin-fs");
      const dir = await appDataDir();
      const separator = dir.endsWith("/") || dir.endsWith("\\") ? "" : "/";
      const backupPath = dir + separator + "backups/typodocs-backups.json";
      const raw = await readTextFile(backupPath);
      const parsed = JSON.parse(raw) as { backups?: unknown };
      const diskBackups = parseBackupMap(parsed.backups);
      const merged: Record<string, BackupEntry[]> = { ...get().backups };
      let recovered = 0;
      for (const [tabId, diskEntries] of Object.entries(diskBackups)) {
        const known = new Set((merged[tabId] ?? []).map((entry) => entry.id));
        const additions = diskEntries.filter((entry) => !known.has(entry.id));
        recovered += additions.length;
        if (additions.length > 0) {
          merged[tabId] = [...(merged[tabId] ?? []), ...additions]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, MAX_BACKUPS_PER_TAB);
        }
      }
      const latestBackupAt = Object.values(merged)
        .flat()
        .reduce((latest, entry) => Math.max(latest, Date.parse(entry.createdAt)), get().lastBackupAt ?? 0);
      if (recovered > 0 || latestBackupAt > (get().lastBackupAt ?? 0)) {
        set({ backups: merged, lastBackupAt: latestBackupAt || null });
        persistBackups(merged);
        persistSettings(get().settings, latestBackupAt || null);
      }
    } catch {
      // A missing or unreadable disk backup is normal on first launch.
    }
  },

  restoreBackup: (backupId) => {
    const entry = Object.values(get().backups)
      .flat()
      .find((b) => b.id === backupId);
    if (!entry) return false;
    const { tabs, openTab, renameTab, updateContent } = useEditorStore.getState();
    if (tabs[entry.tabId]) {
      if (useLockStore.getState().isLocked(entry.tabId)) {
        useToastStore.getState().show("error", useI18nStore.getState().t("menu.lockedReadOnly"));
        return false;
      }
      updateContent(entry.tabId, entry.content);
    } else {
      const tabId = openTab({ content: entry.content, mode: entry.mode as EditorTab["mode"] });
      renameTab(tabId, entry.title);
    }
    useToastStore.getState().show("success", useI18nStore.getState().t("settings.backup.restored"));
    return true;
  },

  deleteBackup: (backupId) => {
    set((s) => {
      const next: Record<string, BackupEntry[]> = {};
      for (const [tabId, list] of Object.entries(s.backups)) {
        const filtered = list.filter((b) => b.id !== backupId);
        if (filtered.length > 0) next[tabId] = filtered;
      }
      persistBackups(next);
      void writeDiskBackup(next, s.settings);
      return { backups: next };
    });
  },

  getTabBackups: (tabId) => get().backups[tabId] ?? [],
}));