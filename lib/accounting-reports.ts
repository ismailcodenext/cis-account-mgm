import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import {
  diffDhakaDays,
  formatDhakaYmd,
  getLastSixDhakaMonths,
  resolveDateRangeYmd,
} from "@/lib/dhaka-date";
import { computeGeneralVariance } from "@/lib/money";
import type {
  AccountCategoryType,
  AccountSubTypeValue,
  CashbookChannelTotals,
  CashbookSideRow,
  ChequeStatusType,
  CisCentralDashboardSummary,
  EntrySideType,
  GeneralAdminExpenseRow,
  LedgerEntryRow,
  LiquidityChannel,
  PaymentChannelType,
  PendingChequeAlert,
  ProjectFinancialSummary,
  SerializedVoucherRow,
  TreasuryChannelType,
  TrialBalanceEntryRow,
  VoucherModeType,
  VoucherStatusType,
  WorkspaceCashbookReport,
  WorkspaceLedgerReport,
  WorkspaceSummary,
  WorkspaceTrialBalanceReport,
} from "@/types";

const ZERO = new Decimal(0);

function d(val: { toString(): string } | string | number | null | undefined): Decimal {
  if (val === null || val === undefined) return ZERO;
  return new Decimal(val.toString());
}

/**
 * Resolves the exact Cash/Bank/MFS movement for RV/PV vouchers by inspecting the
 * posting line(s) mapped to the selected Treasury Account's ledger head. This
 * prevents over-deducting Treasury liquidity on multi-credit PV vouchers such as
 * Employee-Only PF Payroll (Dr 5020 = Net+PF, Cr Treasury = Net, Cr 2020 = PF).
 */
function resolveTreasuryFlowAmount(
  mode: string,
  treasuryAccountHeadId: string | null | undefined,
  lines: Array<{
    accountHeadId: string;
    debit: { toString(): string } | string | number;
    credit: { toString(): string } | string | number;
  }>,
  fallbackTotal: Decimal
): Decimal {
  if (!treasuryAccountHeadId || lines.length === 0) return fallbackTotal;
  let matched = ZERO;
  let found = false;
  for (const line of lines) {
    if (line.accountHeadId !== treasuryAccountHeadId) continue;
    const part = mode === "RV" ? d(line.debit) : d(line.credit);
    if (part.gt(0)) {
      matched = matched.plus(part);
      found = true;
    }
  }
  return found ? matched : fallbackTotal;
}

function normalizeTreasuryChannel(ch: string): TreasuryChannelType {
  if (ch === "BANK" || ch === "MFS") return ch;
  return "CASH";
}

function formatChannelLabel(
  channel: string,
  mfsProvider?: string | null,
  hasCheque?: boolean
): string {
  if (channel === "MFS") return mfsProvider || "MFS";
  if (channel === "BANK") return hasCheque ? "Bank Cheque" : "Bank";
  if (channel === "NON_CASH") return "Journal";
  return "Cash";
}

function formatVoucherReference(v: {
  channel: string;
  mfsProvider: string | null;
  mfsTrxId: string | null;
  chequeRecord: { chequeNo: string } | null;
}): string | null {
  if (v.chequeRecord?.chequeNo) return `CHQ ${v.chequeRecord.chequeNo}`;
  if (v.channel === "MFS" && v.mfsTrxId) {
    return `${v.mfsProvider ?? "MFS"} · ${v.mfsTrxId}`;
  }
  return null;
}

// ============================================================================
// 1. Workspace Vouchers Data Loader
// ============================================================================

export async function getWorkspaceVouchersData(projectId: string): Promise<{
  vouchers: SerializedVoucherRow[];
  accountHeads: Array<{
    id: string;
    code: string;
    name: string;
    category: AccountCategoryType;
    subType: AccountSubTypeValue;
  }>;
  treasuryAccounts: Array<{
    id: string;
    code: string;
    name: string;
    channel: TreasuryChannelType;
    institution: string | null;
    accountNumber: string | null;
    accountHeadId: string;
  }>;
}> {
  const [vouchers, accountHeads, treasuryAccounts] = await Promise.all([
    prisma.voucher.findMany({
      where: { projectId },
      orderBy: [{ voucherDate: "desc" }, { createdAt: "desc" }],
      take: 300,
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        voucherDate: true,
        mode: true,
        channel: true,
        treasuryAccountId: true,
        counterTreasuryAccountId: true,
        totalAmount: true,
        payeeOrSource: true,
        narration: true,
        mfsProvider: true,
        mfsTrxId: true,
        status: true,
        createdById: true,
        approvedById: true,
        approvedAt: true,
        rejectedReason: true,
        createdAt: true,
        updatedAt: true,
        treasuryAccount: {
          select: { code: true, name: true },
        },
        counterTreasuryAccount: {
          select: { code: true, name: true },
        },
        createdBy: {
          select: { name: true },
        },
        approvedBy: {
          select: { name: true },
        },
        lines: {
          orderBy: { id: "asc" },
          select: {
            id: true,
            accountHeadId: true,
            debit: true,
            credit: true,
            lineMemo: true,
            accountHead: {
              select: {
                code: true,
                name: true,
                category: true,
              },
            },
          },
        },
        chequeRecord: {
          select: {
            id: true,
            voucherId: true,
            treasuryAccountId: true,
            chequeNo: true,
            chequeDate: true,
            payeeName: true,
            bankName: true,
            amount: true,
            status: true,
            clearedAt: true,
            remarks: true,
          },
        },
      },
    }),
    prisma.accountHead.findMany({
      where: { projectId, isActive: true },
      orderBy: [{ category: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        category: true,
        subType: true,
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { projectId, isActive: true },
      orderBy: [{ channel: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        channel: true,
        institution: true,
        accountNumber: true,
        accountHeadId: true,
      },
    }),
  ]);

  const now = new Date();

  const serializedVouchers: SerializedVoucherRow[] = vouchers.map((v) => {
    let serializedCheque: SerializedVoucherRow["chequeRecord"] = null;
    if (v.chequeRecord) {
      const isPending =
        v.status === "APPROVED" &&
        (v.chequeRecord.status === "ISSUED" ||
          v.chequeRecord.status === "PENDING_ENCASHMENT");
      const daysPending = isPending
        ? diffDhakaDays(v.chequeRecord.chequeDate, now)
        : 0;

      serializedCheque = {
        id: v.chequeRecord.id,
        voucherId: v.chequeRecord.voucherId,
        treasuryAccountId: v.chequeRecord.treasuryAccountId,
        chequeNo: v.chequeRecord.chequeNo,
        chequeDate: formatDhakaYmd(v.chequeRecord.chequeDate),
        payeeName: v.chequeRecord.payeeName,
        bankName: v.chequeRecord.bankName,
        amount: d(v.chequeRecord.amount).toFixed(2),
        status: v.chequeRecord.status as ChequeStatusType,
        clearedAt: v.chequeRecord.clearedAt
          ? v.chequeRecord.clearedAt.toISOString()
          : null,
        remarks: v.chequeRecord.remarks,
        daysPending,
        isOverdue3d: isPending && daysPending > 3,
      };
    }

    return {
      id: v.id,
      voucherNo: v.voucherNo,
      projectId: v.projectId,
      voucherDate: formatDhakaYmd(v.voucherDate),
      mode: v.mode as VoucherModeType,
      channel: v.channel as PaymentChannelType,
      treasuryAccountId: v.treasuryAccountId,
      treasuryAccountCode: v.treasuryAccount?.code ?? null,
      treasuryAccountName: v.treasuryAccount?.name ?? null,
      counterTreasuryAccountId: v.counterTreasuryAccountId,
      counterTreasuryAccountCode: v.counterTreasuryAccount?.code ?? null,
      counterTreasuryAccountName: v.counterTreasuryAccount?.name ?? null,
      totalAmount: d(v.totalAmount).toFixed(2),
      payeeOrSource: v.payeeOrSource,
      narration: v.narration,
      mfsProvider: v.mfsProvider,
      mfsTrxId: v.mfsTrxId,
      status: v.status as VoucherStatusType,
      createdById: v.createdById,
      createdByName: v.createdBy.name,
      approvedById: v.approvedById,
      approvedByName: v.approvedBy?.name ?? null,
      approvedAt: v.approvedAt ? v.approvedAt.toISOString() : null,
      rejectedReason: v.rejectedReason,
      lines: v.lines.map((line) => ({
        id: line.id,
        accountHeadId: line.accountHeadId,
        accountHeadCode: line.accountHead.code,
        accountHeadName: line.accountHead.name,
        accountCategory: line.accountHead.category as AccountCategoryType,
        debit: d(line.debit).toFixed(2),
        credit: d(line.credit).toFixed(2),
        lineMemo: line.lineMemo,
      })),
      chequeRecord: serializedCheque,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    };
  });

  return {
    vouchers: serializedVouchers,
    accountHeads: accountHeads.map((h) => ({
      id: h.id,
      code: h.code,
      name: h.name,
      category: h.category as AccountCategoryType,
      subType: h.subType as AccountSubTypeValue,
    })),
    treasuryAccounts: treasuryAccounts.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: normalizeTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
      accountHeadId: t.accountHeadId,
    })),
  };
}

