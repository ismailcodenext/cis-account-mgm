import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { RequestInfo } from "@/types";

export async function getRequestMetadata(): Promise<RequestInfo> {
  try {
    const hdrs = await headers();
    const forwardedFor = hdrs.get("x-forwarded-for");
    const realIp = hdrs.get("x-real-ip");
    const ipAddress =
      forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "127.0.0.1";
    const rawUserAgent = hdrs.get("user-agent") ?? null;
    const userAgent = rawUserAgent ? rawUserAgent.slice(0, 512) : null;

    return { ipAddress, userAgent };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}

export async function logAuditEvent(
  params: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    projectId?: string | null;
    metadata?: Prisma.InputJsonValue;
    reqInfo?: RequestInfo;
  },
  tx?: Prisma.TransactionClient
): Promise<void> {
  try {
    const reqInfo = params.reqInfo ?? (await getRequestMetadata());
    const client = tx ?? prisma;

    await client.auditLog.create({
      data: {
        userId: params.actorId,
        projectId: params.projectId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        metadata: params.metadata ?? Prisma.JsonNull,
        ipAddress: reqInfo.ipAddress,
        userAgent: reqInfo.userAgent,
      },
    });
  } catch (error) {
    console.error("[AuditLog] Failed to persist audit event:", error);
  }
}
