import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectLedgerRows } from "@/lib/dummy-data";
import { LedgerModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectLedgerPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("ledger.view");

  return (
    <LedgerModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectLedgerRows(workspace.slug)}
    />
  );
}
