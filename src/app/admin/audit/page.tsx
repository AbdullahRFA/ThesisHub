import { AuditLogViewer } from "@/components/audit/audit-log-viewer";
import { requireRole } from "@/lib/api/auth";

export default async function Page() {
  await requireRole(["super_admin"]);
  return <main className="mx-auto max-w-7xl p-5"><h1 className="text-2xl font-bold">Audit log</h1><p className="mt-2 text-sm text-slate-600">Read-only system-wide record of account and thesis portal changes.</p><AuditLogViewer superAdmin /></main>;
}
