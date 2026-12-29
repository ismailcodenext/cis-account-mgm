import type { Metadata } from "next";
import {
  hasAnyPermission,
  hasPermission,
  requireAuth,
  requirePermission,
} from "@/lib/rbac";
import { getProjectsDirectoryData } from "@/lib/accounting-reports";
import { ProjectsDirectoryClient } from "@/components/dashboard/ProjectsDirectoryClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Projects Directory",
};

export default async function ProjectsDirectoryPage() {
  const auth = await requireAuth();
  await requirePermission("dashboard.view");

  const data = await getProjectsDirectoryData(auth.allowedWorkspaces);

  return (
    <ProjectsDirectoryClient
      projects={data.projects}
      totals={data.totals}
      hasGeneralAccess={auth.allowedWorkspaces.some((w) => w.isGeneral)}
      canManageProjects={hasPermission(auth, "admin.projects.manage")}
      canViewVoucher={hasAnyPermission(auth, [
        "voucher.view",
        "accounts.voucher.create",
        "accounts.voucher.approve",
      ])}
      canViewCashbook={hasPermission(auth, "cashbook.view")}
      canViewPayroll={hasAnyPermission(auth, [
        "staff_payroll.view",
        "payroll.manage",
      ])}
    />
  );
}
