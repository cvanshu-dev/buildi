"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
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
  const [moreOpen, setMoreOpen] = useState(false);
  if (collapsed) {
    return <nav aria-label="Creator workspace" className="group/creatornav absolute left-0 top-0 z-40 min-h-full w-[76px] overflow-hidden border-r border-slate-200 bg-white p-3 shadow-sm transition-[width,box-shadow] duration-200 ease-out hover:w-[232px] hover:shadow-xl">
      <p className="mb-4 hidden whitespace-nowrap px-3 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400 group-hover/creatornav:block">Workspace</p>
      <div className="flex flex-col gap-1.5">
        {links.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
          return <Link key={href} href={href} aria-current={active ? "page" : undefined} title={label} className={`inline-flex w-full items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition group-hover/creatornav:justify-start ${active ? "bg-blue-600 text-white shadow-sm shadow-blue-600/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
            <Icon size={18} strokeWidth={1.8} className="shrink-0"/><span className="hidden whitespace-nowrap group-hover/creatornav:inline">{label}</span>
          </Link>;
        })}
      </div>
      <div className="absolute bottom-3 left-3 right-3 hidden rounded-xl border border-slate-200 p-3 group-hover/creatornav:block"><p className="text-xs font-semibold text-slate-800">Need a hand?</p><p className="mt-1 text-xs leading-5 text-slate-500">Contact Buildin support.</p><a href="mailto:support@buildin.in" className="mt-2 inline-block text-xs font-semibold text-blue-700">Contact support ↗</a></div>
    </nav>;
  }
  const mobilePrimary = links.filter(({ href }) => ["/dashboard/creator", "/dashboard/creator/campaigns", "/dashboard/creator/applications", "/dashboard/creator/collaborations"].includes(href));
  const mobileMore = links.filter(({ href }) => ["/dashboard/creator/invitations", "/dashboard/creator/notifications", "/dashboard/creator/profile"].includes(href));
  return <nav aria-label="Creator workspace" className="w-full lg:sticky lg:top-24">
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-lg lg:hidden">
      {moreOpen && <div className="mx-2 mb-2 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
        {mobileMore.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return <Link key={href} href={href} onClick={() => setMoreOpen(false)} className={"flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-medium " + (active ? "bg-blue-50 text-blue-700" : "text-slate-600")}>
            <Icon size={19} strokeWidth={1.8}/><span>{label}</span>
          </Link>;
        })}
      </div>}
      <div className="grid grid-cols-5 gap-1">
        {mobilePrimary.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
          return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={"flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium " + (active ? "text-blue-700" : "text-slate-500")}>
            <Icon size={20} strokeWidth={active ? 2.3 : 1.8}/><span>{label}</span>
          </Link>;
        })}
        <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)} className={"flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium " + (moreOpen || mobileMore.some(({href}) => pathname === href || pathname.startsWith(href + "/")) ? "text-blue-700" : "text-slate-500")}>
          <span className="text-xl leading-5">•••</span><span>More</span>
        </button>
      </div>
    </div>
    <div className="hidden w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid lg:grid-cols-1">
      <p className="hidden px-3 pb-2 pt-3 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400 lg:block">Workspace</p>
      {links.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`inline-flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition lg:w-full ${active ? "bg-blue-600 text-white shadow-sm shadow-blue-600/15" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
          <Icon size={17} strokeWidth={1.8}/><span>{label}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
