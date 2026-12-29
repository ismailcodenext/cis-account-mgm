import type { Metadata } from "next";
import {
  hasAnyPermission,
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getWorkspaceStaffPayrollData } from "@/lib/batch2c-queries";
import { StaffPayrollWorkspaceClient } from "@/components/accounting/StaffPayrollWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Staff & Payroll",
};

export default async function GeneralStaffPayrollPage() {
  const { auth, workspace } = await requireProjectAccess("general");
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
        isGeneral: true,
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
