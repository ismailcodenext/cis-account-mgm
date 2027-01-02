import { PrismaClient, type EntrySide } from "@prisma/client";
import Decimal from "decimal.js";

const prisma = new PrismaClient();
const ZERO = new Decimal(0);
const DEMO_PREFIX = "cdemo";
const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 };

function demoId(kind: string, seq: number): string {
  const tag = kind
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 4)
    .padEnd(4, "0");
  return `${DEMO_PREFIX}${tag}${String(seq).padStart(16, "0")}`;
}

const DEMO_MARKER_AUDIT_ID = demoId("aud", 1);

function d(
  val: { toString(): string } | string | number | null | undefined
): Decimal {
  if (val === null || val === undefined) return ZERO;
  return new Decimal(val.toString());
}

function applySignedCreditDelta(
  currentBalance: Decimal,
  currentType: EntrySide,
  creditDelta: Decimal
): { openingBalance: string; openingType: EntrySide } {
  const signedCredit =
    currentType === "CREDIT" ? currentBalance : currentBalance.negated();
  const nextSigned = signedCredit.plus(creditDelta);
  if (nextSigned.gte(0)) {
    return {
      openingBalance: nextSigned.toFixed(2),
      openingType: "CREDIT",
    };
  }
  return {
    openingBalance: nextSigned.abs().toFixed(2),
    openingType: "DEBIT",
  };
}

interface WorkspaceOpeningDeltaRecord {
  projectId: string;
  projectSlug: string;
  projectCode: string;
  cashAccountId: string;
  cashDelta: string;
  bankAccountId: string;
  bankDelta: string;
  mfsAccountId: string;
  mfsDelta: string;
  linkedHeadIds: string[];
  reserveHeadId: string;
  totalReserveCreditDelta: string;
}

function parseOpeningDeltas(
  metadata: unknown
): WorkspaceOpeningDeltaRecord[] {
  if (!metadata || typeof metadata !== "object") return [];
  const raw = (metadata as { openingDeltasByWorkspace?: unknown })
    .openingDeltasByWorkspace;
  if (!Array.isArray(raw)) return [];

  const parsed: WorkspaceOpeningDeltaRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.projectId === "string" &&
      typeof obj.projectSlug === "string" &&
      typeof obj.projectCode === "string" &&
      typeof obj.cashAccountId === "string" &&
      typeof obj.cashDelta === "string" &&
      typeof obj.bankAccountId === "string" &&
      typeof obj.bankDelta === "string" &&
      typeof obj.mfsAccountId === "string" &&
      typeof obj.mfsDelta === "string" &&
      Array.isArray(obj.linkedHeadIds) &&
      typeof obj.reserveHeadId === "string" &&
      typeof obj.totalReserveCreditDelta === "string"
    ) {
      parsed.push({
        projectId: obj.projectId,
        projectSlug: obj.projectSlug,
        projectCode: obj.projectCode,
        cashAccountId: obj.cashAccountId,
        cashDelta: obj.cashDelta,
        bankAccountId: obj.bankAccountId,
        bankDelta: obj.bankDelta,
        mfsAccountId: obj.mfsAccountId,
        mfsDelta: obj.mfsDelta,
        linkedHeadIds: obj.linkedHeadIds.filter(
          (id): id is string => typeof id === "string"
        ),
        reserveHeadId: obj.reserveHeadId,
        totalReserveCreditDelta: obj.totalReserveCreditDelta,
      });
    }
  }
  return parsed;
}

interface BlockingReference {
  table: string;
  reason: string;
  count: number;
}

