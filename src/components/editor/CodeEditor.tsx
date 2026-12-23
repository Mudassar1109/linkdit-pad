import CodeMirror from "@uiw/react-codemirror";
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import { useSettingsStore } from "@/store/useSettingsStore";
import { updatePlainActive } from "@/lib/bookmarks";
import type { TextDirection } from "@/types/editor";

interface CodeEditorProps {
  content: string;
  direction: TextDirection;
  onChange: (value: string) => void;
  fileId?: string;
  editable?: boolean;
  onStatusChange?: (status: { line: number; column: number; lines: number; chars: number; selection: number }) => void;
}

const keywords = new Set("async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield".split(" "));

const codeLanguage = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match(/\/\/.*$/)) return "comment";
    if (stream.match(/\/\*/)) {
      while (!stream.eol()) {
        if (stream.match(/\*\//)) break;
        stream.next();
      }
      return "comment";
    }
    const quote = stream.peek();
    if (quote === "\"" || quote === "'" || quote === "`") {
      stream.next();
      while (!stream.eol()) {
        const char = stream.next();
        if (char === "\\") stream.next();
        else if (char === quote) break;
      }
      return "string";
    }
    if (stream.match(/^(?:0x[\da-f]+|\d+(?:\.\d+)?)/i)) return "number";
    if (stream.match(/^(?:true|false|null|undefined|NaN|Infinity)\b/)) return "atom";
    const word = stream.match(/^[A-Za-z_$][\w$]*/);
    if (word && typeof word !== "boolean") {
      if (keywords.has(word[0])) return "keyword";
      if (stream.match(/^\s*\(/, false)) return "function";
      if (/^[A-Z]/.test(word[0])) return "typeName";
      return "variableName";
    }
    if (stream.match(/^(?:===?|!==?|=>|\+\+|--|&&|\|\||\?\?|\*\*|<=|>=|\+=|-=|\*=|\/=)/)) return "operator";
    stream.next();
    return null;
  },
});

const typodocsHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#c4b5fd" },
  { tag: tags.string, color: "#86efac" },
  { tag: tags.number, color: "#fbbf24" },
  { tag: tags.atom, color: "#fbbf24" },
  { tag: tags.comment, color: "#94a3b8", fontStyle: "italic" },
  { tag: tags.function(tags.variableName), color: "#93c5fd" },
  { tag: tags.variableName, color: "#e2e8f0" },
  { tag: tags.typeName, color: "#67e8f9" },
  { tag: tags.tagName, color: "#f472b6" },
  { tag: tags.attributeName, color: "#93c5fd" },
  { tag: tags.attributeValue, color: "#86efac" },
  { tag: tags.operator, color: "#cbd5e1" },
  { tag: tags.punctuation, color: "#cbd5e1" },
]);

function publishStatus(update: ViewUpdate, callback?: CodeEditorProps["onStatusChange"]) {
  if (!callback || (!update.docChanged && !update.selectionSet && !update.focusChanged)) return;
  const state = update.state;
  const position = state.selection.main.head;
  const line = state.doc.lineAt(position);
  callback({
    line: line.number,
    column: position - line.from + 1,
    lines: state.doc.lines,
    chars: state.doc.length,
    selection: state.selection.ranges.reduce((sum, range) => sum + range.to - range.from, 0),
  });
}

export function CodeEditor({ content, direction, onChange, fileId, editable = true, onStatusChange }: CodeEditorProps) {
  const { fontSize, lineHeight } = useSettingsStore((s) => s.editor);
  return (
    <div className="h-full w-full overflow-hidden" dir={direction}>
      <CodeMirror
        value={content}
        height="100%"
        editable={editable}
        basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: true, bracketMatching: true, autocompletion: true }}
        extensions={[codeLanguage, syntaxHighlighting(typodocsHighlight), EditorView.updateListener.of((update) => publishStatus(update, onStatusChange)), EditorView.theme({
          "&": { height: "100%", color: "#e2e8f0", backgroundColor: "#0f172a" },
          ".cm-editor, .cm-scroller": { backgroundColor: "#0f172a" },
          ".cm-line": { color: "#e2e8f0" },
          ".cm-scroller": { overflow: "auto", fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace" },
          ".cm-content": { caretColor: "#c4b5fd" },
          ".cm-gutters": { backgroundColor: "#111827", color: "#94a3b8", borderRight: "1px solid #273449" },
          ".cm-selectionBackground": { backgroundColor: "#6366f155 !important" },
          ".cm-activeLine": { backgroundColor: "#ffffff0a" },
          ".cm-activeLineGutter": { backgroundColor: "#ffffff0a", color: "#c4b5fd" },
          ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#c4b5fd" },
          "&.cm-focused": { outline: "none" }
        }, { dark: true })]}
        onChange={(value, viewUpdate) => {
          onChange(value);
          if (fileId) updatePlainActive(fileId, value, viewUpdate.state.selection.main.head);
        }}
        className="typodocs-code-editor h-full text-foreground"
        style={{ height: "100%", fontSize: `${fontSize}px`, fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", lineHeight }}
      />
    </div>
  );
}
