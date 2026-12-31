import { getFocusedPaneTabId, useEditorStore } from "@/store/useEditorStore";
import { getFormatFromPath, prepareContentForSave, type DocumentFormat } from "@/lib/fileFormats";
import { useToastStore } from "@/store/useToastStore";
import { useI18nStore } from "@/store/useI18nStore";
import { useLockStore } from "@/store/useLockStore";
import type { EditorTab } from "@/types/editor";

/**
 * Shared document-save pipeline used by BOTH the manual Save flow (File > Save,
 * Ctrl+S) and Auto Save. Keeping one implementation ensures auto-save produces
 * byte-for-byte the same output as a manual save (.ldp serialization and
 * metadata included), and that split-view commits the focused pane through the
 * exact same path as normal Save.
 */

export type SaveOutcome =
  | { status: "no-tab" }
  | { status: "not-dirty"; tabId: string }
  | { status: "no-path"; tabId: string; title: string }
  | { status: "saved"; tabId: string; title: string; path: string; clean: boolean }
  | {
      status: "error";
      tabId: string;
      title: string;
      path: string;
      output: string;
      format: DocumentFormat;
      message: string;
      error: unknown;
    };

export interface SaveFocusedOptions {
  /** When true, skip saving if the focused tab has no unsaved changes. */
  requireDirty?: boolean;
  /** Explicit Save As destination; chosen by the native dialog. */
  path?: string;
}

/**
 * Serializes every write to disk so two saves (e.g. an in-flight auto-save and a
 * manual Ctrl+S) can never overlap on the same file.
 */
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(run);
  writeQueue = next.catch(() => undefined);
  return next;
}

/** Includes pending edits in the private split-pane buffers. */
export function hasUnsavedChanges(tabId: string): boolean {
  const state = useEditorStore.getState();
  const tab = state.tabs[tabId];
  return !!tab && (tab.meta.isDirty ||
    [state.splitPaneContent.primary[tabId], state.splitPaneContent.secondary[tabId]]
      .some((content) => content !== undefined && content !== tab.content));
}

/** Commit a single target document, never the unrelated focused editor. */
function commitTargetPane(tabId: string): boolean {
  const state = useEditorStore.getState();
  if (state.splitMode === "none") return true;
  const tab = state.tabs[tabId];
  if (!tab) return false;
  const edits = [state.splitPaneContent.primary[tabId], state.splitPaneContent.secondary[tabId]]
    .filter((content): content is string => content !== undefined && content !== tab.content);
  // Two different edited views of the same document cannot both be saved into
  // one file. Do not silently discard either view during a save/close.
  if (new Set(edits).size > 1) return false;
  if (edits.length) state.updateContent(tabId, edits[0]);
  return true;
}

function matchesSavedSnapshot(tab: EditorTab, current: EditorTab | undefined): boolean {
  return !!current && current.content === tab.content &&
    current.mode === tab.mode && current.meta.title === tab.meta.title &&
    current.meta.filePath === tab.meta.filePath;
}

export async function saveFocusedDocument(options: SaveFocusedOptions = {}): Promise<SaveOutcome> {
  const tabId = getFocusedPaneTabId(useEditorStore.getState());
  return tabId ? saveTabDocument(tabId, options) : { status: "no-tab" };
}

export async function saveTabDocument(tabId: string, options: SaveFocusedOptions = {}): Promise<SaveOutcome> {
  const initial = useEditorStore.getState().tabs[tabId];
  if (!initial) return { status: "no-tab" };
  if (!commitTargetPane(tabId)) {
    const message = "This document has different unsaved edits in both split panes. Keep both views open and resolve the edits before saving.";
    useToastStore.getState().show("warning", message);
    return { status: "error", tabId, title: initial.meta.title, path: initial.meta.filePath ?? "", output: "", format: "ldp", message, error: new Error(message) };
  }

  const state = useEditorStore.getState();
  const tab = state.tabs[tabId];
  if (!tab) return { status: "no-tab" };

  if (options.requireDirty && !tab.meta.isDirty) return { status: "not-dirty", tabId };

  if (useLockStore.getState().isLocked(tabId)) {
    useToastStore.getState().show("error", useI18nStore.getState().t("menu.lockedReadOnly"));
    return { status: "error", tabId, title: tab.meta.title, path: tab.meta.filePath ?? "", output: "", format: tab.meta.filePath ? getFormatFromPath(tab.meta.filePath) : "ldp", message: "This document is locked. Unlock it before saving changes.", error: new Error("Document is locked.") };
  }

  // Both editors synchronously publish updates to the tab/pane store. Reading
  // the captured target avoids writing another tab's live editor during close.
  const content = tab.content;

  // Never auto Save As / create a file without an explicit destination.
  const path = options.path ?? tab.meta.filePath;
  if (!path) return { status: "no-path", tabId, title: tab.meta.title };
  const title = tab.meta.title;
  const format = getFormatFromPath(path);
  let output = "";

  try {
    output = prepareContentForSave(content, tab.mode, title, format);
    await enqueue(async () => {
      const { writeTextFile } = await import("@tauri-apps/plugin-fs");
      await writeTextFile(path, output);
    });
    const latest = useEditorStore.getState();
    const clean = matchesSavedSnapshot(tab, latest.tabs[tabId]) &&
      [latest.splitPaneContent.primary[tabId], latest.splitPaneContent.secondary[tabId]]
        .every((value) => value === undefined || value === content);
    if (clean) latest.markSaved(tabId, path);
    return { status: "saved", tabId, title, path, clean };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : String(error);
    return { status: "error", tabId, title, path, output, format, message, error };
  }
}