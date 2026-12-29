"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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
const ADVANCE_MANAGE_PERMS = ["accounts.advance.manage", "advance.approve"];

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

const createAdvanceSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  advanceDate: ymdSchema,
  accountTitle: z
    .string()
    .trim()
    .min(2, "A/C Title / Recipient name is required.")
    .max(160, "Maximum 160 characters."),
  purpose: z
    .string()
    .trim()
    .min(3, "Purpose must be at least 3 characters.")
    .max(300, "Maximum 300 characters."),
  amount: z.string().trim().min(1, "Enter advance amount."),
  channel: z.enum(["CASH", "BANK", "MFS"]),
  treasuryAccountId: z.string().trim().cuid("Select a valid Treasury Account."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  cheque: chequeSchema,
});

const recordAdvanceAdjustmentSchema = z.object({
  advanceId: z.string().trim().cuid("Invalid advance record ID."),
  adjustmentDate: ymdSchema,
  settlementMode: z.enum(["EXPENSE_SETTLEMENT", "CASH_REFUND"]),
  amount: z.string().trim().min(1, "Enter adjustment amount."),
  expenseAccountHeadId: z.string().trim().optional().or(z.literal("")),
  channel: z.enum(["CASH", "BANK", "MFS"]).optional(),
  treasuryAccountId: z.string().trim().optional().or(z.literal("")),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  remarks: z.string().trim().max(255).optional().or(z.literal("")),
});

