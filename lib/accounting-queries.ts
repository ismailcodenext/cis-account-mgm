import { prisma } from "@/lib/prisma";
import type {
  AccountCategoryType,
  AccountSubTypeValue,
  EntrySideType,
  SerializedAccountHeadRow,
  SerializedTreasuryAccountRow,
  TreasuryChannelType,
} from "@/types";

export async function loadWorkspaceAccountHeads(
  projectId: string
): Promise<SerializedAccountHeadRow[]> {
  const rows = await prisma.accountHead.findMany({
    where: { projectId },
    orderBy: [{ category: "asc" }, { code: "asc" }],
    select: {
      id: true,
      projectId: true,
      code: true,
      name: true,
      category: true,
      subType: true,
      openingBalance: true,
      openingType: true,
      isSystem: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          treasuryAccounts: true,
          voucherLines: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    code: row.code,
    name: row.name,
    category: row.category as AccountCategoryType,
    subType: row.subType as AccountSubTypeValue,
    openingBalance: row.openingBalance.toFixed(2),
    openingType: row.openingType as EntrySideType,
    isSystem: row.isSystem,
    isActive: row.isActive,
    linkedTreasuryCount: row._count.treasuryAccounts,
    voucherLinesCount: row._count.voucherLines,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function loadWorkspaceTreasuryData(projectId: string): Promise<{
  accounts: SerializedTreasuryAccountRow[];
  assetHeads: Array<{ id: string; code: string; name: string; subType: string }>;
}> {
  const [accounts, assetHeads] = await Promise.all([
    prisma.treasuryAccount.findMany({
      where: { projectId },
      orderBy: [{ channel: "asc" }, { code: "asc" }],
      select: {
        id: true,
        projectId: true,
        accountHeadId: true,
        code: true,
        name: true,
        channel: true,
        institution: true,
        accountNumber: true,
        branchName: true,
        openingBalance: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        accountHead: {
          select: {
            code: true,
            name: true,
          },
        },
        _count: {
          select: {
            primaryVouchers: true,
            counterVouchers: true,
          },
        },
      },
    }),
    prisma.accountHead.findMany({
      where: {
        projectId,
        category: "ASSET",
        isActive: true,
      },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        subType: true,
      },
    }),
  ]);

  const serializedAccounts: SerializedTreasuryAccountRow[] = accounts.map(
    (acc) => ({
      id: acc.id,
      projectId: acc.projectId,
      accountHeadId: acc.accountHeadId,
      accountHeadCode: acc.accountHead.code,
      accountHeadName: acc.accountHead.name,
      code: acc.code,
      name: acc.name,
      channel: (acc.channel === "NON_CASH"
        ? "CASH"
        : acc.channel) as TreasuryChannelType,
      institution: acc.institution,
      accountNumber: acc.accountNumber,
      branchName: acc.branchName,
      openingBalance: acc.openingBalance.toFixed(2),
      isActive: acc.isActive,
      vouchersCount: acc._count.primaryVouchers + acc._count.counterVouchers,
      createdAt: acc.createdAt.toISOString(),
      updatedAt: acc.updatedAt.toISOString(),
    })
  );

  return { accounts: serializedAccounts, assetHeads };
}