async function detectNonDemoBlockingReferences(): Promise<BlockingReference[]> {
  const [
    pfOnDemoStaffOrRunOrVoucher,
    payrollItemsOnDemoStaffOrRun,
    payrollRunsOnDemoVoucher,
    advAdjOnDemoAdvOrVoucher,
    advOnDemoVoucher,
    loanRepayOnDemoLoanOrVoucher,
    loanOnDemoVoucher,
    chequesOnDemoVoucher,
    linesOnDemoVoucher,
    treasuryOnDemoHead,
  ] = await Promise.all([
    prisma.providentFundTransaction.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        OR: [
          { staffId: { startsWith: DEMO_PREFIX } },
          { payrollRunId: { startsWith: DEMO_PREFIX } },
          { voucherId: { startsWith: DEMO_PREFIX } },
        ],
      },
    }),
    prisma.payrollItem.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        OR: [
          { staffId: { startsWith: DEMO_PREFIX } },
          { payrollRunId: { startsWith: DEMO_PREFIX } },
        ],
      },
    }),
    prisma.payrollRun.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        voucherId: { startsWith: DEMO_PREFIX },
      },
    }),
    prisma.advanceAdjustment.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        OR: [
          { advanceId: { startsWith: DEMO_PREFIX } },
          { voucherId: { startsWith: DEMO_PREFIX } },
        ],
      },
    }),
    prisma.advanceRecord.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        disbursementVoucherId: { startsWith: DEMO_PREFIX },
      },
    }),
    prisma.loanRepayment.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        OR: [
          { loanId: { startsWith: DEMO_PREFIX } },
          { voucherId: { startsWith: DEMO_PREFIX } },
        ],
      },
    }),
    prisma.loanRecord.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        receiptVoucherId: { startsWith: DEMO_PREFIX },
      },
    }),
    prisma.chequeRecord.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        voucherId: { startsWith: DEMO_PREFIX },
      },
    }),
    prisma.voucherLine.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        voucherId: { startsWith: DEMO_PREFIX },
      },
    }),
    prisma.treasuryAccount.count({
      where: {
        NOT: { id: { startsWith: DEMO_PREFIX } },
        accountHeadId: { startsWith: DEMO_PREFIX },
      },
    }),
  ]);

  const blockers: BlockingReference[] = [
    {
      table: "pf_transactions",
      reason: "Non-demo PF transactions referencing demo staff/run/voucher",
      count: pfOnDemoStaffOrRunOrVoucher,
    },
    {
      table: "payroll_items",
      reason: "Non-demo payroll items referencing demo staff/run",
      count: payrollItemsOnDemoStaffOrRun,
    },
    {
      table: "payroll_runs",
      reason: "Non-demo payroll runs linked to a demo voucher",
      count: payrollRunsOnDemoVoucher,
    },
    {
      table: "advance_adjustments",
      reason: "Non-demo advance adjustments referencing demo advance/voucher",
      count: advAdjOnDemoAdvOrVoucher,
    },
    {
      table: "advance_records",
      reason: "Non-demo advances referencing a demo disbursement voucher",
      count: advOnDemoVoucher,
    },
    {
      table: "loan_repayments",
      reason: "Non-demo loan repayments referencing demo loan/voucher",
      count: loanRepayOnDemoLoanOrVoucher,
    },
    {
      table: "loan_records",
      reason: "Non-demo loans referencing a demo receipt voucher",
      count: loanOnDemoVoucher,
    },
    {
      table: "cheque_records",
      reason: "Non-demo cheque records linked to a demo voucher",
      count: chequesOnDemoVoucher,
    },
    {
      table: "voucher_lines",
      reason: "Non-demo voucher lines attached to a demo voucher",
      count: linesOnDemoVoucher,
    },
    {
      table: "treasury_accounts",
      reason: "Non-demo treasury accounts mapped to a demo custom account head",
      count: treasuryOnDemoHead,
    },
  ];

  return blockers.filter((b) => b.count > 0);
}