export async function getWorkspaceVoucherFormOptions(projectId: string): Promise<{
  accountHeads: Array<{
    id: string;
    code: string;
    name: string;
    category: AccountCategoryType;
    subType: AccountSubTypeValue;
  }>;
  treasuryAccounts: Array<{
    id: string;
    code: string;
    name: string;
    channel: TreasuryChannelType;
    institution: string | null;
    accountNumber: string | null;
    accountHeadId: string;
  }>;
}> {
  const [accountHeads, treasuryAccounts] = await Promise.all([
    prisma.accountHead.findMany({
      where: { projectId, isActive: true },
      orderBy: [{ category: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        category: true,
        subType: true,
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { projectId, isActive: true },
      orderBy: [{ channel: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        channel: true,
        institution: true,
        accountNumber: true,
        accountHeadId: true,
      },
    }),
  ]);

  return {
    accountHeads: accountHeads.map((h) => ({
      id: h.id,
      code: h.code,
      name: h.name,
      category: h.category as AccountCategoryType,
      subType: h.subType as AccountSubTypeValue,
    })),
    treasuryAccounts: treasuryAccounts.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: normalizeTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
      accountHeadId: t.accountHeadId,
    })),
  };
}

export async function getWorkspaceVoucherById(
  projectId: string,
  voucherId: string
): Promise<SerializedVoucherRow | null> {
  const v = await prisma.voucher.findFirst({
    where: { id: voucherId, projectId },
    select: {
      id: true,
      voucherNo: true,
      projectId: true,
      voucherDate: true,
      mode: true,
      channel: true,
      treasuryAccountId: true,
      counterTreasuryAccountId: true,
      totalAmount: true,
      payeeOrSource: true,
      narration: true,
      mfsProvider: true,
      mfsTrxId: true,
      status: true,
      createdById: true,
      approvedById: true,
      approvedAt: true,
      rejectedReason: true,
      createdAt: true,
      updatedAt: true,
      treasuryAccount: { select: { code: true, name: true } },
      counterTreasuryAccount: { select: { code: true, name: true } },
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      lines: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          accountHeadId: true,
          debit: true,
          credit: true,
          lineMemo: true,
          accountHead: { select: { code: true, name: true, category: true } },
        },
      },
      chequeRecord: {
        select: {
          id: true,
          voucherId: true,
          treasuryAccountId: true,
          chequeNo: true,
          chequeDate: true,
          payeeName: true,
          bankName: true,
          amount: true,
          status: true,
          clearedAt: true,
          remarks: true,
        },
      },
    },
  });

  if (!v) return null;

  const now = new Date();
  let serializedCheque: SerializedVoucherRow["chequeRecord"] = null;
  if (v.chequeRecord) {
    const isPending =
      v.status === "APPROVED" &&
      (v.chequeRecord.status === "ISSUED" ||
        v.chequeRecord.status === "PENDING_ENCASHMENT");
    const daysPending = isPending
      ? diffDhakaDays(v.chequeRecord.chequeDate, now)
      : 0;

    serializedCheque = {
      id: v.chequeRecord.id,
      voucherId: v.chequeRecord.voucherId,
      treasuryAccountId: v.chequeRecord.treasuryAccountId,
      chequeNo: v.chequeRecord.chequeNo,
      chequeDate: formatDhakaYmd(v.chequeRecord.chequeDate),
      payeeName: v.chequeRecord.payeeName,
      bankName: v.chequeRecord.bankName,
      amount: d(v.chequeRecord.amount).toFixed(2),
      status: v.chequeRecord.status as ChequeStatusType,
      clearedAt: v.chequeRecord.clearedAt
        ? v.chequeRecord.clearedAt.toISOString()
        : null,
      remarks: v.chequeRecord.remarks,
      daysPending,
      isOverdue3d: isPending && daysPending > 3,
    };
  }

  return {
    id: v.id,
    voucherNo: v.voucherNo,
    projectId: v.projectId,
    voucherDate: formatDhakaYmd(v.voucherDate),
    mode: v.mode as VoucherModeType,
    channel: v.channel as PaymentChannelType,
    treasuryAccountId: v.treasuryAccountId,
    treasuryAccountCode: v.treasuryAccount?.code ?? null,
    treasuryAccountName: v.treasuryAccount?.name ?? null,
    counterTreasuryAccountId: v.counterTreasuryAccountId,
    counterTreasuryAccountCode: v.counterTreasuryAccount?.code ?? null,
    counterTreasuryAccountName: v.counterTreasuryAccount?.name ?? null,
    totalAmount: d(v.totalAmount).toFixed(2),
    payeeOrSource: v.payeeOrSource,
    narration: v.narration,
    mfsProvider: v.mfsProvider,
    mfsTrxId: v.mfsTrxId,
    status: v.status as VoucherStatusType,
    createdById: v.createdById,
    createdByName: v.createdBy.name,
    approvedById: v.approvedById,
    approvedByName: v.approvedBy?.name ?? null,
    approvedAt: v.approvedAt ? v.approvedAt.toISOString() : null,
    rejectedReason: v.rejectedReason,
    lines: v.lines.map((line) => ({
      id: line.id,
      accountHeadId: line.accountHeadId,
      accountHeadCode: line.accountHead.code,
      accountHeadName: line.accountHead.name,
      accountCategory: line.accountHead.category as AccountCategoryType,
      debit: d(line.debit).toFixed(2),
      credit: d(line.credit).toFixed(2),
      lineMemo: line.lineMemo,
    })),
    chequeRecord: serializedCheque,
    createdAt: v.createdAt.toISOString(),
    updatedAt: v.updatedAt.toISOString(),
  };
}

// ============================================================================
// 2. Live T-Format Cashbook Engine (Zero Opening Double-Counting)
// ============================================================================

function toChannelTotals(acc: {
  CASH: Decimal;
  BANK: Decimal;
  MFS: Decimal;
}): CashbookChannelTotals {
  const total = acc.CASH.plus(acc.BANK).plus(acc.MFS);
  return {
    cash: acc.CASH.toFixed(2),
    bank: acc.BANK.toFixed(2),
    mfs: acc.MFS.toFixed(2),
    total: total.toFixed(2),
  };
}

