"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BriefcaseBusiness, Compass, FileText, LayoutDashboard, Mail, UserRound } from "lucide-react";
const links = [
  { href: "/dashboard/creator", label: "Home", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/creator/campaigns", label: "Discover", icon: Compass },
  { href: "/dashboard/creator/applications", label: "Applications", icon: FileText },
  { href: "/dashboard/creator/collaborations", label: "Collaborations", icon: BriefcaseBusiness },
  { href: "/dashboard/creator/invitations", label: "Invitations", icon: Mail },
  { href: "/dashboard/creator/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/creator/profile", label: "My profile", icon: UserRound },
];
export function CreatorWorkspaceNav({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();
  return <nav aria-label="Creator workspace" className="w-full lg:sticky lg:top-24">
    <div className="grid w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
      <p className={collapsed ? "mb-3 hidden whitespace-nowrap px-3 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400 group-hover/creatornav:block" : "hidden px-3 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400 lg:block"}>Workspace</p>
      {links.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`inline-flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition lg:w-full ${active ? "bg-blue-600 text-white shadow-sm shadow-blue-600/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
          <Icon size={17} strokeWidth={1.8}/><span>{label}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
