import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceLedgerData } from "@/lib/accounting-reports";
import { LedgerWorkspaceClient } from "@/components/accounting/LedgerWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ProjectLedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string }>;
  searchParams: Promise<{ head?: string; from?: string; to?: string }>;
}) {
  const [{ projectSlug }, sp] = await Promise.all([params, searchParams]);
  const { workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("ledger.view");

  const { heads, report } = await getWorkspaceLedgerData(
    workspace.id,
    sp.head,
    sp.from,
    sp.to
  );

  return (
    <LedgerWorkspaceClient
      workspace={{
        code: workspace.code,
        name: workspace.name,
        isGeneral: false,
        basePath: `/projects/${workspace.slug}`,
      }}
      heads={heads}
      report={report}
    />
  );
}
