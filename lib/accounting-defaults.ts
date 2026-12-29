import type {
  AccountCategory,
  AccountSubType,
  EntrySide,
  PaymentChannel,
  Prisma,
  PrismaClient,
} from "@prisma/client";

type AccountingDbClient = Prisma.TransactionClient | PrismaClient;

export interface SeedProjectAccountingInput {
  projectId: string;
  projectCode: string;
  projectName: string;
  isGeneral: boolean;
}

interface DefaultAccountHeadBlueprint {
  code: string;
  name: string;
  category: AccountCategory;
  subType: AccountSubType;
  openingType: EntrySide;
  isSystem: boolean;
}

interface DefaultTreasuryBlueprint {
  code: string;
  name: string;
  channel: PaymentChannel;
  accountHeadCode: string;
  institution: string | null;
  branchName: string | null;
}

function buildDefaultAccountHeads(
  projectCode: string,
  isGeneral: boolean
): DefaultAccountHeadBlueprint[] {
  const scopeLabel = isGeneral
    ? "Head Office"
    : projectCode.replace(/_/g, " ");

  const common: DefaultAccountHeadBlueprint[] = [
    {
      code: "1010",
      name: `${scopeLabel} Cash in Hand`,
      category: "ASSET",
      subType: "CASH",
      openingType: "DEBIT",
      isSystem: true,
    },
    {
      code: "1020",
      name: `${scopeLabel} Main Bank Account`,
      category: "ASSET",
      subType: "BANK",
      openingType: "DEBIT",
      isSystem: true,
    },
    {
      code: "1030",
      name: `${scopeLabel} bKash Corporate Wallet`,
      category: "ASSET",
      subType: "MFS",
      openingType: "DEBIT",
      isSystem: true,
    },
    {
      code: "1040",
      name: "Cash-in-Transit / Pending Cheques",
      category: "ASSET",
      subType: "CASH_IN_TRANSIT",
      openingType: "DEBIT",
      isSystem: true,
    },
    {
      code: "2020",
      name: "Provident Fund Payable (Employee PF)",
      category: "LIABILITY",
      subType: "OTHER",
      openingType: "CREDIT",
      isSystem: true,
    },
    {
      code: "3010",
      name: "Accumulated Fund & Reserves",
      category: "EQUITY",
      subType: "EQUITY_RESERVE",
      openingType: "CREDIT",
      isSystem: true,
    },
    {
      code: "4010",
      name: isGeneral ? "General & Unrestricted Income" : "Donor Grant Income",
      category: "INCOME",
      subType: isGeneral ? "GENERAL_INCOME" : "GRANT_INCOME",
      openingType: "CREDIT",
      isSystem: true,
    },
    {
      code: "5010",
      name: isGeneral
        ? "Head Office Administrative Expenses"
        : "Project Operational Expenses",
      category: "EXPENSE",
      subType: isGeneral ? "ADMIN_EXPENSE" : "PROJECT_EXPENSE",
      openingType: "DEBIT",
      isSystem: true,
    },
    {
      code: "5020",
      name: "Staff Salary & Allowances",
      category: "EXPENSE",
      subType: "PAYROLL_EXPENSE",
      openingType: "DEBIT",
      isSystem: true,
    },
  ];

  if (isGeneral) {
    common.splice(
      4,
      0,
      {
        code: "1100",
        name: "Staff & Vendor Advance Receivable",
        category: "ASSET",
        subType: "ADVANCE_RECEIVABLE",
        openingType: "DEBIT",
        isSystem: true,
      },
      {
        code: "2010",
        name: "Bank & Institutional Loan Payable",
        category: "LIABILITY",
        subType: "BANK_LOAN",
        openingType: "CREDIT",
        isSystem: true,
      }
    );
    common.push({
      code: "5030",
      name: "Bank Loan Interest & Finance Charges",
      category: "EXPENSE",
      subType: "ADMIN_EXPENSE",
      openingType: "DEBIT",
      isSystem: true,
    });
  }

  return common;
}

