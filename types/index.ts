export interface WorkspaceSummary {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  isGeneral: boolean;
  isActive: boolean;
  centerCount?: number;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  designation: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  role: {
    id: string;
    name: string;
    slug: string;
    isSystem: boolean;
    hasAllProjectsAccess: boolean;
  };
}

export interface AuthContext {
  sessionId: string;
  expiresAt: Date;
  user: SafeUser;
  permissions: string[];
  allowedWorkspaces: WorkspaceSummary[];
}

export interface ActionResult<T = undefined> {
  success: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: T;
}

export interface RequestInfo {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface SerializedUserRow {
  id: string;
  name: string;
  email: string;
  username: string;
  phone: string | null;
  designation: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  roleId: string;
  roleName: string;
  roleSlug: string;
  roleHasAllProjectsAccess: boolean;
  projectIds: string[];
  projectCodes: string[];
  activeSessionsCount: number;
}

export interface SerializedRoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  hasAllProjectsAccess: boolean;
  usersCount: number;
  permissionKeys: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SerializedAuditLogRow {
  id: string;
  userId: string | null;
  actorName: string;
  actorEmail: string | null;
  projectId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export type NotificationCategory =
  | "TREASURY"
  | "APPROVAL"
  | "SECURITY"
  | "ADMIN"
  | "SYSTEM";

export type NotificationSeverity = "INFO" | "SUCCESS" | "WARNING" | "CRITICAL";

export interface SerializedNotificationRow {
  id: string;
  projectId: string | null;
  projectCode: string | null;
  title: string;
  message: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}
