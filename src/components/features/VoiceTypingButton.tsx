import { useEffect, useRef, useState } from "react";
import { Languages, Mic, MicOff, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEditorBridge } from "@/store/useEditorBridge";
import { useI18nStore } from "@/store/useI18nStore";
import { LANGUAGES } from "@/i18n/languages";
import { toRomanUrdu } from "@/lib/romanUrdu";

type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; 0: SpeechAlternative };
type SpeechResultList = { length: number; [index: number]: SpeechResult };
type SpeechEvent = { resultIndex: number; results: SpeechResultList };
type SpeechErrorEvent = { error: string; message?: string };
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

const speechLocale = (code: string) => {
  if (code === "auto") return navigator.language || "en-US";
  const locale = LANGUAGES.find((item) => item.code === code)?.locale ?? "en";
  const overrides: Record<string, string> = {
    en: "en-US", ur: "ur-PK", hi: "hi-IN", ar: "ar-SA", bn: "bn-BD",
    "zh-CN": "zh-CN", pt: "pt-BR", id: "id-ID", vi: "vi-VN",
  };
  return overrides[code] ?? locale;
};

export function VoiceTypingButton() {
  const editor = useEditorBridge((state) => state.editor);
  const uiLanguage = useI18nStore((state) => state.language);
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState("auto");
  const [output, setOutput] = useState<"auto" | "urdu" | "roman" | "english">("auto");
  const [status, setStatus] = useState<"idle" | "listening" | "error">("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const anchorRef = useRef<number | null>(null);
  const insertedLengthRef = useRef(0);

  const stopRecognition = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setStatus("idle");
  };

  useEffect(() => () => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
  }, []);

  const startRecognition = () => {
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setError("Speech recognition is not available in this browser. Try the latest Google Chrome or Microsoft Edge.");
      setStatus("error");
      return;
    }
    if (!editor || editor.isDestroyed || !editor.isEditable) {
      setError("Open an editable Rich Text document before starting voice typing.");
      setStatus("error");
      return;
    }

    const recognition = new Recognition();
    const recognitionLanguage = output === "roman" || output === "urdu" ? "ur" : output === "english" ? "en" : language === "auto" ? uiLanguage : language;
    recognition.lang = speechLocale(language === "auto" ? recognitionLanguage : language);
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    editor.commands.focus();
    anchorRef.current = editor.state.selection.from;
    insertedLengthRef.current = 0;
    setTranscript("");
    setError("");
    setStatus("listening");

    recognition.onresult = (event) => {
      let nextText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        nextText += event.results[index][0].transcript;
      }
      const formattedText = output === "roman" ? toRomanUrdu(nextText) : nextText;
      setTranscript(formattedText);
      const anchor = anchorRef.current;
      if (anchor == null) return;
      const currentEditor = useEditorBridge.getState().editor;
      if (!currentEditor || currentEditor.isDestroyed || !currentEditor.isEditable) return;
      const previousLength = insertedLengthRef.current;
      const from = Math.min(anchor, currentEditor.state.doc.content.size);
      const to = Math.min(from + previousLength, currentEditor.state.doc.content.size);
      const textNode = formattedText ? [{ type: "text", text: formattedText }] : [];
      currentEditor.chain().focus().insertContentAt({ from, to }, textNode).run();
      insertedLengthRef.current = formattedText.length;
      anchorRef.current = from;
    };
    recognition.onerror = (event) => {
      setError(event.error === "not-allowed"
        ? "Microphone permission was denied. Allow microphone access in your browser settings."
        : `Voice recognition error: ${event.error}`);
      setStatus("error");
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setStatus("idle");
    };
    try {
      recognition.start();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start microphone recognition.");
      setStatus("error");
      recognitionRef.current = null;
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label="Voice typing"
        title="Voice typing"
        className="h-[34px] w-[34px] shrink-0 rounded-full border border-emerald-300/30 bg-emerald-500/10 text-emerald-600 shadow-sm backdrop-blur-md transition-all hover:bg-emerald-500/20 hover:text-emerald-500 dark:border-emerald-200/20 dark:bg-emerald-300/10 dark:text-emerald-300 dark:hover:bg-emerald-300/20"
      >
        <Mic size={17} strokeWidth={2.1} />
      </Button>
      <Dialog open={open} onOpenChange={(next) => {
        if (!next) stopRecognition();
        setOpen(next);
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Mic size={18} /> Voice Typing</DialogTitle>
            <DialogDescription>
              Speak naturally and see recognized words inserted at the current editor cursor. Browser speech recognition requires an internet connection.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium" htmlFor="voice-language">
              <Languages size={15} /> Recognition language
            </label>
            <select
              id="voice-language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              disabled={status === "listening"}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="auto">Auto (use app language: {LANGUAGES.find((item) => item.code === uiLanguage)?.name ?? "English"})</option>
              {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.nativeName} — {item.name}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm font-medium" htmlFor="voice-output">Output format</label>
            <select id="voice-output" value={output} onChange={(event) => setOutput(event.target.value as "auto" | "urdu" | "roman" | "english")} disabled={status === "listening"} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring">
              <option value="auto">As spoken (Auto)</option>
              <option value="urdu">Urdu script</option>
              <option value="roman">Roman Urdu (best effort)</option>
              <option value="english">English</option>
            </select>
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">LIVE TRANSCRIPTION</span>
                <span className={status === "listening" ? "text-xs font-medium text-emerald-500" : "text-xs text-muted-foreground"}>
                  {status === "listening" ? "Listening…" : status === "error" ? "Needs attention" : "Ready"}
                </span>
              </div>
              <p className="min-h-16 whitespace-pre-wrap text-sm leading-6" dir="auto">
                {transcript || "Your recognized speech will appear here and be inserted into the document."}
              </p>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <p className="text-xs text-muted-foreground">
              Online preview uses your browser speech engine. Roman Urdu uses best-effort transliteration when recognition returns Urdu script. Offline Whisper is not available in this build.
            </p>
          </div>
          <DialogFooter>
            {status === "listening" ? (
              <Button type="button" variant="destructive" onClick={stopRecognition}><Square size={14} className="mr-2" /> Stop recording</Button>
            ) : (
              <Button type="button" onClick={startRecognition}><Mic size={14} className="mr-2" /> Start speaking</Button>
            )}
            <Button type="button" variant="outline" onClick={() => { stopRecognition(); setOpen(false); }}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
