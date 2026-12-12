import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const admin = getSupabaseAdminClient();
    const { data: code, error } = await admin.from("session_join_codes").select("id,session_id,revoked_at,academic_sessions!inner(department_id)").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!code) throw new ApiError(404, "not_found", "Join code not found.");
    const session = code.academic_sessions as unknown as { department_id: string };
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot manage this join code.");
    const { error: updateError } = await admin.from("session_join_codes").update({ revoked_at: new Date().toISOString() }).eq("id", id);
    if (updateError) throw updateError;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "portal.join_code_revoked", recordType: "session_join_code", recordId: id, oldValue: code.revoked_at, newValue: new Date().toISOString() });
    return NextResponse.json({ data: { id, revoked: true } });
  } catch (error) { return apiErrorResponse(error); }
}
