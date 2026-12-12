import { RoleDashboard } from "@/lib/auth/dashboard";
export default function Page() { return <RoleDashboard title="Chairman dashboard" role="Chairman"><p className="mt-4 flex gap-4"><a className="font-semibold text-blue-700" href="/chairman/users">Manage department users</a><a className="font-semibold text-blue-700" href="/chairman/portals/new">Set up thesis portal</a></p></RoleDashboard>; }
