"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { BarChart3, ExternalLink, RefreshCw, Unlink } from "lucide-react";

type InsightPoint = { date: string; value: number };
type InstagramPost = {
  id: string;
  caption: string | null;
  mediaType: string;
  mediaUrl: string | null;
  permalink: string | null;
  timestamp: string | null;
  thumbnailUrl: string | null;
  likes: number | null;
  comments: number | null;
  reach: number | null;
  saves: number | null;
  shares: number | null;
  totalInteractions: number | null;
  insightsAvailable: boolean;
};
type AnalyticsData = {
  connected: true;
  profile: {
    username: string;
    profileUrl: string;
    followers: number | null;
    follows: number | null;
    mediaCount: number | null;
    accountType: string | null;
  };
  insights: Record<string, InsightPoint[]>;
  unavailableMetrics: string[];
  media: InstagramPost[];
  fetchedAt: string;
};
type AnalyticsResponse = {
  connected: boolean;
  configured?: boolean;
  missingConfiguration?: string[];
  error?: string;
} & Partial<AnalyticsData>;

const formatNumber = (value: number | null | undefined) =>
  value == null ? "—" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

const sum = (points: InsightPoint[] | undefined) =>
  (points ?? []).reduce((total, point) => total + point.value, 0);

const connectionMessages: Record<string, string> = {
  state: "Instagram rejected the connection state. Please start the connection again.",
  access_denied: "Instagram access was cancelled. No account was connected.",
  connection: "Instagram could not complete the connection. Check the Meta app settings, redirect URI and requested permissions.",
  account_in_use: "This Instagram account is already linked to another creator profile.",
  configuration: "Instagram isn’t configured. Set INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_REDIRECT_URI and a valid 32-byte base64 INSTAGRAM_TOKEN_ENCRYPTION_KEY, then register that exact callback URI in Meta.",
  profile: "A creator profile is required before connecting Instagram.",
};

