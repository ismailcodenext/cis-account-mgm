import { hasPermission, requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectAdvanceRows } from "@/lib/dummy-data";
import { AdvanceModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectAdvancePage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("advance.view");

  return (
    <AdvanceModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectAdvanceRows(workspace.slug)}
      canCreate={hasPermission(auth, "advance.create")}
    />
  );
}
