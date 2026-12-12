import { requireUser } from "@/lib/api/auth";
import { PortalSetupForm } from "@/components/portals/portal-setup-form";
export default async function Page() {
  const actor = await requireUser();
  const departmentId = actor.roles.find(({ role }) => role === "chairman")?.departmentId;
  if (!departmentId) return <main className="p-8">Select a department to create a portal.</main>;
  return <main className="mx-auto max-w-5xl p-8"><a className="text-sm text-blue-700" href="/chairman">← Chairman dashboard</a><h1 className="mt-4 text-3xl font-bold">Set up thesis portal</h1><p className="mt-2 text-slate-600">Choose session rules, evaluation settings and deadlines. Rubric marks total 100.</p><PortalSetupForm departmentId={departmentId} /></main>;
}
