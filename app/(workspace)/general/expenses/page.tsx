import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/rbac";
import { getGeneralAdminExpenses } from "@/lib/accounting-reports";
import { GeneralExpensesClient } from "@/components/dashboard/GeneralExpensesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "General Administrative Expenses",
};

export default async function GeneralExpensesPage() {
  const { workspace } = await requireProjectAccess("general");
  const rows = await getGeneralAdminExpenses(workspace.id);
  return <GeneralExpensesClient rows={rows} />;
}
