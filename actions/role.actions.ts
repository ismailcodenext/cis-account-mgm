"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  AuthGuardError,
  hasPermission,
  requireActionPermission,
} from "@/lib/rbac";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { notifyUsersByPermission, safeNotify } from "@/lib/notifications";
import { slugify } from "@/lib/utils";
import type { ActionResult } from "@/types";

const ESSENTIAL_ADMIN_PERMISSIONS = [
  "admin.projects.manage",
  "admin.users.view",
  "admin.users.edit",
  "admin.users.manage",
  "admin.roles.view",
  "admin.roles.edit",
  "admin.roles.manage",
  "admin.audit.view",
];

const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters.").max(60),
  description: z.string().trim().max(255).optional().or(z.literal("")),
  hasAllProjectsAccess: z.boolean().default(false),
  permissionKeys: z.array(z.string()).default([]),
});

const updateRoleSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2, "Role name must be at least 2 characters.").max(60),
  description: z.string().trim().max(255).optional().or(z.literal("")),
  hasAllProjectsAccess: z.boolean(),
  permissionKeys: z.array(z.string()).default([]),
});

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[RoleAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

export async function createRoleAction(
  input: z.infer<typeof createRoleSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireActionPermission("admin.roles.create");
    const parsed = createRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const reqInfo = await getRequestMetadata();
    const slug = slugify(data.name);

    if (!slug) {
      return {
        success: false,
        error: "Role name must contain alphanumeric characters.",
      };
    }

    if (data.hasAllProjectsAccess && !hasPermission(auth, "admin.roles.manage")) {
      return {
        success: false,
        error: "Forbidden: missing admin.roles.manage permission to grant all-workspace access.",
      };
    }

    const existing = await prisma.role.findFirst({
      where: { OR: [{ name: data.name }, { slug }] },
      select: { id: true },
    });

    if (existing) {
      return {
        success: false,
        error: "A role with this name already exists.",
        fieldErrors: { name: ["Role name must be unique."] },
      };
    }

    const validPermissions = await prisma.permission.findMany({
      where: { key: { in: data.permissionKeys } },
      select: { id: true, key: true },
    });

    const created = await prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          name: data.name,
          slug,
          description: data.description || null,
          isSystem: false,
          hasAllProjectsAccess: data.hasAllProjectsAccess,
        },
        select: { id: true, slug: true, name: true },
      });

      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      return role;
    });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "ROLE_CREATED",
      entityType: "Role",
      entityId: created.id,
      metadata: {
        name: created.name,
        slug: created.slug,
        hasAllProjectsAccess: data.hasAllProjectsAccess,
        permissionsCount: validPermissions.length,
        permissionKeys: validPermissions.map((p) => p.key),
      },
      reqInfo,
    });

    revalidatePath("/admin/roles");
    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: `Role "${created.name}" created with ${validPermissions.length} permission(s).`,
      data: { id: created.id },
    };
  } catch (error) {
    return handleActionError<{ id: string }>(error);
  }
}

export async function updateRoleAction(
  input: z.infer<typeof updateRoleSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.roles.edit");
    const parsed = updateRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const reqInfo = await getRequestMetadata();

    const role = await prisma.role.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        name: true,
        slug: true,
        isSystem: true,
        hasAllProjectsAccess: true,
        permissions: {
          select: {
            permission: { select: { key: true } },
          },
        },
      },
    });

    if (!role) {
      return { success: false, error: "Role not found." };
    }

    if (
      role.hasAllProjectsAccess !== data.hasAllProjectsAccess &&
      !hasPermission(auth, "admin.roles.manage")
    ) {
      return {
        success: false,
        error: "Forbidden: missing admin.roles.manage permission to change all-workspace access.",
      };
    }

    // Anti-lockout guard for canonical Admin role
    if (role.slug === "admin") {
      if (!data.hasAllProjectsAccess) {
        return {
          success: false,
          error:
            "Anti-lockout protection: the system Admin role must retain access to all workspaces.",
        };
      }
      const missingEssential = ESSENTIAL_ADMIN_PERMISSIONS.filter(
        (key) => !data.permissionKeys.includes(key)
      );
      if (missingEssential.length > 0) {
        return {
          success: false,
          error: `Anti-lockout protection: Admin role cannot remove essential permissions (${missingEssential.join(", ")}).`,
        };
      }
    }

    const nameConflict = await prisma.role.findFirst({
      where: { name: data.name, id: { not: role.id } },
      select: { id: true },
    });
    if (nameConflict) {
      return {
        success: false,
        error: "Another role already uses this name.",
        fieldErrors: { name: ["Role name must be unique."] },
      };
    }

    const validPermissions = await prisma.permission.findMany({
      where: { key: { in: data.permissionKeys } },
      select: { id: true, key: true },
    });

    const previousKeys = role.permissions.map((rp) => rp.permission.key);
    const nextKeys = validPermissions.map((p) => p.key);
    const added = nextKeys.filter((k) => !previousKeys.includes(k));
    const removed = previousKeys.filter((k) => !nextKeys.includes(k));

    await prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: role.id },
        data: {
          name: data.name,
          description: data.description || null,
          hasAllProjectsAccess: data.hasAllProjectsAccess,
        },
      });

      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });

      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
          skipDuplicates: true,
        });
      }
    });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "ROLE_PERMISSIONS_UPDATED",
      entityType: "Role",
      entityId: role.id,
      metadata: {
        roleName: data.name,
        roleSlug: role.slug,
        hasAllProjectsAccess: data.hasAllProjectsAccess,
        addedPermissions: added,
        removedPermissions: removed,
        totalPermissions: nextKeys.length,
      },
      reqInfo,
    });

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "admin.roles.view",
        title: "Role Permissions Updated",
        message: `${auth.user.name} updated "${data.name}" (+${added.length} added, -${removed.length} removed; ${nextKeys.length} active permissions).`,
        category: "ADMIN",
        severity: "INFO",
        actionUrl: "/admin/roles",
        metadata: {
          roleId: role.id,
          roleSlug: role.slug,
          addedCount: added.length,
          removedCount: removed.length,
        },
      })
    );

    revalidatePath("/admin/roles");
    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: `Role "${data.name}" updated (${nextKeys.length} active permissions).`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteRoleAction(roleId: string): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.roles.manage");
    const reqInfo = await getRequestMetadata();

    const role = await prisma.role.findUnique({
      where: { id: roleId },
      select: {
        id: true,
        name: true,
        slug: true,
        isSystem: true,
        _count: { select: { users: true } },
      },
    });

    if (!role) {
      return { success: false, error: "Role not found." };
    }

    if (role.isSystem) {
      return {
        success: false,
        error: "System roles are protected and cannot be deleted.",
      };
    }

    if (role._count.users > 0) {
      return {
        success: false,
        error: `Cannot delete "${role.name}" while ${role._count.users} user(s) are assigned to it. Reassign them first.`,
      };
    }

    await prisma.role.delete({ where: { id: role.id } });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "ROLE_DELETED",
      entityType: "Role",
      entityId: role.id,
      metadata: {
        name: role.name,
        slug: role.slug,
      },
      reqInfo,
    });

    revalidatePath("/admin/roles");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: `Custom role "${role.name}" deleted.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}
