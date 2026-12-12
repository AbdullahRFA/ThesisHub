import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { parsePagination, paginatedResponse } from "@/lib/api/pagination";

export async function GET(request: Request) {
  try {
    const context = await requireRole(["chairman", "super_admin"]);
    const pagination = parsePagination(new URL(request.url).searchParams);
    const admin = getSupabaseAdminClient();
    let profileQuery = admin.from("profiles").select("user_id, full_name, email, photo_url, active, created_at", { count: "exact" });
    if (!context.roles.some(({ role }) => role === "super_admin")) {
      const departments = [...new Set(context.roles.filter(({ role }) => role === "chairman").map(({ departmentId }) => departmentId).filter((id): id is string => Boolean(id)))];
      if (!departments.length) return NextResponse.json(paginatedResponse([], pagination, 0));
      const { data: roleRows, error: roleError } = await admin.from("user_roles").select("user_id").in("department_id", departments);
      if (roleError) throw roleError;
      const userIds = [...new Set((roleRows ?? []).map((row) => row.user_id))];
      if (!userIds.length) return NextResponse.json(paginatedResponse([], pagination, 0));
      profileQuery = profileQuery.in("user_id", userIds);
    }
    const { data: profiles, count, error } = await profileQuery.order("email").range(pagination.from, pagination.to);
    if (error) throw error;
    const userIds = (profiles ?? []).map((profile) => profile.user_id);
    const managedDepartments = context.roles.some(({ role }) => role === "super_admin")
      ? null
      : [...new Set(context.roles.filter(({ role }) => role === "chairman").map(({ departmentId }) => departmentId).filter((id): id is string => Boolean(id)))];
    let roleQuery = admin.from("user_roles").select("user_id, role, department_id").in("user_id", userIds);
    if (managedDepartments) roleQuery = roleQuery.in("department_id", managedDepartments);
    const { data: roleRows, error: rolesError } = userIds.length ? await roleQuery : { data: [], error: null };
    if (rolesError) throw rolesError;
    const data = (profiles ?? []).map((profile) => ({
      ...profile,
      roles: (roleRows ?? []).filter((role) => role.user_id === profile.user_id),
    }));
    return NextResponse.json(paginatedResponse(data, pagination, count ?? 0));
  } catch (error) { return apiErrorResponse(error); }
}
