import { useMemo, useState } from "react";
import {
  Home, FileText, Layers, Grid2X2, Search, Plus, FolderOpen, Upload,
  Clock3, ArrowRight, BriefcaseBusiness, Mail, ClipboardList, Bookmark, Trash2, Settings, UserRound
} from "lucide-react";
import { openFile } from "@/components/layout/Toolbar";
import { useEditorStore } from "@/store/useEditorStore";
import { useRecentFilesStore } from "@/store/useRecentFilesStore";
import { useCommandPaletteStore } from "@/store/useCommandPaletteStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cn } from "@/lib/utils";

const starterTemplates = [
  { title: "Resume", subtitle: "Professional CV", icon: FileText, accent: "text-blue-600 bg-blue-50", content: "<h1>Your Name</h1><p>[Professional title] · [Email] · [Phone]</p><hr/><h2>Professional Summary</h2><p>[Write a concise professional summary.]</p><h2>Experience</h2><h3>[Job Title] — [Company]</h3><ul><li>[Achievement and impact]</li></ul><h2>Education</h2><p>[Degree] — [Institution]</p><h2>Skills</h2><p>[Relevant skills]</p>" },
  { title: "Project Proposal", subtitle: "Business", icon: BriefcaseBusiness, accent: "text-violet-600 bg-violet-50", content: "<h1>Project proposal</h1><p><strong>[Your Name / Organization]</strong> · [Date]</p><hr/><h2>Overview</h2><p>[Project overview and value.]</p><h2>Objectives</h2><ul><li>[Primary objective]</li><li>[Measurable outcome]</li></ul><h2>Plan and approach</h2><p>[Describe the proposed solution.]</p><h2>Timeline</h2><p>[Milestones and target dates]</p><h2>Conclusion</h2><p>[Recommendation and next step]</p>" },
  { title: "Meeting Notes", subtitle: "Work", icon: ClipboardList, accent: "text-emerald-600 bg-emerald-50", content: "<h1>Meeting Notes</h1><p><strong>Date:</strong> [Date] · <strong>Attendees:</strong> [Names]</p><hr/><h2>Agenda</h2><ol><li>[Agenda item]</li></ol><h2>Discussion</h2><p>[Key discussion points]</p><h2>Decisions</h2><ul><li>[Decision]</li></ul><h2>Action Items</h2><p>[Task] — [Owner] — [Due date]</p>" },
  { title: "Business Letter", subtitle: "Communication", icon: Mail, accent: "text-amber-600 bg-amber-50", content: "<p><strong>[Your Name]</strong><br/>[Address] · [Email] · [Phone]</p><p>[Date]</p><p>[Recipient Name]<br/>[Company]</p><p>Dear [Recipient Name],</p><p>[Write your message here.]</p><p>Sincerely,<br/><strong>[Your Name]</strong></p>" },
];

function Preview({ kind }: { kind: number }) {
  const colors = ["bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500"];
  const labels = [
    ["PROFILE", "EXPERIENCE", "EDUCATION", "SKILLS"],
    ["OVERVIEW", "OBJECTIVES", "PLAN", "TIMELINE"],
    ["AGENDA", "DISCUSSION", "DECISIONS", "ACTION ITEMS"],
    ["SENDER", "RECIPIENT", "MESSAGE"],
  ][kind];
  return <div className="h-full w-full rounded-md border border-slate-200 bg-white p-2 shadow-sm">
    <div className={cn("mb-2 h-1 w-full rounded-full", colors[kind])}/>
    <div className="mb-2 h-1.5 w-2/3 rounded bg-slate-700/80"/>
    {labels.map((label, i) => <div key={label} className="mb-2">
      <div className={cn("mb-1 text-[5px] font-bold tracking-wide", ["text-blue-700","text-violet-700","text-emerald-700","text-amber-700"][kind])}>{label}</div>
      <div className="mb-1 h-[3px] w-full rounded bg-slate-200"/>
      <div className="mb-1 h-[3px] w-4/5 rounded bg-slate-100"/>
      {i === 0 && <div className="mt-2 h-[3px] w-3/5 rounded bg-slate-100"/>}
    </div>)}
  </div>;
}

