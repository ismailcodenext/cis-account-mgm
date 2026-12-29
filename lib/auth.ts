import crypto from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getRequestMetadata } from "@/lib/audit";
import type { AuthContext, RequestInfo, WorkspaceSummary } from "@/types";

export const SESSION_COOKIE_NAME = "cis_session";
const BCRYPT_SALT_ROUNDS = 12;

function getSessionTtlMs(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS ?? 12);
  const validHours = Number.isFinite(hours) && hours > 0 ? hours : 12;
  return validHours * 60 * 60 * 1000;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function setSessionCookie(
  rawToken: string,
  expiresAt: Date
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}

export async function createSession(
  userId: string,
  reqInfo?: RequestInfo
): Promise<{ sessionId: string; expiresAt: Date }> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + getSessionTtlMs());
  const meta = reqInfo ?? (await getRequestMetadata());

  const session = await prisma.session.create({
    data: {
      tokenHash,
      userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      expiresAt,
    },
    select: {
      id: true,
      expiresAt: true,
    },
  });

  await setSessionCookie(rawToken, session.expiresAt);
  return { sessionId: session.id, expiresAt: session.expiresAt };
}

export async function revokeCurrentSession(): Promise<{
  userId: string | null;
  sessionId: string | null;
}> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  let userId: string | null = null;
  let sessionId: string | null = null;

  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    const existing = await prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true },
    });
    if (existing) {
      userId = existing.userId;
      sessionId = existing.id;
      await prisma.session.delete({ where: { id: existing.id } }).catch(() => {});
    }
  }

  await clearSessionCookie();
  return { userId, sessionId };
}

export async function revokeSessionById(
  sessionId: string,
  userId: string
): Promise<boolean> {
  const result = await prisma.session.deleteMany({
    where: { id: sessionId, userId },
  });
  return result.count > 0;
}

export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string
): Promise<number> {
  const result = await prisma.session.deleteMany({
    where: {
      userId,
      ...(exceptSessionId ? { NOT: { id: exceptSessionId } } : {}),
    },
  });
  return result.count;
}

/**
 * Validates the current HTTP-only cookie against the MySQL `sessions` table.
 * Memoized per request via React `cache()` and strictly strips `passwordHash` and `tokenHash`.
 */
export const getCurrentSession = cache(async (): Promise<AuthContext | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  if (!process.env.DATABASE_URL) {
    console.error("[Auth] DATABASE_URL environment variable is not configured.");
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);

  let session;
  try {
    session = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            username: true,
            phone: true,
            designation: true,
            isActive: true,
            mustChangePassword: true,
            lastLoginAt: true,
            createdAt: true,
            role: {
              select: {
                id: true,
                name: true,
                slug: true,
                isSystem: true,
                hasAllProjectsAccess: true,
                permissions: {
                  select: {
                    permission: {
                      select: {
                        key: true,
                      },
                    },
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
                    _count: {
                      select: { centers: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  } catch (error) {
    console.error("[Auth] Failed to validate session against MySQL:", error);
    return null;
  }

  if (!session) return null;

  // Reject expired sessions and clean them up
  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Enforce instant revocation if user was deactivated
  if (!session.user.isActive) {
    await prisma.session.deleteMany({ where: { userId: session.user.id } }).catch(() => {});
    return null;
  }

  let allowedWorkspaces: WorkspaceSummary[];

  if (session.user.role.hasAllProjectsAccess) {
    try {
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
          _count: {
            select: { centers: true },
          },
        },
      });
      allowedWorkspaces = allProjects.map((p) => ({
        id: p.id,
        code: p.code,
        slug: p.slug,
        name: p.name,
        description: p.description,
        donorName: p.donorName,
        centersCount: p.centersCount,
        isGeneral: p.isGeneral,
        isActive: p.isActive,
        centerCount: Math.max(p._count.centers, p.centersCount),
      }));
    } catch (error) {
      console.error("[Auth] Failed to load active workspaces:", error);
      return null;
    }
  } else {
    allowedWorkspaces = session.user.projectAccesses
      .map((a) => a.project)
      .filter((p) => p.isActive)
      .sort((a, b) => {
        if (a.isGeneral !== b.isGeneral) return a.isGeneral ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((p) => ({
        id: p.id,
        code: p.code,
        slug: p.slug,
        name: p.name,
        description: p.description,
        donorName: p.donorName,
        centersCount: p.centersCount,
        isGeneral: p.isGeneral,
        isActive: p.isActive,
        centerCount: Math.max(p._count.centers, p.centersCount),
      }));
  }

  const permissions = session.user.role.permissions.map((rp) => rp.permission.key);

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      username: session.user.username,
      phone: session.user.phone,
      designation: session.user.designation,
      isActive: session.user.isActive,
      mustChangePassword: session.user.mustChangePassword,
      lastLoginAt: session.user.lastLoginAt,
      createdAt: session.user.createdAt,
      role: {
        id: session.user.role.id,
        name: session.user.role.name,
        slug: session.user.role.slug,
        isSystem: session.user.role.isSystem,
        hasAllProjectsAccess: session.user.role.hasAllProjectsAccess,
      },
    },
    permissions,
    allowedWorkspaces,
  };
});
