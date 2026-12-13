import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectTrialBalanceRows } from "@/lib/dummy-data";
import { TrialBalanceModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectTrialBalancePage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("trial_balance.view");

  return (
    <TrialBalanceModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectTrialBalanceRows(workspace.slug)}
    />
  );
}
