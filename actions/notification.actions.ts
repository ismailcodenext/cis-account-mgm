"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthGuardError, requireActionAuth } from "@/lib/rbac";
import { getUserNotifications } from "@/lib/notifications";
import type { ActionResult, SerializedNotificationRow } from "@/types";

const filterSchema = z.enum(["all", "unread"]).default("all");
const notificationIdSchema = z
  .string()
  .trim()
  .cuid("Invalid notification identifier.");

function getPrismaErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  if (getPrismaErrorCode(error) === "P2021") {
    return {
      success: false,
      error: "Notifications table is not yet initialized. Apply the database migration first.",
    };
  }
  console.error("[NotificationAction] Unexpected error:", error);
  return {
    success: false,
    error: "Unable to update notifications right now. Please try again.",
  };
}

export async function fetchNotificationsAction(
  filter: "all" | "unread" = "all"
): Promise<
  ActionResult<{ items: SerializedNotificationRow[]; unreadCount: number }>
> {
  try {
    const auth = await requireActionAuth();
    const parsed = filterSchema.safeParse(filter);
    if (!parsed.success) {
      return { success: false, error: "Invalid notification filter." };
    }

    const snapshot = await getUserNotifications(auth.user.id, parsed.data, 30);
    return {
      success: true,
      data: snapshot,
    };
  } catch (error) {
    return handleActionError<{
      items: SerializedNotificationRow[];
      unreadCount: number;
    }>(error);
  }
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<ActionResult<{ unreadCount: number }>> {
  try {
    const auth = await requireActionAuth();
    const parsed = notificationIdSchema.safeParse(notificationId);
    if (!parsed.success) {
      return { success: false, error: "Invalid notification ID." };
    }

    await prisma.notification.updateMany({
      where: {
        id: parsed.data,
        userId: auth.user.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId: auth.user.id, isRead: false },
    });

    return {
      success: true,
      data: { unreadCount },
    };
  } catch (error) {
    return handleActionError<{ unreadCount: number }>(error);
  }
}

export async function markAllNotificationsReadAction(): Promise<
  ActionResult<{ updatedCount: number; unreadCount: number }>
> {
  try {
    const auth = await requireActionAuth();

    const updated = await prisma.notification.updateMany({
      where: {
        userId: auth.user.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return {
      success: true,
      data: { updatedCount: updated.count, unreadCount: 0 },
    };
  } catch (error) {
    return handleActionError<{ updatedCount: number; unreadCount: number }>(
      error
    );
  }
}

export async function deleteNotificationAction(
  notificationId: string
): Promise<ActionResult<{ unreadCount: number }>> {
  try {
    const auth = await requireActionAuth();
    const parsed = notificationIdSchema.safeParse(notificationId);
    if (!parsed.success) {
      return { success: false, error: "Invalid notification ID." };
    }

    await prisma.notification.deleteMany({
      where: {
        id: parsed.data,
        userId: auth.user.id,
      },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId: auth.user.id, isRead: false },
    });

    return {
      success: true,
      data: { unreadCount },
    };
  } catch (error) {
    return handleActionError<{ unreadCount: number }>(error);
  }
}

export async function clearReadNotificationsAction(): Promise<
  ActionResult<{ deletedCount: number }>
> {
  try {
    const auth = await requireActionAuth();

    const deleted = await prisma.notification.deleteMany({
      where: {
        userId: auth.user.id,
        isRead: true,
      },
    });

    return {
      success: true,
      data: { deletedCount: deleted.count },
    };
  } catch (error) {
    return handleActionError<{ deletedCount: number }>(error);
  }
}
