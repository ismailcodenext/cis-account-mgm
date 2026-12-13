import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { ProfileClient } from "@/components/profile/ProfileClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profile & Security",
};

interface ProfilePageProps {
  searchParams: Promise<{ forcePasswordChange?: string }>;
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const auth = await requireAuth();
  const params = await searchParams;

  const activeSessions = await prisma.session.findMany({
    where: {
      userId: auth.user.id,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  const serializedSessions = activeSessions.map((s) => ({
    id: s.id,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    isCurrent: s.id === auth.sessionId,
  }));

  return (
    <ProfileClient
      user={{
        name: auth.user.name,
        email: auth.user.email,
        username: auth.user.username,
        phone: auth.user.phone,
        designation: auth.user.designation,
        roleName: auth.user.role.name,
        mustChangePassword:
          auth.user.mustChangePassword || params.forcePasswordChange === "1",
        lastLoginAt: auth.user.lastLoginAt
          ? auth.user.lastLoginAt.toISOString()
          : null,
      }}
      workspaces={auth.allowedWorkspaces}
      permissionsCount={auth.permissions.length}
      sessions={serializedSessions}
    />
  );
}
