import { requireAuth } from "@/lib/rbac";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuth();

  return (
    <WorkspaceShell
      userName={auth.user.name}
      userEmail={auth.user.email}
      roleName={auth.user.role.name}
      permissions={auth.permissions}
      workspaces={auth.allowedWorkspaces}
    >
      {children}
    </WorkspaceShell>
  );
}
