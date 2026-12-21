import { useEffect, useState } from "react";
import {
  Camera,
  Check,
  Monitor,
  FileText,
  ArrowUpRight,
  Copy,
  Download,
  ImageOff,
  Loader2,
  Share2,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToastStore } from "@/store/useToastStore";
import { useI18n } from "@/store/useI18nStore";
import {
  captureEditorToBlob,
  copyScreenshotPng,
  focusedScreenshotTitle,
  saveScreenshotPng,
  screenshotFileName,
  type ScreenshotMode,
} from "@/lib/screenshot";

interface ScreenshotDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ScreenshotDialog({ open, onOpenChange }: ScreenshotDialogProps) {
  const { t } = useI18n();
  const toast = useToastStore((s) => s.show);
  const [mode, setMode] = useState<ScreenshotMode | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setMode(null);
      setBlob(null);
      setError(null);
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!blob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  const capture = async (m: ScreenshotMode) => {
    setMode(m);
    setBusy(true);
    setError(null);
    setBlob(null);
    setCopied(false);
    try {
      const next = await captureEditorToBlob(m);
      setBlob(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!blob) return;
    try {
      const name = screenshotFileName(focusedScreenshotTitle());
      const saved = await saveScreenshotPng(blob, name);
      if (saved) {
        toast("success", t("dialogs.screenshot.saved"));
        onOpenChange(false);
      }
    } catch (e) {
      toast("error", e instanceof Error ? e.message : t("dialogs.screenshot.saveError"));
    }
  };

  const handleCopy = async () => {
    if (!blob) return;
    try {
      await copyScreenshotPng(blob);
      setCopied(true);
      toast("success", t("dialogs.screenshot.copied"));
    } catch (e) {
      toast("error", e instanceof Error ? e.message : t("dialogs.screenshot.copyError"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[680px] overflow-hidden border-white/10 bg-card/95 p-0 shadow-2xl backdrop-blur-2xl">
        <DialogHeader className="relative mb-0 overflow-hidden border-b border-border/70 bg-gradient-to-br from-primary/[0.10] via-primary/[0.035] to-transparent px-7 py-6 text-left">
          <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-primary/[0.10] blur-3xl" />
          <div className="relative flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary shadow-sm">
              <Camera size={22} strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-xl font-semibold tracking-tight">
                {t("dialogs.screenshot.title")}
              </DialogTitle>
              <DialogDescription className="mt-1.5 max-w-[52ch] text-sm leading-6">
                {t("dialogs.screenshot.description")}
              </DialogDescription>
            </div>
            <span className="hidden rounded-full border border-primary/20 bg-primary/[0.07] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary sm:inline-flex">
              PNG
            </span>
          </div>
        </DialogHeader>

        {!busy && !blob && !error && (
          <div className="grid grid-cols-1 gap-3 px-7 py-6 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => capture("visible")}
              className="group relative flex min-h-[176px] flex-col overflow-hidden rounded-2xl border border-border/80 bg-background/75 p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:bg-primary/[0.025] hover:shadow-[0_12px_32px_-18px_hsl(var(--primary)/.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="mb-4 flex h-[76px] w-full items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-gradient-to-br from-muted/80 to-muted/30">
                <div className="relative h-12 w-[72%] rounded-lg border border-primary/20 bg-card shadow-sm">
                  <div className="absolute inset-x-2 top-2 h-1 rounded-full bg-primary/45" />
                  <div className="absolute inset-x-2 top-5 h-1 rounded-full bg-muted-foreground/20" />
                  <div className="absolute inset-x-2 top-8 h-1 w-1/2 rounded-full bg-muted-foreground/20" />
                  <div className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-primary/20 bg-card text-primary shadow-sm">
                    <Monitor size={14} />
                  </div>
                </div>
              </div>
              <div className="flex w-full items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Monitor size={16} /></span>
                <span className="flex-1 text-[15px] font-semibold tracking-tight text-foreground">{t("dialogs.screenshot.visibleArea")}</span>
                <ArrowUpRight size={16} className="text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <span className="mt-1.5 pl-10 text-xs leading-5 text-muted-foreground">{t("dialogs.screenshot.modeVisibleCaption")}</span>
            </button>
            <button
              type="button"
              onClick={() => capture("entire")}
              className="group relative flex min-h-[176px] flex-col overflow-hidden rounded-2xl border border-border/80 bg-background/75 p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:bg-primary/[0.025] hover:shadow-[0_12px_32px_-18px_hsl(var(--primary)/.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <div className="mb-4 flex h-[76px] w-full items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-gradient-to-br from-muted/80 to-muted/30">
                <div className="relative flex h-[58px] w-[54%] flex-col gap-1 rounded-lg border border-primary/20 bg-card px-3 py-2 shadow-sm">
                  <div className="h-1 w-2/3 rounded-full bg-primary/45" />
                  <div className="h-1 w-full rounded-full bg-muted-foreground/20" />
                  <div className="h-1 w-full rounded-full bg-muted-foreground/20" />
                  <div className="h-1 w-4/5 rounded-full bg-muted-foreground/20" />
                  <div className="absolute -right-3 -top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-primary/20 bg-card text-primary shadow-sm">
                    <FileText size={14} />
                  </div>
                </div>
              </div>
              <div className="flex w-full items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><FileText size={16} /></span>
                <span className="flex-1 text-[15px] font-semibold tracking-tight text-foreground">{t("dialogs.screenshot.fullDocument")}</span>
                <ArrowUpRight size={16} className="text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <span className="mt-1.5 pl-10 text-xs leading-5 text-muted-foreground">{t("dialogs.screenshot.modeFullCaption")}</span>
            </button>
          </div>
        )}

        {busy && (
          <div className="flex flex-col items-center justify-center gap-3 px-7 py-14 text-muted-foreground">
            <Loader2 size={28} className="animate-spin text-primary" />
            <span className="text-sm">{t("dialogs.screenshot.capturing")}</span>
          </div>
        )}

        {error && (
          <div className="mx-7 my-6 flex flex-col items-center gap-3 rounded-2xl border border-destructive/20 bg-destructive/[0.035] p-7 text-center">
            <ImageOff size={24} className="text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setError(null);
                setBlob(null);
              }}
            >
              {t("dialogs.screenshot.chooseArea")}
            </Button>
          </div>
        )}

        {blob && previewUrl && (
          <>
            <div className="mx-7 mt-6 max-h-[55vh] overflow-auto rounded-2xl border border-border/80 bg-[linear-gradient(45deg,hsl(var(--muted))_25%,transparent_25%,transparent_75%,hsl(var(--muted))_75%),linear-gradient(45deg,hsl(var(--muted))_25%,transparent_25%,transparent_75%,hsl(var(--muted))_75%)] bg-[length:20px_20px] bg-[position:0_0,10px_10px] p-3 shadow-inner">
              <img
                src={previewUrl}
                alt={t("dialogs.screenshot.previewAlt")}
                className="mx-auto h-auto max-w-full rounded"
              />
            </div>
            <div className="mx-7 mt-3 flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3 py-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => capture(mode === "visible" ? "entire" : "visible")}
              >
                {mode === "visible" ? t("dialogs.screenshot.fullDocument") : t("dialogs.screenshot.visibleArea")}
              </Button>
              <span className="px-2 text-xs text-muted-foreground">
                {mode === "visible" ? t("dialogs.screenshot.visibleArea") : t("dialogs.screenshot.fullDocument")}
              </span>
            </div>
          </>
        )}

        {blob && (
          <DialogFooter className="mt-6 flex-wrap border-t border-border/70 bg-muted/20 px-7 py-4">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              <X size={14} /> {t("common.cancel")}
            </Button>
            <Button variant="outline" size="sm" onClick={handleCopy} disabled={copied}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t("dialogs.screenshot.copiedLabel") : t("dialogs.screenshot.copy")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled
              title={t("dialogs.screenshot.shareTooltip")}
            >
              <Share2 size={14} /> {t("dialogs.screenshot.share")}
            </Button>
            <Button variant="default" size="sm" onClick={handleSave}>
              <Download size={14} /> {t("dialogs.screenshot.save")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}