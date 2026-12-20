import { useMemo } from "react";
import { FileText, Clock3, Plus, FileEdit, BriefcaseBusiness, Mail, ClipboardList, Receipt, ArrowRight } from "lucide-react";
import { useEditorStore } from "@/store/useEditorStore";
import { useRecentFilesStore } from "@/store/useRecentFilesStore";
import { cn } from "@/lib/utils";

type Template = { id: string; name: string; category: string; icon: React.ElementType; description: string; content: string };

const templates: Template[] = [
  { id: "blank", name: "Blank document", category: "Start fresh", icon: Plus, description: "A clean page for your ideas.", content: "" },
  { id: "meeting", name: "Meeting notes", category: "Work", icon: ClipboardList, description: "Agenda, decisions and action items.", content: "<h1>Meeting Notes</h1><p><strong>Date:</strong> [Add date] &nbsp; <strong>Location:</strong> [Add location]</p><p><strong>Attendees:</strong> [Names]</p><hr/><h2>Agenda</h2><ol><li>[Agenda item]</li><li>[Agenda item]</li></ol><h2>Discussion</h2><p>[Summarize the key discussion points.]</p><h2>Decisions</h2><ul><li>[Record the decision and its rationale.]</li></ul><h2>Action Items</h2><table><tbody><tr><th>Task</th><th>Owner</th><th>Due date</th></tr><tr><td>[Action]</td><td>[Name]</td><td>[Date]</td></tr></tbody></table>" },
  { id: "proposal", name: "Project proposal", category: "Business", icon: BriefcaseBusiness, description: "Present goals, scope and timeline.", content: "<h1>Project proposal</h1><p><strong>[Your Name / Organization]</strong> &nbsp;·&nbsp; [Date]</p><hr/><h2>Overview</h2><p>[Introduce the project, the opportunity and the value it will deliver.]</p><h2>Objectives</h2><ul><li>[Primary objective]</li><li>[Measurable outcome]</li><li>[Expected business impact]</li></ul><h2>Background</h2><p>[Explain the current situation, challenge or need that led to this proposal.]</p><h2>Plan and approach</h2><p>[Describe the proposed solution and how the work will be delivered.]</p><ol><li>[Phase one]</li><li>[Phase two]</li><li>[Phase three]</li></ol><h2>Timeline</h2><table><tbody><tr><th>Phase</th><th>Deliverable</th><th>Target date</th></tr><tr><td>[Phase 1]</td><td>[Deliverable]</td><td>[Date]</td></tr><tr><td>[Phase 2]</td><td>[Deliverable]</td><td>[Date]</td></tr></tbody></table><h2>Budget and resources</h2><p>[Add estimated costs, required resources and payment milestones.]</p><h2>Conclusion</h2><p>[Summarize the recommendation and the next step for approval.]</p>" },
  { id: "letter", name: "Business letter", category: "Communication", icon: Mail, description: "A structured professional letter.", content: "<p><strong>[Your Name]</strong><br/>[Your Address]<br/>[City, Postal Code]<br/>[Email] · [Phone]</p><p>[Date]</p><p>[Recipient Name]<br/>[Title / Department]<br/>[Company]<br/>[Recipient Address]</p><p>Dear [Recipient Name],</p><p>[Opening: State the purpose of your letter clearly.]</p><p>[Body: Provide the relevant details, context and any supporting information.]</p><p>[Closing: Explain the action or response you are requesting.]</p><p>Sincerely,</p><p><strong>[Your Name]</strong><br/>[Your Title]</p>" },
  { id: "invoice", name: "Invoice", category: "Business", icon: Receipt, description: "A clear, itemized payment request.", content: "<h1>INVOICE</h1><p><strong>[Your Business Name]</strong> · [Email] · [Phone]</p><p><strong>Invoice #:</strong> [INV-001] &nbsp; <strong>Date:</strong> [Date] &nbsp; <strong>Due:</strong> [Due date]</p><hr/><h2>Bill To</h2><p>[Client name]<br/>[Company]<br/>[Billing address]<br/>[Email]</p><table><tbody><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr><tr><td>[Service or product]</td><td>1</td><td>[0.00]</td><td>[0.00]</td></tr><tr><td>[Additional item]</td><td>1</td><td>[0.00]</td><td>[0.00]</td></tr></tbody></table><p><strong>Subtotal:</strong> [0.00]</p><p><strong>Tax:</strong> [0.00]</p><h2>Total Due: [Currency 0.00]</h2><h2>Payment Details</h2><p>[Bank / payment method and account details]</p><p>Thank you for your business.</p>" },
  { id: "resume", name: "Resume", category: "Personal", icon: FileEdit, description: "A clear, professional CV layout.", content: "<h1>Your Name</h1><p>[Professional title]</p><p>[Email] · [Phone] · [Location] · [Portfolio]</p><hr/><h2>Professional Summary</h2><p>[Write a concise summary of your experience and strongest qualifications.]</p><h2>Experience</h2><h3>[Job Title] — [Company]</h3><p>[Location] · [Start date – End date]</p><ul><li>[Achievement with measurable impact]</li><li>[Key responsibility or result]</li></ul><h2>Education</h2><p><strong>[Degree]</strong> — [Institution] · [Year]</p><h2>Skills</h2><p>[Relevant skills and tools]</p><h2>Projects</h2><p>[Selected project and its outcome]</p>" },
];

