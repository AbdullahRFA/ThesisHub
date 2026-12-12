import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validation";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";
import { cgpaVerifySchema } from "@/lib/profiles/schemas";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole(["chairman", "super_admin"], { request });
    const { id } = await params;
    const input = await parseJson(request, cgpaVerifySchema);
    const admin = getSupabaseAdminClient();
    const { data: old, error: oldError } = await admin.from("student_records").select("department_id, cgpa, cgpa_verified").eq("user_id", id).maybeSingle();
    if (oldError) throw oldError;
    if (!old) throw new ApiError(404, "not_found", "Student record not found.");
    const allowed = actor.roles.some(({ role, departmentId }) => role === "super_admin" || (role === "chairman" && departmentId === old.department_id));
    if (!allowed) throw new ApiError(404, "not_found", "Student record not found.");
    const { error: updateError } = await admin.from("student_records").update({ cgpa: input.cgpa, cgpa_verified: true, cgpa_verified_at: new Date().toISOString(), cgpa_verified_by: actor.user.id }).eq("user_id", id);
    if (updateError) throw updateError;
    if (old.cgpa !== input.cgpa) {
      await audit({ departmentId: old.department_id, actorId: actor.user.id, action: "student.cgpa_changed", recordType: "student_record", recordId: id, oldValue: { cgpa: old.cgpa, verified: old.cgpa_verified }, newValue: { cgpa: input.cgpa, verified: true }, reason: input.reason });
    } else if (!old.cgpa_verified) {
      await audit({ departmentId: old.department_id, actorId: actor.user.id, action: "student.cgpa_verified", recordType: "student_record", recordId: id, oldValue: { cgpa: old.cgpa, verified: false }, newValue: { cgpa: input.cgpa, verified: true }, reason: input.reason });
    }
    return NextResponse.json({ userId: id, cgpa: input.cgpa, verified: true });
  } catch (error) { return apiErrorResponse(error); }
}
