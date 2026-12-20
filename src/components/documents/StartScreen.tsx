import { FileText, Plus, Search, ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useRecentFilesStore } from "@/store/useRecentFilesStore";

type Template = { title: string; style: string; category: string; accent: string; kind: string };
const templates: Template[] = [
  {title:"Resume",style:"Serif",category:"CVs",accent:"#64748b",kind:"resume"},
  {title:"Resume",style:"Coral",category:"CVs",accent:"#e87979",kind:"resume"},
  {title:"Resume",style:"Spearmint",category:"CVs",accent:"#5cae9c",kind:"resume"},
  {title:"Resume",style:"Swiss",category:"CVs",accent:"#334155",kind:"resume"},
  {title:"Resume",style:"Modern writer",category:"CVs",accent:"#a78bfa",kind:"resume"},
  {title:"Letter",style:"Spearmint",category:"Letters",accent:"#5cae9c",kind:"letter"},
  {title:"Letter",style:"Swiss",category:"Letters",accent:"#d97757",kind:"letter"},
  {title:"Business letter",style:"Geometric",category:"Letters",accent:"#8b5cf6",kind:"letter"},
  {title:"Business letter",style:"Modern writer",category:"Letters",accent:"#475569",kind:"letter"},
  {title:"Informal letter",style:"Plum",category:"Letters",accent:"#a855a0",kind:"letter"},
  {title:"Recipe",style:"Coral",category:"Personal",accent:"#e87979",kind:"personal"},
  {title:"Pet resume",style:"Spearmint",category:"Personal",accent:"#5cae9c",kind:"personal"},
  {title:"Project proposal",style:"Tropic",category:"Work",accent:"#1d9c91",kind:"proposal"},
  {title:"Project proposal",style:"Spearmint",category:"Work",accent:"#5cae9c",kind:"proposal"},
  {title:"Project proposal",style:"Geometric",category:"Work",accent:"#8b5cf6",kind:"proposal"},
  {title:"Meeting notes",style:"Tropic",category:"Work",accent:"#d97757",kind:"notes"},
  {title:"Meeting notes",style:"Modern writer",category:"Work",accent:"#475569",kind:"notes"},
  {title:"Meeting notes",style:"Coral",category:"Work",accent:"#e87979",kind:"notes"},
  {title:"Onboarding notes",style:"Spearmint",category:"Work",accent:"#5cae9c",kind:"notes"},
  {title:"Brochure",style:"Modern writer",category:"Work",accent:"#64748b",kind:"brochure"},
  {title:"Brochure",style:"Geometric",category:"Work",accent:"#8b5cf6",kind:"brochure"},
  {title:"Newsletter",style:"Geometric",category:"Work",accent:"#8b5cf6",kind:"newsletter"},
  {title:"Newsletter",style:"Lively",category:"Work",accent:"#e87979",kind:"newsletter"},
  {title:"Newsletter",style:"Plum",category:"Work",accent:"#7e22ce",kind:"newsletter"},
  {title:"Business process manual",style:"by Hand",category:"Work",accent:"#64748b",kind:"manual"},
  {title:"Consulting agreement",style:"Tropic",category:"Work",accent:"#1d9c91",kind:"agreement"},
  {title:"Sales quote",style:"Simple",category:"Sales",accent:"#334155",kind:"quote"},
  {title:"Training proposal",style:"PandaDoc",category:"Sales",accent:"#2563eb",kind:"proposal"},
  {title:"Software development proposal",style:"PandaDoc",category:"Sales",accent:"#0f766e",kind:"proposal"},
  {title:"Request for proposal",style:"PandaDoc",category:"Sales",accent:"#64748b",kind:"proposal"},
  {title:"Essay",style:"Playful",category:"Education",accent:"#e87979",kind:"essay"},
  {title:"Essay",style:"Paperback",category:"Education",accent:"#0f766e",kind:"essay"},
  {title:"Report",style:"Simple",category:"Education",accent:"#d97757",kind:"report"},
  {title:"Report",style:"Luxe",category:"Education",accent:"#475569",kind:"report"},
  {title:"Report",style:"MLA",category:"Education",accent:"#64748b",kind:"report"},
  {title:"Report",style:"APA 6th ed.",category:"Education",accent:"#64748b",kind:"report"},
  {title:"Report",style:"APA 7th ed.",category:"Education",accent:"#64748b",kind:"report"},
  {title:"Report",style:"Playful",category:"Education",accent:"#0ea5e9",kind:"report"},
  {title:"Book report",style:"Reading Rainbow",category:"Education",accent:"#0ea5e9",kind:"report"},
  {title:"Class notes",style:"Luxe",category:"Education",accent:"#475569",kind:"notes"},
  {title:"Class notes",style:"Playful",category:"Education",accent:"#0ea5e9",kind:"notes"},
  {title:"Class notes",style:"Paperback",category:"Education",accent:"#d97757",kind:"notes"},
  {title:"Lesson plan",style:"Reading Rainbow",category:"Education",accent:"#0ea5e9",kind:"report"},
  {title:"Lesson plan",style:"Playful",category:"Education",accent:"#0ea5e9",kind:"report"},
  {title:"Lesson plan",style:"Simple",category:"Education",accent:"#d97757",kind:"report"},
];
const categories = ["CVs","Letters","Personal","Work","Sales","Education"];

