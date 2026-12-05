import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useBookmarksStore } from "@/store/useBookmarksStore";
import { useI18n } from "@/store/useI18nStore";
import { registerPlainTarget, updatePlainActive } from "@/lib/bookmarks";
import { hasArabicScript, isRtlParagraph, URDU_FONT_STACK } from "@/lib/urduFont";
import type { TextDirection } from "@/types/editor";

interface PlainTextEditorProps {
  content: string;
  direction: TextDirection;
  onChange: (value: string) => void;
  /** Document (tab) this editor belongs to; required for bookmarks. */
  fileId?: string;
  /** When false the editor cannot be edited (e.g. locked documents). */
  editable?: boolean;
}

export function PlainTextEditor({ content, direction, onChange, fileId, editable = true }: PlainTextEditorProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const lastContentRef = useRef(content);
  const { fontSize, fontFamily, lineHeight, letterSpacing, spellCheck, tabSize, wordWrap } = useSettingsStore((s) => s.editor);

  useEffect(() => {
    lastContentRef.current = content;
  }, [content]);

  useEffect(() => {
    if (!fileId) return;
    registerPlainTarget(fileId, ref.current);
    return () => registerPlainTarget(fileId, null);
  }, [fileId]);

  useEffect(() => {
    if (!fileId) return;
    const el = ref.current;
    if (el) updatePlainActive(fileId, el.value, el.selectionStart ?? 0);
  }, [fileId]);

  const updateActive = () => {
    if (!fileId) return;
    const el = ref.current;
    if (el) updatePlainActive(fileId, el.value, el.selectionStart ?? 0);
  };

  // A textarea has no per-run styling, so the Nastaleeq stack has to be chosen
  // for the whole value from its content: Urdu text gets real Nastaleeq, and a
  // value that is only English keeps the user's editor font. Direction is
  // decided per value by the Unicode first-strong rule, so mixed content still
  // lines up the way the paragraph actually reads.
  const usesUrdu = hasArabicScript(content);
  const resolvedFontFamily = usesUrdu ? URDU_FONT_STACK : fontFamily;
  const resolvedDirection = usesUrdu ? isRtlParagraph(content) ? "rtl" : "ltr" : direction;

  return (
    <textarea
      ref={ref}
      value={content}
      dir={resolvedDirection}
      readOnly={!editable}
      spellCheck={spellCheck}
      onChange={(e) => {
        const next = e.target.value;
        const prev = lastContentRef.current;
        if (fileId && prev !== next) {
          useBookmarksStore.getState().adjustForPlainEdit(fileId, prev, next);
          lastContentRef.current = next;
        }
        onChange(next);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Tab" || e.shiftKey || !editable) return;
        e.preventDefault();
        const target = e.currentTarget;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        const insertion = " ".repeat(tabSize);
        onChange(content.slice(0, start) + insertion + content.slice(end));
        requestAnimationFrame(() => {
          target.selectionStart = target.selectionEnd = start + insertion.length;
        });
      }}
      onSelect={updateActive}
      onClick={updateActive}
      onKeyUp={updateActive}
      onFocus={updateActive}
      placeholder={t("editor.placeholders.startWriting")}
      style={{
        fontSize: `${fontSize}px`,
        fontFamily: resolvedFontFamily,
        lineHeight: usesUrdu ? 2.4 : lineHeight,
        letterSpacing: `${letterSpacing}px`,
        tabSize,
        whiteSpace: wordWrap ? "pre-wrap" : "pre",
        overflowX: wordWrap ? "hidden" : "auto",
        overflowWrap: wordWrap ? "anywhere" : "normal",
      }}
      className={cn(
        "h-full w-full resize-none bg-transparent px-16 py-10",
        "text-foreground placeholder:text-muted-foreground focus:outline-none",
        resolvedDirection === "rtl" && "editor-urdu"
      )}
    />
  );
}