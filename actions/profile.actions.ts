"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  createSession,
  hashPassword,
  revokeAllUserSessions,
  revokeSessionById,
  verifyPassword,
} from "@/lib/auth";
import { AuthGuardError, requireActionAuth } from "@/lib/rbac";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { createNotification, safeNotify } from "@/lib/notifications";
import type { ActionResult } from "@/types";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(128, "Password is too long."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ["newPassword"],
    message: "New password must differ from your current password.",
  });

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[ProfileAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

export async function changeOwnPasswordAction(
  input: z.infer<typeof changePasswordSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionAuth();
    const parsed = changePasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const reqInfo = await getRequestMetadata();

    const userRecord = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, passwordHash: true },
    });

    if (!userRecord) {
      return { success: false, error: "User account not found." };
    }

    const isMatch = await verifyPassword(
      parsed.data.currentPassword,
      userRecord.passwordHash
    );

    if (!isMatch) {
      await logAuditEvent({
        actorId: auth.user.id,
        action: "PASSWORD_CHANGE_FAILED",
        entityType: "User",
        entityId: auth.user.id,
        metadata: { reason: "CURRENT_PASSWORD_MISMATCH" },
        reqInfo,
      });
      return {
        success: false,
        error: "Current password is incorrect.",
        fieldErrors: { currentPassword: ["Incorrect current password."] },
      };
    }

    const nextHash = await hashPassword(parsed.data.newPassword);

    // Update password and revoke ALL existing sessions immediately
    let revokedCount = 0;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.user.id },
        data: {
          passwordHash: nextHash,
          mustChangePassword: false,
        },
      });
      const deleted = await tx.session.deleteMany({
        where: { userId: auth.user.id },
      });
      revokedCount = deleted.count;
    });

    // Issue a freshly rotated session for the active browser
    const freshSession = await createSession(auth.user.id, reqInfo);

    await logAuditEvent({
      actorId: auth.user.id,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: auth.user.id,
      metadata: {
        revokedPreviousSessions: revokedCount,
        newSessionId: freshSession.sessionId,
      },
      reqInfo,
    });

    await safeNotify(() =>
      createNotification({
        userId: auth.user.id,
        title: "Password Updated Successfully",
        message: `Your account password was changed and ${revokedCount} previous session(s) were revoked.`,
        category: "SECURITY",
        severity: "SUCCESS",
        actionUrl: "/profile",
        metadata: {
          revokedPreviousSessions: revokedCount,
        },
      })
    );

    revalidatePath("/profile");
    revalidatePath("/admin/audit-logs");

    return {
      success: true,
      message:
        "Password updated successfully. All previous sessions were revoked and your current session has been rotated.",
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function revokeOwnSessionAction(
  sessionId: string
): Promise<ActionResult<{ signedOutSelf: boolean }>> {
  try {
    const auth = await requireActionAuth();
    const reqInfo = await getRequestMetadata();

    const deleted = await revokeSessionById(sessionId, auth.user.id);
    if (!deleted) {
      return { success: false, error: "Session was not found or already expired." };
    }

    const signedOutSelf = sessionId === auth.sessionId;
    if (signedOutSelf) {
      await clearSessionCookie();
    }

    await logAuditEvent({
      actorId: auth.user.id,
      action: "SESSION_REVOKED",
      entityType: "Session",
      entityId: sessionId,
      metadata: { signedOutSelf },
      reqInfo,
    });

    revalidatePath("/profile");
    return {
      success: true,
      message: signedOutSelf
        ? "Current session signed out."
        : "Selected session has been revoked.",
      data: { signedOutSelf },
    };
  } catch (error) {
    return handleActionError<{ signedOutSelf: boolean }>(error);
  }
}

export async function revokeOtherSessionsAction(): Promise<ActionResult> {
  try {
    const auth = await requireActionAuth();
    const reqInfo = await getRequestMetadata();

    const count = await revokeAllUserSessions(auth.user.id, auth.sessionId);

    await logAuditEvent({
      actorId: auth.user.id,
      action: "OTHER_SESSIONS_REVOKED",
      entityType: "Session",
      entityId: auth.user.id,
      metadata: { revokedCount: count },
      reqInfo,
    });

    revalidatePath("/profile");

    return {
      success: true,
      message:
        count > 0
          ? `Signed out ${count} other active session(s).`
          : "No other active sessions were found.",
    };
  } catch (error) {
    return handleActionError(error);
  }
}
