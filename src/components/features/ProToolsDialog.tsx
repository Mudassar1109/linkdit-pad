import { useMemo, useState } from "react";
import { Download, FileDiff, FileText, Lock, BarChart3, Layers } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/useAuthStore";
import { useEditorStore } from "@/store/useEditorStore";
import { useLockStore } from "@/store/useLockStore";
import { useToastStore } from "@/store/useToastStore";
import { htmlToMarkdown } from "@/lib/htmlToMd";
import { htmlToPlainText } from "@/lib/htmlToText";

type ToolKey = "documents.compare" | "templates.premium" | "batch.enabled" | "analytics.advanced" | "export.advanced";
type ToolTab = "compare" | "templates" | "batch" | "analytics" | "export";

const TOOLS: { id: ToolTab; key: ToolKey; label: string; icon: typeof FileText }[] = [
  { id: "compare", key: "documents.compare", label: "Document comparison", icon: FileDiff },
  { id: "templates", key: "templates.premium", label: "Premium templates", icon: FileText },
  { id: "batch", key: "batch.enabled", label: "Batch processing", icon: Layers },
  { id: "analytics", key: "analytics.advanced", label: "Document analytics", icon: BarChart3 },
  { id: "export", key: "export.advanced", label: "Advanced export", icon: Download },
];

const TEMPLATES = [
  { name: "Project brief", body: "# Project Brief\n\n## Overview\nDescribe the project and its purpose.\n\n## Objectives\n- Objective 1\n- Objective 2\n\n## Scope\n\n## Deliverables\n\n## Timeline\n\n## Risks and assumptions\n" },
  { name: "Meeting notes", body: "# Meeting Notes\n\n**Date:** \n**Attendees:** \n**Facilitator:** \n\n## Agenda\n1. \n\n## Discussion\n\n## Decisions\n- \n\n## Action items\n| Task | Owner | Due date |\n| --- | --- | --- |\n| | | |\n" },
  { name: "Research report", body: "# Research Report\n\n## Executive summary\n\n## Research question\n\n## Methodology\n\n## Findings\n\n## Analysis\n\n## Limitations\n\n## Conclusion\n\n## References\n" },
  { name: "Article draft", body: "# Article title\n\n**Subtitle:** \n\n## Introduction\n\n## Main point one\n\n## Main point two\n\n## Conclusion\n" },
];

