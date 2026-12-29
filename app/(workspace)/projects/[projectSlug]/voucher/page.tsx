import {
  hasAnyPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getWorkspaceVouchersData } from "@/lib/accounting-reports";
import { VoucherWorkspaceClient } from "@/components/accounting/VoucherWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ProjectVoucherPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requireAnyPermission([
    "voucher.view",
    "accounts.voucher.create",
    "accounts.voucher.approve",
  ]);

  const data = await getWorkspaceVouchersData(workspace.id);

  return (
    <VoucherWorkspaceClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: false,
      }}
      vouchers={data.vouchers}
      accountHeads={data.accountHeads}
      treasuryAccounts={data.treasuryAccounts}
      currentUserId={auth.user.id}
      isAdmin={auth.user.role.slug === "admin"}
      canCreate={hasAnyPermission(auth, [
        "accounts.voucher.create",
        "voucher.create",
      ])}
      canApprove={hasAnyPermission(auth, [
        "accounts.voucher.approve",
        "voucher.approve",
      ])}
      canVoid={hasAnyPermission(auth, [
        "voucher.void",
        "accounts.voucher.approve",
      ])}
      canManageCheques={hasAnyPermission(auth, [
        "bank_mfs.approve",
        "bank_mfs.edit",
        "accounts.treasury.manage",
        "accounts.voucher.approve",
      ])}
      canCancelCheques={hasAnyPermission(auth, [
        "cheque.void",
        "accounts.treasury.manage",
        "accounts.voucher.approve",
      ])}
    />
  );
}
