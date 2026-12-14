import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { audit } from "@/lib/audit";
import { reportRows, toCsv } from "@/lib/reports/aggregate";
import { loadDepartmentReport } from "@/lib/reports/data";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: session, error } = await admin.from("academic_sessions").select("id,name,batch,department_id,retention_date").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((role) => role.role === "super_admin" || (role.role === "chairman" && role.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot export this portal.");
    const report = await loadDepartmentReport(session.department_id, id);
    const files = Object.fromEntries(((["allocation", "workload", "marks"] as const).map((type) => {
      const { headers, rows } = reportRows(report, type);
      return [`${type}.csv`, `\uFEFF${toCsv(headers, rows)}`];
    })));
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "retention.exported", recordType: "academic_session", recordId: session.id, newValue: { files: Object.keys(files) } });
    return Response.json({ portal: { name: session.name, batch: session.batch, retentionDate: session.retention_date }, exportedAt: new Date().toISOString(), files }, {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="thesishub-${session.id}-retention-export.json"`, "Cache-Control": "private, no-store" },
    });
  } catch (error) { return apiErrorResponse(error); }
}