export async function getWorkspaceCashbookData(
  projectId: string,
  rawFrom?: string | null,
  rawTo?: string | null
): Promise<WorkspaceCashbookReport> {
  const { fromYmd, toYmd, fromDate, toDate } = resolveDateRangeYmd(
    rawFrom,
    rawTo
  );

  const [treasuryAccounts, vouchers] = await Promise.all([
    prisma.treasuryAccount.findMany({
      where: { projectId, isActive: true },
      select: { id: true, channel: true, openingBalance: true },
    }),
    prisma.voucher.findMany({
      where: {
        projectId,
        status: "APPROVED",
        mode: { in: ["RV", "PV", "CV"] },
        voucherDate: { lte: toDate },
      },
      orderBy: [{ voucherDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        voucherNo: true,
        voucherDate: true,
        mode: true,
        channel: true,
        totalAmount: true,
        payeeOrSource: true,
        narration: true,
        mfsProvider: true,
        mfsTrxId: true,
        treasuryAccount: {
          select: { id: true, channel: true, name: true, accountHeadId: true },
        },
        counterTreasuryAccount: {
          select: { id: true, channel: true, name: true, accountHeadId: true },
        },
        lines: {
          select: {
            accountHeadId: true,
            debit: true,
            credit: true,
            accountHead: { select: { code: true, name: true } },
          },
        },
        chequeRecord: {
          select: { chequeNo: true },
        },
      },
    }),
  ]);

  const opening = { CASH: ZERO, BANK: ZERO, MFS: ZERO };
  for (const acc of treasuryAccounts) {
    const ch = normalizeTreasuryChannel(acc.channel);
    opening[ch] = opening[ch].plus(d(acc.openingBalance));
  }

  const periodReceipts = { CASH: ZERO, BANK: ZERO, MFS: ZERO };
  const periodPayments = { CASH: ZERO, BANK: ZERO, MFS: ZERO };
  const receiveRows: CashbookSideRow[] = [];
  const paymentRows: CashbookSideRow[] = [];

  for (const v of vouchers) {
    const rawTotal = d(v.totalAmount);
    const isPrior = v.voucherDate < fromDate;
    const dateYmd = formatDhakaYmd(v.voucherDate);
    const ref = formatVoucherReference(v);

    if (v.mode === "RV" && v.treasuryAccount) {
      const amt = resolveTreasuryFlowAmount(
        "RV",
        v.treasuryAccount.accountHeadId,
        v.lines,
        rawTotal
      );
      const ch = normalizeTreasuryChannel(v.treasuryAccount.channel);
      if (isPrior) {
        opening[ch] = opening[ch].plus(amt);
      } else {
        periodReceipts[ch] = periodReceipts[ch].plus(amt);
        const counterHeads = v.lines
          .filter(
            (l) =>
              l.accountHeadId !== v.treasuryAccount?.accountHeadId &&
              d(l.credit).gt(0)
          )
          .map((l) => `${l.accountHead.code} ${l.accountHead.name}`);
        const accountLabel =
          counterHeads.length === 1
            ? counterHeads[0]
            : counterHeads.length > 1
              ? `${counterHeads[0]} (+${counterHeads.length - 1})`
              : v.treasuryAccount.name;

        receiveRows.push({
          id: `${v.id}-in`,
          voucherId: v.id,
          voucherNo: v.voucherNo,
          date: dateYmd,
          mode: "RV",
          side: "RECEIVE",
          accountLabel,
          payeeOrSource: v.payeeOrSource,
          narration: v.narration,
          channel: ch,
          reference: ref,
          cashAmount: ch === "CASH" ? amt.toFixed(2) : "0.00",
          bankAmount: ch === "BANK" ? amt.toFixed(2) : "0.00",
          mfsAmount: ch === "MFS" ? amt.toFixed(2) : "0.00",
          totalAmount: amt.toFixed(2),
        });
      }
    } else if (v.mode === "PV" && v.treasuryAccount) {
      const amt = resolveTreasuryFlowAmount(
        "PV",
        v.treasuryAccount.accountHeadId,
        v.lines,
        rawTotal
      );
      const ch = normalizeTreasuryChannel(v.treasuryAccount.channel);
      if (isPrior) {
        opening[ch] = opening[ch].minus(amt);
      } else {
        periodPayments[ch] = periodPayments[ch].plus(amt);
        const counterHeads = v.lines
          .filter(
            (l) =>
              l.accountHeadId !== v.treasuryAccount?.accountHeadId &&
              d(l.debit).gt(0)
          )
          .map((l) => `${l.accountHead.code} ${l.accountHead.name}`);
        const accountLabel =
          counterHeads.length === 1
            ? counterHeads[0]
            : counterHeads.length > 1
              ? `${counterHeads[0]} (+${counterHeads.length - 1})`
              : v.treasuryAccount.name;

        paymentRows.push({
          id: `${v.id}-out`,
          voucherId: v.id,
          voucherNo: v.voucherNo,
          date: dateYmd,
          mode: "PV",
          side: "PAYMENT",
          accountLabel,
          payeeOrSource: v.payeeOrSource,
          narration: v.narration,
          channel: ch,
          reference: ref,
          cashAmount: ch === "CASH" ? amt.toFixed(2) : "0.00",
          bankAmount: ch === "BANK" ? amt.toFixed(2) : "0.00",
          mfsAmount: ch === "MFS" ? amt.toFixed(2) : "0.00",
          totalAmount: amt.toFixed(2),
        });
      }
    } else if (v.mode === "CV" && v.treasuryAccount && v.counterTreasuryAccount) {
      const amt = rawTotal;
      const srcCh = normalizeTreasuryChannel(v.treasuryAccount.channel);
      const dstCh = normalizeTreasuryChannel(v.counterTreasuryAccount.channel);
      if (isPrior) {
        opening[srcCh] = opening[srcCh].minus(amt);
        opening[dstCh] = opening[dstCh].plus(amt);
      } else {
        periodPayments[srcCh] = periodPayments[srcCh].plus(amt);
        periodReceipts[dstCh] = periodReceipts[dstCh].plus(amt);

        receiveRows.push({
          id: `${v.id}-cv-in`,
          voucherId: v.id,
          voucherNo: v.voucherNo,
          date: dateYmd,
          mode: "CV",
          side: "RECEIVE",
          accountLabel: `Contra from ${v.treasuryAccount.name}`,
          payeeOrSource: v.counterTreasuryAccount.name,
          narration: v.narration,
          channel: dstCh,
          reference: ref,
          cashAmount: dstCh === "CASH" ? amt.toFixed(2) : "0.00",
          bankAmount: dstCh === "BANK" ? amt.toFixed(2) : "0.00",
          mfsAmount: dstCh === "MFS" ? amt.toFixed(2) : "0.00",
          totalAmount: amt.toFixed(2),
        });

        paymentRows.push({
          id: `${v.id}-cv-out`,
          voucherId: v.id,
          voucherNo: v.voucherNo,
          date: dateYmd,
          mode: "CV",
          side: "PAYMENT",
          accountLabel: `Contra to ${v.counterTreasuryAccount.name}`,
          payeeOrSource: v.treasuryAccount.name,
          narration: v.narration,
          channel: srcCh,
          reference: ref,
          cashAmount: srcCh === "CASH" ? amt.toFixed(2) : "0.00",
          bankAmount: srcCh === "BANK" ? amt.toFixed(2) : "0.00",
          mfsAmount: srcCh === "MFS" ? amt.toFixed(2) : "0.00",
          totalAmount: amt.toFixed(2),
        });
      }
    }
  }

  const closing = {
    CASH: opening.CASH.plus(periodReceipts.CASH).minus(periodPayments.CASH),
    BANK: opening.BANK.plus(periodReceipts.BANK).minus(periodPayments.BANK),
    MFS: opening.MFS.plus(periodReceipts.MFS).minus(periodPayments.MFS),
  };

  return {
    fromYmd,
    toYmd,
    opening: toChannelTotals(opening),
    totalReceipts: toChannelTotals(periodReceipts),
    totalPayments: toChannelTotals(periodPayments),
    closing: toChannelTotals(closing),
    receiveRows,
    paymentRows,
  };
}

// ============================================================================
// 3. Live General Ledger Engine (Category-Aware Running Balance)
// ============================================================================

function getNormalSide(category: AccountCategoryType): EntrySideType {
  return category === "ASSET" || category === "EXPENSE" ? "DEBIT" : "CREDIT";
}

function splitSignedNormal(
  signedValue: Decimal,
  normalSide: EntrySideType
): { amount: string; side: EntrySideType } {
  if (signedValue.isNegative()) {
    return {
      amount: signedValue.abs().toFixed(2),
      side: normalSide === "DEBIT" ? "CREDIT" : "DEBIT",
    };
  }
  return {
    amount: signedValue.toFixed(2),
    side: normalSide,
  };
}

export async function getWorkspaceLedgerData(
  projectId: string,
  rawAccountHeadId?: string | null,
  rawFrom?: string | null,
  rawTo?: string | null
): Promise<{
  heads: Array<{
    id: string;
    code: string;
    name: string;
    category: AccountCategoryType;
    subType: AccountSubTypeValue;
  }>;
  report: WorkspaceLedgerReport;
}> {
  const { fromYmd, toYmd, fromDate, toDate } = resolveDateRangeYmd(
    rawFrom,
    rawTo
  );

  const heads = await prisma.accountHead.findMany({
    where: { projectId },
    orderBy: [{ category: "asc" }, { code: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      category: true,
      subType: true,
      openingBalance: true,
      openingType: true,
      isActive: true,
    },
  });

  const headOptions = heads.map((h) => ({
    id: h.id,
    code: h.code,
    name: h.name,
    category: h.category as AccountCategoryType,
    subType: h.subType as AccountSubTypeValue,
  }));

  const selected =
    heads.find((h) => h.id === rawAccountHeadId) ??
    heads.find((h) => h.isActive) ??
    heads[0] ??
    null;

  if (!selected) {
    return {
      heads: headOptions,
      report: {
        fromYmd,
        toYmd,
        selectedHead: null,
        openingBalance: "0.00",
        openingSide: "DEBIT",
        totalDebit: "0.00",
        totalCredit: "0.00",
        closingBalance: "0.00",
        closingSide: "DEBIT",
        rows: [],
      },
    };
  }

  const category = selected.category as AccountCategoryType;
  const normalSide = getNormalSide(category);

  const lines = await prisma.voucherLine.findMany({
    where: {
      accountHeadId: selected.id,
      voucher: {
        projectId,
        status: "APPROVED",
        voucherDate: { lte: toDate },
      },
    },
    orderBy: [
      { voucher: { voucherDate: "asc" } },
      { voucher: { createdAt: "asc" } },
      { id: "asc" },
    ],
    select: {
      id: true,
      debit: true,
      credit: true,
      lineMemo: true,
      voucher: {
        select: {
          id: true,
          voucherNo: true,
          voucherDate: true,
          mode: true,
          narration: true,
          lines: {
            select: {
              accountHeadId: true,
              accountHead: { select: { code: true, name: true } },
            },
          },
        },
      },
    },
  });

  // Compute signed opening in normal-side convention
  const baseOpening = d(selected.openingBalance);
  let signedRunning =
    selected.openingType === normalSide ? baseOpening : baseOpening.negated();

  for (const line of lines) {
    if (line.voucher.voucherDate < fromDate) {
      const dr = d(line.debit);
      const cr = d(line.credit);
      signedRunning =
        normalSide === "DEBIT"
          ? signedRunning.plus(dr).minus(cr)
          : signedRunning.plus(cr).minus(dr);
    }
  }

  const openingDisplay = splitSignedNormal(signedRunning, normalSide);
  let totalDebit = ZERO;
  let totalCredit = ZERO;
  const rows: LedgerEntryRow[] = [];

  for (const line of lines) {
    if (line.voucher.voucherDate < fromDate) continue;
    const dr = d(line.debit);
    const cr = d(line.credit);
    totalDebit = totalDebit.plus(dr);
    totalCredit = totalCredit.plus(cr);

    signedRunning =
      normalSide === "DEBIT"
        ? signedRunning.plus(dr).minus(cr)
        : signedRunning.plus(cr).minus(dr);

    const runningDisplay = splitSignedNormal(signedRunning, normalSide);
    const siblings = line.voucher.lines
      .filter((s) => s.accountHeadId !== selected.id)
      .map((s) => `${s.accountHead.code} ${s.accountHead.name}`);
    const uniqueSiblings = Array.from(new Set(siblings));
    const counterpartLabel =
      uniqueSiblings.length === 1
        ? uniqueSiblings[0]
        : uniqueSiblings.length > 1
          ? `${uniqueSiblings[0]} (+${uniqueSiblings.length - 1})`
          : "Double-Entry Posting";

    rows.push({
      id: line.id,
      voucherId: line.voucher.id,
      voucherNo: line.voucher.voucherNo,
      date: formatDhakaYmd(line.voucher.voucherDate),
      mode: line.voucher.mode as VoucherModeType,
      counterpartLabel,
      narration: line.voucher.narration,
      lineMemo: line.lineMemo,
      debit: dr.toFixed(2),
      credit: cr.toFixed(2),
      runningBalance: runningDisplay.amount,
      balanceSide: runningDisplay.side,
    });
  }

  const closingDisplay = splitSignedNormal(signedRunning, normalSide);

  return {
    heads: headOptions,
    report: {
      fromYmd,
      toYmd,
      selectedHead: {
        id: selected.id,
        code: selected.code,
        name: selected.name,
        category,
        subType: selected.subType as AccountSubTypeValue,
        normalSide,
      },
      openingBalance: openingDisplay.amount,
      openingSide: openingDisplay.side,
      totalDebit: totalDebit.toFixed(2),
      totalCredit: totalCredit.toFixed(2),
      closingBalance: closingDisplay.amount,
      closingSide: closingDisplay.side,
      rows,
    },
  };
}

// ============================================================================
// 4. Live Trial Balance Engine (Exact Dr = Cr Verification)
// ============================================================================

export async function getWorkspaceTrialBalanceData(
  projectId: string,
  rawFrom?: string | null,
  rawTo?: string | null
): Promise<WorkspaceTrialBalanceReport> {
  const { fromYmd, toYmd, fromDate, toDate } = resolveDateRangeYmd(
    rawFrom,
    rawTo
  );

  const [heads, approvedLines] = await Promise.all([
    prisma.accountHead.findMany({
      where: { projectId },
      orderBy: [{ category: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        category: true,
        subType: true,
        openingBalance: true,
        openingType: true,
      },
    }),
    prisma.voucherLine.findMany({
      where: {
        voucher: {
          projectId,
          status: "APPROVED",
          voucherDate: { lte: toDate },
        },
      },
      select: {
        accountHeadId: true,
        debit: true,
        credit: true,
        voucher: { select: { voucherDate: true } },
      },
    }),
  ]);

  const accum = new Map<
    string,
    {
      priorDr: Decimal;
      priorCr: Decimal;
      periodDr: Decimal;
      periodCr: Decimal;
    }
  >();

  for (const line of approvedLines) {
    const entry = accum.get(line.accountHeadId) ?? {
      priorDr: ZERO,
      priorCr: ZERO,
      periodDr: ZERO,
      periodCr: ZERO,
    };
    const dr = d(line.debit);
    const cr = d(line.credit);
    if (line.voucher.voucherDate < fromDate) {
      entry.priorDr = entry.priorDr.plus(dr);
      entry.priorCr = entry.priorCr.plus(cr);
    } else {
      entry.periodDr = entry.periodDr.plus(dr);
      entry.periodCr = entry.periodCr.plus(cr);
    }
    accum.set(line.accountHeadId, entry);
  }

  let totalOpeningDebit = ZERO;
  let totalOpeningCredit = ZERO;
  let totalPeriodDebit = ZERO;
  let totalPeriodCredit = ZERO;
  let totalClosingDebit = ZERO;
  let totalClosingCredit = ZERO;

  const rows: TrialBalanceEntryRow[] = [];

  for (const head of heads) {
    const baseOpening = d(head.openingBalance);
    const baseOpenDr = head.openingType === "DEBIT" ? baseOpening : ZERO;
    const baseOpenCr = head.openingType === "CREDIT" ? baseOpening : ZERO;

    const movement = accum.get(head.id) ?? {
      priorDr: ZERO,
      priorCr: ZERO,
      periodDr: ZERO,
      periodCr: ZERO,
    };

    const openingNetDr = baseOpenDr
      .plus(movement.priorDr)
      .minus(baseOpenCr)
      .minus(movement.priorCr);

    const openDr = openingNetDr.gt(0) ? openingNetDr : ZERO;
    const openCr = openingNetDr.lt(0) ? openingNetDr.abs() : ZERO;

    const perDr = movement.periodDr;
    const perCr = movement.periodCr;

    const closingNetDr = openDr.minus(openCr).plus(perDr).minus(perCr);
    const closeDr = closingNetDr.gt(0) ? closingNetDr : ZERO;
    const closeCr = closingNetDr.lt(0) ? closingNetDr.abs() : ZERO;

    const hasAnyValue =
      !openDr.isZero() ||
      !openCr.isZero() ||
      !perDr.isZero() ||
      !perCr.isZero() ||
      !closeDr.isZero() ||
      !closeCr.isZero();

    if (!hasAnyValue) continue;

    totalOpeningDebit = totalOpeningDebit.plus(openDr);
    totalOpeningCredit = totalOpeningCredit.plus(openCr);
    totalPeriodDebit = totalPeriodDebit.plus(perDr);
    totalPeriodCredit = totalPeriodCredit.plus(perCr);
    totalClosingDebit = totalClosingDebit.plus(closeDr);
    totalClosingCredit = totalClosingCredit.plus(closeCr);

    rows.push({
      slNo: rows.length + 1,
      accountHeadId: head.id,
      code: head.code,
      name: head.name,
      category: head.category as AccountCategoryType,
      subType: head.subType as AccountSubTypeValue,
      openingDebit: openDr.toFixed(2),
      openingCredit: openCr.toFixed(2),
      periodDebit: perDr.toFixed(2),
      periodCredit: perCr.toFixed(2),
      closingDebit: closeDr.toFixed(2),
      closingCredit: closeCr.toFixed(2),
    });
  }

  const openingDiff = totalOpeningDebit.minus(totalOpeningCredit).abs();

  return {
    fromYmd,
    toYmd,
    rows,
    totalOpeningDebit: totalOpeningDebit.toFixed(2),
    totalOpeningCredit: totalOpeningCredit.toFixed(2),
    totalPeriodDebit: totalPeriodDebit.toFixed(2),
    totalPeriodCredit: totalPeriodCredit.toFixed(2),
    totalClosingDebit: totalClosingDebit.toFixed(2),
    totalClosingCredit: totalClosingCredit.toFixed(2),
    openingBalanceDiff: openingDiff.toFixed(2),
    isOpeningBalanced: openingDiff.isZero(),
    isPeriodBalanced: totalPeriodDebit.equals(totalPeriodCredit),
    isClosingBalanced: totalClosingDebit.equals(totalClosingCredit),
  };
}

// ============================================================================
// 5. Live GENERAL Consolidated Dashboard & Admin Expenses Engine
// ============================================================================

export async function getGeneralLiveDashboardData(
  allowedWorkspaces: WorkspaceSummary[]
): Promise<{
  metrics: {
    totalIncome: number;
    totalProjectExpenditure: number;
    projectVariance: number;
    generalAdminExpenses: number;
    combinedOutflow: number;
    generalVariance: number;
    liquidityTotals: {
      cashInHand: number;
      bankAccounts: number;
      mobileWallets: number;
      cashInTransit: number;
      grandTotalLiquidity: number;
    };
  };
  cisCentralSummary: CisCentralDashboardSummary;
  projects: ProjectFinancialSummary[];
  recentAdminExpenses: GeneralAdminExpenseRow[];
  liquidityChannels: LiquidityChannel[];
  cisCentralLiquidityChannels: LiquidityChannel[];
  pendingCheques: PendingChequeAlert[];
  allowedProjectSlugs: string[];
}> {
  const [
    allActiveProjects,
    approvedLines,
    treasuryAccounts,
    approvedCashVouchers,
    pendingChequeRows,
    loanOpeningHeads,
    recentGeneralExpenseLines,
    allActiveStaff,
    generalPayrollRuns,
    allPfTransactions,
  ] = await Promise.all([
    prisma.project.findMany({
      where: { isActive: true },
      orderBy: [{ isGeneral: "desc" }, { createdAt: "asc" }, { name: "asc" }],
      select: {
        id: true,
        code: true,
        slug: true,
        name: true,
        donorName: true,
        centersCount: true,
        isGeneral: true,
        _count: { select: { centers: true } },
      },
    }),
    prisma.voucherLine.findMany({
      where: {
        voucher: {
          status: "APPROVED",
          project: { isActive: true },
        },
      },
      select: {
        debit: true,
        credit: true,
        accountHead: {
          select: { category: true, subType: true },
        },
        voucher: {
          select: { projectId: true },
        },
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { isActive: true, project: { isActive: true } },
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
        openingBalance: true,
        project: { select: { code: true, isGeneral: true } },
      },
    }),
    prisma.voucher.findMany({
      where: {
        status: "APPROVED",
        mode: { in: ["RV", "PV", "CV"] },
        project: { isActive: true },
      },
      select: {
        mode: true,
        totalAmount: true,
        treasuryAccountId: true,
        counterTreasuryAccountId: true,
        treasuryAccount: { select: { accountHeadId: true } },
        lines: { select: { accountHeadId: true, debit: true, credit: true } },
      },
    }),
    prisma.chequeRecord.findMany({
      where: {
        status: { in: ["ISSUED", "PENDING_ENCASHMENT"] },
        voucher: { status: "APPROVED" },
        project: { isActive: true },
      },
      orderBy: { chequeDate: "asc" },
      select: {
        id: true,
        projectId: true,
        chequeNo: true,
        bankName: true,
        payeeName: true,
        chequeDate: true,
        amount: true,
        project: { select: { slug: true, code: true, isGeneral: true } },
        voucher: { select: { voucherNo: true } },
      },
    }),
    prisma.accountHead.findMany({
      where: {
        subType: "BANK_LOAN",
        project: { isActive: true },
      },
      select: {
        projectId: true,
        openingBalance: true,
        openingType: true,
      },
    }),
    prisma.voucherLine.findMany({
      where: {
        accountHead: { category: "EXPENSE" },
        voucher: {
          status: "APPROVED",
          project: { isGeneral: true },
        },
      },
      orderBy: [
        { voucher: { voucherDate: "desc" } },
        { voucher: { createdAt: "desc" } },
      ],
      take: 10,
      select: {
        id: true,
        debit: true,
        credit: true,
        lineMemo: true,
        accountHead: { select: { name: true } },
        voucher: {
          select: {
            voucherNo: true,
            voucherDate: true,
            channel: true,
            mfsProvider: true,
            mfsTrxId: true,
            narration: true,
            status: true,
            approvedBy: { select: { name: true } },
            chequeRecord: { select: { chequeNo: true } },
          },
        },
      },
    }),
    prisma.staffMember.findMany({
      where: { isActive: true, project: { isActive: true } },
      select: {
        projectId: true,
        basicSalary: true,
        allowances: true,
        defaultDeduction: true,
        pfEnabled: true,
        pfRate: true,
      },
    }),
    prisma.payrollRun.findMany({
      where: { project: { isGeneral: true } },
      select: {
        status: true,
        totalNet: true,
        totalPf: true,
      },
    }),
    prisma.providentFundTransaction.findMany({
      where: { project: { isActive: true } },
      select: {
        projectId: true,
        type: true,
        amount: true,
      },
    }),
  ]);

  const generalProject = allActiveProjects.find((p) => p.isGeneral) ?? null;
  const nonGeneralProjects = allActiveProjects.filter((p) => !p.isGeneral);

  // 1. Live Treasury Account Balances (Opening + Approved RV/PV/CV with exact line flow)
  const treasuryBalanceById = new Map<string, Decimal>();
  for (const acc of treasuryAccounts) {
    treasuryBalanceById.set(acc.id, d(acc.openingBalance));
  }
  for (const v of approvedCashVouchers) {
    const rawTotal = d(v.totalAmount);
    if (v.mode === "RV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "RV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      const prev = treasuryBalanceById.get(v.treasuryAccountId) ?? ZERO;
      treasuryBalanceById.set(v.treasuryAccountId, prev.plus(amt));
    } else if (v.mode === "PV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "PV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      const prev = treasuryBalanceById.get(v.treasuryAccountId) ?? ZERO;
      treasuryBalanceById.set(v.treasuryAccountId, prev.minus(amt));
    } else if (
      v.mode === "CV" &&
      v.treasuryAccountId &&
      v.counterTreasuryAccountId
    ) {
      const srcPrev = treasuryBalanceById.get(v.treasuryAccountId) ?? ZERO;
      const dstPrev =
        treasuryBalanceById.get(v.counterTreasuryAccountId) ?? ZERO;
      treasuryBalanceById.set(v.treasuryAccountId, srcPrev.minus(rawTotal));
      treasuryBalanceById.set(
        v.counterTreasuryAccountId,
        dstPrev.plus(rawTotal)
      );
    }
  }

  // 2. Per-Project Income, Expenditure, Loan Liability (Strictly Excluding BANK_LOAN from Income)
  const projectAgg = new Map<
    string,
    {
      foreignGrant: Decimal;
      localDonorIncome: Decimal;
      totalExpenditure: Decimal;
      bankLoanLiability: Decimal;
    }
  >();

  for (const proj of allActiveProjects) {
    projectAgg.set(proj.id, {
      foreignGrant: ZERO,
      localDonorIncome: ZERO,
      totalExpenditure: ZERO,
      bankLoanLiability: ZERO,
    });
  }

  for (const loanHead of loanOpeningHeads) {
    const agg = projectAgg.get(loanHead.projectId);
    if (!agg) continue;
    const amt = d(loanHead.openingBalance);
    agg.bankLoanLiability =
      loanHead.openingType === "CREDIT"
        ? agg.bankLoanLiability.plus(amt)
        : agg.bankLoanLiability.minus(amt);
  }

  for (const line of approvedLines) {
    const agg = projectAgg.get(line.voucher.projectId);
    if (!agg) continue;
    const dr = d(line.debit);
    const cr = d(line.credit);
    const { category, subType } = line.accountHead;

    if (category === "INCOME") {
      const netIncome = cr.minus(dr);
      if (subType === "GRANT_INCOME") {
        agg.foreignGrant = agg.foreignGrant.plus(netIncome);
      } else {
        agg.localDonorIncome = agg.localDonorIncome.plus(netIncome);
      }
    } else if (category === "EXPENSE") {
      agg.totalExpenditure = agg.totalExpenditure.plus(dr.minus(cr));
    } else if (category === "LIABILITY" && subType === "BANK_LOAN") {
      agg.bankLoanLiability = agg.bankLoanLiability.plus(cr.minus(dr));
    }
  }

  // Pending cheques grouped by project & total Cash-in-Transit
  const now = new Date();
  const pendingChequeSumByProject = new Map<string, Decimal>();
  let totalCashInTransit = ZERO;

  const pendingCheques: PendingChequeAlert[] = pendingChequeRows.map((chq) => {
    const amt = d(chq.amount);
    totalCashInTransit = totalCashInTransit.plus(amt);
    pendingChequeSumByProject.set(
      chq.projectId,
      (pendingChequeSumByProject.get(chq.projectId) ?? ZERO).plus(amt)
    );
    const daysPending = diffDhakaDays(chq.chequeDate, now);
    return {
      id: chq.id,
      chequeNo: chq.chequeNo,
      bankName: chq.bankName,
      projectSlug: chq.project.slug,
      projectCode: chq.project.code.replace(/_/g, " "),
      voucherNo: chq.voucher.voucherNo,
      payee: chq.payeeName,
      issueDate: formatDhakaYmd(chq.chequeDate),
      daysPending,
      amount: amt.toNumber(),
      status: daysPending > 3 ? "Overdue (>3d)" : "Pending Encashment",
    };
  });

  // Build project summaries
  const projectSummaries: ProjectFinancialSummary[] = nonGeneralProjects.map(
    (proj) => {
      const agg = projectAgg.get(proj.id)!;
      const totalInc = agg.foreignGrant.plus(agg.localDonorIncome);
      const balance = totalInc.minus(agg.totalExpenditure);

      let cashInHand = ZERO;
      let bankBalance = ZERO;
      let mfsBalance = ZERO;
      for (const acc of treasuryAccounts) {
        if (acc.projectId !== proj.id) continue;
        const bal = treasuryBalanceById.get(acc.id) ?? ZERO;
        if (acc.channel === "CASH") cashInHand = cashInHand.plus(bal);
        else if (acc.channel === "BANK") bankBalance = bankBalance.plus(bal);
        else if (acc.channel === "MFS") mfsBalance = mfsBalance.plus(bal);
      }

      return {
        slug: proj.slug,
        code: proj.code,
        name: proj.name,
        donor: proj.donorName ?? "Community Initiative Society Program",
        foreignGrant: agg.foreignGrant.toNumber(),
        localDonorIncome: agg.localDonorIncome.toNumber(),
        totalIncome: totalInc.toNumber(),
        totalExpenditure: agg.totalExpenditure.toNumber(),
        projectBalance: balance.toNumber(),
        activeCenters: Math.max(proj.centersCount, proj._count.centers),
        outstandingAdvances: 0,
        bankLoanLiability: agg.bankLoanLiability.toNumber(),
        cashInHand: cashInHand.toNumber(),
        bankBalance: bankBalance.toNumber(),
        mfsBalance: mfsBalance.toNumber(),
        cashInTransit: (
          pendingChequeSumByProject.get(proj.id) ?? ZERO
        ).toNumber(),
        monthlyTrend: [],
        expenseBreakdown: [],
      };
    }
  );

  // GENERAL Income + All Active Projects Income (STRICTLY excludes BANK_LOAN / LIABILITY)
  let totalProjectsIncome = ZERO;
  let totalProjectsExpenditure = ZERO;
  for (const proj of nonGeneralProjects) {
    const agg = projectAgg.get(proj.id)!;
    totalProjectsIncome = totalProjectsIncome
      .plus(agg.foreignGrant)
      .plus(agg.localDonorIncome);
    totalProjectsExpenditure = totalProjectsExpenditure.plus(
      agg.totalExpenditure
    );
  }

  const generalAgg = generalProject ? projectAgg.get(generalProject.id) : null;
  const generalOwnIncome = generalAgg
    ? generalAgg.foreignGrant.plus(generalAgg.localDonorIncome)
    : ZERO;
  const generalAdminExpenses = generalAgg ? generalAgg.totalExpenditure : ZERO;

  const consolidatedIncome = totalProjectsIncome.plus(generalOwnIncome);
  const variance = computeGeneralVariance({
    totalIncome: consolidatedIncome,
    totalProjectExpenditure: totalProjectsExpenditure,
    generalAdminExpenses,
  });

  // Multi-channel treasury totals across active workspaces
  let totalCashInHand = ZERO;
  let totalBankAccounts = ZERO;
  let totalMobileWallets = ZERO;

  const liquidityChannels: LiquidityChannel[] = treasuryAccounts.map((acc) => {
    const bal = treasuryBalanceById.get(acc.id) ?? ZERO;
    let group: LiquidityChannel["group"] = "Cash in Hand";
    if (acc.channel === "BANK") {
      group = "Bank Accounts";
      totalBankAccounts = totalBankAccounts.plus(bal);
    } else if (acc.channel === "MFS") {
      group = "Mobile Wallets (MFS)";
      totalMobileWallets = totalMobileWallets.plus(bal);
    } else {
      totalCashInHand = totalCashInHand.plus(bal);
    }

    return {
      id: acc.id,
      group,
      accountName: acc.name,
      institution: acc.institution ?? "CIS Vault",
      accountNo: acc.accountNumber ?? acc.code,
      projectScope: acc.project.isGeneral
        ? "CIS Central"
        : acc.project.code.replace(/_/g, " "),
      balance: bal.toNumber(),
    };
  });

  const cisCentralLiquidityChannels: LiquidityChannel[] = generalProject
    ? liquidityChannels.filter((ch) => ch.projectScope === "CIS Central")
    : [];

  // CIS Central Salary & Consolidated PF Summary
  let centralActiveStaffCount = 0;
  let centralMonthlyBaselineNet = ZERO;
  let pfEnrolledStaffCount = 0;

  for (const s of allActiveStaff) {
    const basic = d(s.basicSalary);
    const allow = d(s.allowances);
    const ded = d(s.defaultDeduction);
    const pfRate = s.pfEnabled ? d(s.pfRate) : ZERO;
    const pfAmt =
      s.pfEnabled && pfRate.gt(0)
        ? basic.mul(pfRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : ZERO;

    if (s.pfEnabled && pfRate.gt(0)) {
      pfEnrolledStaffCount++;
    }
    if (generalProject && s.projectId === generalProject.id) {
      centralActiveStaffCount++;
      centralMonthlyBaselineNet = centralMonthlyBaselineNet.plus(
        Decimal.max(ZERO, basic.plus(allow).minus(ded).minus(pfAmt))
      );
    }
  }

  let centralPaidPayrollTotal = ZERO;
  let centralDraftOrApprovedRuns = 0;
  for (const run of generalPayrollRuns) {
    if (run.status === "PAID") {
      centralPaidPayrollTotal = centralPaidPayrollTotal.plus(d(run.totalNet));
    } else {
      centralDraftOrApprovedRuns++;
    }
  }

  let centralPfBalance = ZERO;
  let projectsPfBalance = ZERO;
  for (const tx of allPfTransactions) {
    const amt = d(tx.amount);
    const signed = tx.type === "WITHDRAWAL" ? amt.negated() : amt;
    if (generalProject && tx.projectId === generalProject.id) {
      centralPfBalance = centralPfBalance.plus(signed);
    } else {
      projectsPfBalance = projectsPfBalance.plus(signed);
    }
  }
  const safeCentralPf = Decimal.max(ZERO, centralPfBalance);
  const safeProjectsPf = Decimal.max(ZERO, projectsPfBalance);
  const consolidatedPfBalance = safeCentralPf.plus(safeProjectsPf);
  const totalProjectCenters = projectSummaries.reduce(
    (sum, p) => sum + p.activeCenters,
    0
  );

  const cisCentralSummary: CisCentralDashboardSummary = {
    centralActiveStaffCount,
    centralMonthlyBaselineNet: centralMonthlyBaselineNet.toFixed(2),
    centralPaidPayrollTotal: centralPaidPayrollTotal.toFixed(2),
    centralDraftOrApprovedRuns,
    consolidatedPfBalance: consolidatedPfBalance.toFixed(2),
    centralPfBalance: safeCentralPf.toFixed(2),
    projectsPfBalance: safeProjectsPf.toFixed(2),
    pfEnrolledStaffCount,
    activeProjectsCount: projectSummaries.length,
    totalProjectCenters,
  };

  const grandTotalLiquidity = totalCashInHand
    .plus(totalBankAccounts)
    .plus(totalMobileWallets)
    .plus(totalCashInTransit);

  const recentAdminExpenses: GeneralAdminExpenseRow[] =
    recentGeneralExpenseLines
      .map((line) => {
        const netAmt = d(line.debit).minus(d(line.credit));
        return {
          id: line.id,
          date: formatDhakaYmd(line.voucher.voucherDate),
          voucherNo: line.voucher.voucherNo,
          category: line.accountHead.name,
          particulars: line.lineMemo || line.voucher.narration,
          paymentMode: formatChannelLabel(
            line.voucher.channel,
            line.voucher.mfsProvider,
            Boolean(line.voucher.chequeRecord)
          ),
          reference: formatVoucherReference(line.voucher) ?? line.voucher.voucherNo,
          approvedBy: line.voucher.approvedBy?.name ?? "Authorized Checker",
          amount: netAmt.toNumber(),
          status: "Approved",
        };
      })
      .filter((row) => row.amount !== 0);

  return {
    metrics: {
      totalIncome: variance.totalIncome.toNumber(),
      totalProjectExpenditure: variance.totalProjectExpenditure.toNumber(),
      projectVariance: variance.projectVariance.toNumber(),
      generalAdminExpenses: variance.generalAdminExpenses.toNumber(),
      combinedOutflow: variance.combinedOutflow.toNumber(),
      generalVariance: variance.generalVariance.toNumber(),
      liquidityTotals: {
        cashInHand: totalCashInHand.toNumber(),
        bankAccounts: totalBankAccounts.toNumber(),
        mobileWallets: totalMobileWallets.toNumber(),
        cashInTransit: totalCashInTransit.toNumber(),
        grandTotalLiquidity: grandTotalLiquidity.toNumber(),
      },
    },
    cisCentralSummary,
    projects: projectSummaries,
    recentAdminExpenses,
    liquidityChannels,
    cisCentralLiquidityChannels,
    pendingCheques,
    allowedProjectSlugs: allowedWorkspaces
      .filter((w) => !w.isGeneral)
      .map((w) => w.slug),
  };
}

// ============================================================================
// 5b. Dedicated /projects Directory Data Loader (RBAC-Scoped Active Projects)
// ============================================================================

export async function getProjectsDirectoryData(
  allowedWorkspaces: WorkspaceSummary[]
): Promise<{
  projects: ProjectFinancialSummary[];
  totals: {
    totalIncome: number;
    totalExpenditure: number;
    totalBalance: number;
    totalLoanLiability: number;
    totalCenters: number;
  };
  pendingCheques: PendingChequeAlert[];
}> {
  const authorizedNonGeneral = allowedWorkspaces.filter((w) => !w.isGeneral);
  const authorizedIds = authorizedNonGeneral.map((w) => w.id);

  if (authorizedIds.length === 0) {
    return {
      projects: [],
      totals: {
        totalIncome: 0,
        totalExpenditure: 0,
        totalBalance: 0,
        totalLoanLiability: 0,
        totalCenters: 0,
      },
      pendingCheques: [],
    };
  }

  const [
    dbProjects,
    approvedLines,
    treasuryAccounts,
    approvedCashVouchers,
    pendingChequeRows,
    loanOpeningHeads,
  ] = await Promise.all([
    prisma.project.findMany({
      where: { id: { in: authorizedIds }, isGeneral: false, isActive: true },
      orderBy: [{ createdAt: "asc" }, { name: "asc" }],
      select: {
        id: true,
        code: true,
        slug: true,
        name: true,
        donorName: true,
        centersCount: true,
        _count: { select: { centers: true } },
      },
    }),
    prisma.voucherLine.findMany({
      where: {
        voucher: {
          status: "APPROVED",
          projectId: { in: authorizedIds },
        },
      },
      select: {
        debit: true,
        credit: true,
        accountHead: { select: { category: true, subType: true } },
        voucher: { select: { projectId: true } },
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { isActive: true, projectId: { in: authorizedIds } },
      select: {
        id: true,
        projectId: true,
        channel: true,
        openingBalance: true,
      },
    }),
    prisma.voucher.findMany({
      where: {
        status: "APPROVED",
        mode: { in: ["RV", "PV", "CV"] },
        projectId: { in: authorizedIds },
      },
      select: {
        mode: true,
        totalAmount: true,
        treasuryAccountId: true,
        counterTreasuryAccountId: true,
        treasuryAccount: { select: { accountHeadId: true } },
        lines: { select: { accountHeadId: true, debit: true, credit: true } },
      },
    }),
    prisma.chequeRecord.findMany({
      where: {
        status: { in: ["ISSUED", "PENDING_ENCASHMENT"] },
        voucher: { status: "APPROVED" },
        projectId: { in: authorizedIds },
      },
      orderBy: { chequeDate: "asc" },
      select: {
        id: true,
        projectId: true,
        chequeNo: true,
        bankName: true,
        payeeName: true,
        chequeDate: true,
        amount: true,
        project: { select: { slug: true, code: true } },
        voucher: { select: { voucherNo: true } },
      },
    }),
    prisma.accountHead.findMany({
      where: { subType: "BANK_LOAN", projectId: { in: authorizedIds } },
      select: { projectId: true, openingBalance: true, openingType: true },
    }),
  ]);

  const balById = new Map<string, Decimal>();
  for (const acc of treasuryAccounts) {
    balById.set(acc.id, d(acc.openingBalance));
  }
  for (const v of approvedCashVouchers) {
    const rawTotal = d(v.totalAmount);
    if (v.mode === "RV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "RV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).plus(amt)
      );
    } else if (v.mode === "PV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "PV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).minus(amt)
      );
    } else if (
      v.mode === "CV" &&
      v.treasuryAccountId &&
      v.counterTreasuryAccountId
    ) {
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).minus(rawTotal)
      );
      balById.set(
        v.counterTreasuryAccountId,
        (balById.get(v.counterTreasuryAccountId) ?? ZERO).plus(rawTotal)
      );
    }
  }

  const aggMap = new Map<
    string,
    {
      foreignGrant: Decimal;
      localDonorIncome: Decimal;
      totalExpenditure: Decimal;
      bankLoanLiability: Decimal;
    }
  >();
  for (const proj of dbProjects) {
    aggMap.set(proj.id, {
      foreignGrant: ZERO,
      localDonorIncome: ZERO,
      totalExpenditure: ZERO,
      bankLoanLiability: ZERO,
    });
  }
  for (const h of loanOpeningHeads) {
    const agg = aggMap.get(h.projectId);
    if (!agg) continue;
    const amt = d(h.openingBalance);
    agg.bankLoanLiability =
      h.openingType === "CREDIT"
        ? agg.bankLoanLiability.plus(amt)
        : agg.bankLoanLiability.minus(amt);
  }
  for (const line of approvedLines) {
    const agg = aggMap.get(line.voucher.projectId);
    if (!agg) continue;
    const dr = d(line.debit);
    const cr = d(line.credit);
    if (line.accountHead.category === "INCOME") {
      const inc = cr.minus(dr);
      if (line.accountHead.subType === "GRANT_INCOME") {
        agg.foreignGrant = agg.foreignGrant.plus(inc);
      } else {
        agg.localDonorIncome = agg.localDonorIncome.plus(inc);
      }
    } else if (line.accountHead.category === "EXPENSE") {
      agg.totalExpenditure = agg.totalExpenditure.plus(dr.minus(cr));
    } else if (
      line.accountHead.category === "LIABILITY" &&
      line.accountHead.subType === "BANK_LOAN"
    ) {
      agg.bankLoanLiability = agg.bankLoanLiability.plus(cr.minus(dr));
    }
  }

  const now = new Date();
  const pendingSumByProject = new Map<string, Decimal>();
  const pendingCheques: PendingChequeAlert[] = pendingChequeRows.map((chq) => {
    const amt = d(chq.amount);
    pendingSumByProject.set(
      chq.projectId,
      (pendingSumByProject.get(chq.projectId) ?? ZERO).plus(amt)
    );
    const daysPending = diffDhakaDays(chq.chequeDate, now);
    return {
      id: chq.id,
      chequeNo: chq.chequeNo,
      bankName: chq.bankName,
      projectSlug: chq.project.slug,
      projectCode: chq.project.code.replace(/_/g, " "),
      voucherNo: chq.voucher.voucherNo,
      payee: chq.payeeName,
      issueDate: formatDhakaYmd(chq.chequeDate),
      daysPending,
      amount: amt.toNumber(),
      status: daysPending > 3 ? "Overdue (>3d)" : "Pending Encashment",
    };
  });

  let totalIncome = ZERO;
  let totalExpenditure = ZERO;
  let totalLoanLiability = ZERO;
  let totalCenters = 0;

  const projects: ProjectFinancialSummary[] = dbProjects.map((proj) => {
    const agg = aggMap.get(proj.id)!;
    const projIncome = agg.foreignGrant.plus(agg.localDonorIncome);
    const projBalance = projIncome.minus(agg.totalExpenditure);
    const centers = Math.max(proj.centersCount, proj._count.centers);

    totalIncome = totalIncome.plus(projIncome);
    totalExpenditure = totalExpenditure.plus(agg.totalExpenditure);
    totalLoanLiability = totalLoanLiability.plus(agg.bankLoanLiability);
    totalCenters += centers;

    let cashInHand = ZERO;
    let bankBalance = ZERO;
    let mfsBalance = ZERO;
    for (const acc of treasuryAccounts) {
      if (acc.projectId !== proj.id) continue;
      const bal = balById.get(acc.id) ?? ZERO;
      if (acc.channel === "CASH") cashInHand = cashInHand.plus(bal);
      else if (acc.channel === "BANK") bankBalance = bankBalance.plus(bal);
      else if (acc.channel === "MFS") mfsBalance = mfsBalance.plus(bal);
    }

    return {
      slug: proj.slug,
      code: proj.code,
      name: proj.name,
      donor: proj.donorName ?? "Community Initiative Society Program",
      foreignGrant: agg.foreignGrant.toNumber(),
      localDonorIncome: agg.localDonorIncome.toNumber(),
      totalIncome: projIncome.toNumber(),
      totalExpenditure: agg.totalExpenditure.toNumber(),
      projectBalance: projBalance.toNumber(),
      activeCenters: centers,
      outstandingAdvances: 0,
      bankLoanLiability: agg.bankLoanLiability.toNumber(),
      cashInHand: cashInHand.toNumber(),
      bankBalance: bankBalance.toNumber(),
      mfsBalance: mfsBalance.toNumber(),
      cashInTransit: (pendingSumByProject.get(proj.id) ?? ZERO).toNumber(),
      monthlyTrend: [],
      expenseBreakdown: [],
    };
  });

  return {
    projects,
    totals: {
      totalIncome: totalIncome.toNumber(),
      totalExpenditure: totalExpenditure.toNumber(),
      totalBalance: totalIncome.minus(totalExpenditure).toNumber(),
      totalLoanLiability: totalLoanLiability.toNumber(),
      totalCenters,
    },
    pendingCheques,
  };
}

