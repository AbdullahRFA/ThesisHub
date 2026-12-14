import Link from "next/link";
import { requireRole } from "@/lib/api/auth";
import { RoleDashboard } from "@/lib/auth/dashboard";
import { loadDepartmentReport } from "@/lib/reports/data";
import { ReportLinks } from "@/components/reports/report-links";

export default async function Page() {
  const actor = await requireRole(["chairman"]);
  const departmentId = actor.roles.find((role) => role.role === "chairman")?.departmentId;
  let report: Awaited<ReturnType<typeof loadDepartmentReport>> | null = null;
  let failed = false;
  if (departmentId) { try { report = await loadDepartmentReport(departmentId); } catch { failed = true; } }
  return <RoleDashboard title="Chairman dashboard" role="Chairman">
    <p className="mt-4 flex flex-wrap gap-4"><Link className="font-semibold text-blue-700" href="/chairman/users">Manage department users</Link><Link className="font-semibold text-blue-700" href="/chairman/portals/new">Set up thesis portal</Link><Link className="font-semibold text-blue-700" href="/chairman/audit">Audit log</Link></p>
    {failed || !departmentId ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">Department statistics could not load. Refresh the page or contact support.</p> : report?.portals.length ? <>
      <ReportLinks /><section aria-label="Department statistics" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Total groups", report.totalGroups], ["Allocated", report.allocatedGroups], ["Unallocated", report.unallocatedGroups], ["Average approved progress", `${report.averageProgress}%`]].map(([label, value]) => <article key={String(label)} className="rounded-xl border p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></article>)}</section>
      <div className="mt-6 space-y-4">{report.portals.map((portal) => { const allocated = portal.groups.filter((group) => group.teacherId !== null).length; return <section key={portal.id} className="rounded-xl border p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold">{portal.name}</h2><p className="text-sm text-slate-600">Batch {portal.batch}</p></div><Link className="text-sm font-semibold text-blue-700" href={`/chairman/portals/${portal.id}`}>Manage portal</Link></div><p className="mt-3 text-sm">Groups: {portal.groups.length} · Allocated: {allocated} · Unallocated: {portal.groups.length - allocated}</p><h3 className="mt-4 text-sm font-semibold">Teacher workload</h3>{portal.teachers.length ? <ul className="mt-2 grid gap-2 sm:grid-cols-2">{portal.teachers.map((teacher) => <li key={teacher.id} className="flex min-w-0 justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm"><span className="truncate">{teacher.name}</span><span className="shrink-0">{teacher.load} / {teacher.capacity} groups</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No teachers enrolled.</p>}</section>; })}</div>
    </> : <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No thesis portals have been created for your department.</p>}
  </RoleDashboard>;
}
