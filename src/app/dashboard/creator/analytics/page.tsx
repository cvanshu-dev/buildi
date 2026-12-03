import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { InstagramAnalyticsWorkspace } from "@/components/instagram-analytics-workspace";
import { getCurrentUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

export default async function CreatorInstagramAnalyticsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "CREATOR") redirect("/dashboard");
  return (
    <DashboardShell title="Instagram analytics" role="Creator">
      <InstagramAnalyticsWorkspace />
    </DashboardShell>
  );
}
