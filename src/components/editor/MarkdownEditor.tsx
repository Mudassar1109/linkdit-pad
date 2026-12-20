import { useMemo, useState } from "react";
import { Eye, Pencil } from "lucide-react";
import { PlainTextEditor } from "./PlainTextEditor";
import type { TextDirection } from "@/types/editor";

interface MarkdownEditorProps {
  content: string;
  direction: TextDirection;
  onChange: (value: string) => void;
  fileId?: string;
  editable?: boolean;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function inlineMarkdown(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/~~(.+?)~~/g, "<del>$1</del>");
}

function renderMarkdown(source: string): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let paragraph: string[] = [];
  let list: "ul" | "ol" | null = null;
  let code: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${inlineMarkdown(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list) output.push(`</${list}>`);
    list = null;
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      flushParagraph();
      flushList();
      if (code) {
        output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        code = null;
      } else code = [];
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!line.trim()) {
      flushParagraph();
      flushList();
    } else if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
    } else if (unordered || ordered) {
      flushParagraph();
      const nextList = unordered ? "ul" : "ol";
      if (list !== nextList) {
        flushList();
        list = nextList;
        output.push(`<${list}>`);
      }
      output.push(`<li>${inlineMarkdown((unordered ?? ordered)![1])}</li>`);
    } else if (/^\s*>/.test(line)) {
      flushParagraph();
      flushList();
      output.push(`<blockquote>${inlineMarkdown(line.replace(/^\s*>\s?/, ""))}</blockquote>`);
    } else if (/^\s*---+\s*$/.test(line)) {
      flushParagraph();
      flushList();
      output.push("<hr/>");
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  if (code) output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  return output.join("\n");
}

export function MarkdownEditor({ content, direction, onChange, fileId, editable = true }: MarkdownEditorProps) {
  const [showPreview, setShowPreview] = useState(false);
  const previewHtml = useMemo(() => renderMarkdown(content), [content]);

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-col">
      <div className="absolute right-3 top-2 z-20 flex items-center rounded-lg border border-border bg-card/95 p-0.5 shadow-sm">
        <button type="button" onClick={() => setShowPreview(false)} aria-label="Edit Markdown" title="Edit Markdown" className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors ${!showPreview ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
          <Pencil size={13}/> Edit
        </button>
        <button type="button" onClick={() => setShowPreview(true)} aria-label="Show live preview" title="Show live preview" className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors ${showPreview ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
          <Eye size={13}/> Preview
        </button>
      </div>
      <div className={`flex min-h-0 flex-1 ${showPreview ? "flex-col md:flex-row" : "flex-col"}`}>
        <div className={`min-h-0 min-w-0 flex-1 ${showPreview ? "md:w-1/2 md:border-r md:border-border" : "w-full"}`}>
          <PlainTextEditor content={content} direction={direction} onChange={onChange} fileId={fileId} editable={editable}/>
        </div>
        {showPreview && (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-card/40 px-8 pb-10 pt-14 md:w-1/2" dir={direction}>
            <article className="typodocs-markdown-preview prose prose-sm dark:prose-invert mx-auto max-w-3xl" dangerouslySetInnerHTML={{ __html: previewHtml }}/>
          </div>
        )}
      </div>
    </div>
  );
}
