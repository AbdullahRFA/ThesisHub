import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const supabase = await getSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    await enforceRateLimit(request, { scope: "auth.logout", maxRequests: 20, windowSeconds: 900, userId: data.user?.id });
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return NextResponse.json({ message: "Signed out." });
  } catch (error) { return apiErrorResponse(error); }
}
