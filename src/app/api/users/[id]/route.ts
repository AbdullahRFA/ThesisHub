import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { parseJson } from "@/lib/api/validation";
import { updateUserSchema } from "@/lib/auth/schemas";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    assertSameOrigin(request);
    const actor = await requireRole(["chairman", "super_admin"]);
    await enforceRateLimit(request, { scope: "users.update", maxRequests: 30, windowSeconds: 900, userId: actor.user.id });
    const { id } = await params;
    const changes = await parseJson(request, updateUserSchema);
    const isSuperAdmin = actor.roles.some(({ role }) => role === "super_admin");
    const chairmanDepartment = actor.roles.find(({ role }) => role === "chairman")?.departmentId ?? null;
    const departmentId = isSuperAdmin ? (changes.departmentId ?? null) : chairmanDepartment;
    if (changes.addRole === "chairman" && !isSuperAdmin) throw new ApiError(403, "forbidden", "Only a Super Admin can assign the Chairman role.");
    if (changes.removeRole === "chairman" && !isSuperAdmin) throw new ApiError(403, "forbidden", "Only a Super Admin can remove the Chairman role.");
    if (!isSuperAdmin && changes.departmentId && changes.departmentId !== chairmanDepartment) throw new ApiError(403, "forbidden", "You cannot manage users in another department.");
    const admin = getSupabaseAdminClient();
    const { data: profile, error: profileError } = await admin.from("profiles").select("active, email").eq("user_id", id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new ApiError(404, "not_found", "User not found.");
    if (!isSuperAdmin) {
      const { data: targetRole, error } = await admin.from("user_roles").select("user_id").eq("user_id", id).eq("department_id", departmentId).limit(1).maybeSingle();
      if (error) throw error;
      if (!targetRole) throw new ApiError(404, "not_found", "User not found in your department.");
    }
    if ((changes.addRole || changes.removeRole) && !departmentId) throw new ApiError(400, "bad_request", "A department is required for this role change.");

    if (changes.active !== undefined && changes.active !== profile.active) {
      const { error } = await admin.from("profiles").update({ active: changes.active }).eq("user_id", id);
      if (error) throw error;
      await audit({ departmentId, actorId: actor.user.id, action: changes.active ? "user.activated" : "user.deactivated", recordType: "user", recordId: id, oldValue: { active: profile.active }, newValue: { active: changes.active }, reason: changes.active ? "Reactivated by administrator" : "Deactivated by administrator" });
      if (!changes.addRole && !changes.removeRole) return NextResponse.json({ userId: id, active: changes.active });
    }
    if (changes.addRole) {
      const { error } = await admin.from("user_roles").upsert({ user_id: id, role: changes.addRole, department_id: departmentId }, { onConflict: "user_id,role,department_id" });
      if (error) throw error;
      await audit({ departmentId, actorId: actor.user.id, action: "auth.role_changed", recordType: "user", recordId: id, oldValue: null, newValue: { role: changes.addRole, departmentId }, reason: "Role assigned by administrator" });
    }
    if (changes.removeRole) {
      const { data: removed, error } = await admin.from("user_roles").delete().eq("user_id", id).eq("role", changes.removeRole).eq("department_id", departmentId).select("id");
      if (error) throw error;
      if (removed?.length) await audit({ departmentId, actorId: actor.user.id, action: "auth.role_changed", recordType: "user", recordId: id, oldValue: { role: changes.removeRole, departmentId }, newValue: null, reason: "Role removed by administrator" });
    }
    return NextResponse.json({ userId: id, email: profile.email, active: changes.active ?? profile.active });
  } catch (error) { return apiErrorResponse(error); }
}
