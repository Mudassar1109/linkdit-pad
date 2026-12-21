import { useMemo, useState } from "react";
import { Check, ChevronDown, Loader2, RefreshCw, SpellCheck, X } from "lucide-react";
import { useEditorBridge } from "@/store/useEditorBridge";
import { Button } from "@/components/ui/button";

type LTReplacement = { value: string };
type LTMatch = {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  rule: { id: string; description: string; issueType?: string; category?: { name?: string } };
  replacements: LTReplacement[];
};

const LANGUAGES = [
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "en-CA", label: "English (Canada)" },
  { value: "en-AU", label: "English (Australia)" },
];

function findTextRange(editor: NonNullable<ReturnType<typeof useEditorBridge.getState>["editor"]>, from: number, length: number) {
  const targetEnd = from + length;
  let cursor = 0;
  let result: { from: number; to: number } | null = null;
  const visit = (node: typeof editor.state.doc, pos: number): void => {
    if (result) return;
    if (node.isText) {
      const start = cursor;
      const end = start + (node.text?.length ?? 0);
      if (from >= start && targetEnd <= end) result = { from: pos + (from - start), to: pos + (targetEnd - start) };
      cursor = end;
      return;
    }
    node.forEach((child, offset, index) => {
      if (index > 0 && child.isBlock) cursor += 1;
      visit(child, pos + 1 + offset);
    });
  };
  visit(editor.state.doc, -1);
  return result;
}

export function WritingAssistant() {
  const editor = useEditorBridge((s) => s.editor);
  useEditorBridge((s) => s.version);
  const [language, setLanguage] = useState("en-US");
  const [matches, setMatches] = useState<LTMatch[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const documentText = useMemo(() => editor?.getText({ blockSeparator: "\n" }) ?? "", [editor, editor?.state.doc]);
  const categories = useMemo(() => ({
    spelling: matches.filter((m) => m.rule.issueType === "misspelling").length,
    grammar: matches.filter((m) => m.rule.issueType !== "misspelling").length,
  }), [matches]);

  const runCheck = async () => {
    if (!editor || !documentText.trim()) {
      setMatches([]);
      setError("Add some text to the document before checking.");
      return;
    }
    if (!consent) {
      setError("Please allow sending the document text to LanguageTool for analysis. Your document is not uploaded automatically.");
      return;
    }
    setChecking(true);
    setError("");
    try {
      const body = new URLSearchParams({ text: documentText, language, enabledOnly: "false" });
      const response = await fetch("https://api.languagetool.org/v2/check", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      if (!response.ok) throw new Error(response.status === 429 ? "The free checking service is busy. Please try again shortly." : `Writing check failed (HTTP ${response.status}).`);
      const data = await response.json() as { matches?: LTMatch[] };
      setMatches(data.matches ?? []);
      setCheckedAt(new Date().toLocaleTimeString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect to the writing service. Check your internet connection.");
    } finally {
      setChecking(false);
    }
  };

  const applySuggestion = (match: LTMatch, replacement: string) => {
    if (!editor) return;
    const range = findTextRange(editor, match.offset, match.length);
    if (!range) {
      setError("This suggestion crosses formatted text or the document has changed. Run the check again before applying it.");
      return;
    }
    editor.chain().focus().setTextSelection(range).insertContent(replacement).run();
    setMatches((current) => current.filter((item) => item !== match));
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div className="border-b border-border p-3">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary"><SpellCheck size={17} /></div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-foreground">Writing Assistant</h3>
            <p className="text-[11px] text-muted-foreground">Spelling, grammar & punctuation</p>
          </div>
          <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">Beta</span>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        <div className="rounded-xl border border-border bg-background/70 p-3">
          <label className="mb-1.5 block text-xs font-medium text-foreground" htmlFor="writing-language">Document language</label>
          <div className="relative">
            <select id="writing-language" value={language} onChange={(e) => setLanguage(e.target.value)} className="h-9 w-full appearance-none rounded-lg border border-input bg-background px-3 pr-8 text-xs text-foreground">
              {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-3 text-muted-foreground" />
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-primary" />
            I agree to send the current document text to LanguageTool's online service for this check. Do not include confidential content.
          </label>
          <Button onClick={runCheck} disabled={checking || !editor} className="mt-3 h-9 w-full gap-2">
            {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {checking ? "Checking document…" : "Check document"}
          </Button>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Automatic red underlines use your editor's built-in browser spellcheck. Grammar and style analysis runs only when you request it.</p>
        </div>

        {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs text-destructive">{error}</div>}

        {checkedAt && !error && (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-border bg-background p-2.5"><div className="text-lg font-semibold text-foreground">{categories.spelling}</div><div className="text-[10px] text-muted-foreground">Spelling issues</div></div>
            <div className="rounded-lg border border-border bg-background p-2.5"><div className="text-lg font-semibold text-foreground">{categories.grammar}</div><div className="text-[10px] text-muted-foreground">Grammar & style</div></div>
          </div>
        )}

        {checkedAt && <div className="flex items-center justify-between text-[10px] text-muted-foreground"><span>Last checked {checkedAt}</span><button onClick={() => { setMatches([]); setCheckedAt(null); setError(""); }} className="hover:text-foreground">Clear results</button></div>}

        {checkedAt && matches.length === 0 && !error && <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs text-emerald-600">No issues found in this check.</div>}

        {matches.map((match, index) => (
          <article key={`${match.rule.id}-${match.offset}-${index}`} className="rounded-xl border border-border bg-background p-3">
            <div className="mb-2 flex items-start justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">{match.rule.issueType === "misspelling" ? "Spelling" : match.rule.category?.name || "Grammar & style"}</span>
              <span className="text-[10px] text-muted-foreground">{match.length} chars</span>
            </div>
            <p className="text-xs leading-relaxed text-foreground">{match.message}</p>
            {match.replacements.slice(0, 3).map((replacement) => (
              <button key={replacement.value} onClick={() => applySuggestion(match, replacement.value)} className="mt-2 flex w-full items-center justify-between rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-2 text-left text-xs font-medium text-primary hover:bg-primary/10">
                <span>{replacement.value || "Remove text"}</span><span className="flex items-center gap-1 text-[10px]"><Check size={12} /> Apply</span>
              </button>
            ))}
            <button onClick={() => setMatches((current) => current.filter((item) => item !== match))} className="mt-2 inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"><X size={11} /> Ignore</button>
          </article>
        ))}
      </div>
      <div className="border-t border-border p-3 text-[10px] leading-relaxed text-muted-foreground">Suggestions are automated and may be incorrect. Review each change before applying it.</div>
    </div>
  );
}
