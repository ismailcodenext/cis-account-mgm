import {
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { loadWorkspaceTreasuryData } from "@/lib/accounting-queries";
import { TreasuryAccountsClient } from "@/components/accounting/TreasuryAccountsClient";

export const dynamic = "force-dynamic";

export default async function ProjectTreasuryPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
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
        isGeneral: false,
      }}
      accounts={accounts}
      assetHeads={assetHeads}
      canManage={hasPermission(auth, "accounts.treasury.manage")}
    />
  );
}
