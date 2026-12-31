import { useMemo, useState } from "react";
import { History, RotateCcw, Eye, Trash2, X, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useVersionHistoryStore, type VersionEntry } from "@/store/useVersionHistoryStore";
import { useLockStore } from "@/store/useLockStore";
import { getFocusedPaneTabId, useEditorStore } from "@/store/useEditorStore";
import { useToastStore } from "@/store/useToastStore";
import { useI18n } from "@/store/useI18nStore";
import { useAuthStore } from "@/store/useAuthStore";
import { sanitizeDocumentHtml } from "@/lib/sanitizeDocumentHtml";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function VersionHistoryDialog() {
  const { t } = useI18n();
  const isOpen = useVersionHistoryStore((s) => s.isOpen);
  const close = useVersionHistoryStore((s) => s.close);
  const hasHistoryAccess = useAuthStore((s) => s.entitlements.includes("history.enabled"));
  const versions = useVersionHistoryStore((s) => s.versions);
  const restoreVersion = useVersionHistoryStore((s) => s.restoreVersion);
  const deleteVersion = useVersionHistoryStore((s) => s.deleteVersion);
  const locks = useLockStore((s) => s.locks);
  const unlockedIds = useLockStore((s) => s.unlockedIds);
  const [previewVersion, setPreviewVersion] = useState<VersionEntry | null>(null);

  const targetId = getFocusedPaneTabId(useEditorStore.getState());
  const tab = targetId ? useEditorStore.getState().tabs[targetId] : undefined;
  const list = targetId ? versions[targetId] ?? [] : [];
  const locked = targetId ? (locks[targetId] ? !unlockedIds.includes(targetId) : false) : false;

  const sorted = useMemo(() => {
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [list]);

  const isRichContent = (v: VersionEntry) => v.mode !== "plain" && v.mode !== "code" && /<[a-z][\s\S]*>/i.test(v.content);

  const handleRestore = (v: VersionEntry) => {
    if (!targetId || locked) return;
    const ok = restoreVersion(targetId, v.id);
    if (ok) {
      useToastStore.getState().show("success", t("dialogs.version.restored"));
    } else {
      useToastStore.getState().show("error", t("dialogs.version.restoreError"));
    }
  };

  const handleDelete = (v: VersionEntry) => {
    if (!targetId) return;
    deleteVersion(targetId, v.id);
    useToastStore.getState().show("info", t("dialogs.version.deleted"));
    if (previewVersion?.id === v.id) setPreviewVersion(null);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History size={18} />
              {t("dialogs.version.title")}
              {tab ? (
                <span className="ml-1 truncate text-sm font-normal text-muted-foreground">
                  &mdash; {tab.meta.title}
                </span>
              ) : null}
            </DialogTitle>
            <DialogDescription>
              {t("dialogs.version.description")}
            </DialogDescription>
          </DialogHeader>

          {!hasHistoryAccess ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-6 py-8 text-center">
              <History size={30} className="text-primary" />
              <h3 className="font-semibold text-foreground">Version History is a Pro feature</h3>
              <p className="max-w-sm text-sm text-muted-foreground">Upgrade your TypoDocs plan to view, compare and restore previous document versions.</p>
              <button onClick={() => useAuthStore.getState().openAccount()} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">View account & plan</button>
            </div>
          ) : !targetId ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("editor.empty.noDocumentOpen")}</p>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
              <History size={32} strokeWidth={1.5} />
              <p className="text-sm">{t("dialogs.version.empty")}</p>
              <p className="text-xs text-muted-foreground/70">
                {t("dialogs.version.hint")}
              </p>
            </div>
          ) : (
            <div className="max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
              {sorted.map((v, idx) => (
                <div
                  key={v.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-background/50 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {t("dialogs.version.shortLabel", { count: sorted.length - idx })}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{formatTime(v.createdAt)}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground/80">
                      {v.title} &middot; {t("status.chars", { count: v.charCount })}
                      {v.source === "pre-restore" ? t("dialogs.version.beforeRestore") : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => setPreviewVersion(v)}
                      title={t("dialogs.version.previewTitle", { time: formatTime(v.createdAt) })}
                      aria-label={t("dialogs.version.previewAlt")}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      onClick={() => handleRestore(v)}
                      disabled={locked}
                      title={locked ? t("dialogs.version.restoreLockedTooltip") : t("common.restore")}
                      aria-label={t("common.restore")}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(v)}
                      title={t("common.delete")}
                      aria-label={t("common.delete")}
                      disabled={locked}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-danger disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {locked && (
            <div className="mt-2 flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <AlertTriangle size={14} className="shrink-0" />
              {t("dialogs.version.lockedBanner")}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewVersion} onOpenChange={(o) => !o && setPreviewVersion(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-8">
              <span className="flex items-center gap-2">
                <Eye size={16} />
                {t("dialogs.version.preview")}
              </span>
            </DialogTitle>
            {previewVersion && (
              <DialogDescription>
                {previewVersion.title} &middot; {formatTime(previewVersion.createdAt)}
              </DialogDescription>
            )}
          </DialogHeader>
          {previewVersion && (
            <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-border bg-background p-4">
              {isRichContent(previewVersion) ? (
                <div
                  className="prose prose-neutral dark:prose-invert max-w-none text-sm"
                  dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(previewVersion.content) }}
                />
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-sm text-foreground">
                  {previewVersion.content}
                </pre>
              )}
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              onClick={() => setPreviewVersion(null)}
              className="flex h-8 items-center gap-1.5 rounded-md border border-border bg-transparent px-3 text-sm text-foreground hover:bg-muted transition-colors"
            >
              <X size={14} />
              {t("common.close")}
            </button>
            {previewVersion && (
              <button
                onClick={() => {
                  handleRestore(previewVersion);
                  setPreviewVersion(null);
                }}
                disabled={locked}
                className="flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <RotateCcw size={14} />
                {t("common.restore")}
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}