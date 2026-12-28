import { useEffect, useMemo, useState } from "react";
import { FileImage, ScanText, Loader2, FileText, X, Copy, ArrowRight, WandSparkles, Info } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/useEditorStore";
import { useToastStore } from "@/store/useToastStore";

type OcrWord = { text?: string; confidence?: number };
type OcrLine = { text?: string; words?: OcrWord[] };
type OcrBlock = { text?: string; confidence?: number; paragraphs?: Array<{ text?: string; lines?: OcrLine[] }> };
type OcrResult = { data: { text: string; confidence?: number; blocks?: OcrBlock[] } };
type OcrWorker = {
  recognize: (image: File | HTMLCanvasElement, options?: Record<string, unknown>, output?: Record<string, unknown>) => Promise<OcrResult>;
  setParameters: (params: Record<string, string>) => Promise<void>;
  terminate: () => Promise<void>;
};
type OcrModule = {
  createWorker: (languages: string, oem?: number, options?: Record<string, unknown>) => Promise<OcrWorker>;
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

/** Upscale small scans and improve text contrast without sending the image anywhere. */
async function prepareImage(file: File, enhanced: boolean): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 2200 / Math.max(bitmap.width, bitmap.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    throw new Error("Could not prepare this image for text recognition.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  if (enhanced) {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    // Grayscale + moderate contrast: retain anti-aliased text while reducing
    // colorful backgrounds that commonly confuse OCR on posters and flyers.
    for (let i = 0; i < pixels.length; i += 4) {
      const gray = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      const adjusted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 128));
      pixels[i] = adjusted;
      pixels[i + 1] = adjusted;
      pixels[i + 2] = adjusted;
    }
    context.putImageData(image, 0, 0);
  }
  return canvas;
}

