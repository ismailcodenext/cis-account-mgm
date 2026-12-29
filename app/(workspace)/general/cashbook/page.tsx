import type { Metadata } from "next";
import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceCashbookData } from "@/lib/accounting-reports";
import { CashbookWorkspaceClient } from "@/components/accounting/CashbookWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Cashbook",
};

export default async function GeneralCashbookPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ workspace }, sp] = await Promise.all([
    requireProjectAccess("general"),
    searchParams,
  ]);
  await requirePermission("cashbook.view");

  const report = await getWorkspaceCashbookData(workspace.id, sp.from, sp.to);

  return (
    <CashbookWorkspaceClient
      workspace={{
        code: workspace.code,
        name: workspace.name,
        isGeneral: true,
        basePath: "/general",
      }}
      report={report}
    />
  );
}