function buildDefaultTreasuryAccounts(
  projectCode: string,
  projectName: string,
  isGeneral: boolean
): DefaultTreasuryBlueprint[] {
  const cleanCode = projectCode
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 18);
  const label = isGeneral ? "Head Office" : projectName;

  return [
    {
      code: `${cleanCode}-CASH-01`,
      name: `${label} Petty Cash Vault`,
      channel: "CASH",
      accountHeadCode: "1010",
      institution: "CIS Cash Vault",
      branchName: "Head Office",
    },
    {
      code: `${cleanCode}-BANK-01`,
      name: `${label} Primary Operating Bank`,
      channel: "BANK",
      accountHeadCode: "1020",
      institution: isGeneral ? "Sonali Bank PLC" : "Dutch-Bangla Bank PLC",
      branchName: "Dhaka Main Branch",
    },
    {
      code: `${cleanCode}-MFS-01`,
      name: `${label} bKash Disbursement Wallet`,
      channel: "MFS",
      accountHeadCode: "1030",
      institution: "bKash",
      branchName: "Corporate Merchant",
    },
  ];
}

/**
 * Idempotently seeds starter Chart of Accounts heads and linked Treasury Accounts
 * (Cash, Bank, MFS) for a workspace inside either a standalone PrismaClient or a
 * Prisma interactive transaction.
 */
export async function seedProjectAccountingDefaults(
  tx: AccountingDbClient,
  input: SeedProjectAccountingInput
): Promise<{ headsCreatedOrVerified: number; treasuryCreatedOrVerified: number }> {
  const heads = buildDefaultAccountHeads(input.projectCode, input.isGeneral);
  const headIdByCode = new Map<string, string>();

  for (const head of heads) {
    const saved = await tx.accountHead.upsert({
      where: {
        projectId_code: {
          projectId: input.projectId,
          code: head.code,
        },
      },
      update: {},
      create: {
        projectId: input.projectId,
        code: head.code,
        name: head.name,
        category: head.category,
        subType: head.subType,
        openingBalance: "0.00",
        openingType: head.openingType,
        isSystem: head.isSystem,
        isActive: true,
      },
      select: { id: true, code: true },
    });
    headIdByCode.set(saved.code, saved.id);
  }

  const treasuryDefs = buildDefaultTreasuryAccounts(
    input.projectCode,
    input.projectName,
    input.isGeneral
  );
  let treasuryCount = 0;

  for (const acc of treasuryDefs) {
    const accountHeadId = headIdByCode.get(acc.accountHeadCode);
    if (!accountHeadId) continue;

    await tx.treasuryAccount.upsert({
      where: {
        projectId_code: {
          projectId: input.projectId,
          code: acc.code,
        },
      },
      update: {},
      create: {
        projectId: input.projectId,
        accountHeadId,
        code: acc.code,
        name: acc.name,
        channel: acc.channel,
        institution: acc.institution,
        accountNumber: null,
        branchName: acc.branchName,
        openingBalance: "0.00",
        isActive: true,
      },
      select: { id: true },
    });
    treasuryCount++;
  }

  return {
    headsCreatedOrVerified: headIdByCode.size,
    treasuryCreatedOrVerified: treasuryCount,
  };
}

/**
 * Idempotently ensures the `5030 Bank Loan Interest & Finance Charges` expense head
 * exists inside GENERAL so loan repayments with interest work seamlessly even on
 * existing databases that have not been re-seeded.
 */
export async function ensureGeneralInterestHead(
  tx: AccountingDbClient,
  generalProjectId: string
): Promise<{ id: string; code: string; name: string }> {
  return tx.accountHead.upsert({
    where: {
      projectId_code: {
        projectId: generalProjectId,
        code: "5030",
      },
    },
    update: {},
    create: {
      projectId: generalProjectId,
      code: "5030",
      name: "Bank Loan Interest & Finance Charges",
      category: "EXPENSE",
      subType: "ADMIN_EXPENSE",
      openingBalance: "0.00",
      openingType: "DEBIT",
      isSystem: true,
      isActive: true,
    },
    select: { id: true, code: true, name: true },
  });
}

/**
 * Idempotently ensures the `2020 Provident Fund Payable (Employee PF)` liability
 * head exists inside the given workspace (CIS Central or any Project) so PF
 * payroll deductions and settlements work seamlessly without requiring re-seed.
 */
export async function ensureWorkspacePfHead(
  tx: AccountingDbClient,
  projectId: string
): Promise<{ id: string; code: string; name: string }> {
  return tx.accountHead.upsert({
    where: {
      projectId_code: {
        projectId,
        code: "2020",
      },
    },
    update: {},
    create: {
      projectId,
      code: "2020",
      name: "Provident Fund Payable (Employee PF)",
      category: "LIABILITY",
      subType: "OTHER",
      openingBalance: "0.00",
      openingType: "CREDIT",
      isSystem: true,
      isActive: true,
    },
    select: { id: true, code: true, name: true },
  });
}
