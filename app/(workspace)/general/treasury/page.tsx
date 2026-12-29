import type { Metadata } from "next";
import {
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { loadWorkspaceTreasuryData } from "@/lib/accounting-queries";
import { TreasuryAccountsClient } from "@/components/accounting/TreasuryAccountsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Treasury Accounts",
};

export default async function GeneralTreasuryPage() {
  const { auth, workspace } = await requireProjectAccess("general");
  await requireAnyPermission(["accounts.treasury.manage", "bank_mfs.view"]);

  const { accounts, assetHeads } = await loadWorkspaceTreasuryData(
    workspace.id
  );

  return (
    <TreasuryAccountsClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        name: workspace.name,
        isGeneral: true,
      }}
      accounts={accounts}
      assetHeads={assetHeads}
      canManage={hasPermission(auth, "accounts.treasury.manage")}
    />
  );
}
