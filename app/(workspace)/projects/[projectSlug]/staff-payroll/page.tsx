import {
  hasAnyPermission,
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getWorkspaceStaffPayrollData } from "@/lib/batch2c-queries";
import { StaffPayrollWorkspaceClient } from "@/components/accounting/StaffPayrollWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ProjectStaffPayrollPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requireAnyPermission(["staff_payroll.view", "payroll.manage"]);

  const data = await getWorkspaceStaffPayrollData(workspace.id);
  const canApprovePayroll = hasPermission(auth, "staff_payroll.approve");
  const canDisbursePayroll =
    canApprovePayroll &&
    hasAnyPermission(auth, ["accounts.voucher.approve", "voucher.approve"]);

  return (
    <StaffPayrollWorkspaceClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: false,
      }}
      staff={data.staff}
      runs={data.runs}
      treasuryAccounts={data.treasuryAccounts}
      kpis={data.kpis}
      currentUserId={auth.user.id}
      isAdmin={auth.user.role.slug === "admin"}
      canManageStaff={hasAnyPermission(auth, [
        "staff_payroll.create",
        "staff_payroll.edit",
        "payroll.manage",
      ])}
      canApprovePayroll={canApprovePayroll}
      canDisbursePayroll={canDisbursePayroll}
    />
  );
}
