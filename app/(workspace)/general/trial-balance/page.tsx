import type { Metadata } from "next";
import { requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceTrialBalanceData } from "@/lib/accounting-reports";
import { TrialBalanceWorkspaceClient } from "@/components/accounting/TrialBalanceWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Trial Balance",
};

export default async function GeneralTrialBalancePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const [{ workspace }, sp] = await Promise.all([
    requireProjectAccess("general"),
    searchParams,
  ]);
  await requirePermission("trial_balance.view");

  const report = await getWorkspaceTrialBalanceData(
    workspace.id,
    sp.from,
    sp.to
  );

  return (
    <TrialBalanceWorkspaceClient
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
