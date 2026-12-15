import { requireAuth } from "@/lib/rbac";
import { getUserNotifications } from "@/lib/notifications";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuth();
  const notifications = await getUserNotifications(auth.user.id, "all", 30);

  return (
    <WorkspaceShell
      userName={auth.user.name}
      userEmail={auth.user.email}
      roleName={auth.user.role.name}
      permissions={auth.permissions}
      workspaces={auth.allowedWorkspaces}
      initialNotifications={notifications.items}
      initialUnreadCount={notifications.unreadCount}
    >
      {children}
    </WorkspaceShell>
  );
}
