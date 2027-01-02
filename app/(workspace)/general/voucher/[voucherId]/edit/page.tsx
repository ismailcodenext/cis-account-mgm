import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAnyPermission, requireProjectAccess } from "@/lib/rbac";
import {
  getWorkspaceVoucherById,
  getWorkspaceVoucherFormOptions,
} from "@/lib/accounting-reports";
import { VoucherEntryPageClient } from "@/components/accounting/VoucherEntryPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Voucher · CIS Central",
};

export default async function GeneralEditVoucherPage({
  params,
}: {
  params: Promise<{ voucherId: string }>;
}) {
  const [{ workspace }, { voucherId }] = await Promise.all([
    requireProjectAccess("general"),
    params,
  ]);
  await requireAnyPermission(["accounts.voucher.create", "voucher.create"]);

  const [voucher, options] = await Promise.all([
    getWorkspaceVoucherById(workspace.id, voucherId),
    getWorkspaceVoucherFormOptions(workspace.id),
  ]);

  if (!voucher) {
    notFound();
  }

  if (voucher.status !== "DRAFT" && voucher.status !== "REJECTED") {
    redirect("/general/voucher?notice=locked");
  }

  return (
    <VoucherEntryPageClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: true,
      }}
      basePath="/general"
      accountHeads={options.accountHeads}
      treasuryAccounts={options.treasuryAccounts}
      initialMode={voucher.mode}
      editingVoucher={voucher}
    />
  );
}
