import { hasPermission, requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectStaffPayrollRows } from "@/lib/dummy-data";
import { StaffPayrollModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectStaffPayrollPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("staff_payroll.view");

  return (
    <StaffPayrollModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectStaffPayrollRows(workspace.slug)}
      canCreate={hasPermission(auth, "staff_payroll.create")}
    />
  );
}
