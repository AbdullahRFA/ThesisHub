import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { parseJson } from "@/lib/api/validation";
import { departmentSchema } from "@/lib/auth/schemas";
import { audit } from "@/lib/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await requireRole(["super_admin"]);
    const { data, error } = await getSupabaseAdminClient().from("departments").select("id, name, code, timezone, created_at").order("name");
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireRole(["super_admin"]);
    await enforceRateLimit(request, { scope: "departments.create", maxRequests: 20, windowSeconds: 3600, userId: actor.user.id });
    const input = await parseJson(request, departmentSchema);
    const { data, error } = await getSupabaseAdminClient().from("departments").insert(input).select("id, name, code, timezone").single();
    if (error) throw new ApiError(409, "conflict", "Unable to create the department. Check that its code is unique.");
    await audit({ departmentId: data.id, actorId: actor.user.id, action: "department.created", recordType: "department", recordId: data.id, newValue: input });
    return NextResponse.json(data, { status: 201 });
  } catch (error) { return apiErrorResponse(error); }
}
