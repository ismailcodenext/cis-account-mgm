import { ADMIN_PERMISSION_KEYS } from "@/config/permissions";
import { requireAnyPermission } from "@/lib/rbac";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Strict server-side RBAC guard for every /admin/* route
  await requireAnyPermission(ADMIN_PERMISSION_KEYS);

  return <>{children}</>;
}
