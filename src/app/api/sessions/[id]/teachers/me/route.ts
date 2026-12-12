import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { capacitySchema } from "@/lib/portals/schemas";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, { params }: Context) {
  try {
    const actor = await requireRole(["teacher"], { request });
    const { id } = await params;
    const input = await parseJson(request, capacitySchema);
    const admin = getSupabaseAdminClient();
    const { data: current, error } = await admin.from("teacher_sessions").select("capacity,available,academic_sessions!inner(department_id)").eq("session_id", id).eq("teacher_user_id", actor.user.id).maybeSingle();
    if (error) throw error;
    if (!current) throw new ApiError(403, "forbidden", "You are not enrolled in this portal.");
    const { data, error: updateError } = await admin.from("teacher_sessions").update({ capacity: input.capacity, available: input.available, updated_at: new Date().toISOString() }).eq("session_id", id).eq("teacher_user_id", actor.user.id).select("capacity,available").single();
    if (updateError) throw updateError;
    const sessionData = current.academic_sessions as unknown as { department_id: string };
    await audit({ departmentId: sessionData.department_id, actorId: actor.user.id, action: "portal.teacher_capacity_changed", recordType: "teacher_session", recordId: `${id}:${actor.user.id}`, oldValue: { capacity: current.capacity, available: current.available }, newValue: data });
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}
