import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getFirstAllowedWorkspacePath } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const auth = await getCurrentSession();

  if (!auth) {
    redirect("/login");
  }

  if (auth.user.mustChangePassword) {
    redirect("/profile?forcePasswordChange=1");
  }

  redirect(getFirstAllowedWorkspacePath(auth));
}
