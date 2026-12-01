import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

const proposalSchema = z.object({
  action: z.enum(["PROPOSE", "ACCEPT", "DECLINE"]),
  proposalId: z.string().min(1).optional(),
  amount: z.number().int().positive().max(100000000).optional(),
  scope: z.string().trim().min(10).max(5000).optional(),
  deliverables: z.string().trim().min(3).max(2000).optional(),
  deadline: z.string().datetime().optional().nullable(),
  revisions: z.number().int().min(0).max(20).optional(),
  usageRights: z.string().trim().min(3).max(2000).optional(),
});

async function getParticipant(id: string, userId: string) {
  return prisma.collaboration.findFirst({
    where: { id, OR: [
      { creatorProfile: { userId } },
      { campaign: { brand: { members: { some: { userId } } } } },
    ] },
    select: {
      id: true, status: true, agreedAmount: true,
      creatorProfile: { select: { userId: true } },
      campaign: { select: { title: true, brand: { select: { members: { select: { userId: true } } } } } },
    },
  });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const collab = await getParticipant(id, user.id);
  if (!collab) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });
  const events = await prisma.collaborationEvent.findMany({
    where: { collaborationId: id, action: { in: ["OFFER_PROPOSED", "OFFER_ACCEPTED", "OFFER_DECLINED", "OFFER_SUPERSEDED"] } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ offers: events, currentUserId: user.id, status: collab.status, agreedAmount: collab.agreedAmount });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const parsed = proposalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid offer." }, { status: 400 });
  const collab = await getParticipant(id, user.id);
  if (!collab) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });
  if (!["PENDING_START", "NEGOTIATING"].includes(collab.status)) {
    return NextResponse.json({ error: "Offers can only be negotiated before payment and campaign activation." }, { status: 409 });
  }

  const isCreator = collab.creatorProfile.userId === user.id;
  const recipients = isCreator ? collab.campaign.brand.members.map(member => member.userId) : [collab.creatorProfile.userId];

  if (parsed.data.action === "PROPOSE") {
    const { amount, scope, deliverables, deadline, revisions, usageRights } = parsed.data;
    if (!amount || !scope || !deliverables || revisions === undefined || !usageRights) {
      return NextResponse.json({ error: "Complete every offer field before sending." }, { status: 400 });
    }
    const latest = await prisma.collaborationEvent.findFirst({
      where: { collaborationId: id, action: "OFFER_PROPOSED" },
      orderBy: { createdAt: "desc" },
    });
    const latestAccepted = latest ? await prisma.collaborationEvent.findFirst({
      where: { collaborationId: id, action: "OFFER_ACCEPTED", metadata: { path: ["proposalId"], equals: latest.id } },
    }) : null;
    if (latest && !latestAccepted) {
      await prisma.collaborationEvent.create({
        data: { collaborationId: id, actorId: user.id, action: "OFFER_SUPERSEDED", message: "A newer counteroffer replaced this offer.", metadata: { proposalId: latest.id } },
      });
    }
    const offer = { amount, currency: "INR", scope, deliverables, deadline: deadline ?? null, revisions, usageRights, proposedById: user.id, proposedByName: user.name };
    const event = await prisma.collaborationEvent.create({
      data: { collaborationId: id, actorId: user.id, action: "OFFER_PROPOSED", message: "A commercial offer was proposed.", metadata: offer as Prisma.InputJsonValue },
    });
    await prisma.notification.createMany({
      data: [...new Set(recipients)].filter(recipientId => recipientId !== user.id).map(userId => ({
        userId, type: "COLLABORATION_OFFER", title: "New collaboration offer",
        body: `${user.name} proposed ₹${amount.toLocaleString("en-IN")} for ${collab.campaign.title}.`,
        href: `/dashboard/${isCreator ? "brand" : "creator"}/collaborations/${id}`,
      })),
    });
    return NextResponse.json({ offer: event }, { status: 201 });
  }

  if (!parsed.data.proposalId) return NextResponse.json({ error: "Offer reference is required." }, { status: 400 });
  const proposal = await prisma.collaborationEvent.findFirst({
    where: { id: parsed.data.proposalId, collaborationId: id, action: "OFFER_PROPOSED" },
  });
  if (!proposal) return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  const metadata = proposal.metadata as Record<string, unknown> | null;
  if (metadata?.proposedById === user.id) return NextResponse.json({ error: "You cannot accept or decline your own offer. Send a counteroffer instead." }, { status: 403 });
  const [alreadyResponded, superseded] = await Promise.all([
    prisma.collaborationEvent.findFirst({ where: { collaborationId: id, action: { in: ["OFFER_ACCEPTED", "OFFER_DECLINED"] }, metadata: { path: ["proposalId"], equals: proposal.id } } }),
    prisma.collaborationEvent.findFirst({ where: { collaborationId: id, action: "OFFER_SUPERSEDED", metadata: { path: ["proposalId"], equals: proposal.id } } }),
  ]);
  if (alreadyResponded || superseded) return NextResponse.json({ error: "This offer is no longer awaiting a response." }, { status: 409 });

  if (parsed.data.action === "DECLINE") {
    const event = await prisma.collaborationEvent.create({
      data: { collaborationId: id, actorId: user.id, action: "OFFER_DECLINED", message: "The offer was declined.", metadata: { proposalId: proposal.id, offer: metadata as Prisma.InputJsonValue } },
    });
    return NextResponse.json({ offer: event });
  }

  const amount = Number(metadata?.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0) return NextResponse.json({ error: "The offer amount is invalid." }, { status: 409 });
  const accepted = await prisma.$transaction(async tx => {
    const changed = await tx.collaboration.updateMany({
      where: { id, status: { in: ["PENDING_START", "NEGOTIATING"] } },
      data: { status: "AWAITING_PAYMENT", agreedAmount: amount },
    });
    if (changed.count !== 1) throw new Error("COLLABORATION_STATE_CHANGED");
    const event = await tx.collaborationEvent.create({
      data: { collaborationId: id, actorId: user.id, action: "OFFER_ACCEPTED", message: "Both parties accepted this offer. Awaiting brand payment and Buildin approval.", metadata: { proposalId: proposal.id, offer: metadata as Prisma.InputJsonValue } },
    });
    const allRecipients = [...new Set([collab.creatorProfile.userId, ...collab.campaign.brand.members.map(member => member.userId)])].filter(recipientId => recipientId !== user.id);
    if (allRecipients.length) await tx.notification.createMany({ data: allRecipients.map(userId => ({
      userId, type: "OFFER_ACCEPTED", title: "Final offer accepted",
      body: `Both parties accepted the offer for ${collab.campaign.title}. Brand payment is the next step.`,
      href: `/dashboard/${isCreator ? "brand" : "creator"}/collaborations/${id}`,
    })) });
    return event;
  }).catch(error => {
    if (error instanceof Error && error.message === "COLLABORATION_STATE_CHANGED") return null;
    throw error;
  });
  if (!accepted) return NextResponse.json({ error: "The collaboration changed. Refresh and try again." }, { status: 409 });
  return NextResponse.json({ offer: accepted, status: "AWAITING_PAYMENT" });
}
