import { useTrashStore } from "@/store/useTrashStore";
import { useBookmarksStore } from "@/store/useBookmarksStore";
import { useEditorStore } from "@/store/useEditorStore";
import { useRecentFilesStore } from "@/store/useRecentFilesStore";
import { useToastStore } from "@/store/useToastStore";
import { useI18nStore } from "@/store/useI18nStore";
import type { TrashEntry } from "@/types/trash";
import type { EditorTab } from "@/types/editor";

/**
 * Moves a document to Trash. Everything needed to fully restore the document
 * later (all metadata, mode, content and bookmarks) is snapshotted into the
 * trash store before the tab is closed and removed from the recent list.
 */
const purging = new Set<string>();
const notifyFailure = (title: string) => useToastStore.getState().show("error", useI18nStore.getState().t("toast.couldNotDelete", { title }));

export function moveTabToTrash(tab: EditorTab): void {
  const store = useEditorStore.getState();
  if (purging.has(tab.meta.id)) return;
  const latest = store.tabs[tab.meta.id];
  if (!latest) return;
  const edits = [store.splitPaneContent.primary[tab.meta.id], store.splitPaneContent.secondary[tab.meta.id]]
    .filter((content): content is string => content !== undefined && content !== latest.content);
  if (new Set(edits).size > 1) {
    notifyFailure(latest.meta.title);
    return;
  }
  tab = { ...latest, content: edits[0] ?? latest.content };
  const bookmarkStore = useBookmarksStore.getState();

  const entry: TrashEntry = {
    id: tab.meta.id,
    title: tab.meta.title,
    filePath: tab.meta.filePath,
    language: tab.meta.language,
    direction: tab.meta.direction,
    createdAt: tab.meta.createdAt,
    updatedAt: tab.meta.updatedAt,
    deletedAt: new Date().toISOString(),
    isPinned: tab.meta.isPinned,
    isBookmarked: tab.meta.isBookmarked,
    mode: tab.mode,
    content: tab.content,
    groupId: tab.groupId,
    bookmarks: bookmarkStore.bookmarks[tab.meta.id] ?? [],
  };

  if (!useTrashStore.getState().add(entry)) {
    notifyFailure(tab.meta.title);
    return;
  }
  bookmarkStore.removeFileBookmarks(tab.meta.id);
  store.closeTab(tab.meta.id);
  useRecentFilesStore.getState().remove(tab.meta.id);
  useToastStore.getState().show("success", useI18nStore.getState().t("toast.deleted", { title: tab.meta.title }));
}

/**
 * Restores a document from the trash back into the editor, preserving the
 * original document id, file path, creation/update timestamps, pin/bookmark
 * flags, mode, content and bookmarks.
 */
export function restoreTrashEntry(entryId: string): void {
  const trashStore = useTrashStore.getState();
  const entry = trashStore.entries.find((e) => e.id === entryId);
  if (!entry || purging.has(entryId)) return;
  if (useEditorStore.getState().tabs[entry.id]) {
    useToastStore.getState().show("warning", "Close the existing document before restoring this copy.");
    return;
  }

  const now = new Date().toISOString();
  const tabId = useEditorStore.getState().openTab({
    meta: {
      id: entry.id,
      title: entry.title,
      filePath: entry.filePath,
      language: entry.language ?? null,
      direction: entry.direction,
      createdAt: entry.createdAt,
      updatedAt: now,
      isPinned: entry.isPinned,
      isBookmarked: entry.isBookmarked,
      isDirty: true,
    },
    mode: entry.mode,
    content: entry.content,
    groupId: entry.groupId || undefined,
  });

  if (entry.bookmarks.length > 0) {
    useBookmarksStore.getState().restoreFileBookmarks(tabId, entry.bookmarks);
  }

  useRecentFilesStore.getState().addOrUpdate({
    id: tabId,
    path: entry.filePath,
    title: entry.title,
    isPinned: entry.isPinned,
    isBookmarked: entry.isBookmarked,
  });

  if (!trashStore.remove([entryId])) {
    useToastStore.getState().show("warning", "Document restored, but the trash snapshot could not be removed.");
    return;
  }
  useToastStore.getState().show("success", useI18nStore.getState().t("toast.restored", { title: entry.title }));
}

/** Keep the snapshot until deletion has actually succeeded. */
export async function purgeTrashEntries(entries: TrashEntry[]): Promise<void> {
  let deleted = 0;
  for (const entry of entries) {
    if (purging.has(entry.id) || !useTrashStore.getState().entries.some((e) => e === entry)) continue;
    purging.add(entry.id);
    try {
      if (entry.filePath) {
        const path = entry.filePath;
        const normalize = (value: string) => value.replace(/\\/g, "/").toLowerCase();
        if (Object.values(useEditorStore.getState().tabs).some((tab) =>
          tab.meta.filePath && normalize(tab.meta.filePath) === normalize(path))) {
          throw new Error("File is open");
        }
        const { remove, exists } = await import("@tauri-apps/plugin-fs");
        if (await exists(path)) await remove(path);
      }
      if (!useTrashStore.getState().remove([entry.id])) throw new Error("Trash storage unavailable");
      deleted++;
    } catch {
      notifyFailure(entry.title);
    } finally {
      purging.delete(entry.id);
    }
  }
  if (deleted > 0) {
    useToastStore.getState().show("success", useI18nStore.getState().t("toast.trashed", { count: deleted }));
  }
}

export async function emptyTrash(): Promise<void> {
  await purgeTrashEntries([...useTrashStore.getState().entries]);
}