interface OcrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OcrDialog({ open, onOpenChange }: OcrDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [language, setLanguage] = useState("eng");
  const [layout, setLayout] = useState("11");
  const [enhanced, setEnhanced] = useState(true);
  const [text, setText] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [regionCount, setRegionCount] = useState(0);
  const [structured, setStructured] = useState(true);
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
      setConfidence(null);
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
    setConfidence(null);
    setProgress(0);
    setStatus("Loading OCR engine…");
    let worker: OcrWorker | null = null;
    try {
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
      await worker.setParameters({
        tessedit_pageseg_mode: layout,
        preserve_interword_spaces: "1",
      });
      setStatus("Preparing image…");
      const prepared = await prepareImage(file, enhanced);
      setStatus("Recognizing text…");
      // Ask Tesseract for individual text blocks so posters and designed
      // graphics retain separate regions instead of flattening everything.
      const result = await worker.recognize(prepared, {}, { blocks: true });
      const cleanLine = (value: string) => value
        // OCR often invents isolated decorative marks from logos and graphic edges.
        .replace(/[\\u200B-\\u200F\\uFEFF]/g, "")
        .replace(/^[\\s|\\\\_=~`^*•·.,:;!?()[\\]{}<>/\\-–—]+|[\\s|\\\\_=~`^*•·.,:;!?()[\\]{}<>/\\-–—]+$/g, "")
        .replace(/[ \\t]{2,}/g, " ")
        .trim();
      const blocks = (result.data.blocks ?? [])
        .map((block) => {
          const paragraphs = block.paragraphs?.map((paragraph) => {
            const lines = paragraph.lines?.map((line) => {
              // Filter low-confidence word guesses and symbol-only fragments.
              // Keep punctuation attached to real words (e.g. email and phone formats).
              if (line.words?.length) {
                return line.words
                  .filter((word) => (word.confidence ?? 100) >= 45 && /[\\p{L}\\p{N}]/u.test(word.text ?? ""))
                  .map((word) => cleanLine(word.text ?? ""))
                  .filter(Boolean)
                  .join(" ");
              }
              return cleanLine(line.text ?? "");
            }).filter(Boolean) ?? [];
            return lines.join("\\n");
          }).filter(Boolean) ?? [];
          const paragraphText = paragraphs.join("\\n");
          return cleanLine(block.text ?? "") || paragraphText;
        })
        .map((block) => block.trim())
        .filter(Boolean);
      // Prefer confidence-filtered word/line output. If structured word data
      // is unavailable, retain Tesseract's plain text rather than guessing.
      const recognized = (structured && blocks.length ? blocks.join("\\n\\n") : result.data.text)
        .split("\\n")
        .map(cleanLine)
        .filter(Boolean)
        .join("\\n")
        .trim();
      setRegionCount(blocks.length);
      setText(recognized);
      setConfidence(typeof result.data.confidence === "number" ? Math.round(result.data.confidence) : null);
      setProgress(100);
      setStatus("Recognition complete");
      if (!recognized) setError("No readable text was detected. Try another layout mode or a clearer image.");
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
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ScanText size={20} /> Image to Text (OCR)</DialogTitle>
          <DialogDescription>
            Extract editable text from images and scanned pages. Processing runs locally on your device; your image is not uploaded.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <div className="space-y-3">
            <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center hover:border-primary/50">
              <FileImage size={28} className="text-primary" />
              <span className="text-sm font-medium">{file ? file.name : "Choose an image"}</span>
              <span className="text-xs text-muted-foreground">PNG, JPG, JPEG, BMP, WEBP</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/bmp" className="sr-only" onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                setFile(selected);
                setText("");
                setConfidence(null);
                setError("");
              }} />
            </label>
            {file && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{fileSize}</span>
                <button type="button" onClick={() => { setFile(null); setText(""); setConfidence(null); }} className="inline-flex items-center gap-1 hover:text-foreground">
                  <X size={13} /> Remove
                </button>
              </div>
            )}
            {preview && <img src={preview} alt="Selected image preview" className="max-h-56 w-full rounded-lg border border-border bg-muted object-contain" />}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="ocr-language" className="text-xs font-medium text-muted-foreground">Language</label>
                <select id="ocr-language" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={busy} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                  <option value="eng">English</option>
                  <option value="urd">Urdu</option>
                  <option value="eng+urd">English + Urdu</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ocr-layout" className="text-xs font-medium text-muted-foreground">Text layout</label>
                <select id="ocr-layout" value={layout} onChange={(event) => setLayout(event.target.value)} disabled={busy} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
                  <option value="11">Scattered text / posters</option>
                  <option value="6">Single text block</option>
                  <option value="3">Automatic page layout</option>
                </select>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2.5 text-xs">
              <input type="checkbox" checked={enhanced} onChange={(event) => setEnhanced(event.target.checked)} disabled={busy} />
              <WandSparkles size={14} className="text-primary" />
              Enhance image before recognition (recommended)
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2.5 text-xs">
              <input type="checkbox" checked={structured} onChange={(event) => setStructured(event.target.checked)} disabled={busy} />
              <ScanText size={14} className="text-primary" />
              Preserve detected text regions and reading order
            </label>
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

          <div className="flex min-h-72 flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium"><FileText size={15} /> Extracted text</div>
              {(confidence !== null || regionCount > 0) && <div className="flex items-center gap-2 text-[11px] text-muted-foreground">{regionCount > 0 && <span>{regionCount} text regions</span>}{confidence !== null && <span className={`rounded-full px-2 py-1 ${confidence >= 75 ? "bg-emerald-500/10 text-emerald-600" : confidence >= 45 ? "bg-amber-500/10 text-amber-600" : "bg-destructive/10 text-destructive"}`}>Confidence: {confidence}%</span>}</div>}
            </div>
            <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="Recognized text will appear here. You can edit it before opening a document." className="min-h-72 flex-1 resize-y rounded-lg border border-input bg-background p-3 text-sm leading-6 focus:outline-none focus:ring-2 focus:ring-ring" dir={language === "urd" ? "rtl" : "auto"} />
            {text && <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{text.trim().split(/\s+/).filter(Boolean).length} words · {text.length} characters</span>
              {confidence !== null && confidence < 45 && <span className="inline-flex items-center gap-1 text-amber-600"><Info size={12}/> Review carefully</span>}
            </div>}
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
