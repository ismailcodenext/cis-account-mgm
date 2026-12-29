import { forbidden, redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { hasAdminPermission } from "@/config/permissions";
import type { AuthContext, WorkspaceSummary } from "@/types";

export class AuthGuardError extends Error {
  public readonly statusCode: 401 | 403;

  constructor(statusCode: 401 | 403, message: string) {
    super(message);
    this.name = "AuthGuardError";
    this.statusCode = statusCode;
  }
}

export function hasPermission(
  auth: Pick<AuthContext, "permissions">,
  permissionKey: string
): boolean {
  return auth.permissions.includes(permissionKey);
}

export function hasAnyPermission(
  auth: Pick<AuthContext, "permissions">,
  permissionKeys: string[]
): boolean {
  return permissionKeys.some((key) => auth.permissions.includes(key));
}

export function hasProjectAccess(
  auth: Pick<AuthContext, "user" | "allowedWorkspaces">,
  projectSlug: string
): WorkspaceSummary | null {
  const normalized = projectSlug.toLowerCase();
  return (
    auth.allowedWorkspaces.find((w) => w.slug.toLowerCase() === normalized) ??
    null
  );
}

export function hasProjectAccessById(
  auth: Pick<AuthContext, "user" | "allowedWorkspaces">,
  projectId: string
): WorkspaceSummary | null {
  return auth.allowedWorkspaces.find((w) => w.id === projectId) ?? null;
}

export function getFirstAllowedWorkspacePath(
  auth: Pick<AuthContext, "allowedWorkspaces" | "permissions">
): string {
  const generalWorkspace = auth.allowedWorkspaces.find((w) => w.isGeneral);
  if (generalWorkspace) return "/general";

  const firstProject = auth.allowedWorkspaces[0];
  if (firstProject) return `/projects/${firstProject.slug}`;

  if (hasAdminPermission(auth.permissions)) {
    return "/admin/users";
  }

  return "/profile";
}

/**
 * Server Component / Layout guard: verifies authenticated active DB session.
 * Redirects to /login when unauthenticated.
 */
export async function requireAuth(): Promise<AuthContext> {
  const auth = await getCurrentSession();
  if (!auth) {
    redirect("/login");
  }
  return auth;
}

/**
 * Server Component / Layout guard: enforces a specific RBAC permission key.
 * Returns HTTP 403 Forbidden if lacking permission.
 */
export async function requirePermission(
  permissionKey: string
): Promise<AuthContext> {
  const auth = await requireAuth();
  if (!hasPermission(auth, permissionKey)) {
    forbidden();
  }
  return auth;
}

/**
 * Server Component / Layout guard: enforces at least one of the specified permission keys.
 */
export async function requireAnyPermission(
  permissionKeys: string[]
): Promise<AuthContext> {
  const auth = await requireAuth();
  if (!hasAnyPermission(auth, permissionKeys)) {
    forbidden();
  }
  return auth;
}

/**
 * Server Component / Layout guard: enforces strict server-side workspace/project isolation.
 * Works for both "general" and project slugs ("npf", "danish-tv", "dfat").
 * Returns HTTP 403 Forbidden when the user does not have access.
 */
export async function requireProjectAccess(projectSlug: string): Promise<{
  auth: AuthContext;
  workspace: WorkspaceSummary;
}> {
  const auth = await requireAuth();
  const workspace = hasProjectAccess(auth, projectSlug);
  if (!workspace) {
    forbidden();
  }
  return { auth, workspace };
}

/**
 * Server Action guard: throws AuthGuardError(401) instead of redirecting,
 * so Server Actions return structured JSON responses cleanly.
 */
export async function requireActionAuth(): Promise<AuthContext> {
  const auth = await getCurrentSession();
  if (!auth) {
    throw new AuthGuardError(401, "Your session has expired. Please sign in again.");
  }
  return auth;
}

/**
 * Server Action guard: enforces RBAC permission and throws AuthGuardError(403).
 */
export async function requireActionPermission(
  permissionKey: string
): Promise<AuthContext> {
  const auth = await requireActionAuth();
  if (!hasPermission(auth, permissionKey)) {
    throw new AuthGuardError(
      403,
      `Forbidden: missing required permission (${permissionKey}).`
    );
  }
  return auth;
}

/**
 * Server Action guard: enforces at least one RBAC permission and throws AuthGuardError(403).
 */
export async function requireActionAnyPermission(
  permissionKeys: string[]
): Promise<AuthContext> {
  const auth = await requireActionAuth();
  if (!hasAnyPermission(auth, permissionKeys)) {
    throw new AuthGuardError(
      403,
      `Forbidden: missing required permission (${permissionKeys.join(" or ")}).`
    );
  }
  return auth;
}

/**
 * Server Action guard: enforces project workspace isolation by slug.
 */
export async function requireActionProjectAccess(projectSlug: string): Promise<{
  auth: AuthContext;
  workspace: WorkspaceSummary;
}> {
  const auth = await requireActionAuth();
  const workspace = hasProjectAccess(auth, projectSlug);
  if (!workspace) {
    throw new AuthGuardError(
      403,
      `Forbidden: you do not have access to workspace "${projectSlug}".`
    );
  }
  return { auth, workspace };
}

/**
 * Server Action guard: enforces project workspace isolation by Project ID.
 */
export function requireActionProjectAccessById(
  auth: AuthContext,
  projectId: string
): WorkspaceSummary {
  const workspace = hasProjectAccessById(auth, projectId);
  if (!workspace) {
    throw new AuthGuardError(
      403,
      "Forbidden: you do not have access to the requested project workspace."
    );
  }
  return workspace;
}
