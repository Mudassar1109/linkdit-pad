import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Update } from "@tauri-apps/plugin-updater";
import { AnimatePresence } from "framer-motion";
import { TitleBar } from "@/components/layout/TitleBar";
import { Toolbar, openFile, saveFile, saveFileAs } from "@/components/layout/Toolbar";
import { FileOpenBridge } from "@/components/FileOpenBridge";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusBar } from "@/components/layout/StatusBar";
import { EditorTabs } from "@/components/editor/EditorTabs";
import { EditorSurface } from "@/components/editor/EditorSurface";
import { DocumentOutlinePanel } from "@/components/layout/DocumentOutlinePanel";
import { VersionHistoryDialog } from "@/components/features/VersionHistoryDialog";
import { BackupRecoveryDialog } from "@/components/features/BackupRecoveryDialog";
import { LockPasswordDialog } from "@/components/features/LockPasswordDialog";
import { CommandPalette } from "@/components/features/CommandPalette";
import { SearchReplace } from "@/components/features/SearchReplace";
import { SettingsPanel } from "@/components/features/SettingsPanel";
import { AboutDialog } from "@/components/features/AboutDialog";
import { AccountDialog } from "@/components/features/AccountDialog";
import { ProfilePage } from "@/components/features/ProfilePage";
import { supabase, getOAuthCallbackUrl } from "@/lib/auth/client";
import { useAuthStore } from "@/store/useAuthStore";
import { useLockStore } from "@/store/useLockStore";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RecoveryDialog } from "@/components/ui/recovery-dialog";
import { useThemeStore } from "@/store/useThemeStore";
import { useI18nStore } from "@/store/useI18nStore";
import { useEditorStore } from "@/store/useEditorStore";
import { useCommandPaletteStore } from "@/store/useCommandPaletteStore";
import { useSearchStore } from "@/store/useSearchStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useConfirmStore } from "@/store/useConfirmStore";
import { useFontStore } from "@/store/useFontStore";
import { useOutlineStore } from "@/store/useOutlineStore";
import { useAutoSave } from "@/hooks/useAutoSave";
import { useSyncRecentFiles } from "@/hooks/useSyncRecentFiles";
import { useVersionCapture } from "@/hooks/useVersionCapture";
import { useAutoBackup } from "@/hooks/useAutoBackup";
import { addBookmarkAtCursor } from "@/lib/bookmarks";
import { openPrintDialog } from "@/lib/print";
import { PrintDialog } from "@/components/print/PrintDialog";
import type { EditorTab } from "@/types/editor";
import {
  saveSession,
  loadSession,
  clearSession,
  saveCrashRecovery,
  loadCrashRecovery,
  clearCrashRecovery,
  clearAllRecoveryData,
  hasRecoveryData,
  markCleanExit,
  isCleanExit,
  clearCleanExit,
} from "@/lib/sessionStore";

