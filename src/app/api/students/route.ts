import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { parsePagination, paginatedResponse } from "@/lib/api/pagination";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const url = new URL(request.url);
    const isSuperAdmin = actor.roles.some(({ role }) => role === "super_admin");
    const departmentId = isSuperAdmin ? url.searchParams.get("departmentId") : actor.roles.find(({ role }) => role === "chairman")?.departmentId;
    if (!departmentId) throw new ApiError(400, "bad_request", "Choose a department to list students.");
    const pagination = parsePagination(url.searchParams);
    const admin = getSupabaseAdminClient();
    const { data: records, count, error } = await admin.from("student_records").select("user_id, student_id, registration_number, batch, cgpa, cgpa_verified, cgpa_verified_at", { count: "exact" })
      .eq("department_id", departmentId).order("student_id").range(pagination.from, pagination.to);
    if (error) throw error;
    const userIds = (records ?? []).map(({ user_id }) => user_id);
    const { data: profiles, error: profilesError } = userIds.length
      ? await admin.from("profiles").select("user_id, full_name, email").in("user_id", userIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const profileMap = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
    return NextResponse.json(paginatedResponse((records ?? []).map((record) => ({ ...record, profile: profileMap.get(record.user_id) ?? null })), pagination, count ?? 0), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