async function main(): Promise<void> {
  const dryRun = process.argv.slice(2).includes("--dry-run");

  console.log("==============================================================");
  console.log("  CIS Accounts — Surgical Demo Data Cleanup");
  console.log(`  Prefix: "${DEMO_PREFIX}*" | Mode: ${dryRun ? "DRY RUN" : "LIVE DELETE"}`);
  console.log("==============================================================\n");

  // 1. Pre-flight check for non-demo child records referencing demo parents
  const blockers = await detectNonDemoBlockingReferences();
  if (blockers.length > 0) {
    console.error(
      "ABORTED SAFELY: Detected live (non-demo) records referencing demo parent rows."
    );
    console.error(
      "This usually happens when an open demo Draft/Approved payroll run, advance, loan, or staff profile was interactively processed in the UI.\n"
    );
    for (const b of blockers) {
      console.error(`  ✖ ${b.table}: ${b.count} row(s) — ${b.reason}`);
    }
    console.error(
      "\nResolve or delete those live child records first before re-running `npx tsx prisma/cleanup-demo.ts`."
    );
    process.exitCode = 1;
    return;
  }

  // 2. Read Opening Balance Delta Marker BEFORE deleting audit logs
  const marker = await prisma.auditLog.findUnique({
    where: { id: DEMO_MARKER_AUDIT_ID },
    select: { id: true, metadata: true, createdAt: true },
  });
  const openingDeltas = marker ? parseOpeningDeltas(marker.metadata) : [];

  if (dryRun) {
    const [
      pfCount,
      pitCount,
      prnCount,
      adjCount,
      advCount,
      lrpCount,
      lonCount,
      chqCount,
      vlnCount,
      vchCount,
      stfCount,
      headCount,
      ntfCount,
      audCount,
    ] = await Promise.all([
      prisma.providentFundTransaction.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.payrollItem.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.payrollRun.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.advanceAdjustment.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.advanceRecord.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.loanRepayment.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.loanRecord.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.chequeRecord.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.voucherLine.count({
        where: {
          OR: [
            { id: { startsWith: DEMO_PREFIX } },
            { voucherId: { startsWith: DEMO_PREFIX } },
          ],
        },
      }),
      prisma.voucher.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.staffMember.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.accountHead.count({ where: { id: { startsWith: DEMO_PREFIX }, isSystem: false } }),
      prisma.notification.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.auditLog.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
    ]);

    console.log("[DRY RUN] Records scheduled for deletion:");
    console.table({
      pf_transactions: pfCount,
      payroll_items: pitCount,
      payroll_runs: prnCount,
      advance_adjustments: adjCount,
      advance_records: advCount,
      loan_repayments: lrpCount,
      loan_records: lonCount,
      cheque_records: chqCount,
      voucher_lines: vlnCount,
      vouchers: vchCount,
      staff_members: stfCount,
      demo_account_heads: headCount,
      notifications: ntfCount,
      audit_logs: audCount,
      opening_delta_workspaces: openingDeltas.length,
    });
    return;
  }

  // 3. Delete strictly in reverse FK dependency order (small focused ops for TiDB Cloud)
  const deletedCounts: Record<string, number> = {};

  deletedCounts.pf_transactions = (
    await prisma.providentFundTransaction.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.payroll_items = (
    await prisma.payrollItem.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.payroll_runs = (
    await prisma.payrollRun.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.advance_adjustments = (
    await prisma.advanceAdjustment.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.advance_records = (
    await prisma.advanceRecord.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.loan_repayments = (
    await prisma.loanRepayment.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.loan_records = (
    await prisma.loanRecord.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.cheque_records = (
    await prisma.chequeRecord.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.voucher_lines = (
    await prisma.voucherLine.deleteMany({
      where: {
        OR: [
          { id: { startsWith: DEMO_PREFIX } },
          { voucherId: { startsWith: DEMO_PREFIX } },
        ],
      },
    })
  ).count;

  deletedCounts.vouchers = (
    await prisma.voucher.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.staff_members = (
    await prisma.staffMember.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  // Delete demo-created non-system AccountHeads ONLY if unreferenced by any live voucher line or treasury account
  const demoCustomHeads = await prisma.accountHead.findMany({
    where: { id: { startsWith: DEMO_PREFIX }, isSystem: false },
    select: {
      id: true,
      code: true,
      name: true,
      _count: { select: { voucherLines: true, treasuryAccounts: true } },
    },
  });

  let headsDeleted = 0;
  let headsSkipped = 0;
  for (const h of demoCustomHeads) {
    if (h._count.voucherLines > 0 || h._count.treasuryAccounts > 0) {
      headsSkipped++;
      console.warn(
        `  ⚠ Kept demo custom head ${h.code} (${h.name}) because ${h._count.voucherLines} live line(s) / ${h._count.treasuryAccounts} treasury account(s) still reference it.`
      );
      continue;
    }
    await prisma.accountHead.delete({ where: { id: h.id } });
    headsDeleted++;
  }
  deletedCounts.demo_account_heads = headsDeleted;

  // 4. Revert exact stored opening balance deltas per workspace (small transactions)
  let revertedWorkspaces = 0;
  const warnings: string[] = [];

  for (const delta of openingDeltas) {
    await prisma.$transaction(async (tx) => {
      const revertTreasury = async (accId: string, subAmountStr: string, label: string) => {
        const acc = await tx.treasuryAccount.findUnique({
          where: { id: accId },
          select: { id: true, code: true, openingBalance: true },
        });
        if (!acc) return;
        const current = d(acc.openingBalance);
        const sub = d(subAmountStr);
        let next = current.minus(sub);
        if (next.isNegative()) {
          warnings.push(
            `${delta.projectCode} ${label} (${acc.code}): current opening ${current.toFixed(2)} < demo delta ${sub.toFixed(2)}; clamped to 0.00.`
          );
          next = ZERO;
        }
        await tx.treasuryAccount.update({
          where: { id: acc.id },
          data: { openingBalance: next.toFixed(2) },
        });
      };

      await revertTreasury(delta.cashAccountId, delta.cashDelta, "CASH");
      await revertTreasury(delta.bankAccountId, delta.bankDelta, "BANK");
      await revertTreasury(delta.mfsAccountId, delta.mfsDelta, "MFS");

      // Re-sync linked ASSET AccountHeads (1010/1020/1030) from active linked TreasuryAccounts
      for (const headId of delta.linkedHeadIds) {
        const exists = await tx.accountHead.findUnique({
          where: { id: headId },
          select: { id: true },
        });
        if (!exists) continue;
        const linkedActive = await tx.treasuryAccount.findMany({
          where: { accountHeadId: headId, isActive: true },
          select: { openingBalance: true },
        });
        const sum = linkedActive.reduce(
          (acc, row) => acc.plus(d(row.openingBalance)),
          ZERO
        );
        await tx.accountHead.update({
          where: { id: headId },
          data: { openingBalance: sum.toFixed(2), openingType: "DEBIT" },
        });
      }

      // Revert 3010 Accumulated Fund & Reserves Credit delta
      const reserve = await tx.accountHead.findUnique({
        where: { id: delta.reserveHeadId },
        select: { id: true, openingBalance: true, openingType: true },
      });
      if (reserve) {
        const nextReserve = applySignedCreditDelta(
          d(reserve.openingBalance),
          reserve.openingType,
          d(delta.totalReserveCreditDelta).negated()
        );
        const finalVal = d(nextReserve.openingBalance);
        if (nextReserve.openingType === "DEBIT" && finalVal.gt(0)) {
          warnings.push(
            `${delta.projectCode} 3010 Reserves drifted negative (${finalVal.toFixed(2)} Dr) due to manual opening edits; clamped to 0.00 CREDIT.`
          );
          await tx.accountHead.update({
            where: { id: reserve.id },
            data: { openingBalance: "0.00", openingType: "CREDIT" },
          });
        } else {
          await tx.accountHead.update({
            where: { id: reserve.id },
            data: nextReserve,
          });
        }
      }
    }, TX_OPTIONS);

    revertedWorkspaces++;
  }

  // 5. Delete demo Notifications and AuditLogs (including DEMO_MARKER_AUDIT_ID)
  deletedCounts.notifications = (
    await prisma.notification.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  deletedCounts.audit_logs = (
    await prisma.auditLog.deleteMany({
      where: { id: { startsWith: DEMO_PREFIX } },
    })
  ).count;

  // 6. Summary Output
  console.log("Deleted Demo Records Summary:");
  console.table(deletedCounts);
  console.log(
    `Opening balances reverted across ${revertedWorkspaces} workspace(s).`
  );
  if (headsSkipped > 0) {
    console.log(
      `Skipped ${headsSkipped} custom demo head(s) still referenced by live rows.`
    );
  }
  if (warnings.length > 0) {
    console.warn("\nOpening Balance Drift Warnings:");
    for (const w of warnings) {
      console.warn(`  ⚠ ${w}`);
    }
  }

  console.log("\n==============================================================");
  console.log("  Surgical Demo Cleanup Completed Successfully.");
  console.log("  All non-demo users, projects, centers, and live data intact.");
  console.log("==============================================================\n");
}

main()
  .catch((err) => {
    console.error("\n[cleanup-demo] ERROR:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
