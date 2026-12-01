import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { BrandCollaborationWorkspace } from "@/components/brand-collaboration-workspace";
import { CollaborationLifecycle } from "@/components/collaboration-lifecycle";
import { DashboardShell } from "@/components/dashboard-shell";
export const dynamic = "force-dynamic";
export default async function BrandCollaborationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BRAND") redirect("/dashboard");
  const { id } = await params;
  const access = await prisma.collaboration.findFirst({ where: { id, campaign: { brand: { members: { some: { userId: user.id } } } } }, select: { id: true } });
  if (!access) notFound();
  return <DashboardShell title="Collaboration workspace" role="Brand"><div className="space-y-6"><BrandCollaborationWorkspace id={id} /><CollaborationLifecycle id={id} role="BRAND" /></div></DashboardShell>;
}
