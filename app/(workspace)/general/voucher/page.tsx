import type { Metadata } from "next";
import {
  hasAnyPermission,
  requireAnyPermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getWorkspaceVouchersData } from "@/lib/accounting-reports";
import { VoucherWorkspaceClient } from "@/components/accounting/VoucherWorkspaceClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CIS Central Vouchers",
};

export default async function GeneralVoucherPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; notice?: string }>;
}) {
  const [{ auth, workspace }, resolvedSearchParams] = await Promise.all([
    requireProjectAccess("general"),
    searchParams,
  ]);
  await requireAnyPermission([
    "voucher.view",
    "accounts.voucher.create",
    "accounts.voucher.approve",
  ]);

  const data = await getWorkspaceVouchersData(workspace.id);

  const initialNotice = resolvedSearchParams.saved
    ? { type: "success" as const, text: resolvedSearchParams.saved }
    : resolvedSearchParams.notice === "locked"
      ? {
          type: "error" as const,
          text: "Only Draft or Rejected vouchers can be edited.",
        }
      : null;

  return (
    <VoucherWorkspaceClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: true,
      }}
      vouchers={data.vouchers}
      initialNotice={initialNotice}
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
