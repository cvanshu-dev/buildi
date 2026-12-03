import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import {
  decryptInstagramToken,
  encryptInstagramToken,
  InstagramApiError,
  InstagramConfigurationError,
  getInstagramConfigurationStatus,
  instagramGraphGet,
  isRecord,
  refreshInstagramToken,
} from "@/lib/instagram";
import { prisma } from "@/lib/prisma";

type InsightPoint = { date: string; value: number };
type InstagramMedia = {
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

const metricNames = [
  "reach",
  "profile_views",
  "accounts_engaged",
  "total_interactions",
] as const;

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function seriesFromPayload(payload: Record<string, unknown>): InsightPoint[] {
  if (!Array.isArray(payload.data)) return [];
  const metric = payload.data.find(isRecord);
  if (!metric || !Array.isArray(metric.values)) return [];
  return metric.values.flatMap((item) => {
    if (!isRecord(item)) return [];
    const value = numberValue(item.value);
    if (value === null) return [];
    const endTime = typeof item.end_time === "string" ? item.end_time : "";
    return [{
      date: endTime ? endTime.slice(0, 10) : "",
      value,
    }];
  });
}

function insightValues(payload: Record<string, unknown>) {
  const values = new Map<string, number>();
  if (!Array.isArray(payload.data)) return values;
  for (const item of payload.data) {
    if (!isRecord(item) || typeof item.name !== "string") continue;
    const entries = Array.isArray(item.values) ? item.values : [];
    const first = entries.find(isRecord);
    if (first) {
      const value = numberValue(first.value);
      if (value !== null) values.set(item.name, value);
    }
  }
  return values;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

async function getAccountMetric(
  instagramUserId: string,
  token: string,
  metric: string,
  since: string,
  until: string,
) {
  const payload = await instagramGraphGet(
    `${encodeURIComponent(instagramUserId)}/insights`,
    token,
    { metric, period: "day", since, until },
  );
  return seriesFromPayload(payload);
}

async function getMediaInsights(id: string, token: string) {
  const payload = await instagramGraphGet(
    `${encodeURIComponent(id)}/insights`,
    token,
    { metric: "reach,saved,shares,total_interactions" },
  );
  return insightValues(payload);
}

async function getRecentMedia(token: string): Promise<InstagramMedia[]> {
  const payload = await instagramGraphGet("me/media", token, {
    fields: "id,caption,media_type,media_url,permalink,timestamp,thumbnail_url,like_count,comments_count",
    limit: "12",
  });
  if (!Array.isArray(payload.data)) {
    throw new InstagramApiError("Instagram returned invalid media data.", 502, null);
  }
  const media = payload.data.filter(isRecord);
  const result: InstagramMedia[] = [];
  for (let index = 0; index < media.length; index += 4) {
    const batch = media.slice(index, index + 4);
    const batchResults = await Promise.all(batch.map(async (item) => {
      const id = typeof item.id === "string" ? item.id : "";
      if (!id) return null;
      try {
        const metrics = await getMediaInsights(id, token);
        return {
          id,
          caption: text(item.caption),
          mediaType: text(item.media_type) ?? "MEDIA",
          mediaUrl: text(item.media_url),
          permalink: text(item.permalink),
          timestamp: text(item.timestamp),
          thumbnailUrl: text(item.thumbnail_url),
          likes: numberValue(item.like_count),
          comments: numberValue(item.comments_count),
          reach: metrics.get("reach") ?? null,
          saves: metrics.get("saved") ?? null,
          shares: metrics.get("shares") ?? null,
          totalInteractions: metrics.get("total_interactions") ?? null,
          insightsAvailable: metrics.size > 0,
        } satisfies InstagramMedia;
      } catch (error) {
        if (error instanceof InstagramApiError && error.code === 190) throw error;
        if (error instanceof InstagramConfigurationError) throw error;
        return {
          id,
          caption: text(item.caption),
          mediaType: text(item.media_type) ?? "MEDIA",
          mediaUrl: text(item.media_url),
          permalink: text(item.permalink),
          timestamp: text(item.timestamp),
          thumbnailUrl: text(item.thumbnail_url),
          likes: numberValue(item.like_count),
          comments: numberValue(item.comments_count),
          reach: null,
          saves: null,
          shares: null,
          totalInteractions: null,
          insightsAvailable: false,
        } satisfies InstagramMedia;
      }
    }));
    result.push(...batchResults.filter((item): item is InstagramMedia => item !== null));
  }
  return result;
}

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Unauthorized.", 401);
  if (user.role !== "CREATOR") return errorResponse("Creator account required.", 403);

  const profile = await prisma.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!profile) return errorResponse("Creator profile not found.", 404);

  let account;
  try {
    account = await prisma.socialAccount.findUnique({
      where: {
        creatorProfileId_platform: {
          creatorProfileId: profile.id,
          platform: "INSTAGRAM",
        },
      },
      select: {
        id: true,
        handle: true,
        followers: true,
        source: true,
        instagramUserId: true,
        instagramAccessTokenEncrypted: true,
        instagramAccessTokenExpiresAt: true,
      },
    });
  } catch (error) {
    if (isRecord(error) && error.code === "P2022") {
      return errorResponse(
        "Instagram database migration is pending. Apply the committed migrations with npm run db:deploy, then reload this page.",
        503,
      );
    }
    throw error;
  }
  if (
    account?.source !== "INSTAGRAM_OAUTH" ||
    !account.instagramUserId ||
    !account.instagramAccessTokenEncrypted ||
    !account.instagramAccessTokenExpiresAt
  ) {
    const configuration = getInstagramConfigurationStatus();
    return NextResponse.json(
      {
        connected: false,
        configured: configuration.configured,
        missingConfiguration: configuration.missing,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  try {
    if (account.instagramAccessTokenExpiresAt.getTime() <= Date.now()) {
      return errorResponse("Instagram authorization expired. Reconnect your account.", 409);
    }
    let accessToken = decryptInstagramToken(account.instagramAccessTokenEncrypted);
    let expiresAt = account.instagramAccessTokenExpiresAt;
    if (expiresAt.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000) {
      const refreshed = await refreshInstagramToken(accessToken);
      accessToken = refreshed.accessToken;
      expiresAt = refreshed.expiresAt;
      await prisma.socialAccount.update({
        where: { id: account.id },
        data: {
          instagramAccessTokenEncrypted: encryptInstagramToken(accessToken),
          instagramAccessTokenExpiresAt: expiresAt,
        },
      });
    }

    const instagramProfile = await instagramGraphGet("me", accessToken, {
      fields: "username,followers_count,follows_count,media_count,account_type",
    });
    const handle = typeof instagramProfile.username === "string"
      ? instagramProfile.username
      : account.handle;
    const followers = numberValue(instagramProfile.followers_count);
    const follows = numberValue(instagramProfile.follows_count);
    const mediaCount = numberValue(instagramProfile.media_count);
    await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        handle,
        profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        ...(followers !== null ? { followers: Math.floor(followers) } : {}),
      },
    });

    const now = Math.floor(Date.now() / 1000);
    const since = String(now - 30 * 24 * 60 * 60);
    const until = String(now);
    const metricResults = await Promise.all(metricNames.map(async (metric) => {
      try {
        return [metric, await getAccountMetric(account.instagramUserId!, accessToken, metric, since, until)] as const;
      } catch (error) {
        if (error instanceof InstagramApiError && error.code === 190) throw error;
        if (error instanceof InstagramConfigurationError) throw error;
        return [metric, null] as const;
      }
    }));
    const insights: Record<string, InsightPoint[]> = {};
    const unavailableMetrics: string[] = [];
    for (const [metric, points] of metricResults) {
      if (points === null) unavailableMetrics.push(metric);
      else insights[metric] = points;
    }

    const media = await getRecentMedia(accessToken);
    return NextResponse.json(
      {
        connected: true,
        profile: {
          username: handle,
          profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
          followers: followers === null ? account.followers : Math.floor(followers),
          follows: follows === null ? null : Math.floor(follows),
          mediaCount: mediaCount === null ? null : Math.floor(mediaCount),
          accountType: text(instagramProfile.account_type),
        },
        insights,
        unavailableMetrics,
        media,
        fetchedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof InstagramApiError && error.code === 190) {
      return errorResponse("Instagram authorization expired or was revoked. Reconnect your account.", 409);
    }
    if (error instanceof InstagramConfigurationError) {
      return errorResponse("Instagram token encryption is not configured correctly.", 503);
    }
    if (error instanceof InstagramApiError) {
      return errorResponse("Instagram could not load analytics right now. Try again shortly.", 502);
    }
    console.error("Instagram analytics request failed.");
    return errorResponse("Unable to load Instagram analytics.", 500);
  }
}
