import { AuditLogViewer } from "@/components/audit/audit-log-viewer";
import { requireRole } from "@/lib/api/auth";

export default async function Page() {
  await requireRole(["chairman"]);
  return <main className="mx-auto max-w-7xl p-5"><h1 className="text-2xl font-bold">Audit log</h1><p className="mt-2 text-sm text-slate-600">Read-only record of account and thesis portal changes.</p><AuditLogViewer superAdmin={false} /></main>;
}
