import { create } from "zustand";
import type { TrashEntry } from "@/types/trash";

const STORAGE_KEY = "linkdit-pad-trash";

function load(): TrashEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (e) =>
            e && typeof e === "object" && typeof e.id === "string" && typeof e.title === "string"
        );
      }
    }
  } catch {}
  return [];
}

function persist(entries: TrashEntry[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

interface TrashState {
  entries: TrashEntry[];
  add: (entry: TrashEntry) => boolean;
  remove: (ids: string[]) => boolean;
  clear: () => boolean;
}

export const useTrashStore = create<TrashState>((set, get) => ({
  entries: load(),

  add: (entry) => {
    const next = [entry, ...get().entries.filter((e) => e.id !== entry.id)];
    if (!persist(next)) return false;
    set({ entries: next });
    return true;
  },

  remove: (ids) => {
    const idSet = new Set(ids);
    const next = get().entries.filter((e) => !idSet.has(e.id));
    if (!persist(next)) return false;
    set({ entries: next });
    return true;
  },

  clear: () => {
    if (!persist([])) return false;
    set({ entries: [] });
    return true;
  },
}));
