import { useEffect, useMemo, useState } from "react";
import { FileImage, ScanText, Loader2, FileText, X, Copy, ArrowRight } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/useEditorStore";
import { useToastStore } from "@/store/useToastStore";

type OcrWorker = {
  recognize: (image: File, options?: Record<string, unknown>, output?: Record<string, unknown>) => Promise<{
    data: { text: string };
  }>;
  terminate: () => Promise<void>;
};

type OcrModule = {
  createWorker: (
    languages: string,
    oem?: number,
    options?: Record<string, unknown>
  ) => Promise<OcrWorker>;
};

const TESSERACT_VERSION = "6.0.1";
const WORKER_URL = `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/dist/worker.min.js`;
const CORE_URL = "https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0";
const LANGUAGE_DATA_URL = "https://tessdata.projectnaptha.com/4.0.0";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

interface OcrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OcrDialog({ open, onOpenChange }: OcrDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [language, setLanguage] = useState("eng");
  const [text, setText] = useState("");
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setText("");
      setProgress(0);
      setStatus("");
      setError("");
      setBusy(false);
    }
  }, [open]);

  const canInsert = text.trim().length > 0 && !busy;
  const fileSize = useMemo(() => file ? (file.size / 1024 / 1024).toFixed(2) + " MB" : "", [file]);

  const runOcr = async () => {
    if (!file) return;
    setBusy(true);
    setError("");
    setText("");
    setProgress(0);
    setStatus("Loading OCR engine…");
    let worker: OcrWorker | null = null;
    try {
      // The OCR engine and language model are downloaded on demand. The image
      // itself is passed directly to the local Web Worker and is not uploaded.
      const moduleUrl = `https://cdn.jsdelivr.net/npm/tesseract.js@${TESSERACT_VERSION}/+esm`;
      const ocrModule = await import(/* @vite-ignore */ moduleUrl) as OcrModule;
      worker = await ocrModule.createWorker(language, 1, {
        workerPath: WORKER_URL,
        corePath: CORE_URL,
        langPath: LANGUAGE_DATA_URL,
        logger: (message: { status?: string; progress?: number }) => {
          setStatus(message.status ?? "Recognizing text…");
          if (typeof message.progress === "number") setProgress(Math.round(message.progress * 100));
        },
      });
      const result = await worker.recognize(file);
      setText(result.data.text.trim());
      setProgress(100);
      setStatus("Recognition complete");
      if (!result.data.text.trim()) setError("No readable text was detected. Try a clearer image.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OCR could not process this image.");
      setStatus("");
    } finally {
      if (worker) await worker.terminate().catch(() => undefined);
      setBusy(false);
    }
  };

  const insertAsDocument = () => {
    const paragraphs = text.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const html = paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
    const store = useEditorStore.getState();
    const id = store.openTab({ content: html, mode: "rich" });
    store.renameTab(id, file?.name.replace(/\.[^.]+$/, "") || "OCR Result");
    useToastStore.getState().show("success", "Recognized text opened as an editable document.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ScanText size={20} /> Image to Text (OCR)</DialogTitle>
          <DialogDescription>
            Extract editable text from an image. Recognition runs on your device; the image is not uploaded.
            The OCR engine and selected language data download when first used.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center hover:border-primary/50">
              <FileImage size={28} className="text-primary" />
              <span className="text-sm font-medium">{file ? file.name : "Choose an image"}</span>
              <span className="text-xs text-muted-foreground">PNG, JPG, JPEG, BMP, WEBP</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp"
                className="sr-only"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setFile(selected);
                  setText("");
                  setError("");
                }}
              />
            </label>
            {file && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{fileSize}</span>
                <button type="button" onClick={() => { setFile(null); setText(""); }} className="inline-flex items-center gap-1 hover:text-foreground">
                  <X size={13} /> Remove
                </button>
              </div>
            )}
            {preview && <img src={preview} alt="Selected image preview" className="max-h-64 w-full rounded-lg border border-border bg-muted object-contain" />}
            <div className="space-y-1.5">
              <label htmlFor="ocr-language" className="text-xs font-medium text-muted-foreground">Recognition language</label>
              <select id="ocr-language" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="eng">English</option>
                <option value="urd">Urdu</option>
                <option value="eng+urd">English + Urdu</option>
              </select>
            </div>
            <Button className="w-full" onClick={() => void runOcr()} disabled={!file || busy}>
              {busy ? <><Loader2 size={15} className="mr-2 animate-spin" /> Recognizing…</> : <><ScanText size={15} className="mr-2" /> Extract text</>}
            </Button>
            {busy && (
              <div className="space-y-1.5">
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: progress + "%" }} /></div>
                <p className="text-xs text-muted-foreground">{status} {progress}%</p>
              </div>
            )}
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          </div>

          <div className="flex min-h-64 flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-medium"><FileText size={15} /> Extracted text</div>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Recognized text will appear here. You can edit it before opening a document."
              className="min-h-64 flex-1 resize-y rounded-lg border border-input bg-background p-3 text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-ring"
              dir={language === "urd" ? "rtl" : "auto"}
            />
            {text && <span className="text-right text-xs text-muted-foreground">{text.trim().split(/\s+/).filter(Boolean).length} words · {text.length} characters</span>}
          </div>
        </div>

        <DialogFooter className="flex-wrap">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
          <Button variant="outline" size="sm" disabled={!text.trim()} onClick={() => void navigator.clipboard.writeText(text)}>
            <Copy size={14} className="mr-2" /> Copy text
          </Button>
          <Button size="sm" disabled={!canInsert} onClick={insertAsDocument}>
            Open as editable document <ArrowRight size={14} className="ml-2" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