function documentHtml(t: Template) {
  const accent = t.accent;
  if (t.kind === "proposal") {
    return `<h1><span style="color:${accent}">Project proposal</span></h1>
      <p><strong>[Your Name / Organization]</strong> &nbsp;·&nbsp; [Date]</p>
      <hr/>
      <h2><span style="color:${accent}">Overview</span></h2>
      <p>[Introduce the project, the opportunity and the value it will deliver.]</p>
      <h2><span style="color:${accent}">Objectives</span></h2>
      <ul><li>[Primary objective]</li><li>[Measurable outcome]</li><li>[Expected business impact]</li></ul>
      <h2><span style="color:${accent}">Background</span></h2>
      <p>[Explain the current situation, challenge or need that led to this proposal.]</p>
      <h2><span style="color:${accent}">Plan and approach</span></h2>
      <p>[Describe the proposed solution and how the work will be delivered.]</p>
      <ol><li>[Phase one]</li><li>[Phase two]</li><li>[Phase three]</li></ol>
      <h2><span style="color:${accent}">Timeline</span></h2>
      <table><tbody><tr><th>Phase</th><th>Deliverable</th><th>Target date</th></tr><tr><td>[Phase 1]</td><td>[Deliverable]</td><td>[Date]</td></tr><tr><td>[Phase 2]</td><td>[Deliverable]</td><td>[Date]</td></tr></tbody></table>
      <h2><span style="color:${accent}">Budget and next steps</span></h2>
      <p>[Add estimated costs, required resources and the next step for approval.]</p>`;
  }
  const sections = t.kind === "resume" ? ["Professional Summary","Experience","Education","Skills","Contact"]
    : t.kind === "letter" ? ["Dear [Recipient],","I am writing to share the following details.","Please let me know if you have any questions.","Sincerely, [Your Name]"]
    : t.kind === "notes" ? ["Meeting overview","Agenda","Key discussion points","Action items","Next steps"]
    : ["Overview","Objectives","Background","Plan and approach","Timeline","Budget and next steps"];
  return `<h1><span style="color:${accent}">${t.title}</span></h1><p><strong>[Your Name / Organization]</strong> · [Date]</p><hr/>${sections.map((s,i)=>i===0&&t.kind==="letter"?`<p>${s}</p>`:`<h2><span style="color:${accent}">${s}</span></h2><p>[Replace this placeholder with your content.]</p>`).join("")}`;
}

