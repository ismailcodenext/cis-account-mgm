"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureWorkspacePfHead } from "@/lib/accounting-defaults";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { isValidYmd, toDhakaNoon } from "@/lib/dhaka-date";
import { notifyUsersByPermission, safeNotify } from "@/lib/notifications";
import {
  AuthGuardError,
  hasAnyPermission,
  requireActionAnyPermission,
  requireActionProjectAccessById,
} from "@/lib/rbac";
import {
  createPostedSystemVoucher,
  runWithVoucherNumberRetry,
} from "@/lib/voucher-engine";
import type { ActionResult } from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");
const PF_PAYOUT_PAYROLL_PERMS = ["staff_payroll.approve"];
const PF_PAYOUT_VOUCHER_PERMS = ["accounts.voucher.approve", "voucher.approve"];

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

const recordPfWithdrawalSchema = z.object({
  staffId: z.string().trim().cuid("Select a valid staff member."),
  withdrawalDate: ymdSchema,
  amount: z.string().trim().min(1, "Enter withdrawal amount."),
  channel: z.enum(["CASH", "BANK", "MFS"]),
  treasuryAccountId: z.string().trim().cuid("Select a paying Treasury Account."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  cheque: chequeSchema,
  remarks: z
    .string()
    .trim()
    .min(3, "Enter a short settlement reason (at least 3 characters).")
    .max(255, "Maximum 255 characters."),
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
  console.error("[PfAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function revalidatePfPaths(slug: string, isGeneral: boolean) {
  revalidatePath("/general");
  revalidatePath("/general/pf");
  revalidatePath("/general/staff-payroll");
  revalidatePath("/general/voucher");
  revalidatePath("/general/cashbook");
  revalidatePath("/general/ledger");
  revalidatePath("/general/trial-balance");
  revalidatePath("/projects");

  if (!isGeneral) {
    revalidatePath(`/projects/${slug}`);
    revalidatePath(`/projects/${slug}/staff-payroll`);
    revalidatePath(`/projects/${slug}/voucher`);
    revalidatePath(`/projects/${slug}/cashbook`);
    revalidatePath(`/projects/${slug}/ledger`);
    revalidatePath(`/projects/${slug}/trial-balance`);
  }
}

// ============================================================================
// Record Employee PF Withdrawal / Settlement (PV -> Dr 2020, Cr Staff Workspace Treasury)
// ============================================================================

export async function recordPfWithdrawalAction(
  input: z.infer<typeof recordPfWithdrawalSchema>
): Promise<ActionResult<{ voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(PF_PAYOUT_PAYROLL_PERMS);
    if (!hasAnyPermission(auth, PF_PAYOUT_VOUCHER_PERMS)) {
      return {
        success: false,
        error:
          "Forbidden: PF settlement requires both Payroll Approval and Voucher Approval permissions.",
      };
    }

    const parsed = recordPfWithdrawalSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted PF withdrawal fields.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const withdrawalAmt = parsePositiveMoney(data.amount);
    if (!withdrawalAmt) {
      return {
        success: false,
        error: "Enter a valid positive BDT withdrawal amount (up to 2 decimals).",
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

    const staff = await prisma.staffMember.findUnique({
      where: { id: data.staffId },
      select: {
        id: true,
        projectId: true,
        employeeCode: true,
        fullName: true,
        designation: true,
      },
    });
    if (!staff) {
      return { success: false, error: "Staff member not found." };
    }

    const workspace = requireActionProjectAccessById(auth, staff.projectId);
    const reqInfo = await getRequestMetadata();
    const amountStr = withdrawalAmt.toFixed(2);

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const [pfHistory, treasury] = await Promise.all([
          tx.providentFundTransaction.findMany({
            where: { staffId: staff.id },
            select: { type: true, amount: true },
          }),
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
        ]);

        if (!treasury || treasury.channel !== data.channel) {
          return {
            error:
              "Selected paying Treasury Account must be an active account inside the staff member's workspace matching the chosen channel.",
          } as const;
        }

        let balance = new Decimal(0);
        for (const row of pfHistory) {
          const a = new Decimal(row.amount.toString());
          if (row.type === "WITHDRAWAL") {
            balance = balance.minus(a);
          } else {
            balance = balance.plus(a);
          }
        }

        if (withdrawalAmt.gt(balance)) {
          return {
            error: `Withdrawal amount (৳${amountStr}) exceeds ${staff.fullName}'s available PF balance (৳${Decimal.max(new Decimal(0), balance).toFixed(2)}).`,
          } as const;
        }

        const pfHead = await ensureWorkspacePfHead(tx, workspace.id);
        const wsDisplay = workspace.isGeneral ? "CIS Central" : workspace.name;

        const voucher = await createPostedSystemVoucher(tx, {
          workspace: {
            id: workspace.id,
            code: workspace.code,
            isGeneral: workspace.isGeneral,
          },
          actorId: auth.user.id,
          voucherDateYmd: data.withdrawalDate,
          mode: "PV",
          channel: data.channel,
          treasuryAccountId: treasury.id,
          treasuryInstitution: treasury.institution,
          treasuryName: treasury.name,
          payeeOrSource: `${staff.fullName} (${staff.employeeCode})`,
          narration: `Employee PF settlement for ${staff.fullName} (${staff.employeeCode}, ${wsDisplay}): ${data.remarks}`,
          mfsProvider: data.mfsProvider || null,
          mfsTrxId: data.mfsTrxId || null,
          cheque:
            data.channel === "BANK" && data.cheque?.chequeNo?.trim()
              ? {
                  chequeNo: data.cheque.chequeNo.trim(),
                  chequeDate: data.cheque.chequeDate || data.withdrawalDate,
                  payeeName: data.cheque.payeeName || staff.fullName,
                  bankName:
                    data.cheque.bankName ||
                    treasury.institution ||
                    treasury.name,
                  remarks: data.cheque.remarks || null,
                }
              : null,
          lines: [
            {
              accountHeadId: pfHead.id,
              debit: amountStr,
              credit: "0.00",
              lineMemo: `Employee PF payout — ${staff.fullName} (${staff.employeeCode})`,
            },
            {
              accountHeadId: treasury.accountHeadId,
              debit: "0.00",
              credit: amountStr,
              lineMemo: `PF disbursement (${staff.employeeCode})`,
            },
          ],
          auditSource: "EMPLOYEE_PF_WITHDRAWAL",
          auditMetadata: {
            staffId: staff.id,
            employeeCode: staff.employeeCode,
            amount: amountStr,
          },
          reqInfo,
          attemptOffset,
        });

        const pfTx = await tx.providentFundTransaction.create({
          data: {
            projectId: workspace.id,
            staffId: staff.id,
            voucherId: voucher.id,
            txDate: toDhakaNoon(data.withdrawalDate),
            type: "WITHDRAWAL",
            amount: amountStr,
            remarks: data.remarks,
            createdById: auth.user.id,
          },
          select: { id: true },
        });

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "PF_WITHDRAWAL_POSTED",
            entityType: "ProvidentFundTransaction",
            entityId: pfTx.id,
            metadata: {
              employeeCode: staff.employeeCode,
              fullName: staff.fullName,
              amount: amountStr,
              voucherNo: voucher.voucherNo,
              channel: data.channel,
            },
            reqInfo,
          },
          tx
        );

        return { voucherNo: voucher.voucherNo } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "staff_payroll.approve",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `PF Settlement Posted — ${staff.fullName}`,
        message: `${auth.user.name} settled ৳${amountStr} Employee PF for ${staff.fullName} (${staff.employeeCode}) via ${txOutcome.voucherNo}.`,
        category: "TREASURY",
        severity: "SUCCESS",
        actionUrl: "/general/pf",
      })
    );

    revalidatePfPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `PF settlement of ৳${amountStr} for ${staff.fullName} posted via ${txOutcome.voucherNo}.`,
      data: { voucherNo: txOutcome.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ voucherNo: string }>(error);
  }
}
