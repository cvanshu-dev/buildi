import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { isStaffRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isStaffRole(actor.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page")) || 1));
  const where = {
    ...(status ? { status } : {}),
    ...(q ? { OR: [{ campaign: { title: { contains: q, mode: "insensitive" as const } } }, { campaign: { brand: { name: { contains: q, mode: "insensitive" as const } } } }, { creatorProfile: { displayName: { contains: q, mode: "insensitive" as const } } }] } : {}),
    ...(actor.role === "CAMPAIGN_MANAGER" ? { campaign: { assignedManagerId: actor.id } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.collaboration.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * 20, take: 20,
      select: { id: true, status: true, agreedAmount: true, updatedAt: true, campaign: { select: { id: true, title: true, managementMode: true, brand: { select: { name: true } } } }, creatorProfile: { select: { displayName: true, user: { select: { name: true, email: true } } } }, _count: { select: { deliverables: true, messages: true } }, deliverables: { select: { status: true } } },
    }),
    prisma.collaboration.count({ where }),
  ]);
  const events = items.length ? await prisma.collaborationEvent.findMany({
    where: { collaborationId: { in: items.map(item => item.id) }, action: { in: ["OFFER_PROPOSED", "OFFER_ACCEPTED", "OFFER_DECLINED", "OFFER_SUPERSEDED"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true, collaborationId: true, actorId: true, action: true, message: true, metadata: true, createdAt: true },
  }) : [];
  const dealEvents = new Map<string, typeof events>();
  for (const event of events) dealEvents.set(event.collaborationId, [...(dealEvents.get(event.collaborationId) ?? []), event]);
  const enrichedItems = items.map(item => {
    const history = dealEvents.get(item.id) ?? [];
    const proposals = history.filter(event => event.action === "OFFER_PROPOSED");
    const latestProposal = proposals[proposals.length - 1] ?? null;
    const accepted = latestProposal ? history.find(event => event.action === "OFFER_ACCEPTED" && (event.metadata as Record<string, unknown> | null)?.proposalId === latestProposal.id) : null;
    const metadata = latestProposal?.metadata as Record<string, unknown> | null;
    const acceptedMetadata = accepted?.metadata as Record<string, unknown> | null;
    const acceptedOffer = (acceptedMetadata?.offer as Record<string, unknown> | undefined) ?? metadata;
    return { ...item, deal: accepted ? { proposalId: latestProposal?.id, amount: Number(acceptedOffer?.amount ?? item.agreedAmount ?? 0), currency: String(acceptedOffer?.currency ?? "INR"), scope: String(acceptedOffer?.scope ?? ""), deliverables: String(acceptedOffer?.deliverables ?? ""), deadline: acceptedOffer?.deadline ? String(acceptedOffer.deadline) : null, revisions: Number(acceptedOffer?.revisions ?? 0), usageRights: String(acceptedOffer?.usageRights ?? ""), proposedByName: String(metadata?.proposedByName ?? "Participant"), acceptedAt: accepted.createdAt, history: history.map(event => ({ id: event.id, action: event.action, message: event.message, actorId: event.actorId, createdAt: event.createdAt })) } : null };
  });
  return NextResponse.json({ items: enrichedItems, total, page, pageSize: 20 });
}