function Preview({t}:{t:Template}) {
  const widths = ["100%","92%","86%","96%","72%","90%","80%"];
  const lines = (count:number, seed=0) => Array.from({length:count},(_,i)=><div key={i} className="mb-[3px] h-[2px] rounded-full bg-slate-200" style={{width:widths[(i+seed)%widths.length]}}/>);
  const heading = (label:string) => <div className="mb-[3px] text-[6px] font-bold uppercase tracking-[.08em]" style={{color:t.accent}}>{label}</div>;
  const body = (label:string, count=3) => <div className="mb-[7px]"><div className="mb-[3px] text-[6px] font-semibold text-slate-700">{label}</div>{lines(count,label.length%4)}</div>;
  return <div className="mx-auto flex aspect-[0.776] w-full max-w-[194px] flex-col overflow-hidden rounded-[5px] border border-slate-300 bg-white px-[13px] py-[14px] text-left shadow-[0_1px_2px_rgba(15,23,42,.06)] transition duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
    {t.kind === "resume" ? <>
      <div className="mb-[9px] flex items-start justify-between gap-2"><div className="min-w-0 flex-1"><div className="mb-[3px] text-[10px] font-bold leading-tight text-slate-800">Your Name</div><div className="text-[6px] font-semibold" style={{color:t.accent}}>CREATIVE DIRECTOR</div></div><div className="w-[34%] space-y-[3px] pt-[2px]">{lines(3,2)}</div></div>
      <div className="mb-[8px] h-px w-full" style={{background:t.accent}}/>
      <div className="grid flex-1 grid-cols-[1.2fr_.8fr] gap-[9px]"><div>{body("Experience",5)}{body("Company Name · Role",3)}{body("Company Name · Role",3)}{body("Education",3)}{body("Awards",2)}</div><div className="border-l border-slate-100 pl-[7px]">{heading("Profile")}{lines(4,1)}<div className="mt-[8px]">{heading("Skills")}{lines(5,2)}</div><div className="mt-[8px]">{heading("Languages")}{lines(3,3)}</div></div></div>
    </> : t.kind === "letter" ? <>
      <div className="mb-[12px] flex items-start justify-between"><div><div className="mb-[3px] text-[9px] font-bold text-slate-800">Your Name</div><div className="text-[6px]" style={{color:t.accent}}>YOUR POSITION</div></div><div className="w-[36%] pt-[2px]">{lines(4,1)}</div></div>
      <div className="mb-[9px] h-[2px] w-full" style={{background:t.accent}}/><div className="mb-[9px] text-[6px] leading-[1.6] text-slate-500">Date · Recipient details · Address</div><div className="mb-[5px] text-[7px] font-semibold text-slate-700">Dear [Recipient Name],</div>
      {lines(5,2)}<div className="mt-[8px]">{lines(5,4)}</div><div className="mt-auto"><div className="mb-[4px] text-[6px] text-slate-600">Kind regards,</div><div className="text-[8px] font-semibold" style={{color:t.accent}}>Your Name</div></div>
    </> : t.kind === "proposal" || t.kind === "brochure" || t.kind === "newsletter" ? <>
      <div className="mb-[8px] flex items-center justify-between"><div className="h-[4px] w-[34%] rounded" style={{background:t.accent}}/><div className="text-[5px] font-semibold tracking-[.12em] text-slate-400">TYPODOCS</div></div>
      <div className="relative mb-[9px] flex h-[76px] flex-col justify-end overflow-hidden p-[8px]" style={{background:"linear-gradient(135deg, "+t.accent+"22, "+t.accent+"66)"}}><div className="absolute right-[-12px] top-[-18px] h-[76px] w-[76px] rotate-45 border-[12px] border-white/50"/><div className="relative text-[10px] font-bold leading-tight text-slate-800">{t.title}</div><div className="relative mt-[3px] text-[6px] text-slate-600">A clear plan for better work</div></div>
      {t.kind === "newsletter" ? <div className="grid grid-cols-2 gap-[8px]"><div>{heading("Featured story")}{lines(6,1)}</div><div>{heading("In this issue")}{lines(6,3)}</div></div> : <>{heading("Overview")}{lines(3,1)}<div className="mt-[8px] grid grid-cols-2 gap-[8px]"><div>{heading("Objectives")}{lines(4,2)}</div><div>{heading("Background")}{lines(4,4)}</div></div><div className="mt-[8px] grid grid-cols-2 gap-[8px]"><div>{heading("Plan and approach")}{lines(3,1)}</div><div>{heading("Timeline")}{lines(3,3)}</div></div><div className="mt-auto h-[4px] w-full rounded" style={{background:t.accent}}/></>}
    </> : t.kind === "notes" ? <>
      <div className="mb-[9px] border-b pb-[7px]" style={{borderColor:t.accent}}><div className="text-[10px] font-bold text-slate-800">{t.title}</div><div className="mt-[3px] text-[6px] text-slate-400">DATE · PROJECT · ATTENDEES</div></div>
      {heading("Meeting overview")}{lines(3,1)}<div className="mt-[8px]">{heading("Agenda")}{["01  First discussion point","02  Project updates","03  Next steps"].map(x=><div key={x} className="mb-[5px] text-[6px] text-slate-600">{x}</div>)}</div><div className="mt-[8px]">{heading("Action items")}{lines(4,3)}</div><div className="mt-auto rounded-sm p-[6px]" style={{background:t.accent+"18"}}><div className="text-[6px] font-semibold" style={{color:t.accent}}>FOLLOW-UP</div>{lines(2,2)}</div>
    </> : t.kind === "quote" || t.kind === "agreement" ? <>
      <div className="mb-[10px] flex items-start justify-between"><div><div className="text-[9px] font-bold text-slate-800">{t.title}</div><div className="mt-[3px] text-[6px] text-slate-400">DOCUMENT NO. 0001</div></div><div className="h-[24px] w-[24px] rounded-sm" style={{background:t.accent+"22"}}/></div>
      <div className="mb-[8px] h-px w-full" style={{background:t.accent}}/>{heading("Prepared for")}{lines(3,1)}<div className="mt-[8px]">{heading("Description")}{lines(4,2)}</div><div className="mt-[8px] border-t border-slate-200 pt-[6px]">{["Item / Service","Quantity","Amount"].map(x=><div key={x} className="mb-[7px] flex justify-between text-[6px] text-slate-600"><span>{x}</span><span>— —</span></div>)}</div><div className="mt-auto flex justify-between border-t pt-[6px] text-[7px] font-bold" style={{borderColor:t.accent,color:t.accent}}><span>Total</span><span>$ 0.00</span></div>
    </> : t.kind === "personal" ? <>
      <div className="mb-[9px] flex gap-[8px]"><div className="h-[43px] w-[39px] shrink-0 rounded-sm" style={{background:t.accent+"25"}}/><div className="flex-1 pt-[3px]"><div className="mb-[4px] text-[9px] font-bold text-slate-800">{t.title}</div>{lines(3,2)}</div></div>
      {heading("About")}{lines(4,1)}<div className="mt-[8px]">{heading("Details")}{lines(5,3)}</div><div className="mt-[8px]">{heading("Notes")}{lines(4,4)}</div>
    </> : <>
      <div className="mb-[9px] text-center"><div className="text-[10px] font-bold text-slate-800">{t.title}</div><div className="mt-[3px] text-[6px] text-slate-400">[Your Name] · [Date]</div><div className="mx-auto mt-[6px] h-[2px] w-[32px]" style={{background:t.accent}}/></div>
      {body("Introduction",4)}{body("Main discussion",5)}{body("Supporting details",5)}{body("Conclusion",3)}<div className="mt-auto border-t border-slate-100 pt-[5px] text-center text-[5px] text-slate-400">PAGE 01</div>
    </>}
  </div>;
}

