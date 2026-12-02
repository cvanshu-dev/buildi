import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
export const dynamic = "force-dynamic";
export default async function CreatorLegacyPage() {
 const user = await getCurrentUser();
 if (!user || user.role !== "CREATOR") redirect("/dashboard");
 redirect("/dashboard/creator");
}
