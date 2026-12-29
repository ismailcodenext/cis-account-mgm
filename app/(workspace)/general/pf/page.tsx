import type { Metadata } from "next";
import {
  hasAnyPermission,
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getConsolidatedPfData } from "@/lib/batch2c-queries";
import { PfWorkspaceClient } from "@/components/accounting/PfWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Provident Fund (PF)",
};

export default async function GeneralPfPage() {
  const { auth } = await requireProjectAccess("general");
  await requireAnyPermission(["staff_payroll.view", "payroll.manage"]);

  const data = await getConsolidatedPfData(auth.allowedWorkspaces);
  const canSettlePf =
    hasPermission(auth, "staff_payroll.approve") &&
    hasAnyPermission(auth, ["accounts.voucher.approve", "voucher.approve"]);

  return (
    <PfWorkspaceClient
      members={data.members}
      transactions={data.transactions}
      workspaceOptions={data.workspaceOptions}
      treasuryByProjectId={data.treasuryByProjectId}
      kpis={data.kpis}
      canSettlePf={canSettlePf}
    />
  );
}
