import type { Metadata } from "next";
import {
  hasAnyPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getGeneralAdvancesData } from "@/lib/batch2c-queries";
import { AdvanceWorkspaceClient } from "@/components/accounting/AdvanceWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Advances",
};

export default async function GeneralAdvancePage() {
  const { auth, workspace } = await requireProjectAccess("general");
  await requireAnyPermission(["advance.view", "accounts.advance.manage"]);

  const data = await getGeneralAdvancesData(workspace.id);

  return (
    <AdvanceWorkspaceClient
      generalProjectId={workspace.id}
      advances={data.advances}
      treasuryAccounts={data.treasuryAccounts}
      expenseHeads={data.expenseHeads}
      kpis={data.kpis}
      canManage={hasAnyPermission(auth, [
        "accounts.advance.manage",
        "advance.approve",
      ])}
    />
  );
}