function TemplatePreview({ template }: { template: Template }) {
  if (template.id === "blank") {
    return <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background text-primary shadow-sm"><Plus size={30} strokeWidth={1.5}/></div>;
  }

  const accent = template.id === "proposal" ? "bg-violet-500" : template.id === "resume" ? "bg-sky-600" : template.id === "letter" ? "bg-emerald-600" : template.id === "invoice" ? "bg-amber-500" : "bg-orange-500";
  const sections = template.id === "proposal"
    ? ["OVERVIEW", "OBJECTIVES", "BACKGROUND", "PLAN AND APPROACH", "TIMELINE"]
    : template.id === "resume"
      ? ["PROFILE", "EXPERIENCE", "EDUCATION", "SKILLS"]
      : template.id === "letter"
        ? ["SENDER DETAILS", "RECIPIENT", "MESSAGE"]
        : template.id === "invoice"
          ? ["INVOICE DETAILS", "BILL TO", "ITEMS", "TOTAL DUE", "PAYMENT DETAILS"]
          : ["AGENDA", "DISCUSSION", "DECISIONS", "ACTION ITEMS"];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[3px] border border-border/70 bg-white p-3 text-left shadow-sm">
      <div className={cn("mb-3 h-1 w-full rounded-full", accent)} />
      <div className="mb-1 text-[8px] font-bold uppercase tracking-[0.08em] text-slate-800">{template.name}</div>
      {template.id === "proposal" && <div className="mb-3 text-[5px] text-slate-500">[Your Name / Organization] · [Date]</div>}
      {template.id === "resume" && <div className="mb-3 h-1 w-2/3 rounded bg-slate-200"/>}
      {sections.map((section, index) => (
        <div key={section} className="mb-2">
          <div className={cn("mb-1 text-[5px] font-bold tracking-wide", template.id === "proposal" ? "text-violet-700" : "text-slate-700")}>{section}</div>
          <div className="mb-[3px] h-[3px] w-full rounded bg-slate-200"/>
          <div className="h-[3px] w-[78%] rounded bg-slate-100"/>
          {template.id === "proposal" && index === 1 && <div className="mt-1 ml-1 space-y-1"><div className="h-[2px] w-4/5 rounded bg-slate-200"/><div className="h-[2px] w-3/5 rounded bg-slate-200"/></div>}
        </div>
      ))}
      {template.id === "proposal" && <div className="mt-auto h-[3px] w-1/2 rounded bg-violet-200"/>}
    </div>
  );
}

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
            {templates.map((template) => (
              <button key={template.id} onClick={() => onCreate(template.id === "blank" ? "Untitled" : template.name, template.content)} className="group min-w-0 text-left">
                <div className={cn("mb-2 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl border border-border bg-card p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-md", template.id === "blank" && "bg-gradient-to-br from-card to-muted/40")}>
                  <TemplatePreview template={template}/>
                </div>
                <p className="px-1 text-sm font-medium text-foreground group-hover:text-primary">{template.name}</p><p className="px-1 pt-0.5 text-xs text-muted-foreground">{template.description}</p>
              </button>
            ))}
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
