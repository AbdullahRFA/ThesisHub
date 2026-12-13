import type { ReactNode } from "react";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/auth/logout-button";
import { NotificationInbox } from "@/components/notifications/notification-inbox";

export async function RoleDashboard({ title, role, children }: { title: string; role: string; children?: ReactNode }) {
  const { data } = await (await getSupabaseServerClient()).auth.getUser();
  return <main className="min-h-screen bg-slate-50 p-6 sm:p-10"><section className="mx-auto max-w-5xl">
    <header className="flex items-center justify-between rounded-2xl bg-white p-6 shadow-sm"><div><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">ThesisHub · {role}</p><h1 className="mt-1 text-2xl font-bold">{title}</h1><p className="mt-1 text-sm text-slate-500">{data.user?.email}</p></div><div className="flex items-center gap-3"><NotificationInbox userId={data.user?.id ?? ""} /><LogoutButton /></div></header>
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">Your workspace</h2><p className="mt-2 text-sm text-slate-600">Your ThesisHub account and permissions are active.</p>{children}</section>
  </section></main>;
}
