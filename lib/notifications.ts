import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  NotificationCategory,
  NotificationSeverity,
  SerializedNotificationRow,
} from "@/types";

type DbClient = Prisma.TransactionClient | typeof prisma;

const VALID_CATEGORIES: ReadonlySet<NotificationCategory> = new Set([
  "TREASURY",
  "APPROVAL",
  "SECURITY",
  "ADMIN",
  "SYSTEM",
]);

const VALID_SEVERITIES: ReadonlySet<NotificationSeverity> = new Set([
  "INFO",
  "SUCCESS",
  "WARNING",
  "CRITICAL",
]);

export function sanitizeInternalUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.length > 255) return null;
  return trimmed;
}

function normalizeCategory(value: string): NotificationCategory {
  return VALID_CATEGORIES.has(value as NotificationCategory)
    ? (value as NotificationCategory)
    : "SYSTEM";
}

function normalizeSeverity(value: string): NotificationSeverity {
  return VALID_SEVERITIES.has(value as NotificationSeverity)
    ? (value as NotificationSeverity)
    : "INFO";
}

function clampText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 1)}…` : trimmed;
}

export interface CreateNotificationInput {
  userId: string;
  projectId?: string | null;
  title: string;
  message: string;
  category: NotificationCategory;
  severity?: NotificationSeverity;
  actionUrl?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export async function createNotification(
  input: CreateNotificationInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client: DbClient = tx ?? prisma;

  await client.notification.create({
    data: {
      userId: input.userId,
      projectId: input.projectId ?? null,
      title: clampText(input.title, 160),
      message: clampText(input.message, 500),
      category: input.category,
      severity: input.severity ?? "INFO",
      actionUrl: sanitizeInternalUrl(input.actionUrl),
      metadata: input.metadata,
    },
  });
}

export interface NotifyUsersByPermissionInput {
  permissionKey: string;
  projectId?: string | null;
  excludeUserId?: string | null;
  title: string;
  message: string;
  category: NotificationCategory;
  severity?: NotificationSeverity;
  actionUrl?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export async function notifyUsersByPermission(
  input: NotifyUsersByPermissionInput,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const client: DbClient = tx ?? prisma;

  const recipients = await client.user.findMany({
    where: {
      isActive: true,
      ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
      role: {
        permissions: {
          some: {
            permission: {
              key: input.permissionKey,
            },
          },
        },
      },
      ...(input.projectId
        ? {
            OR: [
              { role: { hasAllProjectsAccess: true } },
              {
                projectAccesses: {
                  some: {
                    projectId: input.projectId,
                  },
                },
              },
            ],
          }
        : {}),
    },
    select: { id: true },
  });

  if (recipients.length === 0) return 0;

  const safeTitle = clampText(input.title, 160);
  const safeMessage = clampText(input.message, 500);
  const safeUrl = sanitizeInternalUrl(input.actionUrl);
  const severity = input.severity ?? "INFO";

  const created = await client.notification.createMany({
    data: recipients.map((recipient) => ({
      userId: recipient.id,
      projectId: input.projectId ?? null,
      title: safeTitle,
      message: safeMessage,
      category: input.category,
      severity,
      actionUrl: safeUrl,
      metadata: input.metadata,
    })),
  });

  return created.count;
}

/**
 * Non-blocking wrapper so a notification write error (or pending schema migration)
 * can never break primary authentication, RBAC, or administrative mutations.
 */
export async function safeNotify(task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "UNKNOWN";
    console.warn(`[Notification] Non-blocking trigger skipped (${code}).`);
  }
}

export interface UserNotificationsSnapshot {
  items: SerializedNotificationRow[];
  unreadCount: number;
}

export async function getUserNotifications(
  userId: string,
  filter: "all" | "unread" = "all",
  limit = 30
): Promise<UserNotificationsSnapshot> {
  try {
    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(filter === "unread" ? { isRead: false } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          projectId: true,
          project: {
            select: { code: true },
          },
          title: true,
          message: true,
          category: true,
          severity: true,
          actionUrl: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({
        where: {
          userId,
          isRead: false,
        },
      }),
    ]);

    const items: SerializedNotificationRow[] = rows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      projectCode: row.project?.code ?? null,
      title: row.title,
      message: row.message,
      category: normalizeCategory(row.category),
      severity: normalizeSeverity(row.severity),
      actionUrl: sanitizeInternalUrl(row.actionUrl),
      isRead: row.isRead,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));

    return { items, unreadCount };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "UNKNOWN";
    console.warn(`[Notification] Snapshot fallback returned (${code}).`);
    return { items: [], unreadCount: 0 };
  }
}
