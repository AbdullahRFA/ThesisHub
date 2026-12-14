import { createClient } from "@supabase/supabase-js";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const email = process.env.SUPABASE_SUPER_ADMIN_EMAIL?.trim().toLowerCase();

if (!url || !secretKey || !email) {
  throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, and SUPABASE_SUPER_ADMIN_EMAIL.");
}

if (!secretKey.startsWith("sb_secret_")) {
  throw new Error("SUPABASE_SECRET_KEY must use a Supabase sb_secret_ key.");
}

const supabase = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

const { data: existingProfile, error: profileError } = await supabase
  .from("profiles")
  .select("user_id")
  .eq("email", email)
  .maybeSingle();

if (profileError) throw new Error(`Unable to find an existing account: ${profileError.message}`);

let userId = existingProfile?.user_id;
if (!userId) {
  const redirectTo = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error || !data.user) throw new Error(`Unable to invite the initial Super Admin: ${error?.message ?? "missing user"}`);
  userId = data.user.id;
}

const { data: existingRole, error: roleLookupError } = await supabase
  .from("user_roles")
  .select("id")
  .eq("user_id", userId)
  .eq("role", "super_admin")
  .is("department_id", null)
  .maybeSingle();

if (roleLookupError) throw new Error(`Unable to check Super Admin role: ${roleLookupError.message}`);

if (!existingRole) {
  const { error } = await supabase.from("user_roles").insert({
    user_id: userId,
    role: "super_admin",
    department_id: null,
  });
  if (error) throw new Error(`Unable to assign Super Admin role: ${error.message}`);
  const { error: auditError } = await supabase.from("audit_logs").insert({
    department_id: null,
    actor_id: userId,
    action: "auth.role_changed",
    record_type: "user",
    record_id: userId,
    old_value: null,
    new_value: { role: "super_admin", departmentId: null },
    reason: "Initial Super Admin seed",
  });
  if (auditError) throw new Error(`Unable to audit initial Super Admin role: ${auditError.message}`);
}

console.log(`Initial Super Admin is ready for ${email}. An invitation was sent if the account was new.`);
