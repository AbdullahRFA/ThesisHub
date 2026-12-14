import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { paginatedResponse, parsePagination } from "@/lib/api/pagination";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const url = new URL(request.url);
    const pagination = parsePagination(url.searchParams);
    const action = url.searchParams.get("action");
    const recordType = url.searchParams.get("recordType");
    const actorId = url.searchParams.get("actorId");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    for (const date of [from, to]) if (date && Number.isNaN(Date.parse(date))) throw new ApiError(400, "bad_request", "Date filters must be valid ISO dates.");

    const roles = actor.roles.filter((role) => role.role === "chairman" || role.role === "super_admin");
    const chairmanDepartment = roles.find((role) => role.role === "chairman")?.departmentId;
    const superAdmin = roles.some((role) => role.role === "super_admin");
    const departmentId = superAdmin ? url.searchParams.get("departmentId") : chairmanDepartment;
    if (!superAdmin && !departmentId) throw new ApiError(403, "forbidden", "Chairman department access is required.");

    let query = getSupabaseAdminClient().from("audit_logs")
      .select("id,department_id,actor_id,action,record_type,record_id,old_value,new_value,reason,created_at,departments!audit_logs_department_id_fkey(timezone)", { count: "exact" })
      .order("created_at", { ascending: false }).range(pagination.from, pagination.to);
    if (departmentId) query = query.eq("department_id", departmentId);
    if (action) query = query.ilike("action", `%${action}%`);
    if (recordType) query = query.ilike("record_type", `%${recordType}%`);
    if (actorId) query = query.eq("actor_id", actorId);
    if (from) query = query.gte("created_at", new Date(from).toISOString());
    if (to) query = query.lte("created_at", new Date(to).toISOString());
    const { data, count, error } = await query;
    if (error) throw error;
    const actorIds = [...new Set((data ?? []).map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
    const { data: profiles, error: profileError } = actorIds.length
      ? await getSupabaseAdminClient().from("profiles").select("user_id,full_name,email").in("user_id", actorIds)
      : { data: [], error: null };
    if (profileError) throw profileError;
    const profilesById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
    const rows = (data ?? []).map((row) => ({ ...row, profiles: row.actor_id ? profilesById.get(row.actor_id) ?? null : null }));
    return Response.json(paginatedResponse(rows, pagination, count ?? 0), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
