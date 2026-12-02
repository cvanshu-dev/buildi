"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Bell, Search } from "lucide-react";

type Campaign = {
 id:string; title:string; brief:string; categories:string[]; platforms:string[]; deliverables:string[]; minimumFollowers:Record<string,number>; location:string|null;
 budgetMin:number|null; budgetMax:number|null; slots:number; applicationDeadline:string|null;
 _count:{applications:number}; brand:{name:string;industry:string|null;city:string|null;state:string|null};
};
type Overview = {
 profile:{id:string;displayName:string|null;bio:string|null;city:string|null;state:string|null;isPublic:boolean;categories:string[];specialties:string[];portfolioItems:{id:string}[];socialAccounts:{id:string}[]};
 applications:{id:string;pitch:string;proposedRate:number|null;status:string;createdAt:string;campaign:{id:string;title:string;status:string;applicationDeadline:string|null;brand:{name:string}}}[];
 collaborations:{id:string;status:string;agreedAmount:number|null;updatedAt:string;campaign:{id:string;title:string;brand:{name:string}};deliverables:{id:string;status:string;dueAt:string|null}[];_count:{messages:number}}[];
 notifications:{id:string;title:string;body:string;href:string|null;readAt:string|null;createdAt:string}[];
 unreadNotifications:number;campaignCount:number;
};
type HomeTab="all"|"mine";
type MineTab="applications"|"accepted";
const money=(n:number|null)=>n==null?"Budget not specified":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(n);
const statusLabel=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,m=>m.toUpperCase());
export function CreatorDashboardWorkspace(){
 const [data,setData]=useState<Overview|null>(null),[campaigns,setCampaigns]=useState<Campaign[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [tab,setTab]=useState<HomeTab>("all"),[mineTab,setMineTab]=useState<MineTab>("applications"),[query,setQuery]=useState("");
 const [pitches,setPitches]=useState<Record<string,string>>({}),[rates,setRates]=useState<Record<string,string>>({}),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
 async function apply(campaignId:string){
  const pitch=(pitches[campaignId]||"").trim(),rate=(rates[campaignId]||"").trim();
  if(pitch.length<20){setError("Your pitch must contain at least 20 characters.");return;}
  if(rate&&(!/^\d+$/.test(rate)||Number(rate)<0)){setError("Enter a valid proposed rate in INR.");return;}
  setBusy(campaignId);setError("");setNotice("");
  try{const response=await fetch("/api/campaigns/"+campaignId+"/applications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pitch,...(rate?{proposedRate:Number(rate)}:{})})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Application failed.");await load();setNotice("Application submitted.");setPitches(v=>({...v,[campaignId]:""}));setRates(v=>({...v,[campaignId]:""}));}
  catch(e){setError(e instanceof Error?e.message:"Application failed.");}finally{setBusy("");}
 }
 const load=useCallback(async()=>{try{setError("");const [overviewResponse,campaignResponse]=await Promise.all([fetch("/api/creator/overview",{cache:"no-store"}),fetch("/api/campaigns",{cache:"no-store"})]);const [d,c]=await Promise.all([overviewResponse.json(),campaignResponse.json()]);if(!overviewResponse.ok)throw new Error(d.error||"Unable to load your workspace.");if(!campaignResponse.ok)throw new Error(c.error||"Unable to load campaigns.");setData(d);setCampaigns(c.campaigns||[]);}catch(e){setError(e instanceof Error?e.message:"Unable to load your workspace.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const completed=useMemo(()=>data?[Boolean(data.profile.displayName?.trim()),Boolean(data.profile.bio?.trim()),Boolean(data.profile.city?.trim()),Boolean(data.profile.state?.trim()),data.profile.categories.length>0,data.profile.specialties.length>0,data.profile.portfolioItems.length>0,data.profile.socialAccounts.length>0].filter(Boolean).length:0,[data]);
 const applications=data?.applications??[];
 const accepted=data?.collaborations??[];
 const term=query.trim().toLowerCase();
 const filteredCampaigns=campaigns.filter(c=>[c.title,c.brief,c.brand.name,c.brand.industry||"",...(c.categories||[]),...(c.platforms||[])].join(" ").toLowerCase().includes(term));
 if(loading)return <div className="animate-pulse space-y-4"><div className="h-24 rounded-2xl bg-slate-200"/><div className="h-12 rounded-2xl bg-slate-200"/>{[0,1,2].map(i=><div key={i} className="h-48 rounded-2xl bg-slate-200"/>)}</div>;
 if(error)return <section className="rounded-2xl border border-red-200 bg-white p-6"><p className="text-sm text-red-700">{error}</p><button onClick={()=>void load()} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Try again</button></section>;
 if(!data)return null;
 const tabs:[HomeTab,string,string][]=[["all","All collabs",String(campaigns.length)],["mine","My collabs",String(applications.length+accepted.length)]];
 return <div className="mx-auto min-w-0 max-w-5xl space-y-5">{(error||notice)&&<p role="status" className={"rounded-xl border p-3 text-sm "+(error?"border-red-200 bg-red-50 text-red-700":"border-emerald-200 bg-emerald-50 text-emerald-700")}>{error||notice}</p>}
  <section className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
   <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Creator home</p><h2 className="mt-1 truncate text-xl font-bold text-slate-950 sm:text-2xl">Your collaboration feed</h2><p className="mt-1 text-sm text-slate-500">Discover opportunities and keep track of your work.</p></div>
   <Link href="/dashboard/creator/profile" className="shrink-0 rounded-full border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Profile {Math.round(completed/8*100)}%</Link>
  </section>
  <div className="sticky top-[68px] z-20 -mx-1 bg-[#f7f8fa]/95 px-1 pb-2 backdrop-blur">
   <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1">
    {tabs.map(([id,label,count])=><button key={id} onClick={()=>setTab(id)} className={"flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold "+(tab===id?"bg-slate-950 text-white":"text-slate-600 hover:bg-slate-50")}>{label}<span className={"rounded-full px-2 py-0.5 text-xs "+(tab===id?"bg-white/15 text-white":"bg-slate-100 text-slate-500")}>{count}</span></button>)}
   </div>
  </div>
  {tab==="all"?<>
   <div className="flex flex-col gap-3 sm:flex-row">
    <label className="relative min-w-0 flex-1"><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search campaigns, brands, categories…" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"/></label>
    
   </div>
   {filteredCampaigns.length===0?<Empty title={campaigns.length?"No matching campaigns":"No open campaigns yet"} body={campaigns.length?"Try another search term.":"New published campaigns from brands will appear here."}/>:<div className="space-y-4">{filteredCampaigns.map(c=><article key={c.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="p-4 sm:p-6">
     <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{c.brand.name}{c.brand.industry?" · "+c.brand.industry:""}</p><h3 className="mt-1 break-words text-lg font-bold text-slate-950 sm:text-xl">{c.title}</h3></div><span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{Math.max(0,c.slots-c._count.applications)} spots</span></div>
     <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-6 text-slate-600">{c.brief}</p>
     <div className="mt-4 flex flex-wrap gap-2">{c.categories.slice(0,5).map(x=><span key={x} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{x}</span>)}</div>
     <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600"><span className="font-semibold text-slate-900">{money(c.budgetMin)}{c.budgetMax!=null?" – "+money(c.budgetMax):""}</span><span>{c.platforms.join(", ")||"Flexible platforms"}</span><span>{c.location||[c.brand.city,c.brand.state].filter(Boolean).join(", ")||"Remote"}</span></div>
     {(c.deliverables?.length>0||Object.keys(c.minimumFollowers||{}).length>0)&&<section className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3"><h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">Campaign requirements</h4>{c.deliverables?.length>0&&<div className="mt-2"><p className="text-xs font-semibold text-slate-600">Deliverables</p><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">{c.deliverables.map((d,i)=><li key={i}>{d}</li>)}</ul></div>}{Object.keys(c.minimumFollowers||{}).length>0&&<p className="mt-2 text-sm text-slate-700">Minimum followers: {Object.entries(c.minimumFollowers).map(([p,n])=>`${p} ${Number(n).toLocaleString("en-IN")}`).join(" · ")}</p>}</section>}
    </div>
    <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4 sm:px-6"><p className="text-xs text-slate-500">{c.applicationDeadline?"Apply by "+new Date(c.applicationDeadline).toLocaleDateString("en-IN"):"Open for applications"}</p>{applications.some(a=>a.campaign.id===c.id)?<p className="text-sm font-semibold text-blue-700">You have applied · {statusLabel(applications.find(a=>a.campaign.id===c.id)!.status)}</p>:<><label className="block text-xs font-semibold text-slate-700">Your pitch (minimum 20 characters)<textarea rows={3} maxLength={2000} value={pitches[c.id]||""} onChange={e=>setPitches(v=>({...v,[c.id]:e.target.value}))} placeholder="Why are you a good fit for this campaign?" className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-blue-400"/></label><label className="block text-xs font-semibold text-slate-700">Proposed rate in INR (optional)<input type="number" min="0" step="1" value={rates[c.id]||""} onChange={e=>setRates(v=>({...v,[c.id]:e.target.value}))} placeholder="e.g. 5000" className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-blue-400"/></label><button disabled={busy===c.id} onClick={()=>void apply(c.id)} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">{busy===c.id?"Submitting…":"Submit application"}</button></>}</div>
   </article>)}</div>}
  </>:<>
   <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1">
    <button onClick={()=>setMineTab("applications")} className={"rounded-lg px-3 py-2.5 text-sm font-semibold "+(mineTab==="applications"?"bg-blue-50 text-blue-700":"text-slate-500")}>My applications <span className="ml-1 text-xs">{applications.length}</span></button>
    <button onClick={()=>setMineTab("accepted")} className={"rounded-lg px-3 py-2.5 text-sm font-semibold "+(mineTab==="accepted"?"bg-blue-50 text-blue-700":"text-slate-500")}>Accepted collabs <span className="ml-1 text-xs">{accepted.length}</span></button>
   </div>
   {mineTab==="applications"?(applications.length===0?<Empty title="No applications yet" body="Apply to campaigns from All collabs. Your application status will show here."/>:<div className="space-y-3">{applications.map(a=><article key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{a.campaign.brand.name}</p><h3 className="mt-1 break-words font-semibold text-slate-950">{a.campaign.title}</h3><p className="mt-2 line-clamp-2 text-sm text-slate-600">{a.pitch}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{statusLabel(a.status)}</span></div><p className="mt-3 text-xs text-slate-400">Applied {new Date(a.createdAt).toLocaleDateString("en-IN")}{a.proposedRate!=null?" · Proposed "+money(a.proposedRate):""}</p></article>)}</div>):(accepted.length===0?<Empty title="No accepted collaborations yet" body="When a brand accepts and your collaboration is created, it will appear here."/>:<div className="space-y-3">{accepted.map(c=><article key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{c.campaign.brand.name}</p><h3 className="mt-1 break-words font-semibold text-slate-950">{c.campaign.title}</h3><p className="mt-2 text-sm text-slate-600">{c.deliverables.filter(d=>d.status==="APPROVED").length}/{c.deliverables.length} deliverables approved · {c._count.messages} messages</p></div><span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{statusLabel(c.status)}</span></div><div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm font-semibold text-slate-900">{money(c.agreedAmount)}</span><Link href={"/dashboard/creator/collaborations/"+c.id} className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">Open workspace <ArrowRight size={15}/></Link></div></article>)}</div>)}
  </>}
  <section className="grid gap-3 sm:grid-cols-2">
   
   <Link href="/dashboard/creator/notifications" className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-blue-200"><div className="flex items-center gap-3"><Bell className="text-blue-600"/><div><p className="font-semibold text-slate-900">Notifications</p><p className="text-xs text-slate-500">{data.unreadNotifications} unread updates</p></div><ArrowRight className="ml-auto text-slate-400" size={16}/></div></Link>
  </section>
 </div>;
}
function Empty({title,body,actionHref,action}:{title:string;body:string;actionHref?:string;action?:string}){return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><p className="font-semibold text-slate-900">{title}</p><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">{body}</p>{actionHref&&action&&<Link href={actionHref} className="mt-4 inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">{action}</Link>}</div>}
