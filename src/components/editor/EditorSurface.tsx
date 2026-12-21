import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileEdit, Lock, Unlock, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useActiveTab, useEditorStore } from "@/store/useEditorStore";
import { useLockStore } from "@/store/useLockStore";
import { RichTextEditor } from "./RichTextEditor";
import { PlainTextEditor } from "./PlainTextEditor";
import { CodeEditor } from "./CodeEditor";
import { MarkdownEditor } from "./MarkdownEditor";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { useI18n } from "@/store/useI18nStore";
import type { EditorTab, EditorPane } from "@/types/editor";

function isRichEditorFor(tab: EditorTab): boolean {
  return (
    (tab.mode !== "plain" && tab.mode !== "code") ||
    /<[a-z][\s\S]*>/i.test(tab.content)
  );
}

function PaneLockButton({ tabId, locked, activePane }: { tabId: string; locked: boolean; activePane: boolean }) {
  const isProtected = useLockStore((s) => s.isProtected(tabId));
  const unlocked = useLockStore((s) => s.unlockedIds.includes(tabId));
  const openDialog = useLockStore((s) => s.openDialog);
  const rejectLock = useLockStore((s) => s.rejectLock);

  const handleClick = () => {
    if (locked) {
      openDialog("unlock");
      return;
    }
    if (isProtected && unlocked) {
      rejectLock(tabId);
      return;
    }
    openDialog("lock");
  };

  const label = locked ? "Unlock document" : isProtected ? "Lock document" : "Set document password";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={handleClick}
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            locked
              ? "border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              : activePane
                ? "border-primary/20 bg-primary/10 text-primary hover:bg-primary/20"
                : "border-border/60 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
          aria-label={label}
          title={label}
        >
          {locked ? <Lock size={13} /> : <Unlock size={13} />}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

function EditorPaneView({
  tab,
  pane,
  locked,
  registerInBridge,
  onSetPane,
  onSwitchTab,
  tabsList,
  activePane,
}: {
  tab: EditorTab;
  pane: EditorPane;
  locked: boolean;
  registerInBridge: boolean;
  onSetPane: (pane: EditorPane) => void;
  onSwitchTab: (tabId: string) => void;
  tabsList: { id: string; title: string }[];
  activePane: EditorPane;
}) {
  const { t } = useI18n();
  const paneName = pane === "primary" ? t("editor.pane.primary") : t("editor.pane.secondary");
  // Each pane binds to its OWN content buffer while split is active. Without
  // this, two panes showing the same document would both bind to the shared
  // tab content and mirror every keystroke into each other.
  const paneContent = useEditorStore((s) => {
    if (s.splitMode === "none") return tab.content;
    return s.splitPaneContent[pane]?.[tab.meta.id] ?? tab.content;
  });

  const onChange = useCallback(
    (value: string) => useEditorStore.getState().updatePaneContent(pane, tab.meta.id, value),
    [pane, tab.meta.id]
  );

  const [hintDismissed, setHintDismissed] = useState(false);

  useEffect(() => {
    setHintDismissed(false);
  }, [tab.meta.id]);

  const paneIsEmpty =
    paneContent.replace(/^<p>\s*<\/p>$/, "").trim() === "" ||
    paneContent.trim() === "";

  // When both panes display the same document, snapshot the current tab
  // content into THIS pane's private buffer so the panes diverge independently
  // instead of sharing (and mirroring) one editor state.
  useEffect(() => {
    const s = useEditorStore.getState();
    if (s.splitMode === "none") return;
    const primaryTabId = s.groups[s.activeGroupId]?.activeTabId ?? null;
    const secondaryTabId = s.secondaryTabId ?? null;
    const myTabId = pane === "primary" ? primaryTabId : secondaryTabId;
    const otherTabId = pane === "primary" ? secondaryTabId : primaryTabId;
    if (!myTabId || myTabId !== tab.meta.id) return;
    if (otherTabId && otherTabId === myTabId && s.splitPaneContent[pane]?.[tab.meta.id] == null) {
      s.seedPaneContent(pane, tab.meta.id);
    }
  }, [pane, tab.meta.id]);

  const isRich = isRichEditorFor(tab);

  return (
    <div
      className="relative flex h-full min-h-0 min-w-0 flex-col"
      onMouseDown={() => { onSetPane(pane); setHintDismissed(true); }}
      data-pane={pane}
      role="group"
      aria-label={`${paneName} - ${tab.meta.title}`}
    >
      <div className="typodocs-pane-subbar flex h-9 shrink-0 items-center gap-2 border-b border-[#E2E4E9] bg-surface/70 px-3 dark:border-slate-700/60">
        <FolderOpen size={12} className="shrink-0 text-muted-foreground/70" />
        <select
          value={tab.meta.id}
          onChange={(e) => onSwitchTab(e.target.value)}
          aria-label={pane === "primary" ? t("editor.pane.primaryDoc") : t("editor.pane.secondaryDoc")}
          title={t("editor.pane.switchDocumentInPane")}
          className="h-6 min-w-0 flex-1 truncate rounded-md border border-transparent bg-muted/50 px-2 text-xs font-medium text-foreground transition-colors duration-150 focus:outline-none focus:border-primary/40 focus:ring-1 focus:ring-ring hover:bg-muted/70"
        >
          {tabsList.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <PaneLockButton tabId={tab.meta.id} locked={locked} activePane={activePane === pane} />
      </div>

      <div className="relative flex-1 min-h-0 editor-canvas">
        {tab.mode === "code" ? (
          <CodeEditor key={tab.meta.id} content={paneContent} direction={tab.meta.direction} onChange={onChange} fileId={tab.meta.id} editable={!locked}/>
        ) : tab.mode === "markdown" ? (
          <MarkdownEditor key={tab.meta.id} content={paneContent} direction={tab.meta.direction} onChange={onChange} fileId={tab.meta.id} editable={!locked}/>
        ) : isRich ? (
          <RichTextEditor
            content={paneContent}
            direction={tab.meta.direction}
            onChange={onChange}
            fileId={tab.meta.id}
            editable={!locked}
            registerInBridge={registerInBridge}
            key={tab.meta.id}
          />
        ) : (
          <PlainTextEditor
            content={paneContent}
            direction={tab.meta.direction}
            onChange={onChange}
            fileId={tab.meta.id}
            editable={!locked}
          />
        )}
        {paneIsEmpty && !hintDismissed && !locked && (
          <div className="typodocs-editor-empty-overlay pointer-events-none absolute inset-0 flex items-start justify-start px-8 py-8 text-left sm:px-12 sm:py-10">
            <p className="typodocs-editor-empty-content text-sm text-muted-foreground/65">
              {t("editor.empty.startWritingNotes")}
            </p>
          </div>
        )}
        {locked && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center bg-background/30 pt-10">
            <div className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground shadow-md">
              <Lock size={12} className="text-muted-foreground" />
              {t("editor.lockBanner")}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function EditorSurface() {
  const { t } = useI18n();
  const activeTab = useActiveTab();
  const tabs = useEditorStore((s) => s.tabs);
  const splitMode = useEditorStore((s) => s.splitMode);
  const secondaryTabId = useEditorStore((s) => s.secondaryTabId);
  const activePane = useEditorStore((s) => s.activePane);
  const splitRatio = useEditorStore((s) => s.splitRatio);
  const setActivePane = useEditorStore((s) => s.setActivePane);
  const setSecondaryTab = useEditorStore((s) => s.setSecondaryTab);
  const closeSplit = useEditorStore((s) => s.closeSplit);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const openTab = useEditorStore((s) => s.openTab);
  const lockLocks = useLockStore((s) => s.locks);
  const unlockedIds = useLockStore((s) => s.unlockedIds);

  const activeGroupId = useEditorStore((s) => s.activeGroupId);
  const dragRef = useRef<{ dir: "right" | "down"; start: number; ratio: number } | null>(null);

  const isTabLocked = useCallback(
    (tabId: string) => (lockLocks[tabId] ? !unlockedIds.includes(tabId) : false),
    [lockLocks, unlockedIds]
  );

  const secondaryTab = splitMode !== "none" && secondaryTabId ? tabs[secondaryTabId] : undefined;

  useEffect(() => {
    if (splitMode !== "none" && (!secondaryTabId || !tabs[secondaryTabId])) {
      closeSplit();
    }
  }, [splitMode, secondaryTabId, tabs, closeSplit]);

  const tabsList = useMemo(
    () => Object.values(tabs).map((t) => ({ id: t.meta.id, title: t.meta.title })),
    [tabs]
  );

  const startDrag = (e: React.MouseEvent, dir: "right" | "down") => {
    e.preventDefault();
    dragRef.current = { dir, start: dir === "right" ? e.clientX : e.clientY, ratio: splitRatio };
    const move = (ev: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const delta = (d.dir === "right" ? ev.clientX : ev.clientY) - d.start;
      const host = e.currentTarget.parentElement as HTMLElement;
      const total = d.dir === "right" ? host.clientWidth : host.clientHeight;
      if (total <= 0) return;
      const next = d.ratio + delta / total;
      useEditorStore.getState().setSplitRatio(next);
    };
    const up = () => {
      dragRef.current = null;
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  };

  if (!activeTab) {
    return (
      <div className="editor-canvas flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
        <div className="relative flex flex-col items-center">
          <div
            className="absolute -inset-16 -z-10 rounded-full opacity-40 blur-3xl"
            style={{
              background:
                "radial-gradient(circle, hsl(var(--primary) / 0.18), transparent 65%), radial-gradient(circle, hsl(var(--accent2) / 0.14), transparent 70%)",
            }}
            aria-hidden
          />
          <FileEdit size={40} strokeWidth={1.5} className="text-primary/70" />
        </div>
        <p className="text-sm">{t("editor.empty.noDocumentOpen")}</p>
        <Button size="sm" onClick={() => openTab()}>
          {t("editor.empty.newDocument")}
        </Button>
      </div>
    );
  }

  if (splitMode === "none" || !secondaryTab) {
    return (
      <div className="flex-1 min-h-0">
        <EditorPaneView
          tab={activeTab}
          pane="primary"
          locked={isTabLocked(activeTab.meta.id)}
          registerInBridge={true}
          onSetPane={setActivePane}
          onSwitchTab={(tabId) => setActiveTab(activeGroupId, tabId)}
          tabsList={tabsList}
          activePane="primary"
        />
      </div>
    );
  }

  const isVertical = splitMode === "right";

  return (
    <div className={cn("flex flex-1 min-h-0 min-w-0", isVertical ? "flex-row" : "flex-col")}>
      <div
        className="flex min-h-0 min-w-0 flex-col"
        style={isVertical ? { flexBasis: `${splitRatio * 100}%`, flexGrow: 0, flexShrink: 1 } : { height: `${splitRatio * 100}%` }}
      >
        <EditorPaneView
          tab={activeTab}
          pane="primary"
          locked={isTabLocked(activeTab.meta.id)}
          registerInBridge={activePane === "primary"}
          onSetPane={setActivePane}
          onSwitchTab={(tabId) => setActiveTab(activeGroupId, tabId)}
          tabsList={tabsList}
          activePane={activePane}
        />
      </div>
      <div
        role="separator"
        aria-orientation={isVertical ? "vertical" : "horizontal"}
        aria-label={t("editor.pane.dragToResizePanes")}
        title={t("editor.pane.dragToResizePanes")}
        onMouseDown={(e) => startDrag(e, isVertical ? "right" : "down")}
        className={cn(
          "z-10 shrink-0 bg-border/70 transition-colors duration-150 hover:bg-primary/60 active:bg-primary/80",
          isVertical ? "h-full w-1 cursor-col-resize" : "h-1 w-full cursor-row-resize"
        )}
      />
      <div
        className="flex min-h-0 min-w-0 flex-col"
        style={isVertical ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 }}
      >
        <EditorPaneView
          tab={secondaryTab}
          pane="secondary"
          locked={isTabLocked(secondaryTab.meta.id)}
          registerInBridge={activePane === "secondary"}
          onSetPane={setActivePane}
          onSwitchTab={(tabId) => setSecondaryTab(tabId)}
          tabsList={tabsList}
          activePane={activePane}
        />
      </div>
    </div>
  );
}