export async function getGeneralAdminExpenses(
  generalProjectId: string
): Promise<GeneralAdminExpenseRow[]> {
  const lines = await prisma.voucherLine.findMany({
    where: {
      accountHead: { category: "EXPENSE" },
      voucher: {
        projectId: generalProjectId,
        status: "APPROVED",
      },
    },
    orderBy: [
      { voucher: { voucherDate: "desc" } },
      { voucher: { createdAt: "desc" } },
    ],
    take: 500,
    select: {
      id: true,
      debit: true,
      credit: true,
      lineMemo: true,
      accountHead: { select: { name: true } },
      voucher: {
        select: {
          voucherNo: true,
          voucherDate: true,
          channel: true,
          mfsProvider: true,
          mfsTrxId: true,
          narration: true,
          approvedBy: { select: { name: true } },
          chequeRecord: { select: { chequeNo: true } },
        },
      },
    },
  });

  return lines
    .map((line) => ({
      id: line.id,
      date: formatDhakaYmd(line.voucher.voucherDate),
      voucherNo: line.voucher.voucherNo,
      category: line.accountHead.name,
      particulars: line.lineMemo || line.voucher.narration,
      paymentMode: formatChannelLabel(
        line.voucher.channel,
        line.voucher.mfsProvider,
        Boolean(line.voucher.chequeRecord)
      ),
      reference: formatVoucherReference(line.voucher) ?? line.voucher.voucherNo,
      approvedBy: line.voucher.approvedBy?.name ?? "Authorized Checker",
      amount: d(line.debit).minus(d(line.credit)).toNumber(),
      status: "Approved",
    }))
    .filter((row) => row.amount !== 0);
}

