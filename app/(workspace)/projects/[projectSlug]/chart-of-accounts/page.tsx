import {
  hasPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { loadWorkspaceAccountHeads } from "@/lib/accounting-queries";
import { ChartOfAccountsClient } from "@/components/accounting/ChartOfAccountsClient";

export const dynamic = "force-dynamic";

export default async function ProjectChartOfAccountsPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requireAnyPermission(["accounts.coa.manage", "ledger.view"]);

  const heads = await loadWorkspaceAccountHeads(workspace.id);

  return (
    <ChartOfAccountsClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        name: workspace.name,
        isGeneral: false,
      }}
      heads={heads}
      canManage={hasPermission(auth, "accounts.coa.manage")}
    />
  );
}
