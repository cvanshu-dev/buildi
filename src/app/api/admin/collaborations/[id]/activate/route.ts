import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { isStaffRole } from "@/lib/roles";

const schema = z.object({ paymentReference: z.string().trim().min(4).max(160) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isStaffRole(actor.role) || actor.role === "CAMPAIGN_MANAGER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "A verified payment reference is required." }, { status: 400 });

  const collaboration = await prisma.collaboration.findUnique({
    where: { id },
    select: { id: true, status: true, agreedAmount: true, campaign: { select: { title: true, brand: { select: { members: { select: { userId: true } } } } } }, creatorProfile: { select: { userId: true } } },
  });
  if (!collaboration) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });
  if (collaboration.status !== "AWAITING_PAYMENT" || !collaboration.agreedAmount) return NextResponse.json({ error: "This collaboration is not awaiting payment." }, { status: 409 });

  const result = await prisma.$transaction(async tx => {
    const changed = await tx.collaboration.updateMany({ where: { id, status: "AWAITING_PAYMENT" }, data: { status: "ACTIVE" } });
    if (changed.count !== 1) throw new Error("STATE_CHANGED");
    await tx.collaborationEvent.create({ data: { collaborationId: id, actorId: actor.id, action: "PAYMENT_VERIFIED_AND_ACTIVATED", message: "Staff verified the brand payment and activated the campaign.", metadata: { paymentReference: parsed.data.paymentReference, agreedAmount: collaboration.agreedAmount } } });
    await tx.auditLog.create({ data: { actorId: actor.id, action: "COLLABORATION_PAYMENT_VERIFIED_AND_ACTIVATED", entityType: "Collaboration", entityId: id, metadata: { paymentReference: parsed.data.paymentReference, agreedAmount: collaboration.agreedAmount } } });
    const recipients = [...new Set([collaboration.creatorProfile.userId, ...collaboration.campaign.brand.members.map(member => member.userId)])];
    if (recipients.length) await tx.notification.createMany({ data: recipients.map(userId => ({ userId, type: "COLLABORATION_ACTIVATED", title: "Campaign activated", body: `Buildin verified payment and activated ${collaboration.campaign.title}.`, href: `/dashboard/${userId === collaboration.creatorProfile.userId ? "creator" : "brand"}/collaborations/${id}` })) });
    return tx.collaboration.findUnique({ where: { id }, select: { id: true, status: true, agreedAmount: true, updatedAt: true } });
  }).catch(error => {
    if (error instanceof Error && error.message === "STATE_CHANGED") return null;
    throw error;
  });
  if (!result) return NextResponse.json({ error: "The collaboration state changed. Refresh and retry." }, { status: 409 });
  return NextResponse.json({ collaboration: result });
}
