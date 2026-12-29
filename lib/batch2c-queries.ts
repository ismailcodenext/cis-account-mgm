import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { formatDhakaYmd } from "@/lib/dhaka-date";
import type {
  AdvanceStatusType,
  LoanStatusType,
  PayrollStatusType,
  PfTransactionTypeValue,
  SerializedAdvanceRow,
  SerializedLoanRow,
  SerializedPayrollRunRow,
  SerializedPfMemberSummaryRow,
  SerializedPfTransactionRow,
  SerializedStaffMemberRow,
  TreasuryChannelType,
  VoucherModeType,
  WorkspaceSummary,
} from "@/types";

const ZERO = new Decimal(0);

function d(val: { toString(): string } | string | number | null | undefined): Decimal {
  if (val === null || val === undefined) return ZERO;
  return new Decimal(val.toString());
}

function toTreasuryChannel(ch: string): TreasuryChannelType {
  if (ch === "BANK" || ch === "MFS") return ch;
  return "CASH";
}

export interface SimpleTreasuryOption {
  id: string;
  code: string;
  name: string;
  channel: TreasuryChannelType;
  institution: string | null;
  accountNumber: string | null;
}

export interface SimpleExpenseHeadOption {
  id: string;
  code: string;
  name: string;
  subType: string;
}

// ============================================================================
// 1. GENERAL Exclusive Advances Data Loader
// ============================================================================

export async function getGeneralAdvancesData(generalProjectId: string): Promise<{
  advances: SerializedAdvanceRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  kpis: {
    totalDisbursed: string;
    totalAdjusted: string;
    totalOutstanding: string;
    openCount: number;
    settledCount: number;
  };
}> {
  const [records, treasuryAccounts, expenseHeads] = await Promise.all([
    prisma.advanceRecord.findMany({
      where: { projectId: generalProjectId },
      orderBy: [{ advanceDate: "desc" }, { createdAt: "desc" }],
      take: 300,
      select: {
        id: true,
        projectId: true,
        advanceDate: true,
        accountTitle: true,
        purpose: true,
        amount: true,
        adjustedAmount: true,
        status: true,
        disbursementVoucherId: true,
        createdAt: true,
        disbursementVoucher: { select: { voucherNo: true } },
        createdBy: { select: { name: true } },
        adjustments: {
          orderBy: [{ adjustmentDate: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            advanceId: true,
            adjustmentDate: true,
            amount: true,
            voucherId: true,
            remarks: true,
            createdAt: true,
            voucher: { select: { voucherNo: true, mode: true } },
          },
        },
      },
    }),
    prisma.treasuryAccount.findMany({
      where: { projectId: generalProjectId, isActive: true },
      orderBy: [{ channel: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        channel: true,
        institution: true,
        accountNumber: true,
      },
    }),
    prisma.accountHead.findMany({
      where: {
        projectId: generalProjectId,
        category: "EXPENSE",
        isActive: true,
      },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, subType: true },
    }),
  ]);

  let totalDisbursed = ZERO;
  let totalAdjusted = ZERO;
  let totalOutstanding = ZERO;
  let openCount = 0;
  let settledCount = 0;

  const advances: SerializedAdvanceRow[] = records.map((rec) => {
    const amount = d(rec.amount);
    const adjusted = d(rec.adjustedAmount);
    const balance = Decimal.max(ZERO, amount.minus(adjusted));

    totalDisbursed = totalDisbursed.plus(amount);
    totalAdjusted = totalAdjusted.plus(adjusted);
    totalOutstanding = totalOutstanding.plus(balance);

    if (rec.status === "SETTLED") {
      settledCount++;
    } else {
      openCount++;
    }

    return {
      id: rec.id,
      projectId: rec.projectId,
      advanceDate: formatDhakaYmd(rec.advanceDate),
      accountTitle: rec.accountTitle,
      purpose: rec.purpose,
      amount: amount.toFixed(2),
      adjustedAmount: adjusted.toFixed(2),
      balance: balance.toFixed(2),
      status: rec.status as AdvanceStatusType,
      disbursementVoucherId: rec.disbursementVoucherId,
      disbursementVoucherNo: rec.disbursementVoucher?.voucherNo ?? null,
      createdByName: rec.createdBy.name,
      adjustments: rec.adjustments.map((adj) => ({
        id: adj.id,
        advanceId: adj.advanceId,
        adjustmentDate: formatDhakaYmd(adj.adjustmentDate),
        amount: d(adj.amount).toFixed(2),
        settlementMode:
          adj.voucher?.mode === "RV" ? "CASH_REFUND" : "EXPENSE_SETTLEMENT",
        voucherId: adj.voucherId,
        voucherNo: adj.voucher?.voucherNo ?? null,
        voucherMode: (adj.voucher?.mode as VoucherModeType | undefined) ?? null,
        remarks: adj.remarks,
        createdAt: adj.createdAt.toISOString(),
      })),
      createdAt: rec.createdAt.toISOString(),
    };
  });

  return {
    advances,
    treasuryAccounts: treasuryAccounts.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: toTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
    })),
    expenseHeads,
    kpis: {
      totalDisbursed: totalDisbursed.toFixed(2),
      totalAdjusted: totalAdjusted.toFixed(2),
      totalOutstanding: totalOutstanding.toFixed(2),
      openCount,
      settledCount,
    },
  };
}

