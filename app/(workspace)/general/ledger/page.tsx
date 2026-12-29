import type { Metadata } from "next";
import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceLedgerData } from "@/lib/accounting-reports";
import { LedgerWorkspaceClient } from "@/components/accounting/LedgerWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Ledger",
};

export default async function GeneralLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ head?: string; from?: string; to?: string }>;
}) {
  const [{ workspace }, sp] = await Promise.all([
    requireProjectAccess("general"),
    searchParams,
  ]);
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
        isGeneral: true,
        basePath: "/general",
      }}
      heads={heads}
      report={report}
    />
  );
}