export function InstagramAnalyticsWorkspace() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [configured, setConfigured] = useState(true);
  const [missingConfiguration, setMissingConfiguration] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/instagram/analytics", { cache: "no-store" });
      const result = (await response.json()) as AnalyticsResponse;
      if (!response.ok) throw new Error(result.error ?? "Unable to load Instagram analytics.");
      setConfigured(result.configured ?? true);
      setMissingConfiguration(result.missingConfiguration ?? []);
      setData(result.connected ? result as AnalyticsData : null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load Instagram analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get("instagram_error");
    if (errorCode) setNotice(connectionMessages[errorCode] ?? "Instagram could not complete the connection.");
    if (params.get("instagram_connected") === "1") {
      setNotice("Instagram connected. Your account insights are loading.");
    }
    if (errorCode || params.has("instagram_connected")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
    void load();
  }, [load]);

  async function disconnect() {
    if (!window.confirm("Disconnect Instagram and remove its synced profile from Buildin?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/instagram/account", { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to disconnect Instagram.");
      setData(null);
      setNotice("Instagram was disconnected.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to disconnect Instagram.");
    } finally {
      setBusy(false);
    }
  }

  const reachSeries = useMemo(() => data?.insights.reach ?? [], [data]);
  const reachTotal = sum(data?.insights.reach);
  const interactions = sum(data?.insights.total_interactions);
  const profileViews = sum(data?.insights.profile_views);
  const accountsEngaged = sum(data?.insights.accounts_engaged);
  const postReach = (data?.media ?? []).reduce((total, post) => total + (post.reach ?? 0), 0);
  const postInteractions = (data?.media ?? []).reduce((total, post) => total + (post.totalInteractions ?? 0), 0);
  const engagementRate = postReach > 0 ? (postInteractions / postReach) * 100 : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {(notice || error) && (
        <p role="status" className={`rounded-xl border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-blue-200 bg-blue-50 text-blue-800"}`}>
          {error || notice}
        </p>
      )}

      {loading ? (
        <div className="animate-pulse space-y-4">
          <div className="h-36 rounded-2xl bg-slate-200" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="h-28 rounded-2xl bg-slate-200" />)}</div>
          <div className="h-72 rounded-2xl bg-slate-200" />
        </div>
      ) : error && !data ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold text-slate-950">Analytics couldn’t load</h2>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => void load()} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Try again</button>
            <a href="/api/instagram/connect" className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">Reconnect Instagram</a>
          </div>
        </section>
      ) : !data ? (
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
          <div className="bg-gradient-to-br from-fuchsia-50 via-white to-orange-50 p-6 sm:p-10">
            <div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-600 via-pink-600 to-orange-500 text-white shadow-lg shadow-pink-500/20"><BarChart3 size={25} /></div>
            <p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-fuchsia-700">Instagram insights</p>
            <h2 className="mt-2 max-w-2xl text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Connect your professional account to see how your content performs.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Authorize Buildin through Instagram’s official login. Your password is never shared with Buildin, and you can disconnect at any time.</p>
            {configured ? (
              <a href="/api/instagram/connect" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800">Connect Instagram <ExternalLink size={16} /></a>
            ) : (
              <div className="mt-6 max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p>Instagram integration needs server configuration before it can connect.</p>
                {missingConfiguration.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">{missingConfiguration.map((item) => <li key={item}>{item}</li>)}</ul>}
                <p className="mt-2">Set these in the server&apos;s .env, restart Next.js, and register the exact redirect URI in Meta.</p>
              </div>
            )}
            <p className="mt-4 text-xs leading-5 text-slate-500">Instagram Business Login requires an Instagram professional (Creator or Business) account. Personal accounts aren’t supported by Meta’s insights API.</p>
          </div>
        </section>
      ) : (
        <>
          <section className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="flex min-w-0 items-center gap-4">
              <div className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-fuchsia-600 via-pink-600 to-orange-500 text-lg font-bold text-white">{data.profile.username.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-fuchsia-700">Connected Instagram account</p>
                <a href={data.profile.profileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xl font-bold text-slate-950 hover:text-fuchsia-700">@{data.profile.username}<ExternalLink size={14} /></a>
                <p className="mt-1 text-xs text-slate-500">{data.profile.accountType?.replaceAll("_", " ") ?? "Professional account"} · Updated {new Date(data.fetchedAt).toLocaleString("en-IN")}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh</button>
              <button onClick={() => void disconnect()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-600 hover:border-red-200 hover:text-red-700 disabled:opacity-50"><Unlink size={15} /> Disconnect</button>
            </div>
          </section>

          {data.unavailableMetrics.length > 0 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Meta didn’t provide these insights for this account or permission set: {data.unavailableMetrics.join(", ").replaceAll("_", " ")}. Other available metrics are shown below.
            </p>
          )}

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <MetricCard label="Followers" value={formatNumber(data.profile.followers)} detail="Current account audience" />
            <MetricCard label="Following" value={formatNumber(data.profile.follows)} detail="Accounts followed by this profile" />
            <MetricCard label="Reach · daily total" value={formatNumber(reachTotal)} detail="Sum of daily reach over 30 days; viewers may recur across days" />
            <MetricCard label="Interactions · 30 days" value={formatNumber(interactions)} detail="Likes, comments, saves, shares and other interactions" />
            <MetricCard label="Profile views · 30 days" value={formatNumber(profileViews)} detail="Views reported by Instagram" />
            <MetricCard label="Accounts engaged · 30 days" value={formatNumber(accountsEngaged)} detail="Daily total; an account may appear on multiple days" />
            <MetricCard label="Post engagement by reach" value={engagementRate === null ? "—" : `${engagementRate.toFixed(2)}%`} detail={engagementRate === null ? "Not available without post reach and interaction insights" : "Recent posts: interactions ÷ reach"} />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><h2 className="text-lg font-bold text-slate-950">Reach over time</h2><p className="mt-1 text-sm text-slate-500">Daily account reach reported by Instagram for the last 30 days.</p></div>
              <span className="text-xs text-slate-400">{reachSeries.length} data points</span>
            </div>
            {reachSeries.length ? <ReachChart points={reachSeries} /> : <div className="mt-5 grid h-48 place-items-center rounded-xl bg-slate-50 text-sm text-slate-500">No daily reach data is available yet.</div>}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 p-4 sm:p-6">
              <div><h2 className="text-lg font-bold text-slate-950">Recent content</h2><p className="mt-1 text-sm text-slate-500">Latest {data.media.length} posts and reels. Post insights depend on content type and Meta permissions.</p></div>
              <span className="text-xs text-slate-400">{formatNumber(data.profile.mediaCount)} posts on Instagram</span>
            </div>
            {data.media.length ? (
              <div className="divide-y divide-slate-100">
                {data.media.map((post) => <PostRow key={post.id} post={post} followers={data.profile.followers} />)}
              </div>
            ) : <p className="p-8 text-center text-sm text-slate-500">Instagram didn’t return any recent posts for this account.</p>}
          </section>
          <p className="px-1 text-xs leading-5 text-slate-500">Insights are fetched directly from Meta when this page loads. Daily reach values can overlap between days and should not be read as unique monthly reach. Buildin does not scrape Instagram or estimate unavailable metrics.</p>
        </>
      )}
    </div>
  );
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
    <p className="mt-3 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
    <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
  </article>;
}

