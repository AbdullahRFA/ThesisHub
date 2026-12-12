import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { writeLoginAudit } from "@/lib/auth/server";
import { requireUser } from "@/lib/api/auth";
import { roleHome } from "@/lib/auth/redirects";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import { apiErrorResponse } from "@/lib/api/errors";

export async function GET(request: NextRequest) {
  try {
    await enforceRateLimit(request, { scope: "auth.callback", maxRequests: 20, windowSeconds: 900 });
  } catch (error) {
    return apiErrorResponse(error);
  }
  const destination = new URL("/auth/login", request.url);
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(destination);
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(destination);
  const context = await requireUser();
  const { data: student } = await getSupabaseAdminClient().from("user_roles")
    .select("id").eq("user_id", context.user.id).eq("role", "student").is("department_id", null).maybeSingle();
  if (context.user.app_metadata.provider === "google" && !context.roles.length && !student) {
    const { error: roleError } = await getSupabaseAdminClient().from("user_roles").insert({ user_id: context.user.id, role: "student", department_id: null });
    if (roleError) return NextResponse.redirect(destination);
  }
  await writeLoginAudit(context);
  const next = request.nextUrl.searchParams.get("next");
  const safeNext = next?.startsWith("/auth/reset-password") ? next : roleHome(context.roles.map((role) => role.role));
  return NextResponse.redirect(new URL(safeNext, request.url));
}
