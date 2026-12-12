import { RoleDashboard } from "@/lib/auth/dashboard";
import Link from "next/link";
export default function Page() { return <RoleDashboard title="Chairman dashboard" role="Chairman"><p className="mt-4 flex gap-4"><Link className="font-semibold text-blue-700" href="/chairman/users">Manage department users</Link><Link className="font-semibold text-blue-700" href="/chairman/portals/new">Set up thesis portal</Link></p></RoleDashboard>; }
