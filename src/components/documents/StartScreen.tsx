import { useMemo } from "react";
import { FileText, Clock3, Plus, FileEdit, BriefcaseBusiness, Mail, ClipboardList, ArrowRight } from "lucide-react";
import { useEditorStore } from "@/store/useEditorStore";
import { useRecentFilesStore } from "@/store/useRecentFilesStore";
import { cn } from "@/lib/utils";

type Template = { id: string; name: string; category: string; icon: React.ElementType; description: string; content: string };

const templates: Template[] = [
  { id: "blank", name: "Blank document", category: "Start fresh", icon: Plus, description: "A clean page for your ideas.", content: "" },
  { id: "meeting", name: "Meeting notes", category: "Work", icon: ClipboardList, description: "Agenda, decisions and action items.", content: "<h1>Meeting Notes</h1><p><strong>Date:</strong> </p><p><strong>Attendees:</strong> </p><h2>Agenda</h2><ul><li></li></ul><h2>Discussion</h2><p></p><h2>Decisions</h2><ul><li></li></ul><h2>Action Items</h2><ul><li><strong>Owner:</strong> <strong>Due:</strong></li></ul>" },
  { id: "proposal", name: "Project proposal", category: "Business", icon: BriefcaseBusiness, description: "Present goals, scope and timeline.", content: "<h1>Project Proposal</h1><p><strong>Prepared for:</strong> </p><p><strong>Prepared by:</strong> </p><h2>Executive Summary</h2><p>Briefly describe the opportunity and proposed solution.</p><h2>Objectives</h2><ul><li></li></ul><h2>Scope of Work</h2><p></p><h2>Timeline</h2><p></p><h2>Budget</h2><p></p><h2>Next Steps</h2><p></p>" },
  { id: "letter", name: "Business letter", category: "Communication", icon: Mail, description: "A structured professional letter.", content: "<p>[Your Name]</p><p>[Your Address]</p><p>[Date]</p><p>[Recipient Name]<br/>[Recipient Address]</p><p>Dear [Recipient Name],</p><p></p><p></p><p>Sincerely,</p><p>[Your Name]</p>" },
  { id: "resume", name: "Resume", category: "Personal", icon: FileEdit, description: "A clear, professional CV layout.", content: "<h1>Your Name</h1><p>[Email] · [Phone] · [Location] · [Portfolio]</p><h2>Professional Summary</h2><p></p><h2>Experience</h2><h3>[Job Title] — [Company]</h3><p>[Dates]</p><ul><li></li></ul><h2>Education</h2><p>[Degree] — [Institution]</p><h2>Skills</h2><p></p><h2>Projects</h2><p></p>" },
];

export function StartScreen({ onCreate, onOpen }: { onCreate: (title: string, content: string) => void; onOpen: (id: string) => void }) {
  const tabs = useEditorStore((s) => s.tabs);
  const entries = useRecentFilesStore((s) => s.entries);
  const recent = useMemo(() => entries.filter((entry) => tabs[entry.id]).slice(0, 6), [entries, tabs]);

  return (
    <div className="h-full w-full overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-6xl px-8 py-9 lg:px-12">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div><p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">TypoDocs workspace</p><h1 className="text-2xl font-semibold tracking-tight text-foreground">Good to see you.</h1><p className="mt-1 text-sm text-muted-foreground">Start with a blank page or choose a template.</p></div>
          <button onClick={() => onCreate("Untitled", "")} className="hidden items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:flex"><Plus size={16}/> New document</button>
        </div>
        <section>
          <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold text-foreground">Start a new document</h2><span className="text-xs text-muted-foreground">{templates.length} templates</span></div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {templates.map((template) => { const Icon = template.icon; return (
              <button key={template.id} onClick={() => onCreate(template.id === "blank" ? "Untitled" : template.name, template.content)} className="group min-w-0 text-left">
                <div className={cn("mb-2 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl border border-border bg-card p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-md", template.id === "blank" && "bg-gradient-to-br from-card to-muted/40")}>
                  {template.id === "blank" ? <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background text-primary shadow-sm"><Plus size={30} strokeWidth={1.5}/></div> :
                    <div className="flex h-full w-full flex-col rounded-md border border-border/70 bg-background p-3 text-left shadow-sm"><div className="mb-4 flex items-center gap-1.5 text-primary"><Icon size={14}/><span className="text-[9px] font-semibold uppercase tracking-wider">{template.category}</span></div><div className="mb-2 h-2 w-4/5 rounded bg-foreground/70"/><div className="mb-4 h-1 w-2/5 rounded bg-muted-foreground/40"/><div className="space-y-2">{[1,2,3,4,5,6].map((n) => <div key={n} className="h-1 rounded bg-muted" style={{width: n % 3 === 0 ? "58%" : n % 2 === 0 ? "88%" : "72%"}}/>)}</div><div className="mt-auto flex gap-1"><div className="h-1 w-1/3 rounded bg-primary/40"/><div className="h-1 w-1/4 rounded bg-muted"/></div></div>}
                </div>
                <p className="px-1 text-sm font-medium text-foreground group-hover:text-primary">{template.name}</p><p className="px-1 pt-0.5 text-xs text-muted-foreground">{template.description}</p>
              </button>
            ); })}
          </div>
        </section>
        <section className="mt-11 border-t border-border/70 pt-7">
          <div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2"><Clock3 size={16} className="text-muted-foreground"/><h2 className="text-sm font-semibold text-foreground">Recent documents</h2></div><span className="text-xs text-muted-foreground">{recent.length ? "Recently opened" : "No recent documents yet"}</span></div>
          {recent.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{recent.map((entry) => <button key={entry.id} onClick={() => onOpen(entry.id)} className="group flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-card px-3 py-3 text-left transition-colors hover:border-primary/35 hover:bg-muted/40"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground group-hover:text-primary"><FileText size={18}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{entry.title}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{entry.path || "Saved locally in TypoDocs"}</span></span><ArrowRight size={15} className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"/></button>)}</div> : <div className="rounded-xl border border-dashed border-border px-5 py-7 text-center"><FileText size={22} className="mx-auto mb-2 text-muted-foreground/60"/><p className="text-sm text-muted-foreground">Your recent documents will appear here.</p></div>}
        </section>
      </div>
    </div>
  );
}
