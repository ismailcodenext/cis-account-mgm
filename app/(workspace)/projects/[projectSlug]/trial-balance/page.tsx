import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceTrialBalanceData } from "@/lib/accounting-reports";
import { TrialBalanceWorkspaceClient } from "@/components/accounting/TrialBalanceWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ProjectTrialBalancePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ projectSlug }, sp] = await Promise.all([params, searchParams]);
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("trial_balance.view");

  const report = await getWorkspaceTrialBalanceData(
    workspace.id,
    sp.from,
    sp.to
  );

  return (
    <TrialBalanceWorkspaceClient
      workspace={{
        code: workspace.code,
        name: workspace.name,
        isGeneral: false,
        basePath: `/projects/${workspace.slug}`,
      }}
      report={report}
    />
  );
}