// ============================================================================
// 2. GENERAL Exclusive Institutional / Bank Loans Data Loader
// ============================================================================

export async function getGeneralLoansData(generalProjectId: string): Promise<{
  loans: SerializedLoanRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  kpis: {
    totalPrincipal: string;
    totalScheduledInterest: string;
    totalRepaid: string;
    totalOutstanding: string;
    glLoanLiability: string;
    activeLoansCount: number;
    paidLoansCount: number;
  };
}> {
  const [records, treasuryAccounts, expenseHeads, loanHeads, loanLines] =
    await Promise.all([
      prisma.loanRecord.findMany({
        where: { projectId: generalProjectId },
        orderBy: [{ loanDate: "desc" }, { createdAt: "desc" }],
        take: 300,
        select: {
          id: true,
          projectId: true,
          loanDate: true,
          lenderTitle: true,
          loanAccountNo: true,
          principalAmount: true,
          interestAmount: true,
          interestRate: true,
          monthlyInstallment: true,
          totalPaid: true,
          status: true,
          receiptVoucherId: true,
          createdAt: true,
          receiptVoucher: { select: { voucherNo: true } },
          createdBy: { select: { name: true } },
          repayments: {
            orderBy: [{ repaymentDate: "desc" }, { createdAt: "desc" }],
            select: {
              id: true,
              loanId: true,
              repaymentDate: true,
              principalPaid: true,
              interestPaid: true,
              totalPaid: true,
              voucherId: true,
              remarks: true,
              createdAt: true,
              voucher: { select: { voucherNo: true } },
            },
          },
        },
      }),
      prisma.treasuryAccount.findMany({
        where: { projectId: generalProjectId, isActive: true },
        orderBy: [{ channel: "asc" }, { code: "asc" }],
        select: {
          id: true,
          code: true,
          name: true,
          channel: true,
          institution: true,
          accountNumber: true,
        },
      }),
      prisma.accountHead.findMany({
        where: {
          projectId: generalProjectId,
          category: "EXPENSE",
          isActive: true,
        },
        orderBy: { code: "asc" },
        select: { id: true, code: true, name: true, subType: true },
      }),
      prisma.accountHead.findMany({
        where: {
          projectId: generalProjectId,
          category: "LIABILITY",
          subType: "BANK_LOAN",
        },
        select: { openingBalance: true, openingType: true },
      }),
      prisma.voucherLine.findMany({
        where: {
          accountHead: {
            projectId: generalProjectId,
            category: "LIABILITY",
            subType: "BANK_LOAN",
          },
          voucher: {
            projectId: generalProjectId,
            status: "APPROVED",
          },
        },
        select: { debit: true, credit: true },
      }),
    ]);

  let glLoanLiability = ZERO;
  for (const h of loanHeads) {
    const ob = d(h.openingBalance);
    glLoanLiability =
      h.openingType === "CREDIT"
        ? glLoanLiability.plus(ob)
        : glLoanLiability.minus(ob);
  }
  for (const l of loanLines) {
    glLoanLiability = glLoanLiability.plus(d(l.credit).minus(d(l.debit)));
  }

  let totalPrincipal = ZERO;
  let totalScheduledInterest = ZERO;
  let totalRepaid = ZERO;
  let totalOutstanding = ZERO;
  let activeLoansCount = 0;
  let paidLoansCount = 0;

  const loans: SerializedLoanRow[] = records.map((rec) => {
    const principal = d(rec.principalAmount);
    const interest = d(rec.interestAmount);
    const paid = d(rec.totalPaid);

    let principalPaidTotal = ZERO;
    let interestPaidTotal = ZERO;
    for (const rep of rec.repayments) {
      principalPaidTotal = principalPaidTotal.plus(d(rep.principalPaid));
      interestPaidTotal = interestPaidTotal.plus(d(rep.interestPaid));
    }

    const principalRemaining = Decimal.max(
      ZERO,
      principal.minus(principalPaidTotal)
    );
    const totalScheduled = principal.plus(interest);
    const outstanding =
      rec.status === "PAID"
        ? ZERO
        : Decimal.max(ZERO, totalScheduled.minus(paid));

    totalPrincipal = totalPrincipal.plus(principal);
    totalScheduledInterest = totalScheduledInterest.plus(interest);
    totalRepaid = totalRepaid.plus(paid);
    totalOutstanding = totalOutstanding.plus(outstanding);

    if (rec.status === "PAID") {
      paidLoansCount++;
    } else {
      activeLoansCount++;
    }

    return {
      id: rec.id,
      projectId: rec.projectId,
      loanDate: formatDhakaYmd(rec.loanDate),
      lenderTitle: rec.lenderTitle,
      loanAccountNo: rec.loanAccountNo,
      principalAmount: principal.toFixed(2),
      interestAmount: interest.toFixed(2),
      interestRate: rec.interestRate ? d(rec.interestRate).toFixed(2) : null,
      monthlyInstallment: d(rec.monthlyInstallment).toFixed(2),
      totalPaid: paid.toFixed(2),
      principalPaidTotal: principalPaidTotal.toFixed(2),
      interestPaidTotal: interestPaidTotal.toFixed(2),
      principalRemaining: principalRemaining.toFixed(2),
      outstanding: outstanding.toFixed(2),
      status: rec.status as LoanStatusType,
      receiptVoucherId: rec.receiptVoucherId,
      receiptVoucherNo: rec.receiptVoucher?.voucherNo ?? null,
      createdByName: rec.createdBy.name,
      repayments: rec.repayments.map((rep) => ({
        id: rep.id,
        loanId: rep.loanId,
        repaymentDate: formatDhakaYmd(rep.repaymentDate),
        principalPaid: d(rep.principalPaid).toFixed(2),
        interestPaid: d(rep.interestPaid).toFixed(2),
        totalPaid: d(rep.totalPaid).toFixed(2),
        voucherId: rep.voucherId,
        voucherNo: rep.voucher?.voucherNo ?? null,
        remarks: rep.remarks,
        createdAt: rep.createdAt.toISOString(),
      })),
      createdAt: rec.createdAt.toISOString(),
    };
  });

  return {
    loans,
    treasuryAccounts: treasuryAccounts.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: toTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
    })),
    expenseHeads,
    kpis: {
      totalPrincipal: totalPrincipal.toFixed(2),
      totalScheduledInterest: totalScheduledInterest.toFixed(2),
      totalRepaid: totalRepaid.toFixed(2),
      totalOutstanding: totalOutstanding.toFixed(2),
      glLoanLiability: Decimal.max(ZERO, glLoanLiability).toFixed(2),
      activeLoansCount,
      paidLoansCount,
    },
  };
}

