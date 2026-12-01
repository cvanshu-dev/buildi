"use client";

import { useCallback, useEffect, useState } from "react";

type Event = { id: string; action: string; message: string | null; createdAt: string };
type Data = { status: string; events: Event[] };

export function CollaborationLifecycle({ id, role }: { id: string; role: "BRAND" | "CREATOR" }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/collaborations/${id}/lifecycle`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Unable to load collaboration activity.");
    setData(body);
  }, [id]);

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Unable to load collaboration activity.")); }, [load]);

  async function send(payload: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/collaborations/${id}/lifecycle`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Action failed.");
      setNotice(success); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); }
    finally { setBusy(false); }
  }

  if (!data) return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">{error || "Loading collaboration activity…"}</section>;
  const active = data.status === "ACTIVE";
  const brand = role === "BRAND";

  return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Collaboration</p><h2 className="mt-1 text-lg font-semibold">Status & activity</h2></div>
      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{data.status.replaceAll("_", " ")}</span>
    </div>
    <div className="mt-5 flex flex-wrap gap-2">
      {brand && active && <button disabled={busy} onClick={() => void send({ action: "PAUSE" }, "Collaboration put on hold.")} className="rounded-full border px-4 py-2 text-sm">Put on hold</button>}
      {brand && data.status === "ON_HOLD" && <button disabled={busy} onClick={() => void send({ action: "RESUME" }, "Collaboration resumed.")} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Resume</button>}
      {!brand && active && <button disabled={busy} onClick={() => void send({ action: "REQUEST_COMPLETION" }, "Completion request sent to the brand.")} className="rounded-full border px-4 py-2 text-sm">Request completion</button>}
      {(brand || active) && !["COMPLETED", "CANCELLED"].includes(data.status) && <button disabled={busy} onClick={() => { if (window.confirm("Cancel this collaboration?")) void send({ action: "CANCEL", message: "Cancelled from collaboration workspace." }, "Collaboration cancelled."); }} className="rounded-full border border-red-300 px-4 py-2 text-sm text-red-700">Cancel</button>}
    </div>
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h3 className="font-medium">Activity history</h3>
      <div className="mt-3 space-y-2">{data.events.map(event => <div key={event.id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>{event.action.replaceAll("_", " ")}{event.message ? ` · ${event.message}` : ""}</span><time>{new Date(event.createdAt).toLocaleString("en-IN")}</time></div>)}</div>
      {data.events.length === 0 && <p className="mt-2 text-sm text-slate-500">No collaboration activity yet.</p>}
    </div>
    {(error || notice) && <p role="status" className={`mt-4 text-sm ${error ? "text-red-700" : "text-emerald-700"}`}>{error || notice}</p>}
  </section>;
}
