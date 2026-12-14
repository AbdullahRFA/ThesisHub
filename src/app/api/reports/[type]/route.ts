import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadDepartmentReport } from "@/lib/reports/data";
import { buildSimplePdf, reportRows, toCsv } from "@/lib/reports/aggregate";

const allowedTypes = ["allocation", "workload", "marks"] as const;
type ReportType = (typeof allowedTypes)[number];

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const actor = await requireRole(["chairman"], { request });
    const { type } = await params;
    if (!allowedTypes.includes(type as ReportType)) throw new ApiError(404, "not_found", "Report type not found.");
    const departmentId = actor.roles.find((role) => role.role === "chairman")?.departmentId;
    if (!departmentId) throw new ApiError(403, "forbidden", "Chairman department access is required.");
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId") ?? undefined;
    if (sessionId) {
      const { data: portal, error } = await getSupabaseAdminClient().from("academic_sessions").select("id").eq("id", sessionId).eq("department_id", departmentId).maybeSingle();
      if (error) throw error;
      if (!portal) throw new ApiError(404, "not_found", "Portal not found.");
    }
    const format = url.searchParams.get("format") ?? "csv";
    if (format !== "csv" && format !== "pdf") throw new ApiError(400, "bad_request", "format must be csv or pdf.");
    const report = await loadDepartmentReport(departmentId, sessionId);
    const { headers, rows } = reportRows(report, type as ReportType);
    const filename = `thesishub-${type}-report.${format}`;
    if (format === "csv") return new Response(`\uFEFF${toCsv(headers, rows)}`, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
    });
    return new Response(new Blob([buildSimplePdf(`ThesisHub ${type} report`, headers, rows) as BlobPart]), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
    });
  } catch (error) { return apiErrorResponse(error); }
}