export function StartScreen({onCreate,onOpen}:{onCreate:(title:string,content:string)=>void;onOpen:(id:string)=>void}) {
  const [query,setQuery]=useState("");
  const [expanded,setExpanded]=useState<string[]>([]);
  const recent=useRecentFilesStore(s=>s.entries);
  const filtered=useMemo(()=>templates.filter(t=>`${t.title} ${t.style} ${t.category}`.toLowerCase().includes(query.toLowerCase())),[query]);
  const createBlank=()=>onCreate("Untitled","");
  const create=(t:Template)=>onCreate(t.title,documentHtml(t));
  const toggleCategory=(category:string)=>setExpanded(current=>current.includes(category)?current.filter(x=>x!==category):[...current,category]);
  return <div className="h-full overflow-y-auto bg-[#f3f5f8] text-slate-800"><div className="mx-auto max-w-[1480px] px-7 py-5">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">TypoDocs workspace</p><h1 className="mt-1 text-[26px] font-semibold tracking-tight">Start a new document</h1><p className="mt-1 text-sm text-slate-500">Choose a template or start with a blank page.</p></div><label className="flex h-10 w-full max-w-[310px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:border-slate-400"><Search size={16} className="text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search templates" className="min-w-0 flex-1 bg-transparent text-sm outline-none"/></label></div>
    <section className="mb-6"><h2 className="mb-3 text-sm font-semibold">Recently used templates</h2><div className="flex flex-wrap gap-5">
      <button onClick={createBlank} className="group w-[148px] text-left"><div className="flex h-[190px] items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm transition group-hover:-translate-y-1 group-hover:shadow-md"><Plus size={42} className="text-sky-500" strokeWidth={1.5}/></div><span className="mt-2 block text-sm font-medium">Blank document</span></button>
      {templates.slice(0,4).map((t,i)=><button key={i} onClick={()=>create(t)} className="group w-[148px] text-left"><Preview t={t}/><span className="mt-2 block text-sm font-medium">{t.title}</span><span className="block text-xs text-slate-500">{t.style}</span></button>)}
    </div></section>
    <section className="mb-7"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent documents</h2><span className="text-xs text-slate-500">{recent.length} documents</span></div>
      {recent.length ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{recent.slice(0,4).map(d=><button key={d.id} onClick={()=>onOpen(d.id)} className="flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md"><FileText size={22} className="shrink-0 text-slate-400"/><span className="min-w-0"><span className="block truncate text-sm font-medium">{d.title}</span><span className="block text-[11px] text-slate-500">{new Date(d.lastOpenedAt).toLocaleDateString()}</span></span></button>)}</div> : <div className="rounded-lg border border-dashed border-slate-300 bg-white/70 px-4 py-4 text-sm text-slate-500">Your recent documents will appear here.</div>}
    </section>
    {categories.map(category=>{const items=filtered.filter(t=>t.category===category);const showAll=query.length>0||expanded.includes(category);return items.length>0?<section key={category} className="mb-7"><div className="mb-3 flex items-center justify-between"><div className="flex items-baseline gap-3"><h2 className="text-sm font-semibold">{category}</h2><span className="text-xs text-slate-400">{items.length} templates</span></div>{items.length>4&&!query&&<button onClick={()=>toggleCategory(category)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900">{showAll?"Show less":"View all templates"}{showAll?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button>}</div><div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {(showAll?items:items.slice(0,4)).map((t,i)=><button key={`${t.title}-${t.style}-${i}`} onClick={()=>create(t)} className="group min-w-0 text-left"><Preview t={t}/><span className="mt-2 block truncate text-sm font-medium">{t.title}</span><span className="block truncate text-xs text-slate-500">{t.style}</span></button>)}
    </div></section>:null;})}
    {!filtered.length&&<div className="py-12 text-center text-sm text-slate-500">No templates match your search.</div>}
    <div className="border-t border-slate-200 pt-4 text-xs text-slate-400">TypoDocs document templates</div>
  </div></div>;
}
