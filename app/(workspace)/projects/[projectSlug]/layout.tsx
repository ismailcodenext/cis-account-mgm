import { redirect } from "next/navigation";
import { requireProjectAccess } from "@/lib/rbac";

interface ProjectLayoutProps {
  children: React.ReactNode;
  params: Promise<{ projectSlug: string }>;
}

export default async function ProjectWorkspaceLayout({
  children,
  params,
}: ProjectLayoutProps) {
  const { projectSlug } = await params;

  // Strict server-side Project Isolation Guard (returns HTTP 403 Forbidden if unauthorized)
  const { workspace } = await requireProjectAccess(projectSlug);

  if (workspace.isGeneral) {
    redirect("/general");
  }

  return <>{children}</>;
}
