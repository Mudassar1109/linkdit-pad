import { motion } from "framer-motion";
import { isTauri } from "@tauri-apps/api/core";
import { useActiveTab, useEditorStore } from "@/store/useEditorStore";
import { useEditorBridge } from "@/store/useEditorBridge";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useAutosaveStore } from "@/store/useAutosaveStore";
import { useI18n } from "@/store/useI18nStore";
import { cn } from "@/lib/utils";
import type { EditorMode } from "@/types/editor";

const MODES: { id: EditorMode; labelKey: string }[] = [
  { id: "plain", labelKey: "status.modes.plain" },
  { id: "rich", labelKey: "status.modes.rich" },
  { id: "markdown", labelKey: "status.modes.markdown" },
  { id: "code", labelKey: "status.modes.code" },
];

export function StatusBar() {
  const { t } = useI18n();
  const activeTab = useActiveTab();
  const setMode = useEditorStore((s) => s.setMode);
  const showStatusBar = useSettingsStore((s) => s.appearance.showStatusBar);
  const autoSaveEnabled = useSettingsStore((s) => s.editor.autoSave);
  const reportedStatus = useAutosaveStore((s) => s.status);
  const autosaveTabId = useAutosaveStore((s) => s.tabId);
  const autosaveError = useAutosaveStore((s) => s.error);
  const browserPreview = !isTauri();
  const canAutoSave = autoSaveEnabled && !browserPreview;
  const needsLocation = canAutoSave && !!activeTab?.meta.isDirty && !activeTab.meta.filePath;
  const autosaveStatus = !canAutoSave ? "off" : needsLocation ? "unsaved" :
    autosaveTabId === activeTab?.meta.id ? reportedStatus : "idle";
  const statusLabel = autosaveStatus === "off" ? t("status.autoSaveOff") :
    autosaveStatus === "unsaved" ? t("common.unsaved") :
    autosaveStatus === "saving" ? t("status.saving") :
    autosaveStatus === "saved" ? t("status.saved") :
    autosaveStatus === "error" ? t("status.autoSaveFailed") : t("status.autoSave");
  const editor = useEditorBridge((s) => s.editor);
  useEditorBridge((s) => s.version);

  let currentLine = 1;
  let currentCol = 0;
  let wordCount = 0;
  let charCount = 0;
  let lineCount = 1;

  if (editor) {
    const { from } = editor.state.selection;
    const doc = editor.state.doc;
    // ProseMirror positions include structural node boundaries. Convert block
    // boundaries to newlines before calculating cursor line and column.
    const beforeCursor = doc.textBetween(0, from, "\n");
    const cursorLines = beforeCursor.split("\n");
    currentLine = cursorLines.length;
    currentCol = cursorLines[cursorLines.length - 1]?.length ?? 0;
    const text = doc.textBetween(0, doc.content.size, "\n");
    wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    charCount = text.length;
    lineCount = (text.match(/\n/g) || []).length + 1;
  } else if (activeTab) {
    const content = activeTab.content;
    const cursorPos = activeTab.cursorPosition;
    const beforeCursor = content.substring(0, cursorPos);
    currentLine = (beforeCursor.match(/\n/g) || []).length + 1;
    currentCol = cursorPos - content.lastIndexOf("\n", cursorPos - 1) - 1;
    wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
    charCount = content.length;
    lineCount = (content.match(/\n/g) || []).length + 1;
  }

  const rawContent = activeTab?.mode === "rich" ? editor?.getHTML() ?? activeTab.content : activeTab?.content ?? editor?.getHTML() ?? "";
  const analysisText = (() => {
    const source = rawContent.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
    if (/<[a-z][\s\S]*>/i.test(source)) {
      const parsed = new DOMParser().parseFromString(source, "text/html");
      const textWithBlocks = parsed.body.innerHTML
        .replace(/<br\s*\/?\s*>/gi, "\n")
        .replace(/<\/(?:p|div|h[1-6]|li|blockquote|section|article)>/gi, "\n")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;|&#160;/gi, " ");
      const decoded = new DOMParser().parseFromString(textWithBlocks, "text/html").body.textContent ?? "";
      return decoded.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
    }
    return source.replace(/[ \t]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
  })();
  const nonEmptyLines = analysisText ? analysisText.split("\n").filter((line) => line.trim().length > 0) : [];
  wordCount = analysisText ? analysisText.split(/\s+/).filter(Boolean).length : 0;
  charCount = analysisText.length;
  lineCount = Math.max(1, nonEmptyLines.length);
  const paragraphs = (() => {
    if (!analysisText) return 0;
    if (/<[a-z][\s\S]*>/i.test(rawContent)) {
      const parsed = new DOMParser().parseFromString(rawContent, "text/html");
      const blocks = Array.from(
        parsed.body.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,blockquote")
      ).filter((node) => (node.textContent ?? "").trim().length > 0);
      if (blocks.length > 0) return blocks.length;
    }
    const source = rawContent.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n").trim();
    return source.split(/\n\s*\n/).filter((paragraph) => paragraph.trim().length > 0).length || 1;
  })();
  const sentenceMatches = analysisText.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [];
  const sentences = analysisText ? Math.max(1, sentenceMatches.filter((sentence) => sentence.trim()).length) : 0;
  const stopWords = new Set("a an the and or but if then else for nor on at to from by with of in out up down as is are was were be been being it its this that these those i you he she we they them his her our your their my me us not no do does did have has had can could will would should may might must about into over after before between through during".split(" "));
  const keywordCounts = new Map<string, number>();
  const tokens = analysisText.toLowerCase().match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) ?? [];
  for (const token of tokens) if (!stopWords.has(token)) keywordCounts.set(token, (keywordCounts.get(token) ?? 0) + 1);
  const topKeywords = [...keywordCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const keywordSummary = topKeywords.map(([word, count]) => `${word}: ${Math.round((count / Math.max(tokens.length, 1)) * 100)}%`).join(" · ");
  const readingMinutes = Math.ceil(wordCount / 200);

  if (!showStatusBar) return null;

  return (
    <motion.div
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="flex h-8 min-w-0 shrink-0 items-center justify-between gap-3 overflow-x-auto border-t border-border/80 bg-toolbar px-3 text-[11px] text-muted-foreground typodocs-status-scroll"
    >
      <div className="typodocs-status-stats flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto whitespace-nowrap">
        <span className="tabular-nums hover:text-foreground cursor-default transition-colors">
          {t("status.lnCol", { line: currentLine, col: Math.max(0, currentCol) })}
        </span>
        <span className="w-px h-3.5 bg-border/60" />
        <span className="tabular-nums">{t("status.words", { count: wordCount })}</span>
        <span className="w-px h-3.5 bg-border/60" />
        <span className="tabular-nums">{t("status.chars", { count: charCount })}</span>
        <span className="w-px h-3.5 bg-border/60" />
        <span className="tabular-nums">{t("status.lines", { count: lineCount })}</span>
        <span className="w-px h-3.5 bg-border/60" />
        <span className="tabular-nums" title={keywordSummary ? `Top keywords · ${keywordSummary}` : "Top keywords"}>{readingMinutes} min read</span>
        <span className="tabular-nums">{paragraphs} paragraphs</span>
        <span className="tabular-nums">{sentences} sentences</span>
      </div>

      <div className="typodocs-status-meta flex shrink-0 items-center gap-2.5 whitespace-nowrap">
        <span
          role="status"
          className={cn(
            "typodocs-autosave-pill flex items-center gap-1.5 rounded-full border px-2 py-0.5 transition-colors duration-150",
            autosaveStatus === "error" ? "border-danger/40 bg-danger/10 text-danger" :
            autosaveStatus === "unsaved" || autosaveStatus === "saving" ? "border-warning/40 bg-warning/10 text-warning" :
            autosaveStatus === "saved" ? "border-success/40 bg-success/10 text-success" :
            "border-border/60 bg-muted/40 text-muted-foreground"
          )}
          data-status={autosaveStatus}
          title={browserPreview
            ? "Browser preview: use Save to download a copy. Automatic disk saves require the desktop app."
            : needsLocation
              ? t("menu.saveAs")
              : autosaveStatus === "error" && autosaveError
                ? t("status.autoSaveFailedHelp", { error: autosaveError })
                : canAutoSave ? t("status.autoSaveHelp") : t("status.autoSaveDisabledHelp")}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full",
            autosaveStatus === "error" ? "bg-danger" :
            autosaveStatus === "saving" ? "bg-warning animate-autosave-pulse" :
            autosaveStatus === "unsaved" ? "bg-warning" :
            autosaveStatus === "saved" ? "bg-success" : "bg-muted-foreground/60")} aria-hidden="true" />
          {statusLabel}
        </span>
        {activeTab?.meta.isDirty && !canAutoSave && (
          <span className="flex items-center gap-1 text-warning">
            <span className="h-1.5 w-1.5 rounded-full bg-warning animate-autosave-pulse" />
            {t("common.unsaved")}
          </span>
        )}
        {!browserPreview && activeTab?.meta.filePath && !activeTab.meta.isDirty && autosaveStatus !== "saved" && (
          <span className="flex items-center gap-1 text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            {t("common.saved")}
          </span>
        )}
        <span className="w-px h-3.5 bg-border/60" />
        <span>UTF-8</span>
        <span className="w-px h-3.5 bg-border/60" />
        <span>CRLF</span>
        <span className="w-px h-3.5 bg-border/60" />
        {activeTab && (
          <select
            aria-label={t("status.modes." + activeTab.mode)}
            value={activeTab.mode}
            onChange={(e) => setMode(activeTab.meta.id, e.target.value as EditorMode)}
            className="typodocs-status-mode rounded-md bg-transparent px-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>{t(m.labelKey)}</option>
            ))}
          </select>
        )}
      </div>
    </motion.div>
  );
}