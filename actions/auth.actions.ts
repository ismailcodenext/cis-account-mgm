"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  revokeCurrentSession,
  verifyPassword,
} from "@/lib/auth";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { notifyUsersByPermission, safeNotify } from "@/lib/notifications";
import { getFirstAllowedWorkspacePath } from "@/lib/rbac";
import type { ActionResult, WorkspaceSummary } from "@/types";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(2, "Enter your email address or username."),
  password: z.string().min(1, "Password is required."),
  next: z.string().optional(),
});

function sanitizeNextPath(nextPath?: string): string | null {
  if (!nextPath) return null;
  if (!nextPath.startsWith("/") || nextPath.startsWith("//")) return null;
  if (nextPath.startsWith("/login") || nextPath.startsWith("/api/")) return null;
  return nextPath;
}

function mapDatabaseAuthError(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code ?? "";
  const msg = err?.message ?? "";

  if (!process.env.DATABASE_URL) {
    return "Server configuration error: DATABASE_URL is not configured in the deployment environment.";
  }
  if (code === "P1001" || msg.includes("Can't reach database server")) {
    return "Cannot connect to the MySQL database server. Verify DATABASE_URL and network/SSL access.";
  }
  if (code === "P1000" || msg.includes("Authentication failed")) {
    return "MySQL database authentication failed. Verify the credentials in DATABASE_URL.";
  }
  if (code === "P2021" || msg.includes("does not exist")) {
    return "Database tables are not initialized yet. Run `npx prisma migrate deploy` and `npx prisma db seed`.";
  }
  return "Unable to complete sign-in due to a server database error. Check deployment runtime logs.";
}

export async function loginAction(
  input: z.infer<typeof loginSchema>
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: "Please check your login credentials.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  if (!process.env.DATABASE_URL) {
    console.error("[Auth] loginAction aborted: DATABASE_URL is missing.");
    return {
      success: false,
      error:
        "Server configuration error: DATABASE_URL is not configured in Vercel Environment Variables.",
    };
  }

  try {
    const reqInfo = await getRequestMetadata();
    const identifier = parsed.data.identifier.toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier }, { username: identifier }],
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      passwordHash: true,
      isActive: true,
      mustChangePassword: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      role: {
        select: {
          slug: true,
          hasAllProjectsAccess: true,
          permissions: {
            select: {
              permission: { select: { key: true } },
            },
          },
        },
      },
      projectAccesses: {
        select: {
          project: {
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
          },
        },
      },
    },
  });

  if (!user) {
    await logAuditEvent({
      actorId: null,
      action: "AUTH_FAILED",
      entityType: "Session",
      metadata: {
        identifier,
        reason: "USER_NOT_FOUND",
      },
      reqInfo,
    });
    return {
      success: false,
      error: "Invalid email/username or password.",
    };
  }

  if (!user.isActive) {
    await logAuditEvent({
      actorId: user.id,
      action: "AUTH_FAILED",
      entityType: "User",
      entityId: user.id,
      metadata: {
        identifier,
        reason: "ACCOUNT_INACTIVE",
      },
      reqInfo,
    });
    return {
      success: false,
      error:
        "This account has been deactivated. Contact the CIS System Administrator.",
    };
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    const minutesLeft = Math.max(
      1,
      Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000)
    );
    await logAuditEvent({
      actorId: user.id,
      action: "AUTH_FAILED",
      entityType: "User",
      entityId: user.id,
      metadata: {
        identifier,
        reason: "ACCOUNT_LOCKED",
        lockedUntil: user.lockedUntil.toISOString(),
      },
      reqInfo,
    });
    return {
      success: false,
      error: `Account temporarily locked due to multiple failed attempts. Try again in ${minutesLeft} minute(s).`,
    };
  }

  const passwordValid = await verifyPassword(
    parsed.data.password,
    user.passwordHash
  );

  if (!passwordValid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000)
      : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextAttempts,
        lockedUntil,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      action: "AUTH_FAILED",
      entityType: "User",
      entityId: user.id,
      metadata: {
        identifier,
        reason: shouldLock ? "INVALID_PASSWORD_LOCKED" : "INVALID_PASSWORD",
        failedLoginAttempts: nextAttempts,
        lockedUntil: lockedUntil ? lockedUntil.toISOString() : null,
      },
      reqInfo,
    });

    if (shouldLock) {
      await safeNotify(() =>
        notifyUsersByPermission({
          permissionKey: "admin.audit.view",
          title: "Account Locked After Failed Logins",
          message: `${user.name} (${user.email}) was locked for ${LOCK_DURATION_MINUTES} minutes after ${nextAttempts} consecutive failed sign-in attempts.`,
          category: "SECURITY",
          severity: "CRITICAL",
          actionUrl: "/admin/audit-logs",
          metadata: {
            lockedUserId: user.id,
            email: user.email,
            failedLoginAttempts: nextAttempts,
            ipAddress: reqInfo.ipAddress,
          },
        })
      );

      return {
        success: false,
        error: `Too many failed login attempts. Your account has been locked for ${LOCK_DURATION_MINUTES} minutes.`,
      };
    }

    const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
    return {
      success: false,
      error: `Invalid email/username or password. ${remaining} attempt(s) remaining before temporary lockout.`,
    };
  }

  // Successful login: reset lockout counters & record lastLoginAt
  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  const { sessionId } = await createSession(user.id, reqInfo);

  await logAuditEvent({
    actorId: user.id,
    action: "AUTH_LOGIN",
    entityType: "Session",
    entityId: sessionId,
    metadata: {
      username: user.username,
      role: user.role.slug,
    },
    reqInfo,
  });

  if (user.mustChangePassword) {
    return {
      success: true,
      data: { redirectTo: "/profile?forcePasswordChange=1" },
    };
  }

  // Compute default landing workspace
  let allowedWorkspaces: WorkspaceSummary[];
  if (user.role.hasAllProjectsAccess) {
    const allProjects = await prisma.project.findMany({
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
    });
    allowedWorkspaces = allProjects;
  } else {
    allowedWorkspaces = user.projectAccesses
      .map((a) => a.project)
      .filter((p) => p.isActive)
      .sort((a, b) => {
        if (a.isGeneral !== b.isGeneral) return a.isGeneral ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }

  const permissions = user.role.permissions.map((rp) => rp.permission.key);
  const safeNext = sanitizeNextPath(parsed.data.next);
  const defaultPath = getFirstAllowedWorkspacePath({
    allowedWorkspaces,
    permissions,
  });

  return {
    success: true,
    data: { redirectTo: safeNext ?? defaultPath },
  };
  } catch (error) {
    console.error("[Auth] loginAction failed:", error);
    return {
      success: false,
      error: mapDatabaseAuthError(error),
    };
  }
}

export async function logoutAction(): Promise<ActionResult> {
  try {
    const reqInfo = await getRequestMetadata();
    const { userId, sessionId } = await revokeCurrentSession();

    if (userId) {
      await logAuditEvent({
        actorId: userId,
        action: "AUTH_LOGOUT",
        entityType: "Session",
        entityId: sessionId,
        metadata: { initiatedBy: "server_action" },
        reqInfo,
      });
    }

    return { success: true, message: "Signed out successfully." };
  } catch (error) {
    console.error("[Auth] logoutAction failed:", error);
    return { success: true, message: "Signed out." };
  }
}
