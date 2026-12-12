import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { parseJson } from "@/lib/api/validation";
import { inviteSchema } from "@/lib/auth/schemas";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireRole(["chairman", "super_admin"]);
    await enforceRateLimit(request, { scope: "users.invite", maxRequests: 20, windowSeconds: 3600, userId: actor.user.id });
    const input = await parseJson(request, inviteSchema);
    const isSuperAdmin = actor.roles.some(({ role }) => role === "super_admin");
    if (input.department && (!isSuperAdmin || input.role !== "chairman" || input.departmentId)) {
      throw new ApiError(403, "forbidden", "Only a Super Admin can create a department while inviting a Chairman.");
    }
    let departmentId = input.departmentId;
    if (input.role === "teacher" && !isSuperAdmin) {
      departmentId = actor.roles.find(({ role }) => role === "chairman")?.departmentId ?? undefined;
      if (!departmentId) throw new ApiError(403, "forbidden", "A Chairman must have a department to invite teachers.");
    }
    if (input.role === "chairman" && !isSuperAdmin) throw new ApiError(403, "forbidden", "Only a Super Admin can invite Chairmen.");
    if (!isSuperAdmin && input.departmentId && input.departmentId !== departmentId) throw new ApiError(403, "forbidden", "You cannot invite users to another department.");
    if (isSuperAdmin && input.role === "chairman" && !departmentId && !input.department) {
      throw new ApiError(400, "bad_request", "Choose a department or provide a new department name and code.");
    }

    const admin = getSupabaseAdminClient();
    const { data: existing, error: lookupError } = await admin.from("profiles").select("user_id").eq("email", input.email).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) throw new ApiError(409, "conflict", "An account already exists for this email.");

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(input.email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
      data: { full_name: input.fullName ?? "" },
    });
    if (inviteError || !invited.user) throw new ApiError(400, "bad_request", "Unable to send the invitation.");

    if (input.department) {
      const { data: department, error } = await admin.from("departments").insert({ name: input.department.name, code: input.department.code }).select("id").single();
      if (error || !department) throw new ApiError(409, "conflict", "Unable to create that department. Check that its code is unique.");
      departmentId = department.id;
    }
    if (!departmentId) throw new ApiError(400, "bad_request", "A department is required.");
    const { error: roleError } = await admin.from("user_roles").upsert({ user_id: invited.user.id, role: input.role, department_id: departmentId }, { onConflict: "user_id,role,department_id" });
    if (roleError) throw roleError;
    await admin.from("user_roles").delete().eq("user_id", invited.user.id).eq("role", "student").is("department_id", null);
    await audit({ departmentId, actorId: actor.user.id, action: "auth.role_changed", recordType: "user", recordId: invited.user.id, oldValue: null, newValue: { role: input.role, departmentId }, reason: "Invitation" });
    return NextResponse.json({ userId: invited.user.id, email: input.email, role: input.role, departmentId }, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
