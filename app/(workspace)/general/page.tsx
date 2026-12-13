import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/rbac";
import {
  GENERAL_ADMIN_EXPENSES,
  LIQUIDITY_CHANNELS,
  PENDING_CHEQUE_ALERTS,
  PROJECT_LIST,
  getGeneralConsolidatedMetrics,
} from "@/lib/dummy-data";
import { GeneralDashboardClient } from "@/components/dashboard/GeneralDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "GENERAL Consolidated Dashboard",
};

export default async function GeneralDashboardPage() {
  const { auth } = await requireProjectAccess("general");
  const metrics = getGeneralConsolidatedMetrics();

  return (
    <GeneralDashboardClient
      metrics={metrics}
      projects={PROJECT_LIST}
      recentAdminExpenses={GENERAL_ADMIN_EXPENSES}
      liquidityChannels={LIQUIDITY_CHANNELS}
      pendingCheques={PENDING_CHEQUE_ALERTS}
      allowedProjectSlugs={auth.allowedWorkspaces
        .filter((w) => !w.isGeneral)
        .map((w) => w.slug)}
    />
  );
}
