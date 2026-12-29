import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { ProjectManagementClient } from "@/components/admin/ProjectManagementClient";
import type { SerializedProjectRow } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Projects & Workspaces",
};

export default async function AdminProjectsPage() {
  await requirePermission("admin.projects.manage");

  const projects = await prisma.project.findMany({
    orderBy: [{ isGeneral: "desc" }, { isActive: "desc" }, { name: "asc" }],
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
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          centers: true,
          userAccesses: true,
          accountHeads: true,
          treasuryAccounts: true,
        },
      },
    },
  });

  const serialized: SerializedProjectRow[] = projects.map((p) => ({
    id: p.id,
    code: p.code,
    slug: p.slug,
    name: p.name,
    description: p.description,
    donorName: p.donorName,
    centersCount: p.centersCount,
    isGeneral: p.isGeneral,
    isActive: p.isActive,
    registeredCentersCount: p._count.centers,
    assignedUsersCount: p._count.userAccesses,
    accountHeadsCount: p._count.accountHeads,
    treasuryAccountsCount: p._count.treasuryAccounts,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  return <ProjectManagementClient projects={serialized} />;
}
