"use client";

import { useEffect, useMemo, useState } from "react";

type Campaign = {
  id: string;
  title: string;
  brief: string;
  categories: string[];
  platforms: string[];
  location: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  applicationDeadline: string | null;
  startDate: string | null;
  endDate: string | null;
  slots: number;
  _count: { applications: number };
  brand: { name: string; industry: string | null; city: string | null; state?: string | null };
};

type Application = { campaign: { id: string }; status: string };

const money = (value: number | null) =>
  value == null
    ? "Not specified"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(value);

export function CreatorDiscoverWorkspace() {
  const [items, setItems] = useState<Campaign[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [pitches, setPitches] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [campaignResponse, overviewResponse] = await Promise.all([
          fetch("/api/campaigns", { cache: "no-store" }),
          fetch("/api/creator/overview", { cache: "no-store" }),
        ]);
        const [campaignData, overviewData] = await Promise.all([
          campaignResponse.json(),
          overviewResponse.json(),
        ]);

        if (!campaignResponse.ok) {
          throw new Error(campaignData.error || "Unable to load campaigns.");
        }
        if (!overviewResponse.ok) {
          throw new Error(overviewData.error || "Unable to load your application history.");
        }

        if (active) {
          setItems(campaignData.campaigns || []);
          setApplications(overviewData.applications || []);
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "Unable to load campaigns.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(items.flatMap((item) => item.categories))).sort(),
    [items],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      const searchable = [
        item.title,
        item.brief,
        item.brand.name,
        item.brand.industry || "",
        item.location || "",
      ]
        .join(" ")
        .toLowerCase();
      const matchesTerm = !term || searchable.includes(term);
      return matchesTerm && (category === "ALL" || item.categories.includes(category));
    });
  }, [items, query, category]);

  const applied = useMemo(
    () => new Map(applications.map((application) => [application.campaign.id, application.status])),
    [applications],
  );

  async function apply(id: string) {
    setBusy(id);
    setError("");
    setNotice("");

    const pitch = (pitches[id] || "").trim();
    const rateText = rates[id]?.trim() || "";

    if (pitch.length < 20) {
      setError("Your pitch must contain at least 20 characters.");
      setBusy("");
      return;
    }
    if (rateText && (!/^\d+$/.test(rateText) || Number(rateText) < 0)) {
      setError("Enter a valid proposed rate in INR.");
      setBusy("");
      return;
    }

    try {
      const response = await fetch("/api/campaigns/" + id + "/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pitch,
          ...(rateText ? { proposedRate: Number(rateText) } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Application failed.");

      setApplications((current) => [{ campaign: { id }, status: "SUBMITTED" }, ...current]);
      setNotice("Application submitted successfully.");
      setPitches((current) => ({ ...current, [id]: "" }));
      setRates((current) => ({ ...current, [id]: "" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Application failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Find your next collaboration</p>
          <p className="mt-1 text-sm leading-5 text-slate-500">
            Explore open opportunities from brands and apply with a tailored pitch.
          </p>
        </div>
        <p className="shrink-0 text-sm font-medium text-slate-500">
          <span className="text-lg font-semibold text-slate-900">{filtered.length}</span>{" "}
          {filtered.length === 1 ? "campaign" : "campaigns"}
        </p>
      </div>

      <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_240px]">
        <label className="min-w-0">
          <span className="sr-only">Search campaigns</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search campaign, brand, brief or location"
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
          />
        </label>
        <label className="min-w-0">
          <span className="sr-only">Filter by category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
          >
            <option value="ALL">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      {(error || notice) && (
        <p
          role="status"
          className={`rounded-xl border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}
        >
          {error || notice}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
              <div className="h-3 w-28 rounded bg-slate-100" />
              <div className="mt-3 h-6 w-2/3 rounded bg-slate-100" />
              <div className="mt-5 h-16 rounded bg-slate-100" />
              <div className="mt-5 h-20 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <p className="font-semibold text-slate-900">
            {items.length === 0 ? "No campaigns available yet" : "No matching campaigns"}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            {items.length === 0
              ? "When brands publish opportunities that are open for applications, they will appear here."
              : "Try a different search term or choose another category filter."}
          </p>
          {(query || category !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("ALL");
              }}
              className="mt-4 rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {filtered.map((campaign) => {
            const status = applied.get(campaign.id);
            const remaining = Math.max(0, campaign.slots - campaign._count.applications);
            const location =
              campaign.location ||
              [campaign.brand.city, campaign.brand.state].filter(Boolean).join(", ") ||
              "Remote";

            return (
              <article
                key={campaign.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.025] transition hover:border-slate-300 hover:shadow-md"
              >
                <div className="min-w-0 p-5 sm:p-6">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold uppercase tracking-wide text-blue-700">
                        {campaign.brand.name}
                        {campaign.brand.industry ? ` · ${campaign.brand.industry}` : ""}
                      </p>
                      <h2 className="mt-2 break-words text-lg font-semibold leading-6 text-slate-950">
                        {campaign.title}
                      </h2>
                    </div>
                    {status && (
                      <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
                        {status.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 line-clamp-4 whitespace-pre-line break-words text-sm leading-6 text-slate-600">
                    {campaign.brief}
                  </p>

                  {campaign.categories.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {campaign.categories.map((item) => (
                        <span
                          key={item}
                          className="max-w-full break-words rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}

                  <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl bg-slate-50 p-4 text-sm">
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Budget range</dt>
                      <dd className="mt-1 break-words font-semibold text-slate-900">
                        {money(campaign.budgetMin)} – {money(campaign.budgetMax)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Open slots</dt>
                      <dd className="mt-1 font-semibold text-slate-900">
                        {remaining} of {campaign.slots}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Platforms</dt>
                      <dd className="mt-1 break-words font-medium text-slate-800">
                        {campaign.platforms.length ? campaign.platforms.join(", ") : "Flexible"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Location</dt>
                      <dd className="mt-1 break-words font-medium text-slate-800">{location}</dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-xs text-slate-500">Application deadline</dt>
                      <dd className="mt-1 font-medium text-slate-800">
                        {campaign.applicationDeadline
                          ? new Date(campaign.applicationDeadline).toLocaleDateString("en-IN")
                          : "Not specified"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-auto border-t border-slate-100 bg-slate-50/60 p-5 sm:p-6">
                  {status ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-slate-600">
                        You have already applied. Track the decision in your applications.
                      </p>
                      <span className="text-xs font-semibold text-blue-700">Application sent</span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <label className="block text-xs font-semibold text-slate-700">
                        Your pitch <span className="font-normal text-slate-500">(minimum 20 characters)</span>
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={pitches[campaign.id] || ""}
                          onChange={(event) =>
                            setPitches((current) => ({ ...current, [campaign.id]: event.target.value }))
                          }
                          placeholder="Explain why you fit this campaign and what you can deliver…"
                          className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700">
                        Proposed rate in INR <span className="font-normal text-slate-500">(optional)</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={rates[campaign.id] || ""}
                          onChange={(event) =>
                            setRates((current) => ({ ...current, [campaign.id]: event.target.value }))
                          }
                          placeholder="e.g. 5000"
                          className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy === campaign.id}
                        onClick={() => void apply(campaign.id)}
                        className="inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        {busy === campaign.id ? "Submitting…" : "Submit application"}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
