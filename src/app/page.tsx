import { redirect } from "next/navigation";
import { requireUser } from "@/lib/api/auth";
import { roleHome } from "@/lib/auth/redirects";

export default async function Home() {
  let roles: Array<"student" | "teacher" | "chairman" | "super_admin"> = [];
  try {
    const context = await requireUser();
    roles = context.roles.map(({ role }) => role);
  } catch {
    roles = [];
  }
  if (roles.length) redirect(roleHome(roles));
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><section className="max-w-xl text-center"><p className="text-sm font-semibold uppercase tracking-wider text-blue-700">ThesisHub</p><h1 className="mt-4 text-4xl font-bold tracking-tight">Thesis supervision, in one workspace.</h1><p className="mt-4 text-slate-600">Join your thesis portal, manage supervision, and keep project work organized.</p><div className="mt-7 flex justify-center gap-3"><a href="/auth/login" className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white">Sign in</a><a href="/auth/register" className="rounded-lg border bg-white px-5 py-3 font-semibold">Student registration</a></div></section></main>;
}
