import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { CodeEditor } from "@/components/editor/CodeEditor";
import { GitPanel } from "@/components/code/GitPanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Code2, FolderOpen, FolderPlus, FilePlus2, RefreshCw, Search, Save, X, ChevronRight, ChevronDown, FileCode2, Folder, Trash2, Pencil, PanelLeftClose, AlertCircle, Play, XCircle, GitBranch } from "lucide-react";

type Entry = { path: string; name: string; isDirectory: boolean; size: number; modifiedAt: number | null };
type Tab = { path: string; content: string; dirty: boolean };
type Snapshot = { root: string; entries: Entry[] };
type BrowserFileHandle = {
  kind: "file";
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
};
type BrowserDirectoryHandle = {
  kind: "directory";
  name: string;
  values: () => AsyncIterable<BrowserFileHandle | BrowserDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<BrowserFileHandle>;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<BrowserDirectoryHandle>;
  removeEntry: (name: string, options?: { recursive?: boolean }) => Promise<void>;
};
type BrowserWindow = Window & { showDirectoryPicker?: () => Promise<BrowserDirectoryHandle> };

async function browserDirectory(root: BrowserDirectoryHandle, relative: string, create = false) {
  let current = root;
  const parts = relative.split("/").filter(Boolean);
  for (const part of parts) current = await current.getDirectoryHandle(part, { create });
  return current;
}
async function browserFile(root: BrowserDirectoryHandle, relative: string) {
  const parts = relative.split("/").filter(Boolean);
  const name = parts.pop();
  if (!name) throw new Error("Invalid file path.");
  const dir = await browserDirectory(root, parts.join("/"));
  return dir.getFileHandle(name);
}
async function browserTree(root: BrowserDirectoryHandle): Promise<Entry[]> {
  const entries: Entry[] = [];
  const walk = async (dir: BrowserDirectoryHandle, prefix: string, depth: number): Promise<void> => {
    if (depth > 16 || entries.length >= 20000) return;
    for await (const handle of dir.values()) {
      if (entries.length >= 20000) break;
      const path = prefix ? prefix + "/" + handle.name : handle.name;
      if (handle.kind === "directory") {
        if ([".git", "node_modules", "target", "dist", ".next"].includes(handle.name)) continue;
        entries.push({ path, name: handle.name, isDirectory: true, size: 0, modifiedAt: null });
        await walk(handle, path, depth + 1);
      } else {
        const file = await handle.getFile();
        entries.push({ path, name: handle.name, isDirectory: false, size: file.size, modifiedAt: file.lastModified });
      }
    }
  };
  await walk(root, "", 0);
  return entries.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.path.toLowerCase().localeCompare(b.path.toLowerCase()));
}


const parent = (path: string) => path.split("/").slice(0, -1).join("/");
const basename = (path: string) => path.split("/").filter(Boolean).pop() ?? path;