function ReachChart({ points }: { points: InsightPoint[] }) {
  const width = 900;
  const height = 220;
  const padding = 16;
  const max = Math.max(1, ...points.map((point) => point.value));
  const line = points.map((point, index) => {
    const x = padding + (index / Math.max(points.length - 1, 1)) * (width - padding * 2);
    const y = height - padding - (point.value / max) * (height - padding * 2);
    return `${index === 0 ? "M" : "L"}${x},${y}`;
  }).join(" ");
  return <div className="mt-5 overflow-hidden">
    <svg role="img" aria-label="Daily Instagram reach for the last 30 days" viewBox={`0 0 ${width} ${height}`} className="h-48 w-full">
      <title>Daily Instagram reach for the last 30 days</title>
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e2e8f0" />
      <line x1={padding} y1={height / 2} x2={width - padding} y2={height / 2} stroke="#f1f5f9" />
      <path d={line} fill="none" stroke="#d946ef" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((point, index) => {
        const x = padding + (index / Math.max(points.length - 1, 1)) * (width - padding * 2);
        const y = height - padding - (point.value / max) * (height - padding * 2);
        return <circle key={`${point.date}-${index}`} cx={x} cy={y} r="3" fill="#c026d3"><title>{point.date}: {formatNumber(point.value)}</title></circle>;
      })}
    </svg>
    <div className="flex justify-between px-1 text-[11px] text-slate-400"><span>{points[0]?.date}</span><span>{points.at(-1)?.date}</span></div>
  </div>;
}

function PostRow({ post, followers }: { post: InstagramPost; followers: number | null }) {
  const mediaEngagement = post.likes !== null || post.comments !== null
    ? (post.likes ?? 0) + (post.comments ?? 0)
    : null;
  const followerRate = mediaEngagement !== null && followers
    ? `${((mediaEngagement / followers) * 100).toFixed(2)}%`
    : "—";
  const image = post.thumbnailUrl ?? post.mediaUrl;
  return <article className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
    {image ? <Image src={image} alt="" width={80} height={80} unoptimized className="h-20 w-20 shrink-0 rounded-xl bg-slate-100 object-cover" /> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-semibold text-slate-500">{post.mediaType.replaceAll("_", " ")}</div>}
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{post.mediaType.replaceAll("_", " ")}</p>
        {post.timestamp && <time className="text-xs text-slate-400" dateTime={post.timestamp}>{new Date(post.timestamp).toLocaleDateString("en-IN")}</time>}
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-slate-700">{post.caption?.trim() || "No caption"}</p>
      {post.permalink && <a href={post.permalink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-fuchsia-700 hover:text-fuchsia-900">Open post <ExternalLink size={12} /></a>}
      {!post.insightsAvailable && <p className="mt-1 text-xs text-amber-700">Post insights unavailable for this content.</p>}
    </div>
    <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-xs sm:min-w-48">
      <span className="text-slate-500">Likes / comments</span><span className="text-right font-semibold text-slate-800">{formatNumber(post.likes)} / {formatNumber(post.comments)}</span>
      <span className="text-slate-500">Reach / interactions</span><span className="text-right font-semibold text-slate-800">{formatNumber(post.reach)} / {formatNumber(post.totalInteractions)}</span>
      <span className="text-slate-500">Saves / shares</span><span className="text-right font-semibold text-slate-800">{formatNumber(post.saves)} / {formatNumber(post.shares)}</span>
      <span className="text-slate-500">Likes + comments / followers</span><span className="text-right font-semibold text-slate-800">{followerRate}</span>
    </div>
  </article>;
}
