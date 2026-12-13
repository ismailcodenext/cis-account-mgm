import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectCashbookRows } from "@/lib/dummy-data";
import { CashbookModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectCashbookPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("cashbook.view");

  return (
    <CashbookModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectCashbookRows(workspace.slug)}
    />
  );
}
