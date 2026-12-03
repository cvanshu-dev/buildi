import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (user.role !== "CREATOR") {
    return NextResponse.json({ error: "Creator account required." }, { status: 403 });
  }

  const profile = await prisma.creatorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!profile) return NextResponse.json({ error: "Creator profile not found." }, { status: 404 });

  const deleted = await prisma.socialAccount.deleteMany({
    where: {
      creatorProfileId: profile.id,
      platform: "INSTAGRAM",
      source: "INSTAGRAM_OAUTH",
    },
  });
  if (!deleted.count) {
    return NextResponse.json({ error: "No connected Instagram account was found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
