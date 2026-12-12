import { UserManagement } from "@/components/auth/user-management";
import { RoleDashboard } from "@/lib/auth/dashboard";
export default function Page() { return <RoleDashboard title="Users and departments" role="Super Admin"><UserManagement superAdmin /></RoleDashboard>; }