// ============================================================================
// 3. Multi-Workspace Staff & Payroll Data Loader
// ============================================================================

export async function getWorkspaceStaffPayrollData(projectId: string): Promise<{
  staff: SerializedStaffMemberRow[];
  runs: SerializedPayrollRunRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  kpis: {
    activeStaffCount: number;
    totalStaffCount: number;
    monthlyBaselineNet: string;
    draftRunsCount: number;
    approvedUnpaidCount: number;
    totalPaidDisbursed: string;
  };
}> {
  const [staffRows, runRows, treasuryAccounts] = await Promise.all([
    prisma.staffMember.findMany({
      where: { projectId },
      orderBy: [{ isActive: "desc" }, { employeeCode: "asc" }],
      select: {
        id: true,
        projectId: true,
        employeeCode: true,
        fullName: true,
        designation: true,
        phone: true,
        basicSalary: true,
        allowances: true,
        defaultDeduction: true,
        pfEnabled: true,
        pfRate: true,
        paymentChannel: true,
        bankOrMfsAccount: true,
        joiningDate: true,
        isActive: true,
        createdAt: true,
        _count: { select: { payrollItems: true } },
      },
    }),
    prisma.payrollRun.findMany({
      where: { projectId },
      orderBy: [{ payrollMonth: "desc" }, { createdAt: "desc" }],
      take: 60,
      select: {
        id: true,
        projectId: true,
        payrollMonth: true,
        totalGross: true,
        totalDeductions: true,
        totalPf: true,
        totalNet: true,
        status: true,
        voucherId: true,
        createdById: true,
        approvedById: true,
        createdAt: true,
        voucher: { select: { voucherNo: true } },
        createdBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
        items: {
          orderBy: { staff: { employeeCode: "asc" } },
          select: {
            id: true,
            payrollRunId: true,
            staffId: true,
            basicSalary: true,
            allowances: true,
            deductions: true,
            pfDeduction: true,
            netPayable: true,
            paymentRef: true,
            staff: {
              select: {
                employeeCode: true,
                fullName: true,
                designation: true,
                paymentChannel: true,
                bankOrMfsAccount: true,
              },
            },
          },
        },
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
      },
    }),
  ]);

  let activeStaffCount = 0;
  let monthlyBaselineNet = ZERO;

  const staff: SerializedStaffMemberRow[] = staffRows.map((s) => {
    const basic = d(s.basicSalary);
    const allowances = d(s.allowances);
    const deduction = d(s.defaultDeduction);
    const pfRate = s.pfEnabled ? d(s.pfRate) : ZERO;
    const monthlyPf =
      s.pfEnabled && pfRate.gt(0)
        ? basic.mul(pfRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : ZERO;
    const net = basic.plus(allowances).minus(deduction).minus(monthlyPf);

    if (s.isActive) {
      activeStaffCount++;
      monthlyBaselineNet = monthlyBaselineNet.plus(net);
    }

    return {
      id: s.id,
      projectId: s.projectId,
      employeeCode: s.employeeCode,
      fullName: s.fullName,
      designation: s.designation,
      phone: s.phone,
      basicSalary: basic.toFixed(2),
      allowances: allowances.toFixed(2),
      defaultDeduction: deduction.toFixed(2),
      pfEnabled: s.pfEnabled,
      pfRate: d(s.pfRate).toFixed(2),
      monthlyPfAmount: monthlyPf.toFixed(2),
      netSalary: net.toFixed(2),
      paymentChannel: toTreasuryChannel(s.paymentChannel),
      bankOrMfsAccount: s.bankOrMfsAccount,
      joiningDate: formatDhakaYmd(s.joiningDate),
      isActive: s.isActive,
      payrollItemsCount: s._count.payrollItems,
      createdAt: s.createdAt.toISOString(),
    };
  });

  let draftRunsCount = 0;
  let approvedUnpaidCount = 0;
  let totalPaidDisbursed = ZERO;

  const runs: SerializedPayrollRunRow[] = runRows.map((r) => {
    const net = d(r.totalNet);
    if (r.status === "DRAFT") draftRunsCount++;
    else if (r.status === "APPROVED") approvedUnpaidCount++;
    else if (r.status === "PAID") {
      totalPaidDisbursed = totalPaidDisbursed.plus(net);
    }

    return {
      id: r.id,
      projectId: r.projectId,
      payrollMonth: r.payrollMonth,
      totalGross: d(r.totalGross).toFixed(2),
      totalDeductions: d(r.totalDeductions).toFixed(2),
      totalPf: d(r.totalPf).toFixed(2),
      totalNet: net.toFixed(2),
      status: r.status as PayrollStatusType,
      voucherId: r.voucherId,
      voucherNo: r.voucher?.voucherNo ?? null,
      createdById: r.createdById,
      createdByName: r.createdBy.name,
      approvedById: r.approvedById,
      approvedByName: r.approvedBy?.name ?? null,
      itemsCount: r.items.length,
      items: r.items.map((item) => ({
        id: item.id,
        payrollRunId: item.payrollRunId,
        staffId: item.staffId,
        employeeCode: item.staff.employeeCode,
        fullName: item.staff.fullName,
        designation: item.staff.designation,
        paymentChannel: toTreasuryChannel(item.staff.paymentChannel),
        bankOrMfsAccount: item.staff.bankOrMfsAccount,
        basicSalary: d(item.basicSalary).toFixed(2),
        allowances: d(item.allowances).toFixed(2),
        deductions: d(item.deductions).toFixed(2),
        pfDeduction: d(item.pfDeduction).toFixed(2),
        netPayable: d(item.netPayable).toFixed(2),
        paymentRef: item.paymentRef,
      })),
      createdAt: r.createdAt.toISOString(),
    };
  });

  return {
    staff,
    runs,
    treasuryAccounts: treasuryAccounts.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: toTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
    })),
    kpis: {
      activeStaffCount,
      totalStaffCount: staff.length,
      monthlyBaselineNet: monthlyBaselineNet.toFixed(2),
      draftRunsCount,
      approvedUnpaidCount,
      totalPaidDisbursed: totalPaidDisbursed.toFixed(2),
    },
  };
}

