import type { ReactNode } from "react";
import { protectRolePage } from "@/lib/auth/page-guard";
export default async function Layout({ children }: { children: ReactNode }) { await protectRolePage("super_admin"); return children; }
