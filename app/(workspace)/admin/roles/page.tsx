import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission } from "@/lib/rbac";
import { RoleManagementClient } from "@/components/admin/RoleManagementClient";
import type { SerializedRoleRow } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Roles & Permissions",
};

export default async function AdminRolesPage() {
  const auth = await requirePermission("admin.roles.view");

  const roles = await prisma.role.findMany({
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isSystem: true,
      hasAllProjectsAccess: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { users: true } },
      permissions: {
        select: {
          permission: {
            select: { key: true },
          },
        },
      },
    },
  });

  const serializedRoles: SerializedRoleRow[] = roles.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    isSystem: r.isSystem,
    hasAllProjectsAccess: r.hasAllProjectsAccess,
    usersCount: r._count.users,
    permissionKeys: r.permissions.map((rp) => rp.permission.key),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  return (
    <RoleManagementClient
      roles={serializedRoles}
      canCreate={hasPermission(auth, "admin.roles.create")}
      canEdit={hasPermission(auth, "admin.roles.edit")}
      canManage={hasPermission(auth, "admin.roles.manage")}
    />
  );
}
