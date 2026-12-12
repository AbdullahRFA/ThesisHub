import "server-only";

import type { User } from "@supabase/supabase-js";
import { ApiError } from "@/lib/api/errors";
import { assertSameOrigin } from "@/lib/api/csrf";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole = "student" | "teacher" | "chairman" | "super_admin";

export type AuthContext = {
  user: User;
  roles: Array<{ role: AppRole; departmentId: string | null }>;
};

export async function requireUser(request?: Request): Promise<AuthContext> {
  if (request) assertSameOrigin(request);

  const supabase = await getSupabaseServerClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw new ApiError(401, "unauthorized", "Sign in to continue.");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("active")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (profileError) throw new ApiError(500, "internal_error", "Unable to verify the account.");
  if (!profile?.active) throw new ApiError(403, "forbidden", "This account is inactive.");

  const { data: roleRows, error: roleError } = await supabase
    .from("user_roles")
    .select("role, department_id")
    .eq("user_id", authData.user.id);
  if (roleError) throw new ApiError(500, "internal_error", "Unable to verify account permissions.");

  return {
    user: authData.user,
    roles: (roleRows ?? []).map((row) => ({
      role: row.role as AppRole,
      departmentId: row.department_id,
    })),
  };
}

export async function requireRole(
  roles: AppRole[],
  options: { departmentId?: string; request?: Request } = {},
): Promise<AuthContext> {
  const context = await requireUser(options.request);
  const allowed = context.roles.some((assignment) => {
    if (!roles.includes(assignment.role)) return false;
    if (assignment.role === "super_admin") return true;
    return options.departmentId === undefined || assignment.departmentId === options.departmentId;
  });

  if (!allowed) throw new ApiError(403, "forbidden", "You do not have permission to perform this action.");
  return context;
}
