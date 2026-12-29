"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureGeneralInterestHead } from "@/lib/accounting-defaults";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { isValidYmd, toDhakaNoon } from "@/lib/dhaka-date";
import { notifyUsersByPermission, safeNotify } from "@/lib/notifications";
import {
  AuthGuardError,
  requireActionAnyPermission,
  requireActionProjectAccessById,
} from "@/lib/rbac";
import {
  createPostedSystemVoucher,
  runWithVoucherNumberRetry,
} from "@/lib/voucher-engine";
import type { ActionResult } from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");
const LOAN_MANAGE_PERMS = ["accounts.loan.manage", "loan.approve"];

const ymdSchema = z
  .string()
  .trim()
  .refine((val) => isValidYmd(val), "Enter a valid date (YYYY-MM-DD).");

const chequeSchema = z
  .object({
    chequeNo: z.string().trim().max(64).optional().or(z.literal("")),
    chequeDate: z.string().trim().optional().or(z.literal("")),
    payeeName: z.string().trim().max(160).optional().or(z.literal("")),
    bankName: z.string().trim().max(120).optional().or(z.literal("")),
    remarks: z.string().trim().max(255).optional().or(z.literal("")),
  })
  .optional();

const createLoanSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  loanDate: ymdSchema,
  lenderTitle: z
    .string()
    .trim()
    .min(2, "Bank / Institutional lender title is required.")
    .max(160, "Maximum 160 characters."),
  loanAccountNo: z.string().trim().max(64).optional().or(z.literal("")),
  principalAmount: z.string().trim().min(1, "Enter loan principal amount."),
  interestAmount: z.string().trim().default("0"),
  interestRate: z.string().trim().optional().or(z.literal("")),
  monthlyInstallment: z.string().trim().default("0"),
  channel: z.enum(["CASH", "BANK", "MFS"]),
  treasuryAccountId: z.string().trim().cuid("Select a receiving Treasury Account."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  remarks: z.string().trim().max(255).optional().or(z.literal("")),
});

const recordLoanRepaymentSchema = z.object({
  loanId: z.string().trim().cuid("Invalid loan record ID."),
  repaymentDate: ymdSchema,
  principalPaid: z.string().trim().default("0"),
  interestPaid: z.string().trim().default("0"),
  interestExpenseHeadId: z.string().trim().optional().or(z.literal("")),
  channel: z.enum(["CASH", "BANK", "MFS"]),
  treasuryAccountId: z.string().trim().cuid("Select a paying Treasury Account."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  cheque: chequeSchema,
  remarks: z.string().trim().max(255).optional().or(z.literal("")),
  markPaidOnPrincipalSettlement: z.boolean().default(false),
});

function parsePositiveMoney(raw: string): Decimal | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  if (dec.lte(0) || dec.gt(MAX_BDT_DECIMAL)) return null;
  return dec;
}

function parseNonNegativeMoney(raw: string): Decimal | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned) return new Decimal(0);
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  if (dec.isNegative() || dec.gt(MAX_BDT_DECIMAL)) return null;
  return dec;
}

