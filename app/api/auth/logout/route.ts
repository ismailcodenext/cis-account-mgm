import { NextResponse } from "next/server";
import { revokeCurrentSession } from "@/lib/auth";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";

export async function POST() {
  const reqInfo = await getRequestMetadata();
  const { userId, sessionId } = await revokeCurrentSession();

  if (userId) {
    await logAuditEvent({
      actorId: userId,
      action: "AUTH_LOGOUT",
      entityType: "Session",
      entityId: sessionId,
      metadata: { initiatedBy: "api_route" },
      reqInfo,
    });
  }

  return NextResponse.json({ success: true });
}
