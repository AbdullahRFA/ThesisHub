import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { apiErrorResponse } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const actor = await requireUser(request);
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 100);
    const admin = getSupabaseAdminClient();
    const [{ data, error }, { count, error: countError }] = await Promise.all([
      admin.from("notifications").select("id,event,data,read_at,created_at,departments!inner(timezone)").eq("recipient_id", actor.user.id).order("created_at", { ascending: false }).limit(limit),
      admin.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", actor.user.id).is("read_at", null),
    ]);
    if (error) throw error;
    if (countError) throw countError;
    return NextResponse.json({ data: data ?? [], unreadCount: count ?? 0 }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiErrorResponse(error); }
}
