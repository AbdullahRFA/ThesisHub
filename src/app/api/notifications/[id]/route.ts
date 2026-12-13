import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser(request);
    const { id } = await context.params;
    const { data, error } = await getSupabaseAdminClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).eq("recipient_id", actor.user.id).is("read_at", null).select("id").maybeSingle();
    if (error) throw error;
    if (!data) {
      const { data: existing, error: readError } = await getSupabaseAdminClient().from("notifications").select("id").eq("id", id).eq("recipient_id", actor.user.id).maybeSingle();
      if (readError) throw readError;
      if (!existing) throw new ApiError(404, "not_found", "Notification not found.");
    }
    return NextResponse.json({ data: { id, read: true } });
  } catch (error) { return apiErrorResponse(error); }
}