export default function App() {
  const applyResolvedMode = useThemeStore((s) => s.applyResolvedMode);
  const authStatus = useAuthStore((s) => s.status);
  const authEntitlements = useAuthStore((s) => s.entitlements);
  const openTab = useEditorStore((s) => s.openTab);
  const restoreSession = useEditorStore((s) => s.restoreSession);
  const toggleCommandPalette = useCommandPaletteStore((s) => s.toggle);
  const toggleSearch = useSearchStore((s) => s.setIsVisible);
  const settingsOpen = useSettingsStore((s) => s.isOpen);
  const closeSettings = useSettingsStore((s) => s.close);
  const sidebarVisible = useEditorStore((s) => s.sidebarVisible);
  const activeDocumentTitle = useEditorStore((s) => {
    const id = s.groups[s.activeGroupId]?.activeTabId;
    return id ? s.tabs[id]?.meta.title : null;
  });
  const [focusMode, setFocusMode] = useState(false);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const outlineOpen = useOutlineStore((s) => s.isOpen);

  const [profilePageOpen, setProfilePageOpen] = useState(false);
  const [showRecoveryDialog, setShowRecoveryDialog] = useState(false);
  const [recoveryDocumentCount, setRecoveryDocumentCount] = useState(0);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    // Keep the native/browser window title in sync with the active document.
    document.title = `${activeDocumentTitle?.trim() || "Untitled"} — TypoDocs`;
  }, [activeDocumentTitle]);

  useAutoSave();
  useSyncRecentFiles();
  useVersionCapture();
  useAutoBackup();

  // Check for signed desktop updates after the workspace has initialized.
  // The updater is optional in browser previews and fails silently when offline.
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const update = await check();
        if (active && update) setAvailableUpdate(update);
      } catch (error) {
        console.warn("TypoDocs update check failed:", error);
      }
    }, 12000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const installAvailableUpdate = async () => {
    if (!availableUpdate || updateBusy) return;
    setUpdateBusy(true);
    setUpdateError(null);
    try {
      await availableUpdate.downloadAndInstall();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : "Update installation failed.");
      setUpdateBusy(false);
    }
  };

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let unlistenDeepLink: (() => void) | undefined;
    let unlistenOAuthEvent: (() => void) | undefined;
    const processedCodes = new Set<string>();

    void supabase.auth.getSession().then(({ data }) => {
      if (active) useAuthStore.getState().setSession(data.session);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      useAuthStore.getState().setSession(session);
    });

    const handleDeepLink = async (rawUrl: string) => {
      const code = getOAuthCallbackUrl(rawUrl);
      if (!code || !supabase || processedCodes.has(code)) return;
      processedCodes.add(code);
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        useAuthStore.getState().setError(error.message);
        processedCodes.delete(code);
      } else {
        useAuthStore.getState().closeAccount();
      }
    };

    const initializeDeepLinks = async () => {
      // Listen to the explicit single-instance handoff first. On Windows the
      // OS starts a second process for custom schemes; Rust forwards its URL
      // to this running process using this event and a pending-value command.
      unlistenOAuthEvent = await listen<string>("typodocs://oauth-callback", (event) => {
        void handleDeepLink(event.payload).catch((error: unknown) => {
          useAuthStore.getState().setError(
            error instanceof Error ? error.message : "Google sign-in callback failed."
          );
        });
      });

      const deepLinkPlugin = await import("@tauri-apps/plugin-deep-link");
      unlistenDeepLink = await deepLinkPlugin.onOpenUrl((urls) => {
        for (const url of urls) {
          void handleDeepLink(url).catch((error: unknown) => {
            useAuthStore.getState().setError(
              error instanceof Error ? error.message : "Google sign-in callback failed."
            );
          });
        }
      });

      const pendingUrl = await invoke<string | null>("take_pending_auth_callback");
      if (pendingUrl) await handleDeepLink(pendingUrl);

      const initialUrls = await deepLinkPlugin.getCurrent();
      if (initialUrls) {
        for (const url of initialUrls) await handleDeepLink(url);
      }
    };

    void initializeDeepLinks().catch((error: unknown) => {
      useAuthStore.getState().setError(
        error instanceof Error ? error.message : "Could not initialize the desktop sign-in callback."
      );
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      unlistenDeepLink?.();
      unlistenOAuthEvent?.();
    };
  }, []);

  // Refresh plan access when the user returns to TypoDocs after upgrading,
  // cancelling, or changing an account on the website in the system browser.
  useEffect(() => {
    const refreshAccess = () => {
      if (document.visibilityState !== "visible") return;
      void useAuthStore.getState().refreshEntitlements().catch((error: unknown) => {
        useAuthStore.getState().setError(
          error instanceof Error ? error.message : "Could not refresh account access."
        );
      });
    };
    window.addEventListener("focus", refreshAccess);
    document.addEventListener("visibilitychange", refreshAccess);
    window.addEventListener("online", refreshAccess);
    return () => {
      window.removeEventListener("focus", refreshAccess);
      document.removeEventListener("visibilitychange", refreshAccess);
      window.removeEventListener("online", refreshAccess);
    };
  }, []);

  useEffect(() => {
    useLockStore.getState().syncEditorProtection();
  }, [authStatus]);

  useEffect(() => {
    if (authStatus !== "loading") applyResolvedMode();
  }, [authStatus, authEntitlements, applyResolvedMode]);

  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => applyResolvedMode();
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [applyResolvedMode]);

  useEffect(() => {
    const fonts = useFontStore.getState();
    // The bundled Urdu faces are declared with @font-face, but that only loads
    // them lazily on first use. Pull them in up front so the picker badges them
    // correctly, the editor can apply them immediately, and print/screenshot
    // export never waits on a face it did not know about.
    void fonts.loadBundledFonts();
    void fonts.restoreImportedFonts();
  }, []);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const recoveryExists = hasRecoveryData();
    const clean = isCleanExit();

    if (recoveryExists && !clean) {
      const recovery = loadCrashRecovery();
      const count = recovery ? Object.keys(recovery).length : 0;
      setRecoveryDocumentCount(count);
      setShowRecoveryDialog(true);
      return;
    }

    if (recoveryExists && clean) {
      clearAllRecoveryData();
    }

    clearCleanExit();

    const session = loadSession();
    if (session && Object.keys(session.tabs).length > 0) {
      restoreSession(session);
      clearSession();
    } else {
      openTab({ content: "" });
    }
  }, [restoreSession, openTab]);

  const handleRestoreSession = () => {
    setShowRecoveryDialog(false);
    const session = loadSession();
    const recovery = loadCrashRecovery();

    const now = new Date().toISOString();

    if (recovery && Object.keys(recovery).length > 0) {
      if (session) {
        const firstGroup = Object.values(session.groups)[0];
        const targetGroupId = firstGroup?.id || "group-main";
        for (const [id, entry] of Object.entries(recovery)) {
          if (session.tabs[id]) {
            session.tabs[id].content = entry.content;
            session.tabs[id].meta.isDirty = true;
          } else {
            const tabId = id;
            session.tabs[tabId] = {
              meta: {
                id: tabId,
                title: entry.title,
                filePath: entry.filePath || null,
                language: null,
                direction: "ltr",
                createdAt: now,
                updatedAt: now,
                isPinned: false,
                isBookmarked: false,
                isDirty: true,
              },
              mode: (entry.mode as EditorTab["mode"]) || "rich",
              content: entry.content,
              scrollPosition: 0,
              cursorPosition: 0,
              groupId: targetGroupId,
            };
            if (session.groups[targetGroupId]) {
              session.groups[targetGroupId].tabIds.push(tabId);
              if (!session.groups[targetGroupId].activeTabId) {
                session.groups[targetGroupId].activeTabId = tabId;
              }
            }
          }
        }
      } else {
        const tabs: Record<string, EditorTab> = {};
        const tabIds: string[] = [];
        let firstTabId: string | null = null;
        for (const [id, entry] of Object.entries(recovery)) {
          const tabId = id;
          tabIds.push(tabId);
          if (!firstTabId) firstTabId = tabId;
          tabs[tabId] = {
            meta: {
              id: tabId,
              title: entry.title,
              filePath: entry.filePath || null,
              language: null,
              direction: "ltr",
              createdAt: now,
              updatedAt: now,
              isPinned: false,
              isBookmarked: false,
              isDirty: true,
            },
            mode: (entry.mode as EditorTab["mode"]) || "rich",
            content: entry.content,
            scrollPosition: 0,
            cursorPosition: 0,
            groupId: "group-main",
          };
        }
        restoreSession({
          tabs,
          groups: {
            "group-main": { id: "group-main", tabIds, activeTabId: firstTabId, splitDirection: null },
          },
          activeGroupId: "group-main",
          sidebarVisible: true,
        });
        clearSession();
        clearCrashRecovery();
        clearCleanExit();
        return;
      }
    }

    if (session) {
      restoreSession(session);
    }

    clearSession();
    clearCrashRecovery();
    clearCleanExit();
  };

  const handleDiscardRecovery = () => {
    setShowRecoveryDialog(false);
    clearAllRecoveryData();
    openTab({ content: "" });
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const persist = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        useEditorStore.getState().commitFocusedPaneToTab();
        const { tabs, groups, activeGroupId, sidebarVisible, splitMode, secondaryTabId, activePane } = useEditorStore.getState();
        saveSession(tabs, groups, activeGroupId, sidebarVisible, { splitMode, secondaryTabId, activePane });
        saveCrashRecovery(tabs);
      }, 500);
    };
    const unsub = useEditorStore.subscribe(persist);
    return () => { unsub(); if (timer) clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const isEditorFocused = document.activeElement?.closest('[contenteditable]');

      if (ctrl && e.shiftKey && e.key === "S") { e.preventDefault(); saveFileAs(); return; }
      if (ctrl && e.key === "s") { e.preventDefault(); saveFile(); return; }
      if (ctrl && e.key === "n") { e.preventDefault(); openTab(); return; }
      if (ctrl && e.key === "o") { e.preventDefault(); openFile(); return; }
      if (ctrl && !e.shiftKey && e.key === "p") { e.preventDefault(); openPrintDialog(); return; }
      if (ctrl && e.key === "w") {
        e.preventDefault();
        const { tabs, groups, activeGroupId, closeTab } = useEditorStore.getState();
        const activeTabId = groups[activeGroupId]?.activeTabId;
        if (activeTabId) {
          const tab = tabs[activeTabId];
          if (!tab?.meta.isDirty) {
            closeTab(activeTabId);
          } else {
            useConfirmStore.getState().show(
              useI18nStore.getState().t("dialogs.confirm.unsavedChangesBody", { title: tab.meta.title })
            ).then((action) => {
              if (action === "save") {
                saveFile().then((saved) => {
                  // A cancelled Save As or failed disk write must leave the
                  // unsaved document open. Close only after confirmed persistence.
                  if (saved) useEditorStore.getState().closeTab(activeTabId);
                });
              } else if (action === "discard") {
                closeTab(activeTabId);
              }
            });
          }
        }
        return;
      }

      if (ctrl && e.key === "b") {
        if (!isEditorFocused) {
          e.preventDefault();
          toggleSidebar();
        }
        return;
      }

      if (ctrl && e.shiftKey && e.key === "p") { e.preventDefault(); toggleCommandPalette(); return; }
      if (ctrl && e.shiftKey && e.key === "K") { e.preventDefault(); addBookmarkAtCursor(); return; }
      if (ctrl && e.key === "f") { e.preventDefault(); toggleSearch(true); return; }
      if (ctrl && e.key === "h") { e.preventDefault(); toggleSearch(true); return; }
      if (e.key === "Escape") {
        if (focusMode) { e.preventDefault(); setFocusMode(false); return; }
        toggleCommandPalette();
        return;
      }
      if (ctrl && e.key === ",") { e.preventDefault(); useSettingsStore.getState().toggle(); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [toggleCommandPalette, toggleSearch, openTab, focusMode]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      useEditorStore.getState().commitFocusedPaneToTab();
      const { tabs, groups, activeGroupId, sidebarVisible, splitMode, secondaryTabId, activePane } = useEditorStore.getState();
      saveSession(tabs, groups, activeGroupId, sidebarVisible, { splitMode, secondaryTabId, activePane });
      saveCrashRecovery(tabs);
      const hasDirty = Object.values(tabs).some((t) => t.meta.isDirty);
      if (!hasDirty) markCleanExit();
      if (hasDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="typodocs-app-shell flex h-screen w-screen flex-col overflow-hidden bg-background" data-focus-mode={focusMode ? "true" : "false"}>
        <TitleBar focusMode={focusMode} onToggleFocusMode={() => setFocusMode((value) => !value)} />
        <Toolbar hideMenuBar={focusMode} focusMode={focusMode} />
        <div className="typodocs-workspace flex flex-1 min-h-0 overflow-hidden">
          <AnimatePresence>
            {sidebarVisible && !focusMode && <Sidebar onOpenProfile={() => setProfilePageOpen(true)} />}
          </AnimatePresence>
          <main className="flex flex-1 flex-col min-w-0 min-h-0 relative">
            <EditorTabs focusMode={focusMode} />
            <div className="flex flex-1 min-h-0 min-w-0">
              <div className="relative flex flex-1 flex-col min-w-0 min-h-0">
                <EditorSurface />
                <SearchReplace />
              </div>
              <AnimatePresence>
                {outlineOpen && !focusMode && <DocumentOutlinePanel />}
              </AnimatePresence>
            </div>
          </main>
        </div>
        <StatusBar />
        <CommandPalette />
        <PrintDialog />
        <SettingsPanel isOpen={settingsOpen} onClose={closeSettings} />
        <AccountDialog />
        {profilePageOpen && <ProfilePage onClose={() => setProfilePageOpen(false)} onSignIn={() => useAuthStore.getState().openAccount()} />}
        <AboutDialog />
        <ConfirmDialog />
        <VersionHistoryDialog />
        <BackupRecoveryDialog />
        <LockPasswordDialog />
        <FileOpenBridge />
        {availableUpdate && (
          <div className="fixed bottom-6 right-6 z-[100] w-[min(380px,calc(100vw-32px))] rounded-xl border border-border bg-card p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">TypoDocs update available</p>
                <p className="mt-1 text-xs text-muted-foreground">Version {availableUpdate.version} is ready to install.</p>
                {updateError && <p className="mt-2 text-xs text-destructive">{updateError}</p>}
              </div>
              <button
                type="button"
                aria-label="Dismiss update notification"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setAvailableUpdate(null)}
                disabled={updateBusy}
              >×</button>
            </div>
            <button
              type="button"
              className="mt-3 w-full rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
              onClick={() => void installAvailableUpdate()}
              disabled={updateBusy}
            >
              {updateBusy ? "Downloading and installing…" : "Install update and restart"}
            </button>
          </div>
        )}
        <Toaster />
        {showRecoveryDialog && (
          <RecoveryDialog
            documentCount={recoveryDocumentCount}
            onRestore={handleRestoreSession}
            onDiscard={handleDiscardRecovery}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