function parseOptionalRate(raw?: string): Decimal | null | "INVALID" {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return "INVALID";
  const dec = new Decimal(cleaned);
  if (dec.isNegative() || dec.gt(100)) return "INVALID";
  return dec;
}

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[LoanAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function revalidateGeneralLoanPaths() {
  revalidatePath("/general");
  revalidatePath("/general/expenses");
  revalidatePath("/general/loan");
  revalidatePath("/general/voucher");
  revalidatePath("/general/cashbook");
  revalidatePath("/general/ledger");
  revalidatePath("/general/trial-balance");
}

// ============================================================================
// 1. Record Bank / Institutional Loan Drawdown (RV -> Dr Treasury, Cr 2010 Liability)
// ============================================================================

export async function createLoanAction(
  input: z.infer<typeof createLoanSchema>
): Promise<ActionResult<{ id: string; voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(LOAN_MANAGE_PERMS);
    const parsed = createLoanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted loan validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);
    if (!workspace.isGeneral) {
      return {
        success: false,
        error:
          "Institutional & Bank Loans are governed exclusively inside GENERAL.",
      };
    }

    const principal = parsePositiveMoney(data.principalAmount);
    const interest = parseNonNegativeMoney(data.interestAmount);
    const monthlyInstallment = parseNonNegativeMoney(data.monthlyInstallment);
    const interestRate = parseOptionalRate(data.interestRate);

    if (!principal) {
      return {
        success: false,
        error: "Enter a valid positive BDT loan principal amount.",
      };
    }
    if (!interest || !monthlyInstallment) {
      return {
        success: false,
        error: "Interest and monthly installment must be valid non-negative BDT amounts.",
      };
    }
    if (interestRate === "INVALID") {
      return {
        success: false,
        error: "Interest rate must be a valid percentage between 0 and 100.",
      };
    }

    if (data.channel === "MFS") {
      if (!data.mfsProvider || !data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
        return {
          success: false,
          error: "Select an MFS provider and enter a valid Transaction ID (TrxID).",
        };
      }
    }

    const reqInfo = await getRequestMetadata();
    const principalStr = principal.toFixed(2);
    const interestStr = interest.toFixed(2);
    const installmentStr = monthlyInstallment.toFixed(2);

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const [treasury, loanLiabilityHead] = await Promise.all([
          tx.treasuryAccount.findFirst({
            where: {
              id: data.treasuryAccountId,
              projectId: workspace.id,
              isActive: true,
            },
            select: {
              id: true,
              name: true,
              channel: true,
              institution: true,
              accountHeadId: true,
            },
          }),
          tx.accountHead.findFirst({
            where: {
              projectId: workspace.id,
              category: "LIABILITY",
              subType: "BANK_LOAN",
              isActive: true,
            },
            orderBy: { code: "asc" },
            select: { id: true, code: true, name: true },
          }),
        ]);

        if (!treasury) {
          return {
            error: "Selected Treasury Account is inactive or outside GENERAL.",
          } as const;
        }
        if (treasury.channel !== data.channel) {
          return {
            error: `Selected Treasury Account channel (${treasury.channel}) does not match chosen channel (${data.channel}).`,
          } as const;
        }
        if (!loanLiabilityHead) {
          return {
            error:
              "Active Bank & Institutional Loan Payable (2010 LIABILITY) Account Head not found in GENERAL.",
          } as const;
        }

        const voucher = await createPostedSystemVoucher(tx, {
          workspace: {
            id: workspace.id,
            code: workspace.code,
            isGeneral: true,
          },
          actorId: auth.user.id,
          voucherDateYmd: data.loanDate,
          mode: "RV",
          channel: data.channel,
          treasuryAccountId: treasury.id,
          treasuryInstitution: treasury.institution,
          treasuryName: treasury.name,
          payeeOrSource: data.lenderTitle,
          narration: `Bank/Institutional loan drawdown from ${data.lenderTitle}${data.loanAccountNo ? ` (A/C ${data.loanAccountNo})` : ""} — Liability Only${data.remarks ? ` · ${data.remarks}` : ""}`,
          mfsProvider: data.mfsProvider || null,
          mfsTrxId: data.mfsTrxId || null,
          lines: [
            {
              accountHeadId: treasury.accountHeadId,
              debit: principalStr,
              credit: "0.00",
              lineMemo: `Loan proceeds received from ${data.lenderTitle}`,
            },
            {
              accountHeadId: loanLiabilityHead.id,
              debit: "0.00",
              credit: principalStr,
              lineMemo: `Institutional loan liability — ${data.lenderTitle}`,
            },
          ],
          auditSource: "GENERAL_LOAN_DRAWDOWN",
          auditMetadata: {
            lenderTitle: data.lenderTitle,
            liabilityHeadCode: loanLiabilityHead.code,
          },
          reqInfo,
          attemptOffset,
        });

        const loan = await tx.loanRecord.create({
          data: {
            projectId: workspace.id,
            loanDate: toDhakaNoon(data.loanDate),
            lenderTitle: data.lenderTitle,
            loanAccountNo: data.loanAccountNo || null,
            principalAmount: principalStr,
            interestAmount: interestStr,
            interestRate: interestRate ? interestRate.toFixed(2) : null,
            monthlyInstallment: installmentStr,
            totalPaid: "0.00",
            status: "ACTIVE",
            receiptVoucherId: voucher.id,
            createdById: auth.user.id,
          },
          select: { id: true },
        });

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "LOAN_CREATED",
            entityType: "LoanRecord",
            entityId: loan.id,
            metadata: {
              lenderTitle: data.lenderTitle,
              loanAccountNo: data.loanAccountNo || null,
              principalAmount: principalStr,
              interestAmount: interestStr,
              monthlyInstallment: installmentStr,
              voucherNo: voucher.voucherNo,
            },
            reqInfo,
          },
          tx
        );

        return { id: loan.id, voucherNo: voucher.voucherNo } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "accounts.loan.manage",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Loan Liability Recorded — ${data.lenderTitle}`,
        message: `${auth.user.name} recorded a ৳${principalStr} institutional loan liability from ${data.lenderTitle} via ${txOutcome.voucherNo} (excluded from Income).`,
        category: "TREASURY",
        severity: "INFO",
        actionUrl: "/general/loan",
      })
    );

    revalidateGeneralLoanPaths();

    return {
      success: true,
      message: `Institutional loan of ৳${principalStr} from ${data.lenderTitle} recorded as Liability via ${txOutcome.voucherNo}.`,
      data: { id: txOutcome.id, voucherNo: txOutcome.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ id: string; voucherNo: string }>(error);
  }
}

// ============================================================================
// 2. Record Loan Installment Repayment (PV -> Dr 2010 Principal + Dr 5030 Interest, Cr Treasury)
// ============================================================================

export async function recordLoanRepaymentAction(
  input: z.infer<typeof recordLoanRepaymentSchema>
): Promise<ActionResult<{ voucherNo: string; newStatus: string }>> {
  try {
    const auth = await requireActionAnyPermission(LOAN_MANAGE_PERMS);
    const parsed = recordLoanRepaymentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted loan repayment validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const principalPaid = parseNonNegativeMoney(data.principalPaid);
    const interestPaid = parseNonNegativeMoney(data.interestPaid);

    if (!principalPaid || !interestPaid) {
      return {
        success: false,
        error: "Enter valid non-negative BDT amounts for principal and interest.",
      };
    }

    const totalPaid = principalPaid.plus(interestPaid);
    if (totalPaid.lte(0) || totalPaid.gt(MAX_BDT_DECIMAL)) {
      return {
        success: false,
        error: "Total installment payment (Principal + Interest) must be greater than zero.",
      };
    }

    if (data.channel === "MFS") {
      if (!data.mfsProvider || !data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
        return {
          success: false,
          error: "Select an MFS provider and enter a valid Transaction ID (TrxID).",
        };
      }
    }

    const existingLoan = await prisma.loanRecord.findUnique({
      where: { id: data.loanId },
      select: {
        id: true,
        projectId: true,
        lenderTitle: true,
        project: { select: { isGeneral: true } },
      },
    });

    if (!existingLoan || !existingLoan.project.isGeneral) {
      return { success: false, error: "GENERAL loan record not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existingLoan.projectId);
    const reqInfo = await getRequestMetadata();
    const principalPaidStr = principalPaid.toFixed(2);
    const interestPaidStr = interestPaid.toFixed(2);
    const totalPaidStr = totalPaid.toFixed(2);

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const loan = await tx.loanRecord.findUnique({
          where: { id: existingLoan.id },
          select: {
            id: true,
            lenderTitle: true,
            loanAccountNo: true,
            principalAmount: true,
            interestAmount: true,
            totalPaid: true,
            status: true,
            repayments: { select: { principalPaid: true } },
          },
        });

        if (!loan) {
          return { error: "Loan record not found." } as const;
        }
        if (loan.status === "PAID") {
          return { error: "This loan is already marked Paid in full." } as const;
        }

        const principalTotal = new Decimal(loan.principalAmount.toString());
        const interestScheduled = new Decimal(loan.interestAmount.toString());
        const priorPrincipalPaid = loan.repayments.reduce(
          (sum, r) => sum.plus(new Decimal(r.principalPaid.toString())),
          new Decimal(0)
        );
        const principalRemaining = Decimal.max(
          new Decimal(0),
          principalTotal.minus(priorPrincipalPaid)
        );

        if (principalPaid.gt(principalRemaining)) {
          return {
            error: `Principal repayment (৳${principalPaidStr}) exceeds remaining principal balance (৳${principalRemaining.toFixed(2)}).`,
          } as const;
        }

        const [treasury, loanLiabilityHead] = await Promise.all([
          tx.treasuryAccount.findFirst({
            where: {
              id: data.treasuryAccountId,
              projectId: workspace.id,
              isActive: true,
            },
            select: {
              id: true,
              name: true,
              channel: true,
              institution: true,
              accountHeadId: true,
            },
          }),
          tx.accountHead.findFirst({
            where: {
              projectId: workspace.id,
              category: "LIABILITY",
              subType: "BANK_LOAN",
              isActive: true,
            },
            orderBy: { code: "asc" },
            select: { id: true },
          }),
        ]);

        if (!treasury || treasury.channel !== data.channel) {
          return {
            error:
              "Selected paying Treasury Account is inactive or channel mismatch.",
          } as const;
        }
        if (!loanLiabilityHead) {
          return {
            error:
              "Active Bank & Institutional Loan Payable (2010 LIABILITY) Account Head not found in GENERAL.",
          } as const;
        }

        const voucherLines: Array<{
          accountHeadId: string;
          debit: string;
          credit: string;
          lineMemo: string;
        }> = [];

        if (principalPaid.gt(0)) {
          voucherLines.push({
            accountHeadId: loanLiabilityHead.id,
            debit: principalPaidStr,
            credit: "0.00",
            lineMemo: `Loan principal repayment — ${loan.lenderTitle}`,
          });
        }

        if (interestPaid.gt(0)) {
          let interestHeadId: string | null = null;
          if (data.interestExpenseHeadId && data.interestExpenseHeadId !== "__AUTO_5030__") {
            const chosen = await tx.accountHead.findFirst({
              where: {
                id: data.interestExpenseHeadId,
                projectId: workspace.id,
                category: "EXPENSE",
                isActive: true,
              },
              select: { id: true },
            });
            if (!chosen) {
              return {
                error:
                  "Selected Interest Expense Account Head is inactive or outside GENERAL.",
              } as const;
            }
            interestHeadId = chosen.id;
          } else {
            const ensured = await ensureGeneralInterestHead(tx, workspace.id);
            interestHeadId = ensured.id;
          }

          voucherLines.push({
            accountHeadId: interestHeadId,
            debit: interestPaidStr,
            credit: "0.00",
            lineMemo: `Loan interest & finance charge — ${loan.lenderTitle}`,
          });
        }

        voucherLines.push({
          accountHeadId: treasury.accountHeadId,
          debit: "0.00",
          credit: totalPaidStr,
          lineMemo: `Loan installment payment to ${loan.lenderTitle}`,
        });

        const voucher = await createPostedSystemVoucher(tx, {
          workspace: {
            id: workspace.id,
            code: workspace.code,
            isGeneral: true,
          },
          actorId: auth.user.id,
          voucherDateYmd: data.repaymentDate,
          mode: "PV",
          channel: data.channel,
          treasuryAccountId: treasury.id,
          treasuryInstitution: treasury.institution,
          treasuryName: treasury.name,
          payeeOrSource: loan.lenderTitle,
          narration: `Loan repayment to ${loan.lenderTitle} (Principal ৳${principalPaidStr} + Interest ৳${interestPaidStr})${data.remarks ? ` — ${data.remarks}` : ""}`,
          mfsProvider: data.mfsProvider || null,
          mfsTrxId: data.mfsTrxId || null,
          cheque:
            data.channel === "BANK" && data.cheque?.chequeNo?.trim()
              ? {
                  chequeNo: data.cheque.chequeNo.trim(),
                  chequeDate: data.cheque.chequeDate || data.repaymentDate,
                  payeeName: data.cheque.payeeName || loan.lenderTitle,
                  bankName:
                    data.cheque.bankName ||
                    treasury.institution ||
                    treasury.name,
                  remarks: data.cheque.remarks || null,
                }
              : null,
          lines: voucherLines,
          auditSource: "GENERAL_LOAN_REPAYMENT",
          auditMetadata: {
            loanId: loan.id,
            principalPaid: principalPaidStr,
            interestPaid: interestPaidStr,
          },
          reqInfo,
          attemptOffset,
        });

        await tx.loanRepayment.create({
          data: {
            loanId: loan.id,
            repaymentDate: toDhakaNoon(data.repaymentDate),
            principalPaid: principalPaidStr,
            interestPaid: interestPaidStr,
            totalPaid: totalPaidStr,
            voucherId: voucher.id,
            remarks: data.remarks || null,
          },
        });

        const nextTotalPaid = new Decimal(loan.totalPaid.toString()).plus(
          totalPaid
        );
        const nextPrincipalRemaining = principalRemaining.minus(principalPaid);
        const totalScheduled = principalTotal.plus(interestScheduled);

        const nextStatus =
          nextTotalPaid.gte(totalScheduled) ||
          (data.markPaidOnPrincipalSettlement && nextPrincipalRemaining.isZero())
            ? "PAID"
            : "ACTIVE";

        await tx.loanRecord.update({
          where: { id: loan.id },
          data: {
            totalPaid: nextTotalPaid.toFixed(2),
            status: nextStatus,
          },
        });

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "LOAN_REPAYMENT_RECORDED",
            entityType: "LoanRecord",
            entityId: loan.id,
            metadata: {
              lenderTitle: loan.lenderTitle,
              principalPaid: principalPaidStr,
              interestPaid: interestPaidStr,
              totalPaid: totalPaidStr,
              newStatus: nextStatus,
              voucherNo: voucher.voucherNo,
            },
            reqInfo,
          },
          tx
        );

        return { voucherNo: voucher.voucherNo, newStatus: nextStatus } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "accounts.loan.manage",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Loan Installment Paid — ${existingLoan.lenderTitle}`,
        message: `${auth.user.name} posted ৳${totalPaidStr} repayment (Principal ৳${principalPaidStr} + Interest ৳${interestPaidStr}) via ${txOutcome.voucherNo}.`,
        category: "TREASURY",
        severity: "SUCCESS",
        actionUrl: "/general/loan",
      })
    );

    revalidateGeneralLoanPaths();

    return {
      success: true,
      message: `Repayment of ৳${totalPaidStr} posted via ${txOutcome.voucherNo} (Loan status: ${txOutcome.newStatus}).`,
      data: txOutcome,
    };
  } catch (error) {
    return handleActionError<{ voucherNo: string; newStatus: string }>(error);
  }
}
