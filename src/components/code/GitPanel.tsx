import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { GitBranch, RefreshCw, Plus, Check, ArrowDown, ArrowUp, GitCommit, AlertCircle } from "lucide-react";

type GitChange = { indexStatus: string; worktreeStatus: string; path: string };
type GitStatus = { available: boolean; initialized: boolean; branch: string | null; ahead: number; behind: number; changes: GitChange[] };

export function GitPanel({ root }: { root: string }) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const staged = useMemo(() => status?.changes.filter(change => change.indexStatus !== " ") ?? [], [status]);
  const unstaged = useMemo(() => status?.changes.filter(change => change.worktreeStatus !== " ") ?? [], [status]);

  const refresh = useCallback(async () => {
    if (!isTauri()) {
      setError("Git integration runs in the TypoDocs desktop app. Browser preview cannot access the local Git executable.");
      return;
    }
    try {
      const next = await invoke<GitStatus>("code_git_status", { root });
      setStatus(next);
      if (next.initialized) setBranches(await invoke<string[]>("code_git_list_branches", { root }));
      else setBranches([]);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [root]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (command: string, args: Record<string, string> = {}) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await invoke<string>(command, { root, ...args });
      setNotice(result || "Git operation completed.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    const commitMessage = message.trim();
    if (!commitMessage) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      // Stage first, then commit. Do not continue if staging fails.
      await invoke<string>("code_git_stage_all", { root });
      const result = await invoke<string>("code_git_commit", { root, message: commitMessage });
      setMessage("");
      setNotice(result || "Commit created successfully.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const changeRows = (changes: GitChange[], stagedList: boolean) => changes.map(change => (
    <div key={change.path} className="flex items-center gap-2 px-2 py-2 text-xs">
      <span className={stagedList ? "font-mono text-emerald-500" : "font-mono text-amber-500"}>
        {stagedList ? change.indexStatus : change.worktreeStatus}
      </span>
      <span className="min-w-0 flex-1 truncate">{change.path}</span>
    </div>
  ));

  return <section className="flex h-full min-h-0 flex-col bg-background text-foreground">
    <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
      <GitBranch size={15} className="text-primary" />
      <strong className="text-xs">Source Control</strong>
      <span className="flex-1" />
      <button disabled={busy} onClick={() => void refresh()} className="rounded p-1.5 hover:bg-muted disabled:opacity-50" title="Refresh Git status"><RefreshCw size={14}/></button>
    </header>
    {!isTauri() ? <p className="p-4 text-xs text-muted-foreground">Git source control is available in the installed TypoDocs desktop application. Browser preview cannot access the local Git executable.</p> :
    <div className="min-h-0 flex-1 overflow-auto p-3">
      {error && <div role="alert" className="mb-3 flex gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive"><AlertCircle size={14}/><span>{error}</span></div>}
      {notice && <p className="mb-3 rounded-md bg-muted p-2 text-xs text-muted-foreground">{notice}</p>}
      {!status?.initialized ? <div className="flex flex-col items-start gap-2">
        <p className="text-sm font-medium">No Git repository detected</p>
        <p className="text-xs text-muted-foreground">Initialize a repository in the selected project folder.</p>
        <button disabled={busy} onClick={() => void run("code_git_init")} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs text-primary-foreground disabled:opacity-50"><Plus size={13}/> Initialize Repository</button>
      </div> : <>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1"><GitBranch size={12}/>{status.branch || "HEAD"}</span>
          <span className="text-muted-foreground">{status.changes.length} changed file(s)</span>
          <span className="flex-1"/>
          <button disabled={busy} onClick={() => void run("code_git_pull")} className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 disabled:opacity-50"><ArrowDown size={12}/> Pull</button>
          <button disabled={busy} onClick={() => void run("code_git_push")} className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 disabled:opacity-50"><ArrowUp size={12}/> Push</button>
        </div>
        <div className="mb-3 flex gap-2">
          <input value={message} onChange={event => setMessage(event.target.value)} placeholder="Commit message" maxLength={200} className="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring"/>
          <button disabled={busy || !message.trim() || status.changes.length === 0} onClick={() => void commit()} className="inline-flex items-center gap-1 rounded bg-primary px-3 text-xs text-primary-foreground disabled:opacity-50"><GitCommit size={13}/>{busy ? "Working…" : "Commit"}</button>
        </div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground">CHANGES ({unstaged.length})</h3>
          <button disabled={busy || unstaged.length === 0} onClick={() => void run("code_git_stage_all")} className="inline-flex items-center gap-1 text-[11px] text-primary disabled:opacity-50"><Check size={12}/> Stage All</button>
        </div>
        <div className="divide-y divide-border rounded border border-border">
          {changeRows(unstaged, false)}
          {unstaged.length === 0 && <p className="p-3 text-xs text-muted-foreground">No unstaged changes.</p>}
        </div>
        <h3 className="mb-2 mt-4 text-[11px] font-semibold tracking-wide text-muted-foreground">STAGED CHANGES ({staged.length})</h3>
        <div className="divide-y divide-border rounded border border-border">
          {changeRows(staged, true)}
          {staged.length === 0 && <p className="p-3 text-xs text-muted-foreground">No staged changes.</p>}
        </div>
        <h3 className="mb-2 mt-4 text-[11px] font-semibold tracking-wide text-muted-foreground">LOCAL BRANCHES</h3>
        <div className="flex flex-wrap gap-1">{branches.map(branch => <span key={branch} className={branch === status.branch ? "rounded bg-primary/10 px-2 py-1 text-xs text-primary" : "rounded bg-muted px-2 py-1 text-xs"}>{branch}</span>)}</div>
      </>}
    </div>}
  </section>;
}