export function CodeWorkspace({ onClose }: { onClose: () => void }) {
  const [root, setRoot] = useState<string | null>(null);
  const [browserRoot, setBrowserRoot] = useState<BrowserDirectoryHandle | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<"file" | "folder" | null>(null);
  const [newName, setNewName] = useState("");
  const [newParent, setNewParent] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [codeStatus, setCodeStatus] = useState({ line: 1, column: 1, lines: 1, chars: 0, selection: 0 });
  const active = tabs.find((tab) => tab.path === activePath) ?? null;
  const isHtmlFile = !!activePath && /.html?$/i.test(activePath);

  const refresh = useCallback(async (projectRoot = root) => {
    if (!projectRoot) return;
    setBusy(true);
    try {
      if (!isTauri() && browserRoot) {
        setEntries(await browserTree(browserRoot));
        setError(null);
      } else {
        const snapshot = await invoke<Snapshot>("code_workspace_read_tree", { root: projectRoot });
        setRoot(snapshot.root);
        setEntries(snapshot.entries);
        setError(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally { setBusy(false); }
  }, [root, browserRoot]);

  const openProject = async () => {
    try {
      if (!isTauri()) {
        const picker = (window as BrowserWindow).showDirectoryPicker;
        if (!picker) throw new Error("Folder access requires a Chromium-based browser with File System Access support.");
        const selected = await picker.call(window);
        setBrowserRoot(selected);
        setRoot(selected.name);
        setTabs([]); setActivePath(null); setExpanded(new Set());
        setEntries(await browserTree(selected)); setError(null);
        return;
      }
      const selected = await open({ directory: true, multiple: false, title: "Open project folder" });
      if (typeof selected !== "string") return;
      setTabs([]);
      setActivePath(null);
      setExpanded(new Set());
      await refresh(selected);
    } catch (cause) {
      // Cancelling the native/browser folder picker is an expected user action, not an application error.
      if (cause instanceof DOMException && (cause.name === "AbortError" || cause.name === "NotAllowedError")) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const openFile = async (entry: Entry) => {
    if (entry.isDirectory || !root) return;
    const existing = tabs.find((tab) => tab.path === entry.path);
    if (existing) { setActivePath(entry.path); return; }
    try {
      const content = !isTauri() && browserRoot
        ? await (await browserFile(browserRoot, entry.path)).getFile().then((file) => file.text())
        : await invoke<string>("code_workspace_read_file", { root, path: entry.path });
      setTabs((current) => [...current, { path: entry.path, content, dirty: false }]);
      setActivePath(entry.path);
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };

  const save = useCallback(async (path = activePath) => {
    if (!root || !path) return;
    const tab = tabs.find((item) => item.path === path);
    if (!tab) return;
    try {
      if (!isTauri() && browserRoot) {
        const writable = await (await browserFile(browserRoot, path)).createWritable();
        await writable.write(tab.content); await writable.close();
      } else await invoke<void>("code_workspace_write_file", { root, path, content: tab.content });
      setTabs((current) => current.map((item) => item.path === path ? { ...item, dirty: false } : item));
      setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }, [root, browserRoot, activePath, tabs]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && activePath) {
        event.preventDefault();
        void save(activePath);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activePath, save]);

  const visible = useMemo(() => {
    const filtered = query.trim()
      ? entries.filter((entry) => entry.path.toLowerCase().includes(query.trim().toLowerCase()))
      : entries.filter((entry) => {
          const parts = parent(entry.path).split("/").filter(Boolean);
          return parts.every((_, index) => expanded.has(parts.slice(0, index + 1).join("/")));
        });
    return filtered;
  }, [entries, query, expanded]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!root || !newName.trim() || newName.includes("/") || newName.includes("\\")) return;
    const path = [newParent, newName.trim()].filter(Boolean).join("/");
    try {
      if (!isTauri() && browserRoot) {
        if (creating === "folder") await browserDirectory(browserRoot, path, true);
        else {
          const parts = path.split("/"); const name = parts.pop()!;
          const dir = await browserDirectory(browserRoot, parts.join("/"));
          await dir.getFileHandle(name, { create: true });
        }
      } else await invoke<void>("code_workspace_create_entry", { root, path, directory: creating === "folder" });
      setCreating(null); setNewName("");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };

  const rename = async (entry: Entry) => {
    if (!root) return;
    const next = window.prompt("New relative path (use folders to move this entry)", entry.path)?.trim();
    if (!next || next === entry.path || next.startsWith("/") || next.split("/").some((part) => !part || part === "." || part === "..") || next.includes("\\")) return;
    const to = next;
    try {
      if (!isTauri() && browserRoot) {
        const fromParts = entry.path.split("/"); const fromName = fromParts.pop()!;
        const fromDir = await browserDirectory(browserRoot, fromParts.join("/"));
        const toParts = to.split("/"); const toName = toParts.pop()!;
        const toDir = await browserDirectory(browserRoot, toParts.join("/"), true);
        if (entry.isDirectory) throw new Error("Moving or renaming folders is not supported in browser preview yet. Use the desktop app for this operation.");
        const source = await fromDir.getFileHandle(fromName);
        const file = await source.getFile();
        const writable = await (await toDir.getFileHandle(toName, { create: true })).createWritable();
        await writable.write(await file.text()); await writable.close();
        await fromDir.removeEntry(fromName);
      } else await invoke<void>("code_workspace_rename_entry", { root, from: entry.path, to });
      setTabs((current) => current.map((tab) => tab.path === entry.path || tab.path.startsWith(entry.path + "/")
        ? { ...tab, path: to + tab.path.slice(entry.path.length) } : tab));
      if (activePath && (activePath === entry.path || activePath.startsWith(entry.path + "/"))) setActivePath(to + activePath.slice(entry.path.length));
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };

  const remove = async (entry: Entry) => {
    if (!root || !window.confirm("Delete " + entry.path + "? This cannot be undone.")) return;
    try {
      if (!isTauri() && browserRoot) {
        const parts = entry.path.split("/"); const name = parts.pop()!;
        const dir = await browserDirectory(browserRoot, parts.join("/"));
        await dir.removeEntry(name, { recursive: true });
      } else await invoke<void>("code_workspace_delete_entry", { root, path: entry.path });
      setTabs((current) => current.filter((tab) => tab.path !== entry.path && !tab.path.startsWith(entry.path + "/")));
      if (activePath && (activePath === entry.path || activePath.startsWith(entry.path + "/"))) setActivePath(null);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };

  const closeTab = (path: string) => {
    const tab = tabs.find((item) => item.path === path);
    if (tab?.dirty && !window.confirm("Discard unsaved changes in " + basename(path) + "?")) return;
    const next = tabs.filter((item) => item.path !== path);
    setTabs(next);
    if (activePath === path) setActivePath(next.length ? next[next.length - 1].path : null);
  };

  return <section className="flex h-full min-h-0 min-w-0 flex-col bg-background text-foreground" aria-label="Code Workspace">
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
      <Code2 size={16} className="text-primary" /><span className="text-sm font-semibold">Code Workspace</span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{root ?? "Open a project folder"}</span>
      {root && <Button size="sm" variant={gitOpen ? "secondary" : "outline"} onClick={() => setGitOpen(value => !value)} disabled={!isTauri()} title={isTauri() ? "Toggle Source Control" : "Git commands require the TypoDocs desktop app"}><GitBranch size={14} /> Git{!isTauri() ? " (Desktop)" : ""}</Button>}
      <Button size="sm" variant="outline" onClick={() => void openProject()} disabled={busy} title="Open a local project folder"><FolderOpen size={14} /> Open Project</Button>
      <Button size="icon" variant="ghost" onClick={() => void refresh()} disabled={!root || busy} aria-label="Refresh project"><RefreshCw size={14} /></Button>
      <Button size="icon" variant="ghost" onClick={onClose} aria-label="Return to writing workspace"><PanelLeftClose size={15} /></Button>
    </header>
    {!root ? <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <FolderOpen size={34} className="text-primary" /><p className="text-sm font-medium">No project folder opened</p>
      <p className="max-w-sm text-xs text-muted-foreground">Select a local folder to browse and edit its files. Project operations are restricted to the selected folder.</p>
      <Button onClick={() => void openProject()} disabled={busy} title="Open a local project folder"><FolderOpen size={15} /> Open Folder</Button>
    </div> : <div className="flex min-h-0 flex-1">
      <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-card/30">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground">EXPLORER</span>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" className="h-7 w-7" title="New file" onClick={() => { setCreating("file"); setNewParent(""); }}><FilePlus2 size={14} /></Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="New folder" onClick={() => { setCreating("folder"); setNewParent(""); }}><FolderPlus size={14} /></Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" title="Search project" onClick={() => setQuery(query ? "" : " ")}><Search size={14} /></Button>
          </div>
        </div>
        <div className="border-b border-border p-2"><div className="relative"><Search size={13} className="absolute left-2 top-2.5 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files..." className="h-8 w-full rounded-md border border-input bg-background px-2 pl-7 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div></div>
        {creating && <form onSubmit={(event) => void create(event)} className="flex gap-1 border-b border-border p-2">
          <input autoFocus value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={creating === "folder" ? "Folder name" : "File name"} className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <Button size="sm" type="submit" className="h-8">Add</Button>
          <Button size="icon" type="button" variant="ghost" className="h-8 w-8" onClick={() => setCreating(null)} aria-label="Cancel"><X size={13} /></Button>
        </form>}
        <div className="min-h-0 flex-1 overflow-auto py-1">
          {visible.map((entry) => {
            const depth = entry.path.split("/").length - 1;
            const isExpanded = expanded.has(entry.path);
            return <div key={entry.path} className={cn("group flex h-7 items-center gap-1 pr-2 text-xs hover:bg-muted/60", activePath === entry.path && "bg-primary/10 text-primary")} style={{ paddingLeft: 8 + depth * 14 }}>
              <button className="flex min-w-0 flex-1 items-center gap-1.5 text-left" onClick={() => entry.isDirectory
                ? setExpanded((current) => { const next = new Set(current); if (next.has(entry.path)) next.delete(entry.path); else next.add(entry.path); return next; })
                : void openFile(entry)} title={entry.path}>
                {entry.isDirectory ? (isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="w-[13px]" />}
                {entry.isDirectory ? <Folder size={14} className="shrink-0 text-amber-500" /> : <FileCode2 size={14} className="shrink-0 text-muted-foreground" />}
                <span className="truncate">{entry.name}</span>
              </button>
              <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                {entry.isDirectory && <button title="New file in folder" onClick={() => { setCreating("file"); setNewParent(entry.path); }}><FilePlus2 size={12} /></button>}
                {entry.isDirectory && <button title="New folder in folder" onClick={() => { setCreating("folder"); setNewParent(entry.path); }}><FolderPlus size={12} /></button>}
                <button title="Rename or move" onClick={() => void rename(entry)}><Pencil size={12} /></button>
                <button title="Delete" onClick={() => void remove(entry)}><Trash2 size={12} /></button>
              </div>
            </div>;
          })}
          {visible.length === 0 && <p className="px-3 py-4 text-xs text-muted-foreground">{query ? "No matching files." : "This folder is empty."}</p>}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-10 shrink-0 items-stretch overflow-x-auto border-b border-border">
          {tabs.map((tab) => <button key={tab.path} onClick={() => setActivePath(tab.path)} className={cn("flex shrink-0 items-center gap-2 border-r border-border px-3 text-xs", activePath === tab.path ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/50")}>
            <FileCode2 size={13} />{basename(tab.path)}{tab.dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
            <span onClick={(event) => { event.stopPropagation(); closeTab(tab.path); }}><X size={12} /></span>
          </button>)}
        </div>
        {active ? <>
          <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-3 text-[11px] text-muted-foreground">
            <span className="truncate">{active.path}</span><div className="flex items-center gap-1">{isHtmlFile && <Button size="sm" variant="outline" className="h-6" onClick={() => setPreviewOpen(true)} title="Preview HTML in browser"><Play size={12} /> Preview</Button>}<Button size="sm" variant="ghost" className="h-6" disabled={!active.dirty} onClick={() => void save()}><Save size={13} /> Save</Button></div>
          </div>
          <div className="min-h-0 flex-1 bg-[#0f172a]"><CodeEditor content={active.content} direction="ltr" onStatusChange={setCodeStatus} onChange={(content) => setTabs((current) => current.map((tab) => tab.path === activePath ? { ...tab, content, dirty: true } : tab))} /></div>
        </> : <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Select a file from the Explorer to edit it.</div>}
        <footer className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-border bg-[#111827] px-3 text-[10px] text-slate-400">
          <span>{active ? `Ln ${codeStatus.line}, Col ${codeStatus.column} · ${codeStatus.lines} lines · ${codeStatus.chars} chars` : `${tabs.length} open file${tabs.length === 1 ? "" : "s"}`}</span>
          <span className="flex items-center gap-3"><span>{codeStatus.selection ? `${codeStatus.selection} selected` : ""}</span><span>UTF-8</span><span>{activePath?.split(".").pop()?.toUpperCase() ?? "Plain Text"}</span><span>Ctrl+S · {active?.dirty ? "Unsaved" : "Saved"}</span></span>
        </footer>
        {gitOpen && root && <div className="h-52 min-h-36 max-h-[55%] shrink-0 resize-y overflow-auto border-t border-border"><GitPanel root={root}/></div>}
      </div>
    </div>}
    {previewOpen && active && isHtmlFile && <div className="fixed inset-0 z-[100] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label="HTML Preview">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex items-center gap-2 text-sm font-semibold"><Play size={15} className="text-primary" /> Preview <span className="font-normal text-muted-foreground">{active.path}</span></div>
        <Button size="sm" variant="outline" onClick={() => setPreviewOpen(false)}><XCircle size={14} /> Close Preview</Button>
      </div>
      <iframe title="HTML file preview" className="min-h-0 flex-1 bg-white" sandbox="allow-scripts" srcDoc={active.content} />
    </div>}
    {error && <div role="alert" className="flex shrink-0 items-center gap-2 border-t border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"><AlertCircle size={14} />{error}</div>}
  </section>;
}
