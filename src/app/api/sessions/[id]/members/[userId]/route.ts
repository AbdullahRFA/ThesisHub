import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { memberDecisionSchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
type Context = { params: Promise<{ id: string; userId: string }> };
export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id, userId } = await params;
    const input = await parseJson(request, memberDecisionSchema);
    const admin = getSupabaseAdminClient();
    const { data: session } = await admin.from("academic_sessions").select("department_id").eq("id", id).maybeSingle();
    if (!session) throw new ApiError(404, "not_found", "Portal not found.");
    if (!actor.roles.some((r) => (r.role === "chairman" || r.role === "super_admin") && (r.role === "super_admin" || r.departmentId === session.department_id))) throw new ApiError(403, "forbidden", "You cannot approve portal members.");
    const { data: old } = await admin.from("session_members").select("status,matched_batch").eq("session_id", id).eq("student_user_id", userId).maybeSingle();
    if (!old) throw new ApiError(404, "not_found", "Join request not found.");
    const { data, error } = await admin.from("session_members").update({ status: input.status, reviewed_by: actor.user.id, reviewed_at: new Date().toISOString() }).eq("session_id", id).eq("student_user_id", userId).select("status").single();
    if (error) throw error;
    await audit({ departmentId: session.department_id, actorId: actor.user.id, action: "portal.member_reviewed", recordType: "session_member", recordId: `${id}:${userId}`, oldValue: old, newValue: data });
    await notify({ departmentId: session.department_id, recipientId: userId, event: `portal.membership_${input.status}`, data: { sessionId: id } });
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}
