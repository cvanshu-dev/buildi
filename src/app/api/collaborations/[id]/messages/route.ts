import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

const messageSchema = z.object({
  body: z.string().trim().max(3000).default(""),
  attachments: z.array(z.object({
    url: z.string().url().max(2048),
    publicId: z.string().min(1).max(240),
    resourceType: z.enum(["image", "video", "raw"]),
    bytes: z.number().int().positive().max(100 * 1024 * 1024),
    fileName: z.string().trim().min(1).max(180),
  })).max(5).default([]),
}).refine(value => value.body.length > 0 || value.attachments.length > 0, "Write a message or attach a file.");

async function getParticipant(id: string, userId: string) {
  return prisma.collaboration.findFirst({
    where: {
      id,
      OR: [
        { creatorProfile: { userId } },
        { campaign: { brand: { members: { some: { userId } } } } },
      ],
    },
    select: {
      id: true,
      status: true,
      creatorProfile: { select: { userId: true } },
      campaign: { select: { brand: { select: { members: { select: { userId: true } } } } } },
    },
  });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const collaboration = await getParticipant(id, user.id);
  if (!collaboration) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });

  await prisma.collaborationMessage.updateMany({
    where: { collaborationId: id, senderId: { not: user.id }, readAt: null },
    data: { readAt: new Date() },
  });

  const url = new URL(request.url);
  const before = url.searchParams.get("before");
  const take = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 60));
  const messages = await prisma.collaborationMessage.findMany({
    where: { collaborationId: id, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    include: { sender: { select: { id: true, name: true } }, attachments: true },
  });
  const unreadCount = await prisma.collaborationMessage.count({
    where: { collaborationId: id, senderId: { not: user.id }, readAt: null },
  });
  return NextResponse.json({
    currentUserId: user.id,
    messages: messages.reverse(),
    unreadCount,
    hasMore: messages.length === take,
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const parsed = messageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, { status: 400 });

  const collaboration = await getParticipant(id, user.id);
  if (!collaboration) return NextResponse.json({ error: "Collaboration not found." }, { status: 404 });
  if (["CANCELLED", "COMPLETED"].includes(collaboration.status)) return NextResponse.json({ error: "Messaging is closed for this collaboration." }, { status: 409 });

  const { body, attachments } = parsed.data;
  if (attachments.length) {
    const ids = attachments.map(asset => asset.publicId);
    if (new Set(ids).size !== ids.length) return NextResponse.json({ error: "Duplicate chat attachments are not allowed." }, { status: 400 });
    const verified = await prisma.mediaAsset.findMany({
      where: { ownerUserId: user.id, publicId: { in: ids }, context: "chat", linkedAt: null },
      select: { publicId: true, resourceType: true, bytes: true },
    });
    const byId = new Map(verified.map(asset => [asset.publicId, asset]));
    const valid = verified.length === attachments.length && attachments.every(asset => {
      const stored = byId.get(asset.publicId);
      try {
        const url = new URL(asset.url);
        return Boolean(stored && stored.resourceType === asset.resourceType && stored.bytes === asset.bytes &&
          asset.publicId.startsWith(`buildin/collaborations/${id}/chat/`) &&
          url.protocol === "https:" && url.hostname === "res.cloudinary.com" &&
          decodeURIComponent(url.pathname).includes(asset.publicId));
      } catch { return false; }
    });
    if (!valid) return NextResponse.json({ error: "One or more chat attachments are unverified or do not belong to this collaboration." }, { status: 403 });
  }

  const message = await prisma.$transaction(async tx => {
    const created = await tx.collaborationMessage.create({
      data: {
        collaborationId: id, senderId: user.id, body: body || (attachments.length ? "Shared an attachment." : ""),
        attachments: attachments.length ? { create: attachments.map(asset => ({
          fileName: asset.fileName, url: asset.url, publicId: asset.publicId, resourceType: asset.resourceType, bytes: asset.bytes,
        })) } : undefined,
      },
      include: { sender: { select: { id: true, name: true } }, attachments: true },
    });
    if (attachments.length) {
      const linked = await tx.mediaAsset.updateMany({
        where: { ownerUserId: user.id, publicId: { in: attachments.map(asset => asset.publicId) }, context: "chat", linkedAt: null },
        data: { linkedAt: new Date() },
      });
      if (linked.count !== attachments.length) throw new Error("CHAT_MEDIA_ALREADY_LINKED");
    }
    return created;
  }).catch(error => {
    if (error instanceof Error && error.message === "CHAT_MEDIA_ALREADY_LINKED") return null;
    throw error;
  });
  if (!message) return NextResponse.json({ error: "One or more uploads were already attached. Upload them again." }, { status: 409 });

  const recipientIds = collaboration.creatorProfile.userId === user.id
    ? collaboration.campaign.brand.members.map((member) => member.userId)
    : [collaboration.creatorProfile.userId];
  const uniqueRecipients = [...new Set(recipientIds)].filter((recipientId) => recipientId !== user.id);
  if (uniqueRecipients.length) {
    await prisma.notification.createMany({
      data: uniqueRecipients.map((userId) => ({
        userId,
        type: "COLLABORATION_MESSAGE",
        title: "New collaboration message",
        body: `${user.name} sent you a message.`,
        href: `/dashboard/${user.role.toLowerCase()}/collaborations/${id}`,
      })),
    });
  }

  return NextResponse.json({ message }, { status: 201 });
}
