import "server-only";

import { redirect } from "next/navigation";
import type { AppRole } from "@/lib/api/auth";
import { requireUser } from "@/lib/api/auth";
import { roleHome } from "@/lib/auth/redirects";

export async function protectRolePage(requiredRole: AppRole): Promise<void> {
  let context;
  try {
    context = await requireUser();
  } catch {
    redirect("/auth/login");
  }
  const roles = context.roles.map(({ role }) => role);
  if (!roles.includes(requiredRole)) redirect(roleHome(roles));
}
