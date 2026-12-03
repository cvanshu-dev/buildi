import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { getInstagramConfiguration } from "@/lib/instagram";
import { prisma } from "@/lib/prisma";

const stateCookie = "instagram_oauth_state";

function redirectToPath(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

function analyticsPath(error: string) {
  return `/dashboard/creator/analytics?instagram_error=${encodeURIComponent(error)}`;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return redirectToPath("/sign-in?redirectTo=%2Fdashboard%2Fcreator%2Fanalytics");
  }
  if (user.role !== "CREATOR") {
    return redirectToPath("/dashboard");
  }

  const profile = await prisma.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!profile) {
    return redirectToPath(analyticsPath("profile"));
  }

  let configuration: ReturnType<typeof getInstagramConfiguration>;
  try {
    configuration = getInstagramConfiguration();
  } catch {
    return redirectToPath(analyticsPath("configuration"));
  }

  const state = randomBytes(32).toString("hex");
  const authorizationUrl = new URL("https://www.instagram.com/oauth/authorize");
  authorizationUrl.searchParams.set("client_id", configuration.appId);
  authorizationUrl.searchParams.set("redirect_uri", configuration.redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set(
    "scope",
    "instagram_business_basic,instagram_business_manage_insights",
  );
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("enable_fb_login", "0");

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(stateCookie, state, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/instagram/callback",
    maxAge: 600,
  });
  return response;
}
