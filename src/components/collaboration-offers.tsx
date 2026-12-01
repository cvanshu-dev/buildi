"use client";

import { useCallback, useEffect, useState } from "react";

type OfferEvent = {
  id: string;
  action: string;
  actorId: string | null;
  message: string | null;
  createdAt: string;
  metadata: Record<string, unknown> | null;
};

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50";

export function CollaborationOffers({ collaborationId }: { collaborationId: string }) {
  const [offers, setOffers] = useState<OfferEvent[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [status, setStatus] = useState("");
  const [amount, setAmount] = useState("");
  const [scope, setScope] = useState("");
  const [deliverables, setDeliverables] = useState("");
  const [deadline, setDeadline] = useState("");
  const [revisions, setRevisions] = useState("1");
  const [usageRights, setUsageRights] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/collaborations/${collaborationId}/offers`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load offers.");
    setOffers(data.offers || []);
    setCurrentUserId(data.currentUserId || "");
    setStatus(data.status || "");
  }, [collaborationId]);

  useEffect(() => { void refresh().catch(cause => setError(cause instanceof Error ? cause.message : "Unable to load offers.")); }, [refresh]);

  const latestProposal = [...offers].reverse().find(event => event.action === "OFFER_PROPOSED");
  const latestAccepted = latestProposal && offers.some(event => event.action === "OFFER_ACCEPTED" && (event.metadata as Record<string, unknown> | null)?.proposalId === latestProposal.id);
  const latestDeclined = latestProposal && offers.some(event => event.action === "OFFER_DECLINED" && (event.metadata as Record<string, unknown> | null)?.proposalId === latestProposal.id);
  const latestSuperseded = latestProposal && offers.some(event => event.action === "OFFER_SUPERSEDED" && (event.metadata as Record<string, unknown> | null)?.proposalId === latestProposal.id);
  const proposal = latestProposal?.metadata || null;
  const canNegotiate = ["PENDING_START", "NEGOTIATING"].includes(status);

  async function act(payload: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/collaborations/${collaborationId}/offers`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Offer action failed.");
      setNotice(success);
      setExpanded(false);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Offer action failed.");
    } finally { setBusy(false); }
  }

  const money = (value: unknown) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Commercial terms</p><h2 className="mt-1 text-lg font-semibold text-slate-950">Offers & negotiation</h2><p className="mt-1 text-sm text-slate-500">Only an explicitly accepted offer locks the negotiated terms.</p></div>
        {canNegotiate && <button type="button" onClick={() => setExpanded(value => !value)} className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">{expanded ? "Close" : latestProposal ? "Make a counteroffer" : "Make an offer"}</button>}
      </div>
      {proposal && !latestSuperseded && (
        <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-blue-800">Latest proposal</span><span className="text-xs text-slate-500">{latestAccepted ? "Accepted by both" : latestDeclined ? "Declined" : "Awaiting response"}</span></div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{money(proposal.amount)}</p>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div><p className="text-xs text-slate-500">Scope</p><p className="mt-1 whitespace-pre-wrap text-slate-800">{String(proposal.scope || "")}</p></div>
            <div><p className="text-xs text-slate-500">Deliverables</p><p className="mt-1 whitespace-pre-wrap text-slate-800">{String(proposal.deliverables || "")}</p></div>
            <div><p className="text-xs text-slate-500">Deadline</p><p className="mt-1 text-slate-800">{proposal.deadline ? new Date(String(proposal.deadline)).toLocaleDateString("en-IN") : "To be agreed"}</p></div>
            <div><p className="text-xs text-slate-500">Revisions</p><p className="mt-1 text-slate-800">{String(proposal.revisions ?? 0)}</p></div>
            <div className="sm:col-span-2"><p className="text-xs text-slate-500">Usage rights</p><p className="mt-1 whitespace-pre-wrap text-slate-800">{String(proposal.usageRights || "")}</p></div>
          </div>
          {!latestAccepted && !latestDeclined && !latestSuperseded && latestProposal && latestProposal.actorId !== currentUserId && canNegotiate && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-100 pt-3">
              <button type="button" disabled={busy} onClick={() => void act({ action: "ACCEPT", proposalId: latestProposal.id }, "Offer accepted. The brand payment step is next.")} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Accept final offer</button>
              <button type="button" disabled={busy} onClick={() => void act({ action: "DECLINE", proposalId: latestProposal.id }, "Offer declined.")} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Decline</button>
            </div>
          )}
        </div>
      )}
      {status === "AWAITING_PAYMENT" && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-semibold text-amber-950">Both parties accepted the offer</p><p className="mt-1 text-sm text-amber-900">Payment collection is not connected yet. Keep the campaign locked until Buildin enables a payment method, verifies the received funds and approves activation.</p></div>}
      {status === "ACTIVE" && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Payment verified and campaign activated by Buildin.</p>}
      {expanded && canNegotiate && (
        <form className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void act({ action: "PROPOSE", amount: Number(amount), scope, deliverables, deadline: deadline ? new Date(deadline).toISOString() : null, revisions: Number(revisions), usageRights }, "Offer sent to the other party."); }}>
          <label className="text-sm font-medium text-slate-700">Final price (INR)<input required type="number" min="1" step="1" value={amount} onChange={event => setAmount(event.target.value)} className={field + " mt-1"} placeholder="15000" /></label>
          <label className="text-sm font-medium text-slate-700">Delivery deadline<input type="date" value={deadline} onChange={event => setDeadline(event.target.value)} className={field + " mt-1"} /></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Scope of work<textarea required minLength={10} maxLength={5000} rows={3} value={scope} onChange={event => setScope(event.target.value)} className={field + " mt-1"} placeholder="Describe what the creator is expected to do." /></label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Deliverables<textarea required minLength={3} maxLength={2000} rows={2} value={deliverables} onChange={event => setDeliverables(event.target.value)} className={field + " mt-1"} placeholder="e.g. 2 Instagram reels, 3 stories, raw files…" /></label>
          <label className="text-sm font-medium text-slate-700">Included revisions<input type="number" min="0" max="20" value={revisions} onChange={event => setRevisions(event.target.value)} className={field + " mt-1"} /></label>
          <label className="text-sm font-medium text-slate-700">Usage rights<textarea required minLength={3} maxLength={2000} rows={2} value={usageRights} onChange={event => setUsageRights(event.target.value)} className={field + " mt-1"} placeholder="Platforms, duration, paid ads, whitelisting, exclusivity…" /></label>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setExpanded(false)} className="rounded-full border border-slate-300 px-4 py-2 text-sm">Cancel</button><button disabled={busy} className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Sending…" : "Send offer"}</button></div>
        </form>
      )}
      {offers.length > 1 && <details className="mt-4"><summary className="cursor-pointer text-sm font-medium text-slate-600">View negotiation history ({offers.length} events)</summary><div className="mt-3 space-y-2">{offers.map(event => <div key={event.id} className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><span className="font-semibold text-slate-800">{event.action.replaceAll("_", " ")}</span> · {new Date(event.createdAt).toLocaleString("en-IN")}</div>)}</div></details>}
      {(error || notice) && <p role="status" className={`mt-3 text-sm ${error ? "text-red-700" : "text-emerald-700"}`}>{error || notice}</p>}
    </section>
  );
}
