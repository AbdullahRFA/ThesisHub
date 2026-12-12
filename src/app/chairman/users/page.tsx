import { UserManagement } from "@/components/auth/user-management";
import { RoleDashboard } from "@/lib/auth/dashboard";
export default function Page() { return <RoleDashboard title="Department users" role="Chairman"><UserManagement superAdmin={false} /></RoleDashboard>; }
