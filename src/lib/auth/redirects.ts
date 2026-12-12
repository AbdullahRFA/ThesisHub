import type { AppRole } from "@/lib/api/auth";

export function roleHome(roles: AppRole[]): string {
  if (roles.includes("super_admin")) return "/admin";
  if (roles.includes("chairman")) return "/chairman";
  if (roles.includes("teacher")) return "/teacher";
  return "/student";
}

export function roleForPath(pathname: string): AppRole | null {
  if (pathname.startsWith("/admin")) return "super_admin";
  if (pathname.startsWith("/chairman")) return "chairman";
  if (pathname.startsWith("/teacher")) return "teacher";
  if (pathname.startsWith("/student")) return "student";
  return null;
}