export function HomeWorkspace() {
  const tabs = useEditorStore((s) => s.tabs);
  const activeGroupId = useEditorStore((s) => s.activeGroupId);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const openTab = useEditorStore((s) => s.openTab);
  const entries = useRecentFilesStore((s) => s.entries);
  const [query, setQuery] = useState("");
  const recent = useMemo(() => entries.filter((entry) => tabs[entry.id] && entry.title.toLowerCase().includes(query.toLowerCase())).slice(0, 5), [entries, tabs, query]);
  const create = (title = "Untitled", content = "") => { const id = openTab({ content }); if (title !== "Untitled") useEditorStore.getState().renameTab(id, title); };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return <div className="flex h-full min-h-0 overflow-hidden bg-background">
    <aside className="flex w-[224px] shrink-0 flex-col border-r border-border bg-card px-3 py-4">
      <div className="mb-5 flex items-center gap-2.5 px-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><FileText size={19}/></div><div><p className="text-[15px] font-bold tracking-tight text-foreground">TypoDocs</p><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Writing workspace</p></div></div>
      <button onClick={() => create()} className="mb-5 flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-105"><Plus size={18}/>New Document</button>
      <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Workspace</p>
      <nav className="space-y-1">
        <button onClick={() => jump("home-top")} className="flex w-full items-center gap-3 rounded-xl bg-primary/10 px-3 py-2.5 text-left text-sm font-semibold text-primary"><Home size={18}/>Home</button>
        <button onClick={() => jump("home-recent")} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Clock3 size={18}/>Recent</button>
        <button onClick={() => jump("home-templates")} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Layers size={18}/>Templates</button>
        <button onClick={() => void openFile()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><FolderOpen size={18}/>My Documents</button>
      </nav>
      <div className="my-4 border-t border-border"/>
      <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Utilities</p>
      <nav className="space-y-1">
        <button onClick={() => useCommandPaletteStore.getState().toggle()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Bookmark size={18}/>Bookmarks</button>
        <button onClick={() => useCommandPaletteStore.getState().toggle()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Search size={18}/>Search</button>
        <button onClick={() => useCommandPaletteStore.getState().toggle()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 size={18}/>Trash</button>
      </nav>
      <div className="mt-auto border-t border-border pt-3">
        <button onClick={() => useSettingsStore.getState().toggle()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Settings size={18}/>Settings</button>
        <button onClick={() => useAuthStore.getState().openAccount()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><UserRound size={18}/>Profile</button>
      </div>
    </aside>
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
    <header className="flex h-[52px] shrink-0 items-center gap-4 border-b border-border bg-card px-5">
      <div className="flex items-center gap-2.5 border-r border-border pr-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><FileText size={18}/></div>
        <span className="text-base font-bold tracking-tight text-foreground">TypoDocs</span>
      </div>
      <nav className="flex items-center gap-1">
        <button className="flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"><Home size={17}/>Home</button>
        <button onClick={() => jump("home-recent")} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><FileText size={17}/>Documents</button>
        <button onClick={() => jump("home-templates")} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Layers size={17}/>Templates</button>
        <button onClick={() => useCommandPaletteStore.getState().toggle()} className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><Grid2X2 size={17}/>Tools</button>
      </nav>
      <div className="ml-auto flex h-9 w-full max-w-[280px] items-center gap-2 rounded-xl border border-input bg-background px-3 text-muted-foreground">
        <Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search in TypoDocs..." className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"/><kbd className="rounded-md bg-muted px-2 py-1 text-[10px]">Ctrl + K</kbd>
      </div>
    </header>
    <div id="home-top" className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1320px] px-6 py-5 xl:px-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><Home size={24}/></div>
          <div><h1 className="text-2xl font-semibold tracking-tight text-foreground">Home</h1><p className="mt-0.5 text-sm text-muted-foreground">Your writing workspace</p></div>
        </div>
        <section className="mb-7">
          <h2 className="mb-3 text-lg font-semibold text-foreground">Quick Start</h2>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <button onClick={() => create()} className="group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><Plus size={26} className="text-primary"/><span className="font-semibold text-foreground">Blank Document</span></button>
            <button onClick={() => jump("home-templates")} className="group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><Layers size={26} className="text-violet-600"/><span className="font-semibold text-foreground">From Template</span></button>
            <button onClick={() => void openFile()} className="group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><FolderOpen size={26} className="text-amber-600"/><span className="font-semibold text-foreground">Open Document</span></button>
            <button onClick={() => void openFile()} className="group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"><Upload size={26} className="text-emerald-600"/><span className="font-semibold text-foreground">Import File</span></button>
          </div>
        </section>
        <section id="home-recent" className="mb-8 scroll-mt-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold text-foreground">Recent Documents</h2><button onClick={() => jump("home-recent")} className="flex items-center gap-2 text-sm font-semibold text-primary hover:underline">View All <ArrowRight size={17}/></button></div>
          {recent.length ? <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">{recent.map((entry, i) => <button key={entry.id} onClick={() => setActiveTab(activeGroupId, entry.id)} className="flex w-full items-center gap-4 border-b border-border px-4 py-2.5 text-left last:border-0 hover:bg-muted/50"><span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", ["bg-blue-50 text-blue-600","bg-violet-50 text-violet-600","bg-emerald-50 text-emerald-600","bg-amber-50 text-amber-600"][i%4])}><FileText size={20}/></span><span className="min-w-0 flex-1 truncate font-semibold text-foreground">{entry.title}</span><span className="text-sm text-muted-foreground">{entry.path || "Saved in TypoDocs"}</span><ArrowRight size={17} className="text-muted-foreground"/></button>)}</div> : <div className="rounded-2xl border border-dashed border-border px-5 py-7 text-center text-sm text-muted-foreground">Your recent documents will appear here.</div>}
        </section>
        <section id="home-templates" className="scroll-mt-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold text-foreground">Popular Templates</h2><span className="text-sm text-muted-foreground">Choose a starting point</span></div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {starterTemplates.map((template, i) => { const Icon = template.icon; return <button key={template.title} onClick={() => create(template.title, template.content)} className="group min-w-0 text-left"><div className="mx-auto mb-2 h-[250px] w-full max-w-[200px] overflow-hidden rounded-lg border border-border bg-white p-2 transition-all group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-lg"><Preview kind={i}/></div><div className="flex items-center gap-2"><span className={cn("flex h-6 w-6 items-center justify-center rounded-md",template.accent)}><Icon size={14}/></span><span className="truncate text-sm font-semibold text-foreground">{template.title}</span></div><p className="mt-1 pl-9 text-xs text-muted-foreground">{template.subtitle}</p></button>; })}
          </div>
        </section>
      </div>
    </div>
    </div>
  </div>;
}