// ============================================================================
// 6. Live Isolated Project Dashboard Engine
// ============================================================================

export async function getProjectLiveDashboardData(
  workspace: WorkspaceSummary
): Promise<ProjectFinancialSummary> {
  const sixMonths = getLastSixDhakaMonths();
  const sixMonthsStart = sixMonths[0]?.start ?? new Date(0);

  const [
    approvedLines,
    treasuryAccounts,
    approvedCashVouchers,
    pendingChequesSum,
    loanOpeningHeads,
  ] = await Promise.all([
    prisma.voucherLine.findMany({
      where: {
        voucher: {
          projectId: workspace.id,
          status: "APPROVED",
        },
      },
      select: {
        debit: true,
        credit: true,
        accountHead: {
          select: { name: true, category: true, subType: true },
        },
        voucher: {
          select: { voucherDate: true },
        },
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { projectId: workspace.id, isActive: true },
      select: { id: true, channel: true, openingBalance: true },
    }),
    prisma.voucher.findMany({
      where: {
        projectId: workspace.id,
        status: "APPROVED",
        mode: { in: ["RV", "PV", "CV"] },
      },
      select: {
        mode: true,
        totalAmount: true,
        treasuryAccountId: true,
        counterTreasuryAccountId: true,
        treasuryAccount: { select: { accountHeadId: true } },
        lines: { select: { accountHeadId: true, debit: true, credit: true } },
      },
    }),
    prisma.chequeRecord.aggregate({
      where: {
        projectId: workspace.id,
        status: { in: ["ISSUED", "PENDING_ENCASHMENT"] },
        voucher: { status: "APPROVED" },
      },
      _sum: { amount: true },
    }),
    prisma.accountHead.findMany({
      where: { projectId: workspace.id, subType: "BANK_LOAN" },
      select: { openingBalance: true, openingType: true },
    }),
  ]);

  let foreignGrant = ZERO;
  let localDonorIncome = ZERO;
  let totalExpenditure = ZERO;
  let bankLoanLiability = ZERO;

  for (const h of loanOpeningHeads) {
    const amt = d(h.openingBalance);
    bankLoanLiability =
      h.openingType === "CREDIT"
        ? bankLoanLiability.plus(amt)
        : bankLoanLiability.minus(amt);
  }

  const trendMap = new Map<string, { income: Decimal; expenditure: Decimal }>();
  for (const m of sixMonths) {
    trendMap.set(m.key, { income: ZERO, expenditure: ZERO });
  }

  const expenseByHead = new Map<string, Decimal>();

  for (const line of approvedLines) {
    const dr = d(line.debit);
    const cr = d(line.credit);
    const { category, subType, name } = line.accountHead;
    const monthKey = formatDhakaYmd(line.voucher.voucherDate).slice(0, 7);
    const trendBucket =
      line.voucher.voucherDate >= sixMonthsStart
        ? trendMap.get(monthKey)
        : undefined;

    if (category === "INCOME") {
      const netInc = cr.minus(dr);
      if (subType === "GRANT_INCOME") {
        foreignGrant = foreignGrant.plus(netInc);
      } else {
        localDonorIncome = localDonorIncome.plus(netInc);
      }
      if (trendBucket) {
        trendBucket.income = trendBucket.income.plus(netInc);
      }
    } else if (category === "EXPENSE") {
      const netExp = dr.minus(cr);
      totalExpenditure = totalExpenditure.plus(netExp);
      expenseByHead.set(name, (expenseByHead.get(name) ?? ZERO).plus(netExp));
      if (trendBucket) {
        trendBucket.expenditure = trendBucket.expenditure.plus(netExp);
      }
    } else if (category === "LIABILITY" && subType === "BANK_LOAN") {
      bankLoanLiability = bankLoanLiability.plus(cr.minus(dr));
    }
  }

  // Live Treasury Balances (exact Treasury head line flow for multi-line PVs)
  const balById = new Map<string, Decimal>();
  for (const acc of treasuryAccounts) {
    balById.set(acc.id, d(acc.openingBalance));
  }
  for (const v of approvedCashVouchers) {
    const rawTotal = d(v.totalAmount);
    if (v.mode === "RV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "RV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).plus(amt)
      );
    } else if (v.mode === "PV" && v.treasuryAccountId) {
      const amt = resolveTreasuryFlowAmount(
        "PV",
        v.treasuryAccount?.accountHeadId,
        v.lines,
        rawTotal
      );
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).minus(amt)
      );
    } else if (
      v.mode === "CV" &&
      v.treasuryAccountId &&
      v.counterTreasuryAccountId
    ) {
      balById.set(
        v.treasuryAccountId,
        (balById.get(v.treasuryAccountId) ?? ZERO).minus(rawTotal)
      );
      balById.set(
        v.counterTreasuryAccountId,
        (balById.get(v.counterTreasuryAccountId) ?? ZERO).plus(rawTotal)
      );
    }
  }

  let cashInHand = ZERO;
  let bankBalance = ZERO;
  let mfsBalance = ZERO;
  for (const acc of treasuryAccounts) {
    const bal = balById.get(acc.id) ?? ZERO;
    if (acc.channel === "CASH") cashInHand = cashInHand.plus(bal);
    else if (acc.channel === "BANK") bankBalance = bankBalance.plus(bal);
    else if (acc.channel === "MFS") mfsBalance = mfsBalance.plus(bal);
  }

  const totalIncome = foreignGrant.plus(localDonorIncome);
  const projectBalance = totalIncome.minus(totalExpenditure);

  const expenseBreakdown = Array.from(expenseByHead.entries())
    .map(([category, amount]) => ({ category, amount: amount.toNumber() }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  const monthlyTrend = sixMonths.map((bucket) => {
    const entry = trendMap.get(bucket.key)!;
    return {
      month: bucket.label,
      income: entry.income.toNumber(),
      expenditure: entry.expenditure.toNumber(),
    };
  });

  return {
    slug: workspace.slug,
    code: workspace.code,
    name: workspace.name,
    donor: workspace.donorName ?? "Community Initiative Society Program",
    foreignGrant: foreignGrant.toNumber(),
    localDonorIncome: localDonorIncome.toNumber(),
    totalIncome: totalIncome.toNumber(),
    totalExpenditure: totalExpenditure.toNumber(),
    projectBalance: projectBalance.toNumber(),
    activeCenters: workspace.centerCount ?? workspace.centersCount,
    outstandingAdvances: 0,
    bankLoanLiability: bankLoanLiability.toNumber(),
    cashInHand: cashInHand.toNumber(),
    bankBalance: bankBalance.toNumber(),
    mfsBalance: mfsBalance.toNumber(),
    cashInTransit: d(pendingChequesSum._sum.amount).toNumber(),
    monthlyTrend,
    expenseBreakdown,
  };
}
