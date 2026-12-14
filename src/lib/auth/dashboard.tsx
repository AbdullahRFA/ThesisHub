import type { ReactNode } from "react";
import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/auth/logout-button";
import { NotificationInbox } from "@/components/notifications/notification-inbox";

export async function RoleDashboard({ title, role, children }: { title: string; role: string; children?: ReactNode }) {
  const { data } = await (await getSupabaseServerClient()).auth.getUser();
  return <main className="min-h-screen bg-slate-50 p-6 sm:p-10"><Link href="#workspace" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">Skip to workspace</Link><section className="mx-auto max-w-5xl">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">ThesisHub <span aria-hidden="true">·</span> {role}</p><h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1><p className="mt-1 break-all text-sm text-slate-500">{data.user?.email}</p></div><div className="flex shrink-0 items-center gap-3"><NotificationInbox userId={data.user?.id ?? ""} /><LogoutButton /></div></header>
    <section id="workspace" aria-labelledby="workspace-title" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 id="workspace-title" className="font-semibold">Your workspace</h2><p className="mt-2 text-sm text-slate-600">Your ThesisHub account and permissions are active.</p>{children}</section>
  </section></main>;
}
