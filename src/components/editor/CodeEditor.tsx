import CodeMirror from "@uiw/react-codemirror";
import { StreamLanguage, defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";\nimport { EditorView } from "@codemirror/view";
import { useSettingsStore } from "@/store/useSettingsStore";
import { updatePlainActive } from "@/lib/bookmarks";
import type { TextDirection } from "@/types/editor";

interface CodeEditorProps {
  content: string;
  direction: TextDirection;
  onChange: (value: string) => void;
  fileId?: string;
  editable?: boolean;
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

export function CodeEditor({ content, direction, onChange, fileId, editable = true }: CodeEditorProps) {
  const { fontSize, lineHeight } = useSettingsStore((s) => s.editor);
  return (
    <div className="h-full w-full overflow-hidden" dir={direction}>
      <CodeMirror
        value={content}
        height="100%"
        editable={editable}
        basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: true, bracketMatching: true, autocompletion: true }}
        extensions={[codeLanguage, syntaxHighlighting(defaultHighlightStyle), EditorView.theme({\n          "&": { height: "100%", color: "#e5e7eb", backgroundColor: "#0b0b14" },\n          ".cm-scroller": { overflow: "auto", fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace" },\n          ".cm-content": { caretColor: "#c4b5fd" },\n          ".cm-gutters": { backgroundColor: "#0b0b14", color: "#85859a", border: "none" },\n          ".cm-activeLine": { backgroundColor: "#ffffff0a" },\n          ".cm-activeLineGutter": { backgroundColor: "#ffffff0a", color: "#c4b5fd" },\n          ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#c4b5fd" },\n          "&.cm-focused": { outline: "none" }\n        }, { dark: true })]}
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
