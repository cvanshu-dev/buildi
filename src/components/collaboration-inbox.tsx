"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, MessageCircle, Search } from "lucide-react";
import { CollaborationMessages } from "@/components/collaboration-messages";
import { CollaborationOffers } from "@/components/collaboration-offers";

export type InboxConversation = {
  id: string;
  partnerName: string;
  campaignTitle: string;
  status: string;
  agreedAmount: number | null;
  updatedAt?: string;
  messageCount?: number;
};

export function CollaborationInbox({ conversations, role }: { conversations: InboxConversation[]; role: "brand" | "creator" }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const selected = conversations.find(item => item.id === selectedId) ?? null;
  const filtered = useMemo(() => conversations.filter(item => (item.partnerName + " " + item.campaignTitle).toLowerCase().includes(query.toLowerCase())), [conversations, query]);
  const money = (amount: number | null) => amount == null ? "Price not agreed" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
  const label = (status: string) => status === "PENDING_START" ? "Negotiating" : status.replaceAll("_", " ").toLowerCase().replace(/^./, x => x.toUpperCase());

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="grid min-h-[min(76vh,820px)] md:grid-cols-[320px_minmax(0,1fr)]">
      <aside className={selected ? "hidden border-r border-slate-200 md:flex md:flex-col" : "flex flex-col border-r border-slate-200"}>
        <div className="border-b border-slate-100 p-4">
          <h2 className="text-lg font-semibold text-slate-950">Messages</h2>
          <p className="mt-1 text-xs text-slate-500">{conversations.length} collaboration conversations</p>
          <label className="mt-4 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.map(item => <button key={item.id} onClick={() => setSelectedId(item.id)} className={"flex w-full items-center gap-3 border-b border-slate-100 p-4 text-left transition hover:bg-slate-50 " + (selectedId === item.id ? "bg-blue-50" : "")}>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-900 text-sm font-semibold text-white">{item.partnerName.trim().slice(0, 1).toUpperCase() || "B"}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-slate-900">{item.partnerName}</span><span className="shrink-0 text-[10px] text-slate-400">{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}</span></span>
              <span className="mt-1 block truncate text-xs text-slate-500">{item.campaignTitle}</span>
              <span className="mt-1 block truncate text-xs text-slate-400">{label(item.status)} · {money(item.agreedAmount)}</span>
            </span>
          </button>)}
          {filtered.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No conversations match your search.</p>}
        </div>
      </aside>
      <div className={selected ? "flex min-w-0 flex-col" : "hidden min-w-0 flex-col md:flex"}>
        {selected ? <>
          <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
            <button type="button" onClick={() => setSelectedId(null)} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-slate-100 md:hidden" aria-label="Back to conversations"><ArrowLeft size={19}/></button>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-900 text-sm font-semibold text-white">{selected.partnerName.trim().slice(0, 1).toUpperCase() || "B"}</span>
            <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold text-slate-950">{selected.partnerName}</h3><p className="truncate text-xs text-slate-500">{selected.campaignTitle}</p></div>
            <span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600 sm:inline-flex">{label(selected.status)}</span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 p-3 sm:p-5">
            <div className="mb-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Collaboration deal</p><p className="mt-1 text-sm font-semibold text-slate-900">{money(selected.agreedAmount)}</p></div><p className="text-xs text-slate-500">{role === "brand" ? "Brand ↔ Creator" : "Creator ↔ Brand"}</p></div>
            </div>
            <div className="space-y-3"><CollaborationOffers collaborationId={selected.id}/><CollaborationMessages collaborationId={selected.id} disabled={["CANCELLED","COMPLETED"].includes(selected.status)}/></div>
          </div>
        </> : <div className="grid flex-1 place-items-center p-8 text-center"><div><span className="mx-auto grid size-16 place-items-center rounded-full bg-slate-100 text-slate-500"><MessageCircle size={27}/></span><h3 className="mt-4 font-semibold text-slate-900">Your collaboration inbox</h3><p className="mt-1 max-w-xs text-sm text-slate-500">Choose a conversation to discuss the campaign, negotiate terms and share files.</p></div></div>}
      </div>
    </div>
  </section>;
}
