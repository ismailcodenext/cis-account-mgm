import { hasPermission, requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectLoanRows } from "@/lib/dummy-data";
import { LoanModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectLoanPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("loan.view");

  return (
    <LoanModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectLoanRows(workspace.slug)}
      canCreate={hasPermission(auth, "loan.create")}
    />
  );
}
