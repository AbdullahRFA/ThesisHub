import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, { scope: "auth.google", maxRequests: 10, windowSeconds: 900 });
    const { data, error } = await (await getSupabaseServerClient()).auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback` },
    });
    if (error || !data.url) throw new ApiError(400, "bad_request", "Google sign-in is unavailable.");
    return NextResponse.json({ redirectTo: data.url });
  } catch (error) { return apiErrorResponse(error); }
}
