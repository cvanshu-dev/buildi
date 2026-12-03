import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import {
  encryptInstagramToken,
  exchangeForLongLivedToken,
  getInstagramConfiguration,
  instagramGraphGet,
  isRecord,
  readInstagramJson,
  requiredString,
} from "@/lib/instagram";
import { prisma } from "@/lib/prisma";

const stateCookie = "instagram_oauth_state";

function redirectToAnalytics(request: Request, result: string) {
  const url = new URLSearchParams();
  if (result === "connected") {
    url.set("instagram_connected", "1");
  } else {
    url.set("instagram_error", result);
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: `/dashboard/creator/analytics?${url.toString()}` },
  });
  response.cookies.set(stateCookie, "", {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/instagram/callback",
    maxAge: 0,
  });
  return response;
}

function isUniqueConstraintError(error: unknown) {
  return isRecord(error) && error.code === "P2002";
}

export async function GET(request: Request) {
  const currentUrl = new URL(request.url);
  const cookieJar = await cookies();
  const expectedState = cookieJar.get(stateCookie)?.value;
  const returnedState = currentUrl.searchParams.get("state");
  const validState =
    expectedState &&
    returnedState &&
    expectedState.length === returnedState.length &&
    timingSafeEqual(Buffer.from(expectedState), Buffer.from(returnedState));
  if (!validState) return redirectToAnalytics(request, "state");

  const user = await getCurrentUser();
  if (!user) {
    const response = new NextResponse(null, {
      status: 303,
      headers: { Location: "/sign-in?redirectTo=%2Fdashboard%2Fcreator%2Fanalytics" },
    });
    response.cookies.set(stateCookie, "", {
      httpOnly: true,
      secure: currentUrl.protocol === "https:",
      sameSite: "lax",
      path: "/api/instagram/callback",
      maxAge: 0,
    });
    return response;
  }
  if (user.role !== "CREATOR") return redirectToAnalytics(request, "profile");

  if (currentUrl.searchParams.has("error")) {
    return redirectToAnalytics(request, "access_denied");
  }

  const code = currentUrl.searchParams.get("code");
  if (!code) return redirectToAnalytics(request, "connection");

  try {
    const { appId, appSecret, redirectUri } = getInstagramConfiguration();
    const shortTokenResponse = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
      }),
      cache: "no-store",
    });
    const shortTokenData = await readInstagramJson(shortTokenResponse);
    const shortLivedToken = requiredString(shortTokenData.access_token, "an access token");
    const instagramUserId = String(shortTokenData.user_id ?? "");
    if (!/^\d+$/.test(instagramUserId)) {
      throw new Error("Instagram did not return an account ID.");
    }

    const longTokenData = await exchangeForLongLivedToken(shortLivedToken, appSecret);
    const accessToken = requiredString(longTokenData.access_token, "a long-lived access token");
    const expiresIn = longTokenData.expires_in;
    if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new Error("Instagram returned an invalid token expiry.");
    }
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    const instagramProfile = await instagramGraphGet(
      "me",
      accessToken,
      {
        fields: "username,followers_count,media_count,account_type",
      },
    );
    const handle = requiredString(instagramProfile.username, "a username");
    const profile = await prisma.creatorProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!profile) return redirectToAnalytics(request, "profile");

    await prisma.socialAccount.upsert({
      where: {
        creatorProfileId_platform: {
          creatorProfileId: profile.id,
          platform: "INSTAGRAM",
        },
      },
      create: {
        creatorProfileId: profile.id,
        platform: "INSTAGRAM",
        handle,
        profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        followers: typeof instagramProfile.followers_count === "number"
          ? Math.floor(instagramProfile.followers_count)
          : null,
        source: "INSTAGRAM_OAUTH",
        instagramUserId,
        instagramAccessTokenEncrypted: encryptInstagramToken(accessToken),
        instagramAccessTokenExpiresAt: expiresAt,
      },
      update: {
        handle,
        profileUrl: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        followers: typeof instagramProfile.followers_count === "number"
          ? Math.floor(instagramProfile.followers_count)
          : null,
        source: "INSTAGRAM_OAUTH",
        instagramUserId,
        instagramAccessTokenEncrypted: encryptInstagramToken(accessToken),
        instagramAccessTokenExpiresAt: expiresAt,
      },
    });
    return redirectToAnalytics(request, "connected");
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return redirectToAnalytics(request, "account_in_use");
    }
    console.error("Instagram OAuth callback failed.", {
      type: error instanceof Error ? error.name : "UnknownError",
      ...(isRecord(error) && typeof error.status === "number" ? { status: error.status } : {}),
      ...(isRecord(error) && typeof error.code === "number" ? { code: error.code } : {}),
    });
    return redirectToAnalytics(request, "connection");
  }
}
