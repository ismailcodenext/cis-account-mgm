import type { Metadata } from "next";
import { requireAnyPermission, requireProjectAccess } from "@/lib/rbac";
import { getWorkspaceVoucherFormOptions } from "@/lib/accounting-reports";
import { VoucherEntryPageClient } from "@/components/accounting/VoucherEntryPageClient";
import type { VoucherModeType } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "New Voucher",
};

const VALID_MODES: VoucherModeType[] = ["RV", "PV", "CV", "JV"];

function parseModeParam(raw?: string): VoucherModeType {
  const upper = (raw ?? "").trim().toUpperCase() as VoucherModeType;
  return VALID_MODES.includes(upper) ? upper : "PV";
}

export default async function ProjectNewVoucherPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ projectSlug }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const { workspace } = await requireProjectAccess(projectSlug);
  await requireAnyPermission(["accounts.voucher.create", "voucher.create"]);

  const options = await getWorkspaceVoucherFormOptions(workspace.id);

  return (
    <VoucherEntryPageClient
      workspace={{
        id: workspace.id,
        code: workspace.code,
        slug: workspace.slug,
        name: workspace.name,
        isGeneral: false,
      }}
      basePath={`/projects/${workspace.slug}`}
      accountHeads={options.accountHeads}
      treasuryAccounts={options.treasuryAccounts}
      initialMode={parseModeParam(resolvedSearchParams.mode)}
    />
  );
}
