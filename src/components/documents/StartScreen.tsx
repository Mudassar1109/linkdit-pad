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
  const sections = t.kind === "resume" ? ["Professional Summary","Experience","Education","Skills","Contact"]
    : t.kind === "letter" ? ["Dear [Recipient],","I am writing to share the following details.","Please let me know if you have any questions.","Sincerely, [Your Name]"]
    : t.kind === "notes" ? ["Meeting overview","Agenda","Key discussion points","Action items","Next steps"]
    : ["Overview","Objectives","Background","Plan and approach","Timeline","Budget and next steps"];
  return `<h1 style="color:${accent}">${t.title}</h1><p><strong>[Your Name / Organization]</strong> · [Date]</p><hr/>${sections.map((s,i)=>i===0&&t.kind==="letter"?`<p>${s}</p>`:`<h2>${s}</h2><p>[Replace this placeholder with your content.]</p>`).join("")}`;
}

function Preview({t}:{t:Template}) {
  const line = (width:string, key:number) => <div key={key} className="mb-[5px] h-[3px] rounded-full bg-slate-200" style={{width}}/>;
  return <div className="mx-auto flex h-[190px] w-full max-w-[148px] flex-col overflow-hidden rounded-[5px] border border-slate-200 bg-white p-3 shadow-sm transition duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
    {t.kind === "resume" ? <>
      <div className="mb-2 flex gap-2"><div className="h-7 w-7 shrink-0 rounded-full" style={{background:t.accent+"22"}}/><div className="min-w-0 flex-1"><div className="mb-1 h-[5px] w-3/4 rounded" style={{background:t.accent}}/>{line("55%",1)}{line("80%",2)}</div></div>
      <div className="grid flex-1 grid-cols-[1.25fr_.75fr] gap-2"><div>{["PROFILE","EXPERIENCE","EDUCATION"].map((s,i)=><div key={s} className="mb-2"><div className="mb-1 text-[5px] font-bold tracking-wide" style={{color:t.accent}}>{s}</div>{line("100%",i*2)}{line("82%",i*2+1)}</div>)}</div><div className="border-l border-slate-100 pl-2"><div className="mb-1 text-[5px] font-bold" style={{color:t.accent}}>SKILLS</div>{[1,2,3,4,5].map(i=>line(i%2?"90%":"70%",i))}</div></div>
    </> : t.kind === "letter" ? <>
      <div className="mb-3 flex items-start justify-between"><div><div className="mb-1 h-[5px] w-14 rounded" style={{background:t.accent}}/>{line("48%",1)}</div><div className="h-5 w-5 rounded-sm" style={{background:t.accent+"22"}}/></div>
      <div className="mb-2 h-[2px] w-full" style={{background:t.accent+"66"}}/>{line("45%",2)}{line("65%",3)}<div className="mt-2">{[4,5,6,7,8,9].map(i=>line(i%3===0?"78%":"100%",i))}</div><div className="mt-auto h-[4px] w-12 rounded" style={{background:t.accent}}/>
    </> : t.kind === "notes" ? <>
      <div className="mb-2 h-8 rounded-sm p-2" style={{background:t.accent+"18"}}><div className="h-[5px] w-2/3 rounded" style={{background:t.accent}}/></div>
      {["AGENDA","DISCUSSION","ACTION ITEMS"].map((s,i)=><div key={s} className="mb-2"><div className="mb-1 text-[5px] font-bold" style={{color:t.accent}}>{s}</div>{line("100%",i*2)}{line("74%",i*2+1)}</div>)}
    </> : t.kind === "brochure" || t.kind === "newsletter" ? <>
      <div className="mb-2 h-12 rounded-sm p-2" style={{background:t.accent+"22"}}><div className="mb-1 h-2 w-3/4 rounded" style={{background:t.accent}}/><div className="h-[3px] w-1/2 rounded bg-slate-300"/></div>
      <div className="grid grid-cols-2 gap-2">{[1,2].map(i=><div key={i}>{line("100%",i)}{line("90%",i+2)}{line("75%",i+4)}</div>)}</div><div className="mt-auto h-1 w-full rounded" style={{background:t.accent}}/>
    </> : t.kind === "quote" || t.kind === "agreement" ? <>
      <div className="mb-3 flex justify-between"><div className="h-5 w-12 rounded-sm" style={{background:t.accent+"22"}}/><div className="h-4 w-8 rounded-sm bg-slate-100"/></div>
      {line("50%",1)}{line("100%",2)}{line("85%",3)}<div className="mt-3 border-t border-slate-200 pt-2">{[1,2,3].map(i=><div key={i} className="mb-2 flex justify-between">{line("48%",i)}{line("22%",i+3)}</div>)}</div>
    </> : <>
      <div className="mb-2 text-[7px] font-bold" style={{color:t.accent}}>{t.title.toUpperCase()}</div><div className="mb-2 h-7 rounded-sm" style={{background:t.accent+"20"}}/>
      {["INTRODUCTION","OVERVIEW","MAIN POINTS","CONCLUSION"].map((s,i)=><div key={s} className="mb-2"><div className="mb-1 text-[5px] font-bold text-slate-600">{s}</div>{line("100%",i*2)}{line("78%",i*2+1)}</div>)}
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
