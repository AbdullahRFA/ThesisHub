import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api/errors";
import { requireUser } from "@/lib/api/auth";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const context = await requireUser(request);
    await enforceRateLimit(request, { scope: "auth.logout", maxRequests: 20, windowSeconds: 900, userId: context.user.id });
    const { error } = await (await getSupabaseServerClient()).auth.signOut();
    if (error) throw error;
    return NextResponse.json({ message: "Signed out." });
  } catch (error) { return apiErrorResponse(error); }
}
