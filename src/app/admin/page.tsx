import { RoleDashboard } from "@/lib/auth/dashboard";
export default function Page() { return <RoleDashboard title="System administration" role="Super Admin"><p className="mt-4"><a className="font-semibold text-blue-700" href="/admin/users">Manage users and departments</a></p></RoleDashboard>; }
