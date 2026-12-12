import { NextResponse } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { parseJson } from "@/lib/api/validation";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { signUpSchema } from "@/lib/auth/schemas";
import { assignRole } from "@/lib/auth/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, { scope: "auth.signup", maxRequests: 5, windowSeconds: 3600 });
    const { email, password, fullName } = await parseJson(request, signUpSchema);
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email, password, options: {
        data: { full_name: fullName },
        emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/student`,
      },
    });
    if (error) throw new ApiError(400, "bad_request", "Unable to create an account with those details.");
    if (data.user) {
      try {
        await assignRole(data.user.id, "student", null);
      } catch (error) {
        await getSupabaseAdminClient().auth.admin.deleteUser(data.user.id);
        throw error;
      }
    }
    return NextResponse.json({ message: "Check your email to verify your account." }, { status: 202 });
  } catch (error) { return apiErrorResponse(error); }
}
