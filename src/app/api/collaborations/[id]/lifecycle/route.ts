import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

const actionSchema = z.object({
  action: z.enum(["PAUSE", "RESUME", "REQUEST_COMPLETION", "COMPLETE", "CANCEL"]),
  message: z.string().trim().max(1000).optional(),
});

async function participant(id: string, userId: string) {
  return prisma.collaboration.findFirst({
    where: { id, OR: [
      { creatorProfile: { userId } },
      { campaign: { brand: { members: { some: { userId } } } } },
    ] },
    select: {
      id: true, status: true, creatorProfile: { select: { userId: true } },
      campaign: { select: { title: true, brand: { select: { members: { select: { userId: true } } } } } },
    },
  });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const collab = await participant(id, user.id);
  if (!collab) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });
  const events = await prisma.collaborationEvent.findMany({
    where: { collaborationId: id }, orderBy: { createdAt: "desc" }, take: 40,
  });
  return NextResponse.json({ status: collab.status, events });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid action." }, { status: 400 });
  const collab = await participant(id, user.id);
  if (!collab) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });

  const isCreator = collab.creatorProfile.userId === user.id;
  const { action, message } = parsed.data;
  const brandRecipients = [...new Set(collab.campaign.brand.members.map(m => m.userId))].filter(x => x !== user.id);

  try {
    const result = await prisma.$transaction(async tx => {
      if (action === "REQUEST_COMPLETION") {
        if (!isCreator) throw new Error("CREATOR_ONLY");
        if (collab.status !== "ACTIVE") throw new Error("INVALID_TRANSITION");
        await tx.collaborationEvent.create({ data: { collaborationId: id, actorId: user.id, action, message: message ?? null } });
        if (brandRecipients.length) await tx.notification.createMany({ data: brandRecipients.map(userId => ({
          userId, type: "COMPLETION_REQUESTED", title: "Completion requested",
          body: `${user.name} requested completion of ${collab.campaign.title}.`,
          href: `/dashboard/brand/collaborations/${id}`,
        })) });
        return { requested: true };
      }

      if (isCreator && action !== "CANCEL") throw new Error("BRAND_ONLY");
      const allowed: Record<string, string[]> = {
        PAUSE: ["ACTIVE"], RESUME: ["ON_HOLD"], COMPLETE: ["ACTIVE"],
        CANCEL: ["PENDING_START", "NEGOTIATING", "AWAITING_PAYMENT", "ACTIVE", "ON_HOLD"],
      };
      if (!allowed[action].includes(collab.status)) throw new Error("INVALID_TRANSITION");

      if (action === "COMPLETE") {
        const [agreement, unfinishedDeliverables] = await Promise.all([
          tx.collaborationAgreement.findUnique({ where: { collaborationId: id }, select: { status: true } }),
          tx.deliverable.count({ where: { collaborationId: id, status: { not: "APPROVED" } } }),
        ]);
        if (agreement?.status !== "EXECUTED") throw new Error("AGREEMENT_REQUIRED");
        if (unfinishedDeliverables > 0) throw new Error("WORK_REMAINS");
      }

      const nextStatus = action === "PAUSE" ? "ON_HOLD" : action === "RESUME" ? "ACTIVE" : action === "CANCEL" ? "CANCELLED" : "COMPLETED";
      const changed = await tx.collaboration.updateMany({ where: { id, status: collab.status }, data: { status: nextStatus } });
      if (changed.count !== 1) throw new Error("STATUS_CONFLICT");
      await tx.collaborationEvent.create({ data: { collaborationId: id, actorId: user.id, action, message: message ?? null, metadata: { from: collab.status, to: nextStatus } } });
      const recipients = isCreator ? brandRecipients : [collab.creatorProfile.userId];
      if (recipients.length) await tx.notification.createMany({ data: recipients.map(userId => ({
        userId, type: `COLLABORATION_${nextStatus}`,
        title: `Collaboration ${nextStatus.toLowerCase().replace("_", " ")}`,
        body: `${collab.campaign.title} is now ${nextStatus.toLowerCase().replace("_", " ")}.`,
        href: isCreator ? `/dashboard/brand/collaborations/${id}` : `/dashboard/creator/collaborations/${id}`,
      })) });
      return { status: nextStatus };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "This collaboration changed concurrently. Refresh and retry." }, { status: 409 });
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        CREATOR_ONLY: "Only the creator can request completion.",
        BRAND_ONLY: "Only the brand can perform this action.",
        INVALID_TRANSITION: "This collaboration status transition is not allowed.",
        STATUS_CONFLICT: "The collaboration status changed. Refresh and retry.",
        AGREEMENT_REQUIRED: "The agreement must be fully accepted before completing the collaboration.",
        WORK_REMAINS: "Approve every deliverable before completing the collaboration.",
      };
      if (messages[error.message]) return NextResponse.json({ error: messages[error.message] }, { status: 409 });
    }
    throw error;
  }
}
