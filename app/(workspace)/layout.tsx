import { cookies } from "next/headers";
import { LAST_WORKSPACE_COOKIE_NAME } from "@/config/navigation";
import { requireAuth } from "@/lib/rbac";
import { getUserNotifications } from "@/lib/notifications";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [auth, cookieStore] = await Promise.all([requireAuth(), cookies()]);
  const notifications = await getUserNotifications(auth.user.id, "all", 30);

  // Strictly validate persisted last workspace cookie against RBAC allowedWorkspaces
  const cookieSlug = cookieStore.get(LAST_WORKSPACE_COOKIE_NAME)?.value ?? null;
  const matchedWorkspace = cookieSlug
    ? auth.allowedWorkspaces.find((w) => w.slug === cookieSlug)
    : undefined;
  const fallbackWorkspace =
    auth.allowedWorkspaces.find((w) => w.isGeneral) ??
    auth.allowedWorkspaces[0] ??
    null;
  const initialActiveWorkspaceSlug =
    matchedWorkspace?.slug ?? fallbackWorkspace?.slug ?? null;

  return (
    <WorkspaceShell
      userName={auth.user.name}
      userEmail={auth.user.email}
      roleName={auth.user.role.name}
      permissions={auth.permissions}
      workspaces={auth.allowedWorkspaces}
      initialActiveWorkspaceSlug={initialActiveWorkspaceSlug}
      initialNotifications={notifications.items}
      initialUnreadCount={notifications.unreadCount}
    >
      {children}
    </WorkspaceShell>
  );
}
