import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { AuditLogClient } from "@/components/admin/AuditLogClient";
import type { SerializedAuditLogRow } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Audit Logs",
};

export default async function AdminAuditLogsPage() {
  await requirePermission("admin.audit.view");

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      id: true,
      userId: true,
      projectId: true,
      action: true,
      entityType: true,
      entityId: true,
      metadata: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });

  const serializedLogs: SerializedAuditLogRow[] = logs.map((log) => ({
    id: log.id,
    userId: log.userId,
    actorName: log.user?.name ?? "System / Unauthenticated",
    actorEmail: log.user?.email ?? null,
    projectId: log.projectId,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    metadata:
      log.metadata && typeof log.metadata === "object" && !Array.isArray(log.metadata)
        ? (log.metadata as Record<string, unknown>)
        : null,
    ipAddress: log.ipAddress,
    userAgent: log.userAgent,
    createdAt: log.createdAt.toISOString(),
  }));

  return <AuditLogClient logs={serializedLogs} />;
}
