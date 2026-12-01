import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { DashboardShell } from "@/components/dashboard-shell";
import { CreatorDiscoverWorkspace } from "@/components/creator-discover-workspace";

export const dynamic = "force-dynamic";

export default async function CreatorCampaignsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "CREATOR") redirect("/dashboard");

  return (
    <DashboardShell title="Discover campaigns" role="Creator">
      <CreatorDiscoverWorkspace />
    </DashboardShell>
  );
}
