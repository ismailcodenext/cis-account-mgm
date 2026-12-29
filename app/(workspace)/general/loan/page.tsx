import type { Metadata } from "next";
import {
  hasAnyPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getGeneralLoansData } from "@/lib/batch2c-queries";
import { LoanWorkspaceClient } from "@/components/accounting/LoanWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Loans (Liability)",
};

export default async function GeneralLoanPage() {
  const { auth, workspace } = await requireProjectAccess("general");
  await requireAnyPermission(["loan.view", "accounts.loan.manage"]);

  const data = await getGeneralLoansData(workspace.id);

  return (
    <LoanWorkspaceClient
      generalProjectId={workspace.id}
      loans={data.loans}
      treasuryAccounts={data.treasuryAccounts}
      expenseHeads={data.expenseHeads}
      kpis={data.kpis}
      canManage={hasAnyPermission(auth, [
        "accounts.loan.manage",
        "loan.approve",
      ])}
    />
  );
}
