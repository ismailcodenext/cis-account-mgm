import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/rbac";
import { UserManagementClient } from "@/components/admin/UserManagementClient";
import type { SerializedUserRow, WorkspaceSummary } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "User Management",
};

export default async function AdminUsersPage() {
  const auth = await requirePermission("admin.users.view");
  const now = new Date();

  const [users, roles, projects] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        phone: true,
        designation: true,
        isActive: true,
        mustChangePassword: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        lastLoginAt: true,
        createdAt: true,
        roleId: true,
        role: {
          select: {
            name: true,
            slug: true,
            hasAllProjectsAccess: true,
          },
        },
        projectAccesses: {
          select: {
            projectId: true,
            project: {
              select: { code: true },
            },
          },
        },
        sessions: {
          where: { expiresAt: { gt: now } },
          select: { id: true },
        },
      },
    }),
    prisma.role.findMany({
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
        hasAllProjectsAccess: true,
      },
    }),
    prisma.project.findMany({
      where: { isActive: true },
      orderBy: [{ isGeneral: "desc" }, { name: "asc" }],
      select: {
        id: true,
        code: true,
        slug: true,
        name: true,
        description: true,
        donorName: true,
        centersCount: true,
        isGeneral: true,
        isActive: true,
      },
    }),
  ]);

  const serializedUsers: SerializedUserRow[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    phone: u.phone,
    designation: u.designation,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    failedLoginAttempts: u.failedLoginAttempts,
    lockedUntil: u.lockedUntil ? u.lockedUntil.toISOString() : null,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    roleId: u.roleId,
    roleName: u.role.name,
    roleSlug: u.role.slug,
    roleHasAllProjectsAccess: u.role.hasAllProjectsAccess,
    projectIds: u.projectAccesses.map((pa) => pa.projectId),
    projectCodes: u.projectAccesses.map((pa) => pa.project.code),
    activeSessionsCount: u.sessions.length,
  }));

  const workspaceList: WorkspaceSummary[] = projects;

  return (
    <UserManagementClient
      currentUserId={auth.user.id}
      users={serializedUsers}
      roles={roles}
      workspaces={workspaceList}
      canCreate={hasPermission(auth, "admin.users.create")}
      canEdit={hasPermission(auth, "admin.users.edit")}
      canManage={hasPermission(auth, "admin.users.manage")}
    />
  );
}
