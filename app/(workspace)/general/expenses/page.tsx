import type { Metadata } from "next";
import { requireProjectAccess } from "@/lib/rbac";
import { GENERAL_ADMIN_EXPENSES } from "@/lib/dummy-data";
import { GeneralExpensesClient } from "@/components/dashboard/GeneralExpensesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "General Administrative Expenses",
};

export default async function GeneralExpensesPage() {
  await requireProjectAccess("general");
  return <GeneralExpensesClient rows={GENERAL_ADMIN_EXPENSES} />;
}