// ============================================================================
// 4. Consolidated Employee-Only PF Data Loader (CIS Central + Authorized Projects)
// ============================================================================

export async function getConsolidatedPfData(
  allowedWorkspaces: WorkspaceSummary[]
): Promise<{
  members: SerializedPfMemberSummaryRow[];
  transactions: SerializedPfTransactionRow[];
  workspaceOptions: Array<{
    id: string;
    slug: string;
    label: string;
    isGeneral: boolean;
  }>;
  treasuryByProjectId: Record<string, SimpleTreasuryOption[]>;
  kpis: {
    consolidatedPfBalance: string;
    centralPfBalance: string;
    projectsPfBalance: string;
    totalContributed: string;
    totalWithdrawn: string;
    pfEnrolledStaffCount: number;
  };
}> {
  const authorizedIds = allowedWorkspaces.map((w) => w.id);
  const workspaceOptions = allowedWorkspaces.map((w) => ({
    id: w.id,
    slug: w.slug,
    label: w.isGeneral ? "CIS Central" : w.name,
    isGeneral: w.isGeneral,
  }));

  if (authorizedIds.length === 0) {
    return {
      members: [],
      transactions: [],
      workspaceOptions: [],
      treasuryByProjectId: {},
      kpis: {
        consolidatedPfBalance: "0.00",
        centralPfBalance: "0.00",
        projectsPfBalance: "0.00",
        totalContributed: "0.00",
        totalWithdrawn: "0.00",
        pfEnrolledStaffCount: 0,
      },
    };
  }

  const [staffRows, txRows, treasuryRows] = await Promise.all([
    prisma.staffMember.findMany({
      where: {
        projectId: { in: authorizedIds },
        project: { isActive: true },
      },
      orderBy: [
        { project: { isGeneral: "desc" } },
        { isActive: "desc" },
        { employeeCode: "asc" },
      ],
      select: {
        id: true,
        projectId: true,
        employeeCode: true,
        fullName: true,
        designation: true,
        basicSalary: true,
        pfEnabled: true,
        pfRate: true,
        isActive: true,
        project: { select: { slug: true, name: true, isGeneral: true } },
      },
    }),
    prisma.providentFundTransaction.findMany({
      where: {
        projectId: { in: authorizedIds },
        project: { isActive: true },
      },
      orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
      take: 400,
      select: {
        id: true,
        projectId: true,
        staffId: true,
        txDate: true,
        type: true,
        amount: true,
        remarks: true,
        createdAt: true,
        project: { select: { slug: true, name: true, isGeneral: true } },
        staff: {
          select: { employeeCode: true, fullName: true, designation: true },
        },
        payrollRun: { select: { payrollMonth: true } },
        voucher: { select: { id: true, voucherNo: true } },
        createdBy: { select: { name: true } },
      },
    }),
    prisma.treasuryAccount.findMany({
      where: {
        projectId: { in: authorizedIds },
        isActive: true,
        project: { isActive: true },
      },
      orderBy: [{ channel: "asc" }, { code: "asc" }],
      select: {
        id: true,
        projectId: true,
        code: true,
        name: true,
        channel: true,
        institution: true,
        accountNumber: true,
      },
    }),
  ]);

  const txAggByStaff = new Map<
    string,
    { contributed: Decimal; withdrawn: Decimal; adjustments: Decimal; count: number }
  >();

  let totalContributedAll = ZERO;
  let totalWithdrawnAll = ZERO;

  const transactions: SerializedPfTransactionRow[] = txRows.map((tx) => {
    const amt = d(tx.amount);
    const agg = txAggByStaff.get(tx.staffId) ?? {
      contributed: ZERO,
      withdrawn: ZERO,
      adjustments: ZERO,
      count: 0,
    };
    if (tx.type === "CONTRIBUTION") {
      agg.contributed = agg.contributed.plus(amt);
      totalContributedAll = totalContributedAll.plus(amt);
    } else if (tx.type === "WITHDRAWAL") {
      agg.withdrawn = agg.withdrawn.plus(amt);
      totalWithdrawnAll = totalWithdrawnAll.plus(amt);
    } else {
      agg.adjustments = agg.adjustments.plus(amt);
    }
    agg.count += 1;
    txAggByStaff.set(tx.staffId, agg);

    return {
      id: tx.id,
      projectId: tx.projectId,
      projectSlug: tx.project.slug,
      projectLabel: tx.project.isGeneral ? "CIS Central" : tx.project.name,
      isGeneral: tx.project.isGeneral,
      staffId: tx.staffId,
      employeeCode: tx.staff.employeeCode,
      fullName: tx.staff.fullName,
      designation: tx.staff.designation,
      txDate: formatDhakaYmd(tx.txDate),
      type: tx.type as PfTransactionTypeValue,
      amount: amt.toFixed(2),
      payrollMonth: tx.payrollRun?.payrollMonth ?? null,
      voucherId: tx.voucher?.id ?? null,
      voucherNo: tx.voucher?.voucherNo ?? null,
      remarks: tx.remarks,
      createdByName: tx.createdBy.name,
      createdAt: tx.createdAt.toISOString(),
    };
  });

  let centralPfBalance = ZERO;
  let projectsPfBalance = ZERO;
  let pfEnrolledStaffCount = 0;

  const members: SerializedPfMemberSummaryRow[] = staffRows
    .map((s) => {
      const basic = d(s.basicSalary);
      const pfRate = s.pfEnabled ? d(s.pfRate) : ZERO;
      const monthlyPfEstimate =
        s.pfEnabled && pfRate.gt(0)
          ? basic.mul(pfRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
          : ZERO;
      const agg = txAggByStaff.get(s.id) ?? {
        contributed: ZERO,
        withdrawn: ZERO,
        adjustments: ZERO,
        count: 0,
      };
      const available = Decimal.max(
        ZERO,
        agg.contributed.plus(agg.adjustments).minus(agg.withdrawn)
      );

      if (s.isActive && s.pfEnabled && pfRate.gt(0)) {
        pfEnrolledStaffCount++;
      }
      if (s.project.isGeneral) {
        centralPfBalance = centralPfBalance.plus(available);
      } else {
        projectsPfBalance = projectsPfBalance.plus(available);
      }

      return {
        staffId: s.id,
        projectId: s.projectId,
        projectSlug: s.project.slug,
        projectLabel: s.project.isGeneral ? "CIS Central" : s.project.name,
        isGeneral: s.project.isGeneral,
        employeeCode: s.employeeCode,
        fullName: s.fullName,
        designation: s.designation,
        basicSalary: basic.toFixed(2),
        pfEnabled: s.pfEnabled,
        pfRate: d(s.pfRate).toFixed(2),
        monthlyPfEstimate: monthlyPfEstimate.toFixed(2),
        isActive: s.isActive,
        totalContributed: agg.contributed.toFixed(2),
        totalWithdrawn: agg.withdrawn.toFixed(2),
        totalAdjustments: agg.adjustments.toFixed(2),
        availableBalance: available.toFixed(2),
        transactionsCount: agg.count,
      };
    })
    .filter((m) => m.pfEnabled || m.transactionsCount > 0);

  const treasuryByProjectId: Record<string, SimpleTreasuryOption[]> = {};
  for (const t of treasuryRows) {
    const list = treasuryByProjectId[t.projectId] ?? [];
    list.push({
      id: t.id,
      code: t.code,
      name: t.name,
      channel: toTreasuryChannel(t.channel),
      institution: t.institution,
      accountNumber: t.accountNumber,
    });
    treasuryByProjectId[t.projectId] = list;
  }

  return {
    members,
    transactions,
    workspaceOptions,
    treasuryByProjectId,
    kpis: {
      consolidatedPfBalance: centralPfBalance.plus(projectsPfBalance).toFixed(2),
      centralPfBalance: centralPfBalance.toFixed(2),
      projectsPfBalance: projectsPfBalance.toFixed(2),
      totalContributed: totalContributedAll.toFixed(2),
      totalWithdrawn: totalWithdrawnAll.toFixed(2),
      pfEnrolledStaffCount,
    },
  };
}
