import { forbidden, redirect } from "next/navigation";
import { hasProjectAccess, requireProjectAccess } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ProjectAdvanceRedirectPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth } = await requireProjectAccess(projectSlug);

  // Advances are governed exclusively within GENERAL central workspace
  if (hasProjectAccess(auth, "general")) {
    redirect("/general/advance");
  }

  forbidden();
}
