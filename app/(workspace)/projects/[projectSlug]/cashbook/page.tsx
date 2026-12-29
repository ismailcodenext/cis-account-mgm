import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceCashbookData } from "@/lib/accounting-reports";
import { CashbookWorkspaceClient } from "@/components/accounting/CashbookWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ProjectCashbookPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ projectSlug }, sp] = await Promise.all([params, searchParams]);
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("cashbook.view");

  const report = await getWorkspaceCashbookData(workspace.id, sp.from, sp.to);

  return (
    <CashbookWorkspaceClient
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
