import { requireProjectAccess } from "@/lib/rbac";

export default async function GeneralWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Strict server-side workspace guard for GENERAL central workspace
  await requireProjectAccess("general");

  return <>{children}</>;
}
