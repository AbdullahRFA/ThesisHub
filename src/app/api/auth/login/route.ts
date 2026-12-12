import { NextResponse } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { parseJson } from "@/lib/api/validation";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { loginSchema } from "@/lib/auth/schemas";
import { writeLoginAudit } from "@/lib/auth/server";
import { requireUser } from "@/lib/api/auth";
import { roleHome } from "@/lib/auth/redirects";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, { scope: "auth.login", maxRequests: 10, windowSeconds: 900 });
    const { email, password } = await parseJson(request, loginSchema);
    const supabase = await getSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new ApiError(401, "unauthorized", "Email or password is incorrect, or the email is unverified.");
    const context = await requireUser();
    await writeLoginAudit(context);
    return NextResponse.json({ redirectTo: roleHome(context.roles.map((role) => role.role)) });
  } catch (error) { return apiErrorResponse(error); }
}
