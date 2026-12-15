"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, revokeAllUserSessions } from "@/lib/auth";
import {
  AuthGuardError,
  hasPermission,
  requireActionPermission,
} from "@/lib/rbac";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import {
  createNotification,
  notifyUsersByPermission,
  safeNotify,
} from "@/lib/notifications";
import type { ActionResult } from "@/types";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters.")
    .max(40, "Username cannot exceed 40 characters.")
    .regex(
      /^[a-z0-9._-]+$/,
      "Username may only contain lowercase letters, numbers, dots, underscores, or hyphens."
    ),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password is too long."),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  designation: z.string().trim().max(80).optional().or(z.literal("")),
  roleId: z.string().min(1, "Select a role."),
  isActive: z.boolean().default(true),
  mustChangePassword: z.boolean().default(false),
  projectIds: z.array(z.string()).default([]),
});

const updateUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2, "Full name must be at least 2 characters."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters.")
    .max(40, "Username cannot exceed 40 characters.")
    .regex(
      /^[a-z0-9._-]+$/,
      "Username may only contain lowercase letters, numbers, dots, underscores, or hyphens."
    ),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128)
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  designation: z.string().trim().max(80).optional().or(z.literal("")),
  roleId: z.string().min(1, "Select a role."),
  isActive: z.boolean(),
  mustChangePassword: z.boolean().default(false),
  projectIds: z.array(z.string()).default([]),
});

