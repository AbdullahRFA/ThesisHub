import { NextResponse } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { parseJson } from "@/lib/api/validation";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { emailSchema } from "@/lib/auth/schemas";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, { scope: "auth.password_reset", maxRequests: 5, windowSeconds: 3600 });
    const { email } = await parseJson(request, emailSchema);
    const { error } = await (await getSupabaseServerClient()).auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/auth/reset-password`,
    });
    if (error) throw new ApiError(400, "bad_request", "Unable to send a reset email.");
    return NextResponse.json({ message: "If the account exists, a reset link has been sent." });
  } catch (error) { return apiErrorResponse(error); }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, { scope: "auth.password_update", maxRequests: 5, windowSeconds: 3600 });
    const { password } = await parseJson(request, z.object({ password: z.string().min(10).max(128) }));
    const { error } = await (await getSupabaseServerClient()).auth.updateUser({ password });
    if (error) throw new ApiError(400, "bad_request", "Unable to update the password. Reopen the latest reset link and try again.");
    return NextResponse.json({ message: "Password updated." });
  } catch (error) { return apiErrorResponse(error); }
}
