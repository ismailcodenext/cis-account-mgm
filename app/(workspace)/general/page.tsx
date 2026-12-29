import type { Metadata } from "next";
import {
  hasAnyPermission,
  hasPermission,
  requirePermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getGeneralLiveDashboardData } from "@/lib/accounting-reports";
import { GeneralDashboardClient } from "@/components/dashboard/GeneralDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Dashboard",
};

export default async function GeneralDashboardPage() {
  const { auth } = await requireProjectAccess("general");
  await requirePermission("dashboard.view");

  const liveData = await getGeneralLiveDashboardData(auth.allowedWorkspaces);

  const liquidityChannelCounts = {
    cash: liveData.liquidityChannels.filter((c) => c.group === "Cash in Hand")
      .length,
    bank: liveData.liquidityChannels.filter((c) => c.group === "Bank Accounts")
      .length,
    mfs: liveData.liquidityChannels.filter(
      (c) => c.group === "Mobile Wallets (MFS)"
    ).length,
  };

  // Sanitize cheque scope labels so zero individual project names/codes leak onto /general
  const sanitizedPendingCheques = liveData.pendingCheques.map((chq) => ({
    ...chq,
    projectSlug: chq.projectSlug === "general" ? "general" : "project",
    projectCode: chq.projectSlug === "general" ? "CIS Central" : "Project",
  }));

  return (
    <GeneralDashboardClient
      metrics={liveData.metrics}
      cisCentralSummary={liveData.cisCentralSummary}
      recentAdminExpenses={liveData.recentAdminExpenses}
      cisCentralLiquidityChannels={liveData.cisCentralLiquidityChannels}
      liquidityChannelCounts={liquidityChannelCounts}
      pendingCheques={sanitizedPendingCheques}
      canOpenProjects={auth.allowedWorkspaces.some((w) => !w.isGeneral)}
      canViewPayroll={hasAnyPermission(auth, [
        "staff_payroll.view",
        "payroll.manage",
      ])}
      canViewVouchers={hasAnyPermission(auth, [
        "voucher.view",
        "accounts.voucher.create",
        "accounts.voucher.approve",
      ])}
      canViewCashbook={hasPermission(auth, "cashbook.view")}
      canViewAdvance={hasAnyPermission(auth, [
        "advance.view",
        "accounts.advance.manage",
      ])}
      canViewLoan={hasAnyPermission(auth, ["loan.view", "accounts.loan.manage"])}
    />
  );
}