function parsePositiveMoney(raw: string): Decimal | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  if (dec.lte(0) || dec.gt(MAX_BDT_DECIMAL)) return null;
  return dec;
}

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[AdvanceAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function revalidateGeneralAdvancePaths() {
  revalidatePath("/general");
  revalidatePath("/general/expenses");
  revalidatePath("/general/advance");
  revalidatePath("/general/voucher");
  revalidatePath("/general/cashbook");
  revalidatePath("/general/ledger");
  revalidatePath("/general/trial-balance");
}

// ============================================================================
// 1. Issue GENERAL Advance (Posts APPROVED PV -> Dr 1100, Cr Treasury)
// ============================================================================

export async function createAdvanceAction(
  input: z.infer<typeof createAdvanceSchema>
): Promise<ActionResult<{ id: string; voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(ADVANCE_MANAGE_PERMS);
    const parsed = createAdvanceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted advance validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);
    if (!workspace.isGeneral) {
      return {
        success: false,
        error: "Advances are governed exclusively inside the GENERAL workspace.",
      };
    }

    const amount = parsePositiveMoney(data.amount);
    if (!amount) {
      return {
        success: false,
        error: "Enter a valid positive BDT advance amount (up to 2 decimals).",
      };
    }

    if (data.channel === "MFS") {
      if (!data.mfsProvider) {
        return {
          success: false,
          error: "Select an MFS provider (bKash, Nagad, or Rocket).",
        };
      }
      if (!data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
        return {
          success: false,
          error: "Enter a valid MFS Transaction ID (TrxID).",
        };
      }
    }

    const reqInfo = await getRequestMetadata();
    const amountStr = amount.toFixed(2);

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const [treasury, advanceHead] = await Promise.all([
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
              subType: "ADVANCE_RECEIVABLE",
              category: "ASSET",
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
        if (!advanceHead) {
          return {
            error:
              "Active Staff & Vendor Advance Receivable (1100) Account Head not found in GENERAL.",
          } as const;
        }

        const voucher = await createPostedSystemVoucher(tx, {
          workspace: {
            id: workspace.id,
            code: workspace.code,
            isGeneral: true,
          },
          actorId: auth.user.id,
          voucherDateYmd: data.advanceDate,
          mode: "PV",
          channel: data.channel,
          treasuryAccountId: treasury.id,
          treasuryInstitution: treasury.institution,
          treasuryName: treasury.name,
          payeeOrSource: data.accountTitle,
          narration: `Advance issued to ${data.accountTitle}: ${data.purpose}`,
          mfsProvider: data.mfsProvider || null,
          mfsTrxId: data.mfsTrxId || null,
          cheque:
            data.channel === "BANK" && data.cheque?.chequeNo?.trim()
              ? {
                  chequeNo: data.cheque.chequeNo.trim(),
                  chequeDate: data.cheque.chequeDate || data.advanceDate,
                  payeeName: data.cheque.payeeName || data.accountTitle,
                  bankName:
                    data.cheque.bankName ||
                    treasury.institution ||
                    treasury.name,
                  remarks: data.cheque.remarks || null,
                }
              : null,
          lines: [
            {
              accountHeadId: advanceHead.id,
              debit: amountStr,
              credit: "0.00",
              lineMemo: `Advance to ${data.accountTitle} — ${data.purpose}`,
            },
            {
              accountHeadId: treasury.accountHeadId,
              debit: "0.00",
              credit: amountStr,
              lineMemo: `Advance disbursement (${data.accountTitle})`,
            },
          ],
          auditSource: "GENERAL_ADVANCE_ISSUE",
          auditMetadata: { accountTitle: data.accountTitle },
          reqInfo,
          attemptOffset,
        });

        const advance = await tx.advanceRecord.create({
          data: {
            projectId: workspace.id,
            advanceDate: toDhakaNoon(data.advanceDate),
            accountTitle: data.accountTitle,
            purpose: data.purpose,
            amount: amountStr,
            adjustedAmount: "0.00",
            status: "PENDING",
            disbursementVoucherId: voucher.id,
            createdById: auth.user.id,
          },
          select: { id: true },
        });

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "ADVANCE_CREATED",
            entityType: "AdvanceRecord",
            entityId: advance.id,
            metadata: {
              accountTitle: data.accountTitle,
              purpose: data.purpose,
              amount: amountStr,
              voucherNo: voucher.voucherNo,
              channel: data.channel,
            },
            reqInfo,
          },
          tx
        );

        return { id: advance.id, voucherNo: voucher.voucherNo } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "accounts.advance.manage",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Advance Issued — ${data.accountTitle}`,
        message: `${auth.user.name} disbursed ৳${amountStr} advance to ${data.accountTitle} via ${txOutcome.voucherNo}.`,
        category: "TREASURY",
        severity: "INFO",
        actionUrl: "/general/advance",
      })
    );

    revalidateGeneralAdvancePaths();

    return {
      success: true,
      message: `Advance of ৳${amountStr} issued to ${data.accountTitle} and posted via ${txOutcome.voucherNo}.`,
      data: { id: txOutcome.id, voucherNo: txOutcome.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ id: string; voucherNo: string }>(error);
  }
}

// ============================================================================
// 2. Record Advance Adjustment (JV Expense Settlement OR RV Cash/Bank/MFS Refund)
// ============================================================================

export async function recordAdvanceAdjustmentAction(
  input: z.infer<typeof recordAdvanceAdjustmentSchema>
): Promise<ActionResult<{ voucherNo: string; newStatus: string }>> {
  try {
    const auth = await requireActionAnyPermission(ADVANCE_MANAGE_PERMS);
    const parsed = recordAdvanceAdjustmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted adjustment validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const adjAmount = parsePositiveMoney(data.amount);
    if (!adjAmount) {
      return {
        success: false,
        error: "Enter a valid positive adjustment amount (up to 2 decimals).",
      };
    }

    if (
      data.settlementMode === "EXPENSE_SETTLEMENT" &&
      !data.expenseAccountHeadId
    ) {
      return {
        success: false,
        error: "Select a GENERAL Expense Account Head for bill settlement.",
      };
    }

    if (data.settlementMode === "CASH_REFUND") {
      if (!data.channel || !data.treasuryAccountId) {
        return {
          success: false,
          error:
            "Select the receiving channel and GENERAL Treasury Account for refund.",
        };
      }
      if (data.channel === "MFS") {
        if (!data.mfsProvider || !data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
          return {
            success: false,
            error: "Select an MFS provider and enter a valid refund TrxID.",
          };
        }
      }
    }

    const existingAdvance = await prisma.advanceRecord.findUnique({
      where: { id: data.advanceId },
      select: {
        id: true,
        projectId: true,
        accountTitle: true,
        project: { select: { isGeneral: true } },
      },
    });

    if (!existingAdvance || !existingAdvance.project.isGeneral) {
      return { success: false, error: "GENERAL advance record not found." };
    }

    const workspace = requireActionProjectAccessById(
      auth,
      existingAdvance.projectId
    );
    const reqInfo = await getRequestMetadata();
    const adjStr = adjAmount.toFixed(2);

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const advance = await tx.advanceRecord.findUnique({
          where: { id: existingAdvance.id },
          select: {
            id: true,
            accountTitle: true,
            purpose: true,
            amount: true,
            adjustedAmount: true,
            status: true,
          },
        });

        if (!advance) {
          return { error: "Advance record not found." } as const;
        }
        if (advance.status === "SETTLED") {
          return { error: "This advance is already fully settled." } as const;
        }

        const totalAmt = new Decimal(advance.amount.toString());
        const prevAdjusted = new Decimal(advance.adjustedAmount.toString());
        const remaining = totalAmt.minus(prevAdjusted);

        if (adjAmount.gt(remaining)) {
          return {
            error: `Adjustment amount (৳${adjStr}) exceeds remaining advance balance (৳${remaining.toFixed(2)}).`,
          } as const;
        }

        const advanceHead = await tx.accountHead.findFirst({
          where: {
            projectId: workspace.id,
            subType: "ADVANCE_RECEIVABLE",
            category: "ASSET",
            isActive: true,
          },
          orderBy: { code: "asc" },
          select: { id: true },
        });

        if (!advanceHead) {
          return {
            error:
              "Active Staff & Vendor Advance Receivable (1100) Account Head not found in GENERAL.",
          } as const;
        }

        let postedVoucher: { id: string; voucherNo: string; totalAmount: string };

        if (data.settlementMode === "EXPENSE_SETTLEMENT") {
          const expenseHead = await tx.accountHead.findFirst({
            where: {
              id: data.expenseAccountHeadId,
              projectId: workspace.id,
              category: "EXPENSE",
              isActive: true,
            },
            select: { id: true, name: true },
          });

          if (!expenseHead) {
            return {
              error:
                "Selected Expense Account Head is inactive or outside GENERAL.",
            } as const;
          }

          postedVoucher = await createPostedSystemVoucher(tx, {
            workspace: {
              id: workspace.id,
              code: workspace.code,
              isGeneral: true,
            },
            actorId: auth.user.id,
            voucherDateYmd: data.adjustmentDate,
            mode: "JV",
            channel: "NON_CASH",
            payeeOrSource: advance.accountTitle,
            narration: `Advance bill adjustment (${advance.accountTitle} → ${expenseHead.name})${data.remarks ? `: ${data.remarks}` : ""}`,
            lines: [
              {
                accountHeadId: expenseHead.id,
                debit: adjStr,
                credit: "0.00",
                lineMemo: data.remarks || `Settled against advance: ${advance.purpose}`,
              },
              {
                accountHeadId: advanceHead.id,
                debit: "0.00",
                credit: adjStr,
                lineMemo: `Advance bill settlement (${advance.accountTitle})`,
              },
            ],
            auditSource: "GENERAL_ADVANCE_ADJUSTMENT",
            auditMetadata: {
              advanceId: advance.id,
              settlementMode: "EXPENSE_SETTLEMENT",
            },
            reqInfo,
            attemptOffset,
          });
        } else {
          const treasury = await tx.treasuryAccount.findFirst({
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
          });

          if (!treasury || treasury.channel !== data.channel) {
            return {
              error:
                "Selected receiving Treasury Account is inactive or channel mismatch.",
            } as const;
          }

          postedVoucher = await createPostedSystemVoucher(tx, {
            workspace: {
              id: workspace.id,
              code: workspace.code,
              isGeneral: true,
            },
            actorId: auth.user.id,
            voucherDateYmd: data.adjustmentDate,
            mode: "RV",
            channel: data.channel,
            treasuryAccountId: treasury.id,
            treasuryInstitution: treasury.institution,
            treasuryName: treasury.name,
            payeeOrSource: advance.accountTitle,
            narration: `Unspent advance refund from ${advance.accountTitle}${data.remarks ? `: ${data.remarks}` : ""}`,
            mfsProvider: data.mfsProvider || null,
            mfsTrxId: data.mfsTrxId || null,
            lines: [
              {
                accountHeadId: treasury.accountHeadId,
                debit: adjStr,
                credit: "0.00",
                lineMemo: `Refund received from ${advance.accountTitle}`,
              },
              {
                accountHeadId: advanceHead.id,
                debit: "0.00",
                credit: adjStr,
                lineMemo: `Advance refund (${advance.accountTitle})`,
              },
            ],
            auditSource: "GENERAL_ADVANCE_REFUND",
            auditMetadata: {
              advanceId: advance.id,
              settlementMode: "CASH_REFUND",
            },
            reqInfo,
            attemptOffset,
          });
        }

        const nextAdjusted = prevAdjusted.plus(adjAmount);
        const nextStatus = nextAdjusted.gte(totalAmt) ? "SETTLED" : "PARTIAL";

        await tx.advanceAdjustment.create({
          data: {
            advanceId: advance.id,
            adjustmentDate: toDhakaNoon(data.adjustmentDate),
            amount: adjStr,
            voucherId: postedVoucher.id,
            remarks: data.remarks || null,
          },
        });

        await tx.advanceRecord.update({
          where: { id: advance.id },
          data: {
            adjustedAmount: nextAdjusted.toFixed(2),
            status: nextStatus,
          },
        });

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "ADVANCE_ADJUSTED",
            entityType: "AdvanceRecord",
            entityId: advance.id,
            metadata: {
              accountTitle: advance.accountTitle,
              settlementMode: data.settlementMode,
              adjustmentAmount: adjStr,
              newAdjustedTotal: nextAdjusted.toFixed(2),
              newStatus: nextStatus,
              voucherNo: postedVoucher.voucherNo,
            },
            reqInfo,
          },
          tx
        );

        return { voucherNo: postedVoucher.voucherNo, newStatus: nextStatus } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "accounts.advance.manage",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Advance Adjusted — ${existingAdvance.accountTitle}`,
        message: `${auth.user.name} recorded ৳${adjStr} ${data.settlementMode === "EXPENSE_SETTLEMENT" ? "expense settlement" : "refund"} via ${txOutcome.voucherNo} (${txOutcome.newStatus}).`,
        category: "TREASURY",
        severity: "SUCCESS",
        actionUrl: "/general/advance",
      })
    );

    revalidateGeneralAdvancePaths();

    return {
      success: true,
      message: `Advance adjusted by ৳${adjStr} via ${txOutcome.voucherNo} (Status: ${txOutcome.newStatus}).`,
      data: txOutcome,
    };
  } catch (error) {
    return handleActionError<{ voucherNo: string; newStatus: string }>(error);
  }
}