async function countOtherActiveAdmins(excludeUserId: string): Promise<number> {
  return prisma.user.count({
    where: {
      isActive: true,
      id: { not: excludeUserId },
      role: {
        slug: "admin",
      },
    },
  });
}

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[UserAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

export async function createUserAction(
  input: z.infer<typeof createUserSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireActionPermission("admin.users.create");
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const reqInfo = await getRequestMetadata();

    const [existingEmail, existingUsername, role] = await Promise.all([
      prisma.user.findUnique({ where: { email: data.email }, select: { id: true } }),
      prisma.user.findUnique({ where: { username: data.username }, select: { id: true } }),
      prisma.role.findUnique({
        where: { id: data.roleId },
        select: { id: true, name: true, slug: true, hasAllProjectsAccess: true },
      }),
    ]);

    if (existingEmail) {
      return {
        success: false,
        error: "A user with this email address already exists.",
        fieldErrors: { email: ["Email is already in use."] },
      };
    }

    if (existingUsername) {
      return {
        success: false,
        error: "This username is already taken.",
        fieldErrors: { username: ["Username is already taken."] },
      };
    }

    if (!role) {
      return { success: false, error: "Selected role does not exist." };
    }

    const validProjects = role.hasAllProjectsAccess
      ? await prisma.project.findMany({
          where: { isActive: true },
          select: { id: true, code: true },
        })
      : await prisma.project.findMany({
          where: { id: { in: data.projectIds }, isActive: true },
          select: { id: true, code: true },
        });

    const passwordHash = await hashPassword(data.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          username: data.username,
          passwordHash,
          phone: data.phone || null,
          designation: data.designation || null,
          roleId: role.id,
          isActive: data.isActive,
          mustChangePassword: data.mustChangePassword,
        },
        select: {
          id: true,
          email: true,
          username: true,
        },
      });

      if (validProjects.length > 0) {
        await tx.userProjectAccess.createMany({
          data: validProjects.map((p) => ({
            userId: user.id,
            projectId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      return user;
    });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      metadata: {
        email: created.email,
        username: created.username,
        roleSlug: role.slug,
        isActive: data.isActive,
        projectCodes: validProjects.map((p) => p.code),
      },
      reqInfo,
    });

    await safeNotify(async () => {
      await Promise.all([
        notifyUsersByPermission({
          permissionKey: "admin.users.view",
          title: "New User Account Created",
          message: `${auth.user.name} created user ${data.name} (${role.name}).`,
          category: "ADMIN",
          severity: "INFO",
          actionUrl: "/admin/users",
          metadata: {
            createdUserId: created.id,
            roleSlug: role.slug,
          },
        }),
        createNotification({
          userId: created.id,
          title: "Welcome to CIS Accounts Management",
          message: `Your account (${created.username}) is ready under the ${role.name} role. Review your security profile and active sessions.`,
          category: "SECURITY",
          severity: "INFO",
          actionUrl: "/profile",
          metadata: {
            roleSlug: role.slug,
            createdBy: auth.user.name,
          },
        }),
      ]);
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: `User "${data.name}" created successfully.`,
      data: { id: created.id },
    };
  } catch (error) {
    return handleActionError<{ id: string }>(error);
  }
}

export async function updateUserAction(
  input: z.infer<typeof updateUserSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.users.edit");
    const parsed = updateUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const reqInfo = await getRequestMetadata();

    const targetUser = await prisma.user.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        isActive: true,
        roleId: true,
        role: { select: { id: true, slug: true, name: true } },
        projectAccesses: {
          select: {
            projectId: true,
            project: { select: { code: true } },
          },
        },
      },
    });

    if (!targetUser) {
      return { success: false, error: "User record not found." };
    }

    const newRole = await prisma.role.findUnique({
      where: { id: data.roleId },
      select: { id: true, name: true, slug: true, hasAllProjectsAccess: true },
    });

    if (!newRole) {
      return { success: false, error: "Selected role does not exist." };
    }

    // Check granular manage permission if changing status or project access
    const previousProjectIds = targetUser.projectAccesses
      .map((pa) => pa.projectId)
      .sort();
    const nextProjectIdsInput = [...new Set(data.projectIds)].sort();
    const statusChanged = targetUser.isActive !== data.isActive;
    const projectsChanged =
      !newRole.hasAllProjectsAccess &&
      JSON.stringify(previousProjectIds) !== JSON.stringify(nextProjectIdsInput);

    if ((statusChanged || projectsChanged) && !hasPermission(auth, "admin.users.manage")) {
      return {
        success: false,
        error: "Forbidden: missing admin.users.manage permission to change status or workspace assignments.",
      };
    }

    // Anti-lockout guard 1: cannot deactivate yourself
    if (targetUser.id === auth.user.id && !data.isActive) {
      return {
        success: false,
        error: "Anti-lockout protection: you cannot deactivate your own account.",
      };
    }

    // Anti-lockout guard 2: cannot demote or deactivate the last active Admin
    const isCurrentlyAdmin = targetUser.role.slug === "admin";
    const willBeActiveAdmin = newRole.slug === "admin" && data.isActive;
    if (isCurrentlyAdmin && !willBeActiveAdmin) {
      const otherAdmins = await countOtherActiveAdmins(targetUser.id);
      if (otherAdmins === 0) {
        return {
          success: false,
          error:
            "Anti-lockout protection: cannot demote or deactivate the last active Admin user.",
        };
      }
    }

    // Uniqueness checks
    const [conflictEmail, conflictUsername] = await Promise.all([
      prisma.user.findFirst({
        where: { email: data.email, id: { not: targetUser.id } },
        select: { id: true },
      }),
      prisma.user.findFirst({
        where: { username: data.username, id: { not: targetUser.id } },
        select: { id: true },
      }),
    ]);

    if (conflictEmail) {
      return {
        success: false,
        error: "Another user already uses this email address.",
        fieldErrors: { email: ["Email is already in use."] },
      };
    }
    if (conflictUsername) {
      return {
        success: false,
        error: "Another user already uses this username.",
        fieldErrors: { username: ["Username is already taken."] },
      };
    }

    const passwordReset = Boolean(data.newPassword && data.newPassword.length > 0);
    const passwordHash = passwordReset
      ? await hashPassword(data.newPassword as string)
      : undefined;

    const validProjects = newRole.hasAllProjectsAccess
      ? await prisma.project.findMany({
          where: { isActive: true },
          select: { id: true, code: true },
        })
      : await prisma.project.findMany({
          where: { id: { in: nextProjectIdsInput }, isActive: true },
          select: { id: true, code: true },
        });

    let revokedSessions = 0;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUser.id },
        data: {
          name: data.name,
          email: data.email,
          username: data.username,
          phone: data.phone || null,
          designation: data.designation || null,
          roleId: newRole.id,
          isActive: data.isActive,
          mustChangePassword: data.mustChangePassword,
          ...(passwordHash ? { passwordHash } : {}),
          ...(data.isActive
            ? { failedLoginAttempts: 0, lockedUntil: null }
            : {}),
        },
      });

      await tx.userProjectAccess.deleteMany({
        where: { userId: targetUser.id },
      });

      if (validProjects.length > 0) {
        await tx.userProjectAccess.createMany({
          data: validProjects.map((p) => ({
            userId: targetUser.id,
            projectId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      // Instant revocation when deactivated or password reset
      if (!data.isActive || passwordReset) {
        const deleted = await tx.session.deleteMany({
          where: { userId: targetUser.id },
        });
        revokedSessions = deleted.count;
      }
    });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: targetUser.id,
      metadata: {
        email: data.email,
        previousRole: targetUser.role.slug,
        newRole: newRole.slug,
        passwordReset,
        revokedSessions,
      },
      reqInfo,
    });

    if (statusChanged) {
      await logAuditEvent({
        actorId: auth.user.id,
        action: "USER_STATUS_CHANGED",
        entityType: "User",
        entityId: targetUser.id,
        metadata: {
          previousIsActive: targetUser.isActive,
          newIsActive: data.isActive,
          revokedSessions,
        },
        reqInfo,
      });
    }

    const previousCodes = targetUser.projectAccesses
      .map((pa) => pa.project.code)
      .sort();
    const newCodes = validProjects.map((p) => p.code).sort();
    if (JSON.stringify(previousCodes) !== JSON.stringify(newCodes)) {
      await logAuditEvent({
        actorId: auth.user.id,
        action: "PROJECT_ACCESS_UPDATED",
        entityType: "ProjectAccess",
        entityId: targetUser.id,
        metadata: {
          previousProjects: previousCodes,
          newProjects: newCodes,
          viaAllProjectsRole: newRole.hasAllProjectsAccess,
        },
        reqInfo,
      });
    }

    const roleChanged = targetUser.roleId !== newRole.id;
    const accessChanged =
      JSON.stringify(previousCodes) !== JSON.stringify(newCodes);

    await safeNotify(async () => {
      const tasks: Array<Promise<unknown>> = [];

      if (roleChanged || accessChanged || passwordReset) {
        const changes: string[] = [];
        if (roleChanged) changes.push(`role updated to ${newRole.name}`);
        if (accessChanged) changes.push("workspace assignments updated");
        if (passwordReset) changes.push("password reset by administrator");

        tasks.push(
          createNotification({
            userId: targetUser.id,
            title: "Account Permissions or Security Updated",
            message: `${auth.user.name} updated your account: ${changes.join(", ")}.`,
            category: "SECURITY",
            severity: "WARNING",
            actionUrl: "/profile",
            metadata: {
              roleChanged,
              accessChanged,
              passwordReset,
              updatedBy: auth.user.name,
            },
          })
        );
      }

      if (statusChanged && !data.isActive) {
        tasks.push(
          notifyUsersByPermission({
            permissionKey: "admin.users.view",
            excludeUserId: auth.user.id,
            title: "User Account Deactivated",
            message: `${auth.user.name} deactivated ${data.name} and revoked ${revokedSessions} active session(s).`,
            category: "ADMIN",
            severity: "WARNING",
            actionUrl: "/admin/users",
            metadata: {
              targetUserId: targetUser.id,
              revokedSessions,
            },
          })
        );
      }

      if (tasks.length > 0) {
        await Promise.all(tasks);
      }
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: passwordReset
        ? `User updated and all ${revokedSessions} active session(s) revoked due to password reset.`
        : `User "${data.name}" updated successfully.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function toggleUserStatusAction(
  userId: string,
  nextActive: boolean
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.users.manage");
    const reqInfo = await getRequestMetadata();

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: { select: { slug: true } },
      },
    });

    if (!targetUser) {
      return { success: false, error: "User not found." };
    }

    if (targetUser.id === auth.user.id && !nextActive) {
      return {
        success: false,
        error: "Anti-lockout protection: you cannot deactivate your own account.",
      };
    }

    if (targetUser.role.slug === "admin" && !nextActive) {
      const otherAdmins = await countOtherActiveAdmins(targetUser.id);
      if (otherAdmins === 0) {
        return {
          success: false,
          error:
            "Anti-lockout protection: cannot deactivate the last active Admin.",
        };
      }
    }

    let revokedSessions = 0;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUser.id },
        data: {
          isActive: nextActive,
          ...(nextActive ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
        },
      });

      if (!nextActive) {
        const deleted = await tx.session.deleteMany({
          where: { userId: targetUser.id },
        });
        revokedSessions = deleted.count;
      }
    });

    await logAuditEvent({
      actorId: auth.user.id,
      action: "USER_STATUS_CHANGED",
      entityType: "User",
      entityId: targetUser.id,
      metadata: {
        email: targetUser.email,
        previousIsActive: targetUser.isActive,
        newIsActive: nextActive,
        revokedSessions,
      },
      reqInfo,
    });

    if (!nextActive) {
      await safeNotify(() =>
        notifyUsersByPermission({
          permissionKey: "admin.users.view",
          excludeUserId: auth.user.id,
          title: "User Account Deactivated",
          message: `${auth.user.name} deactivated ${targetUser.name} and terminated ${revokedSessions} active session(s).`,
          category: "ADMIN",
          severity: "WARNING",
          actionUrl: "/admin/users",
          metadata: {
            targetUserId: targetUser.id,
            revokedSessions,
          },
        })
      );
    }

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: nextActive
        ? `User "${targetUser.name}" has been activated.`
        : `User "${targetUser.name}" deactivated and ${revokedSessions} session(s) immediately terminated.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function forceLogoutUserAction(
  userId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.users.manage");
    const reqInfo = await getRequestMetadata();

    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    });

    if (!targetUser) {
      return { success: false, error: "User not found." };
    }

    const revokedCount = await revokeAllUserSessions(targetUser.id);

    await logAuditEvent({
      actorId: auth.user.id,
      action: "USER_FORCE_LOGOUT",
      entityType: "Session",
      entityId: targetUser.id,
      metadata: {
        targetEmail: targetUser.email,
        revokedSessions: revokedCount,
      },
      reqInfo,
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message: `Terminated ${revokedCount} active session(s) for ${targetUser.name}.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}
