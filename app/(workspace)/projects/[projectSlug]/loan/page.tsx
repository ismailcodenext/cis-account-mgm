import { forbidden, redirect } from "next/navigation";
import { hasProjectAccess, requireProjectAccess } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ProjectLoanRedirectPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth } = await requireProjectAccess(projectSlug);

  // Institutional & Bank Loans are governed exclusively within GENERAL central workspace
  if (hasProjectAccess(auth, "general")) {
    redirect("/general/loan");
  }

  forbidden();
}
