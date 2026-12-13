import { hasPermission, requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectVoucherRows } from "@/lib/dummy-data";
import { VoucherModuleView } from "@/components/dashboard/ProjectModuleViews";

export const dynamic = "force-dynamic";

export default async function ProjectVoucherPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("voucher.view");

  return (
    <VoucherModuleView
      projectName={workspace.name}
      projectCode={workspace.code}
      rows={getProjectVoucherRows(workspace.slug)}
      canCreate={hasPermission(auth, "voucher.create")}
    />
  );
}
