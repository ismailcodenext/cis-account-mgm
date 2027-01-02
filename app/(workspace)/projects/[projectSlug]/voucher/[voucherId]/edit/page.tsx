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
  title: "Edit Voucher",
};

export default async function ProjectEditVoucherPage({
  params,
}: {
  params: Promise<{ projectSlug: string; voucherId: string }>;
}) {
  const { projectSlug, voucherId } = await params;
  const { workspace } = await requireProjectAccess(projectSlug);
  await requireAnyPermission(["accounts.voucher.create", "voucher.create"]);

  const [voucher, options] = await Promise.all([
    getWorkspaceVoucherById(workspace.id, voucherId),
    getWorkspaceVoucherFormOptions(workspace.id),
  ]);

  if (!voucher) {
    notFound();
  }

  const basePath = `/projects/${workspace.slug}`;
  if (voucher.status !== "DRAFT" && voucher.status !== "REJECTED") {
    redirect(`${basePath}/voucher?notice=locked`);
  }

  return (
    <VoucherEntryPageClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: false,
      }}
      basePath={basePath}
      accountHeads={options.accountHeads}
      treasuryAccounts={options.treasuryAccounts}
      initialMode={voucher.mode}
      editingVoucher={voucher}
    />
  );
}
