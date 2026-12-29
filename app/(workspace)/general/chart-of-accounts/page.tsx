import type { Metadata } from "next";
import {
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { loadWorkspaceAccountHeads } from "@/lib/accounting-queries";
import { ChartOfAccountsClient } from "@/components/accounting/ChartOfAccountsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Chart of Accounts",
};

export default async function GeneralChartOfAccountsPage() {
  const { auth, workspace } = await requireProjectAccess("general");
  await requireAnyPermission(["accounts.coa.manage", "ledger.view"]);

  const heads = await loadWorkspaceAccountHeads(workspace.id);

  return (
    <ChartOfAccountsClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        name: workspace.name,
        isGeneral: true,
      }}
      heads={heads}
      canManage={hasPermission(auth, "accounts.coa.manage")}
    />
  );
}
