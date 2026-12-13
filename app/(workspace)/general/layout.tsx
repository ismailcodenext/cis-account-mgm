import { requirePermission, requireProjectAccess } from "@/lib/rbac";

export default async function GeneralWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Strict server-side workspace guard for GENERAL mother workspace
  await requireProjectAccess("general");
  await requirePermission("dashboard.view");

  return <>{children}</>;
}