function textOf(content: string): string {
  return htmlToPlainText(content).replace(/\s+/g, " ").trim();
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProToolsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [active, setActive] = useState<ToolTab>("compare");
  const [leftId, setLeftId] = useState("");
  const [rightId, setRightId] = useState("");
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [scope, setScope] = useState<"all" | "unlocked">("unlocked");
  const [exportFormat, setExportFormat] = useState<"json" | "markdown" | "txt">("json");
  const entitlements = useAuthStore((s) => s.entitlements);
  const openAccount = useAuthStore((s) => s.openAccount);
  const tabs = useEditorStore((s) => s.tabs);
  const openTab = useEditorStore((s) => s.openTab);
  const updateContent = useEditorStore((s) => s.updateContent);
  const documents = useMemo(() => Object.values(tabs), [tabs]);
  const lockRecords = useLockStore((s) => s.locks);
  const unlockedIds = useLockStore((s) => s.unlockedIds);
  const unlockedDocuments = useMemo(
    () => documents.filter((tab) => !lockRecords[tab.meta.id] || unlockedIds.includes(tab.meta.id)),
    [documents, lockRecords, unlockedIds],
  );
  const left = tabs[leftId];
  const right = tabs[rightId];
  const leftText = left ? textOf(left.content) : "";
  const rightText = right ? textOf(right.content) : "";
  const leftWords = leftText ? leftText.split(/\s+/).length : 0;

  const requireTool = (key: ToolKey) => {
    if (useAuthStore.getState().entitlements.includes(key)) return true;
    useAuthStore.getState().openAccount();
    return false;
  };
  const rightWords = rightText ? rightText.split(/\s+/).length : 0;

  const runBatchReplace = () => {
    if (!requireTool("batch.enabled")) return;
    if (!find) {
      useToastStore.getState().show("warning", "Enter text to find first.");
      return;
    }
    useEditorStore.getState().commitFocusedPaneToTab();
    const currentDocuments = Object.values(useEditorStore.getState().tabs);
    const targets = scope === "all" ? currentDocuments : currentDocuments.filter((tab) => !useLockStore.getState().isLocked(tab.meta.id));
    let changed = 0;
    for (const tab of targets) {
      if (useLockStore.getState().isLocked(tab.meta.id)) continue;
      if (!tab.content.includes(find)) continue;
      updateContent(tab.meta.id, tab.content.split(find).join(replace));
      changed += 1;
    }
    useToastStore.getState().show("success", `Batch replace updated ${changed} document(s).`);
  };

  const createTemplate = (name: string, body: string) => {
    if (!requireTool("templates.premium")) return;
    const id = openTab({ content: body, mode: "markdown" });
    useEditorStore.getState().renameTab(id, name);
    onClose();
    useToastStore.getState().show("success", `${name} template created.`);
  };

  const exportWorkspace = () => {
    if (!requireTool("export.advanced")) return;
    const stamp = new Date().toISOString().slice(0, 10);
    useEditorStore.getState().commitFocusedPaneToTab();
    const currentDocuments = Object.values(useEditorStore.getState().tabs);
    const payload = currentDocuments.map((tab) => ({
      title: tab.meta.title,
      mode: tab.mode,
      filePath: tab.meta.filePath,
      updatedAt: tab.meta.updatedAt,
      content: tab.content,
    }));
    if (exportFormat === "json") {
      downloadJson(`typodocs-workspace-${stamp}.json`, {
        product: "TypoDocs",
        exportedAt: new Date().toISOString(),
        documents: payload,
      });
    } else {
      const separator = exportFormat === "markdown" ? "\n\n---\n\n" : "\n\n------------------------------\n\n";
      const output = payload.map((doc) => exportFormat === "markdown"
        ? `# ${doc.title}\n\n${doc.mode === "rich" ? htmlToMarkdown(doc.content) : doc.content}`
        : `${doc.title}\n\n${textOf(doc.content)}`).join(separator);
      const extension = exportFormat === "markdown" ? "md" : "txt";
      const mime = exportFormat === "markdown" ? "text/markdown" : "text/plain";
      const blob = new Blob([output], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `typodocs-workspace-${stamp}.${extension}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    useToastStore.getState().show("success", "Workspace export prepared.");
  };

  const currentTool = TOOLS.find((tool) => tool.id === active)!;
  const hasAccess = entitlements.includes(currentTool.key);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Layers size={18} /> TypoDocs Pro Workspace</DialogTitle>
          <DialogDescription>Professional tools for comparing, preparing, processing and exporting your documents.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const entitled = entitlements.includes(tool.key);
            return <button key={tool.id} onClick={() => setActive(tool.id)} className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs ${active === tool.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}><Icon size={14} />{tool.label}{!entitled && <Lock size={11} />}</button>;
          })}
        </div>
        {!hasAccess ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center">
            <Lock size={26} className="mx-auto mb-3 text-muted-foreground" />
            <h3 className="font-semibold">{currentTool.label} is a Pro feature</h3>
            <p className="mt-1 text-sm text-muted-foreground">This tool requires the matching active TypoDocs Pro entitlement.</p>
            <Button className="mt-4" onClick={openAccount}>View account & plan</Button>
          </div>
        ) : (
          <div className="min-h-[300px] space-y-4 pt-2">
            {active === "compare" && <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">First document<select value={leftId} onChange={(e) => setLeftId(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-2"><option value="">Choose document</option>{documents.map((tab) => <option key={tab.meta.id} value={tab.meta.id}>{tab.meta.title}</option>)}</select></label>
                <label className="text-sm">Second document<select value={rightId} onChange={(e) => setRightId(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-2"><option value="">Choose document</option>{documents.map((tab) => <option key={tab.meta.id} value={tab.meta.id}>{tab.meta.title}</option>)}</select></label>
              </div>
              {left && right && leftId !== rightId ? <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-border p-3"><p className="mb-2 text-xs font-semibold">{left.meta.title} · {leftWords} words</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{leftText}</pre></div><div className="rounded-lg border border-border p-3"><p className="mb-2 text-xs font-semibold">{right.meta.title} · {rightWords} words</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{rightText}</pre></div></div> : <p className="py-10 text-center text-sm text-muted-foreground">Choose two different open documents to compare their content side by side.</p>}
              {left && right && <p className="text-xs text-muted-foreground">Word-count difference: {Math.abs(leftWords - rightWords)} words. This comparison displays both versions side by side; it does not modify either document.</p>}
            </>}
            {active === "templates" && <div className="grid gap-3 sm:grid-cols-2">{TEMPLATES.map((template) => <div key={template.name} className="rounded-xl border border-border p-4"><FileText size={18} className="mb-2 text-primary" /><h3 className="font-semibold">{template.name}</h3><p className="mt-1 text-xs text-muted-foreground">Create a new editable document from this structured template.</p><Button size="sm" className="mt-3" onClick={() => createTemplate(template.name, template.body)}>Use template</Button></div>)}</div>}
            {active === "batch" && <div className="max-w-xl space-y-3"><p className="text-sm text-muted-foreground">Find and replace text across open documents. Locked documents are always skipped.</p><label className="block text-sm">Find<input value={find} onChange={(e) => setFind(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" /></label><label className="block text-sm">Replace with<input value={replace} onChange={(e) => setReplace(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" /></label><label className="block text-sm">Documents<select value={scope} onChange={(e) => setScope(e.target.value as "all" | "unlocked")} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"><option value="unlocked">Unlocked documents only</option><option value="all">All open documents (locked docs skipped)</option></select></label><p className="text-xs text-muted-foreground">Eligible documents: {unlockedDocuments.length} of {documents.length}. Changes are applied in memory; save documents to write them to disk.</p><Button onClick={runBatchReplace} disabled={!find}>Run batch replace</Button></div>}
            {active === "analytics" && <div className="grid gap-3 sm:grid-cols-3">{[{label:"Open documents",value:documents.length},{label:"Total words",value:documents.reduce((n,tab) => n + (textOf(tab.content) ? textOf(tab.content).split(/\s+/).length : 0),0)},{label:"Total characters",value:documents.reduce((n,tab) => n + textOf(tab.content).length,0)}].map((item) => <div key={item.label} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{item.value.toLocaleString()}</p></div>)}<div className="sm:col-span-3 rounded-lg border border-border p-4"><h3 className="mb-3 text-sm font-semibold">Per-document statistics</h3><div className="max-h-56 space-y-2 overflow-y-auto">{documents.map((tab) => { const value = textOf(tab.content); return <div key={tab.meta.id} className="flex items-center justify-between gap-3 text-sm"><span className="truncate">{tab.meta.title}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{value ? value.split(/\s+/).length : 0} words · {value.length} chars</span></div>; })}</div></div></div>}
            {active === "export" && <div className="max-w-xl space-y-3"><div className="rounded-xl border border-border p-4"><Download size={20} className="mb-2 text-primary" /><h3 className="font-semibold">Export open workspace</h3><p className="mt-1 text-sm text-muted-foreground">Download all currently open documents in a structured TypoDocs JSON package. This is a portable content export, not a native .ldp archive.</p><p className="mt-2 text-xs text-muted-foreground">{documents.length} document(s) included. Unsaved content is included.</p><label className="mt-3 block text-sm">Export format<select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as "json" | "markdown" | "txt")} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"><option value="json">TypoDocs JSON package</option><option value="markdown">Combined Markdown (.md)</option><option value="txt">Combined plain text (.txt)</option></select></label><Button className="mt-3" onClick={exportWorkspace} disabled={documents.length === 0}>Export workspace</Button></div></div>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
