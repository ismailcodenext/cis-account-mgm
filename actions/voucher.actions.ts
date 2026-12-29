"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { isValidYmd, toDhakaNoon } from "@/lib/dhaka-date";
import {
  buildVoucherPrefix,
  computeNextVoucherNo,
} from "@/lib/voucher-engine";
import {
  createNotification,
  notifyUsersByPermission,
  safeNotify,
} from "@/lib/notifications";
import {
  AuthGuardError,
  requireActionAnyPermission,
  requireActionProjectAccessById,
} from "@/lib/rbac";
import type { ActionResult } from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");

const VOUCHER_CREATE_PERMS = ["accounts.voucher.create", "voucher.create"];
const VOUCHER_APPROVE_PERMS = ["accounts.voucher.approve", "voucher.approve"];
const VOUCHER_VOID_PERMS = ["voucher.void", "accounts.voucher.approve"];
const CHEQUE_UPDATE_PERMS = [
  "bank_mfs.approve",
  "bank_mfs.edit",
  "accounts.treasury.manage",
  "accounts.voucher.approve",
];
const CHEQUE_CANCEL_PERMS = [
  "cheque.void",
  "accounts.treasury.manage",
  "accounts.voucher.approve",
];

const ymdSchema = z
  .string()
  .trim()
  .refine((val) => isValidYmd(val), "Enter a valid date (YYYY-MM-DD).");

const chequeInputSchema = z
  .object({
    chequeNo: z.string().trim().max(64).optional().or(z.literal("")),
    chequeDate: z.string().trim().optional().or(z.literal("")),
    payeeName: z.string().trim().max(160).optional().or(z.literal("")),
    bankName: z.string().trim().max(120).optional().or(z.literal("")),
    remarks: z.string().trim().max(255).optional().or(z.literal("")),
  })
  .optional();

const simpleEntryLineSchema = z.object({
  accountHeadId: z.string().trim().cuid("Select a valid account head."),
  amount: z.string().trim().min(1, "Enter an amount."),
  lineMemo: z.string().trim().max(255).optional().or(z.literal("")),
});

const journalLineSchema = z.object({
  accountHeadId: z.string().trim().cuid("Select a valid account head."),
  debit: z.string().trim().default("0"),
  credit: z.string().trim().default("0"),
  lineMemo: z.string().trim().max(255).optional().or(z.literal("")),
});

const voucherBasePayloadSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  voucherDate: ymdSchema,
  mode: z.enum(["RV", "PV", "CV", "JV"]),
  channel: z.enum(["CASH", "BANK", "MFS", "NON_CASH"]),
  treasuryAccountId: z.string().trim().optional().or(z.literal("")),
  counterTreasuryAccountId: z.string().trim().optional().or(z.literal("")),
  contraAmount: z.string().trim().optional().or(z.literal("")),
  payeeOrSource: z.string().trim().max(160).optional().or(z.literal("")),
  narration: z
    .string()
    .trim()
    .min(3, "Narration must be at least 3 characters.")
    .max(500, "Narration cannot exceed 500 characters."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  cheque: chequeInputSchema,
  entries: z.array(simpleEntryLineSchema).default([]),
  journalLines: z.array(journalLineSchema).default([]),
  saveAs: z.enum(["DRAFT", "SUBMITTED"]).default("DRAFT"),
});

const updateVoucherPayloadSchema = voucherBasePayloadSchema.extend({
  voucherId: z.string().trim().cuid("Invalid voucher ID."),
});

const voucherIdSchema = z.object({
  voucherId: z.string().trim().cuid("Invalid voucher ID."),
});

const voucherReasonSchema = z.object({
  voucherId: z.string().trim().cuid("Invalid voucher ID."),
  reason: z
    .string()
    .trim()
    .min(3, "Please enter a clear reason (at least 3 characters).")
    .max(300, "Reason cannot exceed 300 characters."),
});

const updateChequeStatusSchema = z.object({
  chequeId: z.string().trim().cuid("Invalid cheque ID."),
  nextStatus: z.enum([
    "PENDING_ENCASHMENT",
    "CLEARED",
    "DISHONORED",
    "CANCELLED",
  ]),
  clearedDate: z.string().trim().optional().or(z.literal("")),
  remarks: z.string().trim().max(255).optional().or(z.literal("")),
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

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[VoucherAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function getWorkspaceBaseUrl(slug: string, isGeneral: boolean): string {
  return isGeneral ? "/general" : `/projects/${slug}`;
}

function revalidateVoucherPaths(slug: string, isGeneral: boolean) {
  revalidatePath("/general");
  revalidatePath("/general/expenses");
  revalidatePath("/general/voucher");
  revalidatePath("/general/cashbook");
  revalidatePath("/general/ledger");
  revalidatePath("/general/trial-balance");

  if (!isGeneral) {
    revalidatePath(`/projects/${slug}`);
    revalidatePath(`/projects/${slug}/voucher`);
    revalidatePath(`/projects/${slug}/cashbook`);
    revalidatePath(`/projects/${slug}/ledger`);
    revalidatePath(`/projects/${slug}/trial-balance`);
  }
}

interface BuiltDoubleEntry {
  channel: "CASH" | "BANK" | "MFS" | "NON_CASH";
  treasuryAccountId: string | null;
  counterTreasuryAccountId: string | null;
  totalAmount: string;
  mfsProvider: string | null;
  mfsTrxId: string | null;
  lines: Array<{
    accountHeadId: string;
    debit: string;
    credit: string;
    lineMemo: string | null;
  }>;
  cheque: {
    treasuryAccountId: string;
    chequeNo: string;
    chequeDate: Date;
    payeeName: string;
    bankName: string;
    amount: string;
    remarks: string | null;
  } | null;
}

async function buildAndValidateDoubleEntry(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  data: z.infer<typeof voucherBasePayloadSchema>
): Promise<{ ok: true; value: BuiltDoubleEntry } | { ok: false; error: string }> {
  const voucherNoonDate = toDhakaNoon(data.voucherDate);

  // ---- MODE 1 & 2: RV (Receipt +) and PV (Payment -) ----
  if (data.mode === "RV" || data.mode === "PV") {
    if (data.channel === "NON_CASH") {
      return {
        ok: false,
        error: `${data.mode} vouchers require a Cash, Bank, or MFS channel.`,
      };
    }
    if (!data.treasuryAccountId) {
      return {
        ok: false,
        error: "Select an active Treasury Account for this voucher.",
      };
    }
    if (data.entries.length === 0) {
      return {
        ok: false,
        error: "Add at least one account head entry line.",
      };
    }

    const treasury = await tx.treasuryAccount.findFirst({
      where: {
        id: data.treasuryAccountId,
        projectId: workspaceId,
        isActive: true,
      },
      select: {
        id: true,
        channel: true,
        accountHeadId: true,
        institution: true,
        name: true,
      },
    });

    if (!treasury) {
      return {
        ok: false,
        error: "Selected Treasury Account is inactive or outside this workspace.",
      };
    }

    if (treasury.channel !== data.channel) {
      return {
        ok: false,
        error: `Selected Treasury Account channel (${treasury.channel}) does not match chosen channel (${data.channel}).`,
      };
    }

    if (data.channel === "MFS") {
      if (!data.mfsProvider) {
        return {
          ok: false,
          error: "Select an MFS provider (bKash, Nagad, or Rocket).",
        };
      }
      if (!data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
        return {
          ok: false,
          error: "Enter a valid MFS Transaction ID (TrxID).",
        };
      }
    }

    const requestedHeadIds = Array.from(
      new Set(data.entries.map((e) => e.accountHeadId))
    );
    const validHeads = await tx.accountHead.findMany({
      where: {
        id: { in: requestedHeadIds },
        projectId: workspaceId,
        isActive: true,
      },
      select: { id: true },
    });
    if (validHeads.length !== requestedHeadIds.length) {
      return {
        ok: false,
        error: "One or more selected Account Heads are invalid or inactive in this workspace.",
      };
    }

    let runningTotal = new Decimal(0);
    const counterLines: BuiltDoubleEntry["lines"] = [];

    for (const entry of data.entries) {
      if (entry.accountHeadId === treasury.accountHeadId) {
        return {
          ok: false,
          error:
            "Counter account head cannot be the same as the selected Treasury Account's ledger head. Use Contra (CV) for transfers.",
        };
      }
      const amt = parsePositiveMoney(entry.amount);
      if (!amt) {
        return {
          ok: false,
          error: "Each entry line must have a valid positive BDT amount (up to 2 decimals).",
        };
      }
      runningTotal = runningTotal.plus(amt);
      counterLines.push({
        accountHeadId: entry.accountHeadId,
        debit: data.mode === "PV" ? amt.toFixed(2) : "0.00",
        credit: data.mode === "RV" ? amt.toFixed(2) : "0.00",
        lineMemo: entry.lineMemo || null,
      });
    }

    if (runningTotal.lte(0) || runningTotal.gt(MAX_BDT_DECIMAL)) {
      return { ok: false, error: "Voucher total amount is invalid." };
    }

    const totalFormatted = runningTotal.toFixed(2);
    const treasuryLine: BuiltDoubleEntry["lines"][number] = {
      accountHeadId: treasury.accountHeadId,
      debit: data.mode === "RV" ? totalFormatted : "0.00",
      credit: data.mode === "PV" ? totalFormatted : "0.00",
      lineMemo: data.payeeOrSource || treasury.name,
    };

    const lines =
      data.mode === "RV"
        ? [treasuryLine, ...counterLines]
        : [...counterLines, treasuryLine];

    let cheque: BuiltDoubleEntry["cheque"] = null;
    if (data.channel === "BANK" && data.cheque?.chequeNo?.trim()) {
      const chequeNo = data.cheque.chequeNo.trim();
      const chequeDateYmd = isValidYmd(data.cheque.chequeDate)
        ? data.cheque.chequeDate
        : data.voucherDate;
      const payeeName =
        data.cheque.payeeName?.trim() ||
        data.payeeOrSource?.trim() ||
        "Bearer / Payee";
      const bankName =
        data.cheque.bankName?.trim() || treasury.institution || treasury.name;

      cheque = {
        treasuryAccountId: treasury.id,
        chequeNo,
        chequeDate: toDhakaNoon(chequeDateYmd),
        payeeName,
        bankName,
        amount: totalFormatted,
        remarks: data.cheque.remarks?.trim() || null,
      };
    }

    return {
      ok: true,
      value: {
        channel: data.channel,
        treasuryAccountId: treasury.id,
        counterTreasuryAccountId: null,
        totalAmount: totalFormatted,
        mfsProvider: data.channel === "MFS" ? data.mfsProvider || null : null,
        mfsTrxId: data.channel === "MFS" ? data.mfsTrxId?.trim() || null : null,
        lines,
        cheque,
      },
    };
  }

  // ---- MODE 3: CV (Contra: Cash <-> Bank <-> MFS) ----
  if (data.mode === "CV") {
    if (!data.treasuryAccountId || !data.counterTreasuryAccountId) {
      return {
        ok: false,
        error: "Select both Source (From) and Destination (To) Treasury Accounts.",
      };
    }
    if (data.treasuryAccountId === data.counterTreasuryAccountId) {
      return {
        ok: false,
        error: "Source and Destination Treasury Accounts must be different.",
      };
    }
    const amt = parsePositiveMoney(data.contraAmount ?? "");
    if (!amt) {
      return {
        ok: false,
        error: "Enter a valid positive Contra transfer amount.",
      };
    }

    const [source, dest] = await Promise.all([
      tx.treasuryAccount.findFirst({
        where: {
          id: data.treasuryAccountId,
          projectId: workspaceId,
          isActive: true,
        },
        select: {
          id: true,
          channel: true,
          accountHeadId: true,
          name: true,
          institution: true,
        },
      }),
      tx.treasuryAccount.findFirst({
        where: {
          id: data.counterTreasuryAccountId,
          projectId: workspaceId,
          isActive: true,
        },
        select: {
          id: true,
          channel: true,
          accountHeadId: true,
          name: true,
          institution: true,
        },
      }),
    ]);

    if (!source || !dest) {
      return {
        ok: false,
        error: "Both Contra Treasury Accounts must be active inside this workspace.",
      };
    }

    const effectiveChannel =
      source.channel === "NON_CASH" ? "CASH" : source.channel;
    const totalFormatted = amt.toFixed(2);
    const involvesMfs = source.channel === "MFS" || dest.channel === "MFS";
    const involvesBank = source.channel === "BANK" || dest.channel === "BANK";

    let cheque: BuiltDoubleEntry["cheque"] = null;
    if (involvesBank && data.cheque?.chequeNo?.trim()) {
      const bankAccount = source.channel === "BANK" ? source : dest;
      const chequeDateYmd = isValidYmd(data.cheque.chequeDate)
        ? data.cheque.chequeDate
        : data.voucherDate;
      cheque = {
        treasuryAccountId: bankAccount.id,
        chequeNo: data.cheque.chequeNo.trim(),
        chequeDate: toDhakaNoon(chequeDateYmd),
        payeeName: data.cheque.payeeName?.trim() || dest.name,
        bankName:
          data.cheque.bankName?.trim() ||
          bankAccount.institution ||
          bankAccount.name,
        amount: totalFormatted,
        remarks: data.cheque.remarks?.trim() || null,
      };
    }

    return {
      ok: true,
      value: {
        channel: effectiveChannel,
        treasuryAccountId: source.id,
        counterTreasuryAccountId: dest.id,
        totalAmount: totalFormatted,
        mfsProvider: involvesMfs ? data.mfsProvider || null : null,
        mfsTrxId: involvesMfs ? data.mfsTrxId?.trim() || null : null,
        lines: [
          {
            accountHeadId: dest.accountHeadId,
            debit: totalFormatted,
            credit: "0.00",
            lineMemo: `Contra In from ${source.name}`,
          },
          {
            accountHeadId: source.accountHeadId,
            debit: "0.00",
            credit: totalFormatted,
            lineMemo: `Contra Out to ${dest.name}`,
          },
        ],
        cheque,
      },
    };
  }

  // ---- MODE 4: JV (Journal — Multi-Line Non-Cash Adjustment) ----
  if (data.journalLines.length < 2) {
    return {
      ok: false,
      error: "Journal Vouchers (JV) require at least 2 double-entry lines.",
    };
  }

  const headIds = Array.from(
    new Set(data.journalLines.map((l) => l.accountHeadId))
  );
  const validHeads = await tx.accountHead.findMany({
    where: {
      id: { in: headIds },
      projectId: workspaceId,
      isActive: true,
    },
    select: { id: true },
  });
  if (validHeads.length !== headIds.length) {
    return {
      ok: false,
      error: "One or more selected Account Heads are invalid or inactive in this workspace.",
    };
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);
  const builtLines: BuiltDoubleEntry["lines"] = [];

  for (const line of data.journalLines) {
    const dr = parseNonNegativeMoney(line.debit);
    const cr = parseNonNegativeMoney(line.credit);
    if (!dr || !cr) {
      return {
        ok: false,
        error: "Journal lines must contain valid non-negative BDT amounts.",
      };
    }
    if ((dr.gt(0) && cr.gt(0)) || (dr.eq(0) && cr.eq(0))) {
      return {
        ok: false,
        error: "Each Journal line must have either a positive Debit OR a positive Credit (not both).",
      };
    }
    totalDebit = totalDebit.plus(dr);
    totalCredit = totalCredit.plus(cr);
    builtLines.push({
      accountHeadId: line.accountHeadId,
      debit: dr.toFixed(2),
      credit: cr.toFixed(2),
      lineMemo: line.lineMemo || null,
    });
  }

  if (totalDebit.lte(0) || !totalDebit.equals(totalCredit)) {
    return {
      ok: false,
      error: `Journal voucher is out of balance (Debit ৳${totalDebit.toFixed(2)} ≠ Credit ৳${totalCredit.toFixed(2)}).`,
    };
  }

  if (totalDebit.gt(MAX_BDT_DECIMAL)) {
    return { ok: false, error: "Journal total exceeds supported amount range." };
  }

  // Keep reference variable in scope (voucherNoonDate validated above)
  void voucherNoonDate;

  return {
    ok: true,
    value: {
      channel: "NON_CASH",
      treasuryAccountId: null,
      counterTreasuryAccountId: null,
      totalAmount: totalDebit.toFixed(2),
      mfsProvider: null,
      mfsTrxId: null,
      lines: builtLines,
      cheque: null,
    },
  };
}

// ============================================================================
// 1. Create Voucher (Draft or Submitted)
// ============================================================================

export async function createVoucherAction(
  input: z.infer<typeof voucherBasePayloadSchema>
): Promise<ActionResult<{ id: string; voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_CREATE_PERMS);
    const parsed = voucherBasePayloadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted voucher validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);
    const reqInfo = await getRequestMetadata();
    const prefix = buildVoucherPrefix(
      workspace.code,
      workspace.isGeneral,
      data.mode,
      data.voucherDate
    );

    let created: { id: string; voucherNo: string; totalAmount: string } | null =
      null;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const result = await prisma.$transaction(async (tx) => {
          const built = await buildAndValidateDoubleEntry(
            tx,
            workspace.id,
            data
          );
          if (!built.ok) {
            return { error: built.error } as const;
          }

          const voucherNo = await computeNextVoucherNo(tx, prefix, attempt);

          const voucher = await tx.voucher.create({
            data: {
              voucherNo,
              projectId: workspace.id,
              voucherDate: toDhakaNoon(data.voucherDate),
              mode: data.mode,
              channel: built.value.channel,
              treasuryAccountId: built.value.treasuryAccountId,
              counterTreasuryAccountId: built.value.counterTreasuryAccountId,
              totalAmount: built.value.totalAmount,
              payeeOrSource: data.payeeOrSource || null,
              narration: data.narration,
              mfsProvider: built.value.mfsProvider,
              mfsTrxId: built.value.mfsTrxId,
              status: data.saveAs,
              createdById: auth.user.id,
              lines: {
                create: built.value.lines,
              },
            },
            select: {
              id: true,
              voucherNo: true,
            },
          });

          if (built.value.cheque) {
            await tx.chequeRecord.create({
              data: {
                voucherId: voucher.id,
                projectId: workspace.id,
                treasuryAccountId: built.value.cheque.treasuryAccountId,
                chequeNo: built.value.cheque.chequeNo,
                chequeDate: built.value.cheque.chequeDate,
                payeeName: built.value.cheque.payeeName,
                bankName: built.value.cheque.bankName,
                amount: built.value.cheque.amount,
                status: "ISSUED",
                remarks: built.value.cheque.remarks,
              },
            });
          }

          await logAuditEvent(
            {
              actorId: auth.user.id,
              projectId: workspace.id,
              action:
                data.saveAs === "SUBMITTED"
                  ? "VOUCHER_SUBMITTED"
                  : "VOUCHER_CREATED",
              entityType: "Voucher",
              entityId: voucher.id,
              metadata: {
                voucherNo: voucher.voucherNo,
                mode: data.mode,
                channel: built.value.channel,
                totalAmount: built.value.totalAmount,
                status: data.saveAs,
                hasCheque: Boolean(built.value.cheque),
              },
              reqInfo,
            },
            tx
          );

          return {
            voucher: {
              id: voucher.id,
              voucherNo: voucher.voucherNo,
              totalAmount: built.value.totalAmount,
            },
          } as const;
        });

        if ("error" in result) {
          return { success: false, error: result.error };
        }
        created = result.voucher;
        break;
      } catch (err) {
        const isUniqueCollision =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002";
        if (isUniqueCollision && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return {
        success: false,
        error: "Could not allocate a unique voucher number. Please try again.",
      };
    }

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;

    if (data.saveAs === "SUBMITTED") {
      const savedVoucher = created;
      await safeNotify(() =>
        notifyUsersByPermission({
          permissionKey: "accounts.voucher.approve",
          projectId: workspace.id,
          excludeUserId: auth.user.id,
          title: `Voucher ${savedVoucher.voucherNo} Awaiting Approval`,
          message: `${auth.user.name} submitted ${data.mode} voucher ${savedVoucher.voucherNo} (৳${savedVoucher.totalAmount}) in ${workspace.name}.`,
          category: "APPROVAL",
          severity: "INFO",
          actionUrl: voucherRoute,
          metadata: {
            voucherId: savedVoucher.id,
            voucherNo: savedVoucher.voucherNo,
          },
        })
      );
    }

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message:
        data.saveAs === "SUBMITTED"
          ? `Voucher ${created.voucherNo} created and submitted for approval.`
          : `Draft voucher ${created.voucherNo} saved.`,
      data: { id: created.id, voucherNo: created.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ id: string; voucherNo: string }>(error);
  }
}

// ============================================================================
// 2. Update Draft / Rejected Voucher
// ============================================================================

export async function updateDraftVoucherAction(
  input: z.infer<typeof updateVoucherPayloadSchema>
): Promise<ActionResult<{ id: string; voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_CREATE_PERMS);
    const parsed = updateVoucherPayloadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted voucher validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const existing = await prisma.voucher.findUnique({
      where: { id: data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        status: true,
        chequeRecord: { select: { id: true } },
      },
    });

    if (!existing) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);

    if (existing.status !== "DRAFT" && existing.status !== "REJECTED") {
      return {
        success: false,
        error:
          "Only Draft or Rejected vouchers can be edited. Approved vouchers are immutable.",
      };
    }

    const reqInfo = await getRequestMetadata();

    const txResult = await prisma.$transaction(async (tx) => {
      const built = await buildAndValidateDoubleEntry(tx, workspace.id, data);
      if (!built.ok) {
        return { error: built.error } as const;
      }

      await tx.voucherLine.deleteMany({ where: { voucherId: existing.id } });

      await tx.voucher.update({
        where: { id: existing.id },
        data: {
          voucherDate: toDhakaNoon(data.voucherDate),
          mode: data.mode,
          channel: built.value.channel,
          treasuryAccountId: built.value.treasuryAccountId,
          counterTreasuryAccountId: built.value.counterTreasuryAccountId,
          totalAmount: built.value.totalAmount,
          payeeOrSource: data.payeeOrSource || null,
          narration: data.narration,
          mfsProvider: built.value.mfsProvider,
          mfsTrxId: built.value.mfsTrxId,
          status: data.saveAs,
          rejectedReason: null,
          lines: {
            create: built.value.lines,
          },
        },
      });

      if (built.value.cheque) {
        if (existing.chequeRecord) {
          await tx.chequeRecord.update({
            where: { id: existing.chequeRecord.id },
            data: {
              treasuryAccountId: built.value.cheque.treasuryAccountId,
              chequeNo: built.value.cheque.chequeNo,
              chequeDate: built.value.cheque.chequeDate,
              payeeName: built.value.cheque.payeeName,
              bankName: built.value.cheque.bankName,
              amount: built.value.cheque.amount,
              status: "ISSUED",
              clearedAt: null,
              remarks: built.value.cheque.remarks,
            },
          });
        } else {
          await tx.chequeRecord.create({
            data: {
              voucherId: existing.id,
              projectId: workspace.id,
              treasuryAccountId: built.value.cheque.treasuryAccountId,
              chequeNo: built.value.cheque.chequeNo,
              chequeDate: built.value.cheque.chequeDate,
              payeeName: built.value.cheque.payeeName,
              bankName: built.value.cheque.bankName,
              amount: built.value.cheque.amount,
              status: "ISSUED",
              remarks: built.value.cheque.remarks,
            },
          });
        }
      } else if (existing.chequeRecord) {
        await tx.chequeRecord.delete({ where: { id: existing.chequeRecord.id } });
      }

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action:
            data.saveAs === "SUBMITTED"
              ? "VOUCHER_SUBMITTED"
              : "VOUCHER_UPDATED",
          entityType: "Voucher",
          entityId: existing.id,
          metadata: {
            voucherNo: existing.voucherNo,
            mode: data.mode,
            totalAmount: built.value.totalAmount,
            status: data.saveAs,
          },
          reqInfo,
        },
        tx
      );

      return { totalAmount: built.value.totalAmount } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;

    if (data.saveAs === "SUBMITTED") {
      await safeNotify(() =>
        notifyUsersByPermission({
          permissionKey: "accounts.voucher.approve",
          projectId: workspace.id,
          excludeUserId: auth.user.id,
          title: `Voucher ${existing.voucherNo} Resubmitted`,
          message: `${auth.user.name} submitted ${data.mode} voucher ${existing.voucherNo} (৳${txResult.totalAmount}) for approval.`,
          category: "APPROVAL",
          severity: "INFO",
          actionUrl: voucherRoute,
          metadata: {
            voucherId: existing.id,
            voucherNo: existing.voucherNo,
          },
        })
      );
    }

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message:
        data.saveAs === "SUBMITTED"
          ? `Voucher ${existing.voucherNo} updated and submitted for approval.`
          : `Voucher ${existing.voucherNo} saved as draft.`,
      data: { id: existing.id, voucherNo: existing.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ id: string; voucherNo: string }>(error);
  }
}

// ============================================================================
// 3. Submit Draft / Rejected Voucher
// ============================================================================

export async function submitVoucherAction(
  voucherId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_CREATE_PERMS);
    const parsed = voucherIdSchema.safeParse({ voucherId });
    if (!parsed.success) {
      return { success: false, error: "Invalid voucher identifier." };
    }

    const voucher = await prisma.voucher.findUnique({
      where: { id: parsed.data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        mode: true,
        totalAmount: true,
        status: true,
        lines: { select: { debit: true, credit: true } },
      },
    });

    if (!voucher) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, voucher.projectId);

    if (voucher.status !== "DRAFT" && voucher.status !== "REJECTED") {
      return {
        success: false,
        error: "Only Draft or Rejected vouchers can be submitted for approval.",
      };
    }

    const totalDr = voucher.lines.reduce(
      (sum, l) => sum.plus(new Decimal(l.debit.toString())),
      new Decimal(0)
    );
    const totalCr = voucher.lines.reduce(
      (sum, l) => sum.plus(new Decimal(l.credit.toString())),
      new Decimal(0)
    );
    if (voucher.lines.length < 2 || !totalDr.equals(totalCr) || totalDr.lte(0)) {
      return {
        success: false,
        error: "Cannot submit an unbalanced or incomplete voucher.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.voucher.update({
        where: { id: voucher.id },
        data: { status: "SUBMITTED", rejectedReason: null },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "VOUCHER_SUBMITTED",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: {
            voucherNo: voucher.voucherNo,
            totalAmount: voucher.totalAmount.toFixed(2),
          },
          reqInfo,
        },
        tx
      );
    });

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;
    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "accounts.voucher.approve",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Voucher ${voucher.voucherNo} Awaiting Approval`,
        message: `${auth.user.name} submitted ${voucher.mode} voucher ${voucher.voucherNo} (৳${voucher.totalAmount.toFixed(2)}) for verification.`,
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: voucherRoute,
        metadata: { voucherId: voucher.id, voucherNo: voucher.voucherNo },
      })
    );

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Voucher ${voucher.voucherNo} submitted for approval.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 4. Approve Submitted Voucher (Maker-Checker Policy Enforced)
// ============================================================================

export async function approveVoucherAction(
  voucherId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_APPROVE_PERMS);
    const parsed = voucherIdSchema.safeParse({ voucherId });
    if (!parsed.success) {
      return { success: false, error: "Invalid voucher identifier." };
    }

    const voucher = await prisma.voucher.findUnique({
      where: { id: parsed.data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        mode: true,
        totalAmount: true,
        status: true,
        createdById: true,
        lines: { select: { debit: true, credit: true } },
        chequeRecord: { select: { id: true, status: true } },
      },
    });

    if (!voucher) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, voucher.projectId);

    if (voucher.status !== "SUBMITTED") {
      return {
        success: false,
        error: "Only Submitted vouchers can be approved.",
      };
    }

    const isSelfApproval = voucher.createdById === auth.user.id;
    const isAdmin = auth.user.role.slug === "admin";
    if (isSelfApproval && !isAdmin) {
      return {
        success: false,
        error:
          "Segregation of duties: you cannot approve your own voucher. Another authorized checker must approve it.",
      };
    }

    const totalDr = voucher.lines.reduce(
      (sum, l) => sum.plus(new Decimal(l.debit.toString())),
      new Decimal(0)
    );
    const totalCr = voucher.lines.reduce(
      (sum, l) => sum.plus(new Decimal(l.credit.toString())),
      new Decimal(0)
    );
    if (voucher.lines.length < 2 || !totalDr.equals(totalCr) || totalDr.lte(0)) {
      return {
        success: false,
        error: "Approval blocked: voucher debit and credit lines are out of balance.",
      };
    }

    const reqInfo = await getRequestMetadata();
    const approvedAt = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: "APPROVED",
          approvedById: auth.user.id,
          approvedAt,
          rejectedReason: null,
        },
      });

      if (voucher.chequeRecord && voucher.chequeRecord.status === "ISSUED") {
        await tx.chequeRecord.update({
          where: { id: voucher.chequeRecord.id },
          data: { status: "PENDING_ENCASHMENT" },
        });
      }

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "VOUCHER_APPROVED",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: {
            voucherNo: voucher.voucherNo,
            mode: voucher.mode,
            totalAmount: voucher.totalAmount.toFixed(2),
            selfApproved: isSelfApproval,
          },
          reqInfo,
        },
        tx
      );
    });

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;
    if (!isSelfApproval) {
      await safeNotify(() =>
        createNotification({
          userId: voucher.createdById,
          projectId: workspace.id,
          title: `Voucher ${voucher.voucherNo} Approved`,
          message: `${auth.user.name} approved your ${voucher.mode} voucher ${voucher.voucherNo} (৳${voucher.totalAmount.toFixed(2)}). It is now posted to the books.`,
          category: "APPROVAL",
          severity: "SUCCESS",
          actionUrl: voucherRoute,
          metadata: { voucherId: voucher.id, voucherNo: voucher.voucherNo },
        })
      );
    }

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: isSelfApproval
        ? `Voucher ${voucher.voucherNo} approved and posted (Admin override recorded in audit log).`
        : `Voucher ${voucher.voucherNo} approved and posted to live ledgers.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 5. Reject Submitted Voucher
// ============================================================================

export async function rejectVoucherAction(
  voucherId: string,
  reason: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_APPROVE_PERMS);
    const parsed = voucherReasonSchema.safeParse({ voucherId, reason });
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.flatten().fieldErrors.reason?.[0] ??
          "Provide a clear rejection reason.",
      };
    }

    const voucher = await prisma.voucher.findUnique({
      where: { id: parsed.data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        status: true,
        createdById: true,
      },
    });

    if (!voucher) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, voucher.projectId);

    if (voucher.status !== "SUBMITTED") {
      return {
        success: false,
        error: "Only Submitted vouchers can be rejected.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: "REJECTED",
          rejectedReason: parsed.data.reason,
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "VOUCHER_REJECTED",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: {
            voucherNo: voucher.voucherNo,
            reason: parsed.data.reason,
          },
          reqInfo,
        },
        tx
      );
    });

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;
    await safeNotify(() =>
      createNotification({
        userId: voucher.createdById,
        projectId: workspace.id,
        title: `Voucher ${voucher.voucherNo} Returned for Revision`,
        message: `${auth.user.name} rejected voucher ${voucher.voucherNo}: ${parsed.data.reason}`,
        category: "APPROVAL",
        severity: "WARNING",
        actionUrl: voucherRoute,
        metadata: { voucherId: voucher.id, reason: parsed.data.reason },
      })
    );

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Voucher ${voucher.voucherNo} returned to maker with revision notes.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 6. Void Approved Voucher (Immutable Reversal Control)
// ============================================================================

export async function voidVoucherAction(
  voucherId: string,
  reason: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_VOID_PERMS);
    const parsed = voucherReasonSchema.safeParse({ voucherId, reason });
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.flatten().fieldErrors.reason?.[0] ??
          "Provide a clear void reason.",
      };
    }

    const voucher = await prisma.voucher.findUnique({
      where: { id: parsed.data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        totalAmount: true,
        status: true,
        createdById: true,
        chequeRecord: { select: { id: true, status: true } },
        _count: {
          select: {
            advanceDisbursements: true,
            advanceAdjustments: true,
            loanReceipts: true,
            loanRepayments: true,
            payrollRuns: true,
            pfTransactions: true,
          },
        },
      },
    });

    if (!voucher) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, voucher.projectId);

    if (voucher.status !== "APPROVED") {
      return {
        success: false,
        error: "Only Approved vouchers can be voided.",
      };
    }

    const linkedModules: string[] = [];
    if (
      voucher._count.advanceDisbursements > 0 ||
      voucher._count.advanceAdjustments > 0
    ) {
      linkedModules.push("Advance");
    }
    if (
      voucher._count.loanReceipts > 0 ||
      voucher._count.loanRepayments > 0
    ) {
      linkedModules.push("Loan");
    }
    if (voucher._count.payrollRuns > 0) {
      linkedModules.push("Payroll");
    }
    if (voucher._count.pfTransactions > 0) {
      linkedModules.push("Provident Fund (PF)");
    }

    if (linkedModules.length > 0) {
      return {
        success: false,
        error: `This voucher is linked to a ${linkedModules.join(" / ")} sub-ledger record and cannot be voided directly from the Voucher Register.`,
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: "VOID",
          rejectedReason: `VOID: ${parsed.data.reason}`.slice(0, 300),
        },
      });

      if (
        voucher.chequeRecord &&
        (voucher.chequeRecord.status === "ISSUED" ||
          voucher.chequeRecord.status === "PENDING_ENCASHMENT")
      ) {
        await tx.chequeRecord.update({
          where: { id: voucher.chequeRecord.id },
          data: {
            status: "CANCELLED",
            remarks: `Cancelled on voucher void: ${parsed.data.reason}`.slice(
              0,
              255
            ),
          },
        });
      }

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "VOUCHER_VOIDED",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: {
            voucherNo: voucher.voucherNo,
            totalAmount: voucher.totalAmount.toFixed(2),
            reason: parsed.data.reason,
          },
          reqInfo,
        },
        tx
      );
    });

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;
    await safeNotify(async () => {
      await Promise.all([
        createNotification({
          userId: voucher.createdById,
          projectId: workspace.id,
          title: `Voucher ${voucher.voucherNo} Voided`,
          message: `${auth.user.name} voided posted voucher ${voucher.voucherNo} (৳${voucher.totalAmount.toFixed(2)}): ${parsed.data.reason}`,
          category: "APPROVAL",
          severity: "WARNING",
          actionUrl: voucherRoute,
        }),
        notifyUsersByPermission({
          permissionKey: "accounts.voucher.approve",
          projectId: workspace.id,
          excludeUserId: auth.user.id,
          title: `Posted Voucher ${voucher.voucherNo} Voided`,
          message: `${auth.user.name} voided voucher ${voucher.voucherNo} in ${workspace.name}: ${parsed.data.reason}`,
          category: "APPROVAL",
          severity: "WARNING",
          actionUrl: voucherRoute,
        }),
      ]);
    });

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Voucher ${voucher.voucherNo} has been voided and excluded from active balances.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 7. Delete Draft / Rejected Voucher
// ============================================================================

export async function deleteDraftVoucherAction(
  voucherId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(VOUCHER_CREATE_PERMS);
    const parsed = voucherIdSchema.safeParse({ voucherId });
    if (!parsed.success) {
      return { success: false, error: "Invalid voucher identifier." };
    }

    const voucher = await prisma.voucher.findUnique({
      where: { id: parsed.data.voucherId },
      select: {
        id: true,
        voucherNo: true,
        projectId: true,
        status: true,
        chequeRecord: { select: { id: true } },
      },
    });

    if (!voucher) {
      return { success: false, error: "Voucher not found." };
    }

    const workspace = requireActionProjectAccessById(auth, voucher.projectId);

    if (voucher.status !== "DRAFT" && voucher.status !== "REJECTED") {
      return {
        success: false,
        error: "Only Draft or Rejected vouchers can be deleted.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      // Delete linked ChequeRecord first (ChequeRecord.voucher uses onDelete: Restrict)
      if (voucher.chequeRecord) {
        await tx.chequeRecord.delete({ where: { id: voucher.chequeRecord.id } });
      }
      await tx.voucher.delete({ where: { id: voucher.id } });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "VOUCHER_DELETED",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: {
            voucherNo: voucher.voucherNo,
            previousStatus: voucher.status,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Draft voucher ${voucher.voucherNo} deleted.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 8. Cheque Clearance & Status Transition Engine
// ============================================================================

const ALLOWED_CHEQUE_TRANSITIONS: Record<string, ReadonlySet<string>> = {
  ISSUED: new Set(["PENDING_ENCASHMENT", "CLEARED", "CANCELLED"]),
  PENDING_ENCASHMENT: new Set(["CLEARED", "DISHONORED", "CANCELLED"]),
  CLEARED: new Set(),
  DISHONORED: new Set(),
  CANCELLED: new Set(),
};

export async function updateChequeStatusAction(
  input: z.infer<typeof updateChequeStatusSchema>
): Promise<ActionResult> {
  try {
    const parsed = updateChequeStatusSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Invalid cheque status update request." };
    }

    const data = parsed.data;
    const auth = await requireActionAnyPermission(
      data.nextStatus === "CANCELLED"
        ? CHEQUE_CANCEL_PERMS
        : CHEQUE_UPDATE_PERMS
    );

    const cheque = await prisma.chequeRecord.findUnique({
      where: { id: data.chequeId },
      select: {
        id: true,
        projectId: true,
        chequeNo: true,
        bankName: true,
        amount: true,
        status: true,
        voucher: {
          select: {
            id: true,
            voucherNo: true,
            status: true,
            createdById: true,
          },
        },
      },
    });

    if (!cheque) {
      return { success: false, error: "Cheque record not found." };
    }

    const workspace = requireActionProjectAccessById(auth, cheque.projectId);

    if (cheque.voucher.status !== "APPROVED") {
      return {
        success: false,
        error:
          "Approve the parent voucher before updating cheque encashment status.",
      };
    }

    const allowedNext = ALLOWED_CHEQUE_TRANSITIONS[cheque.status];
    if (!allowedNext || !allowedNext.has(data.nextStatus)) {
      return {
        success: false,
        error: `Cannot transition cheque ${cheque.chequeNo} from ${cheque.status} to ${data.nextStatus}.`,
      };
    }

    const clearedAt =
      data.nextStatus === "CLEARED"
        ? isValidYmd(data.clearedDate)
          ? toDhakaNoon(data.clearedDate)
          : new Date()
        : null;

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.chequeRecord.update({
        where: { id: cheque.id },
        data: {
          status: data.nextStatus,
          ...(data.nextStatus === "CLEARED" ? { clearedAt } : {}),
          ...(data.remarks ? { remarks: data.remarks } : {}),
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: `CHEQUE_${data.nextStatus}`,
          entityType: "ChequeRecord",
          entityId: cheque.id,
          metadata: {
            chequeNo: cheque.chequeNo,
            voucherNo: cheque.voucher.voucherNo,
            previousStatus: cheque.status,
            nextStatus: data.nextStatus,
            clearedAt: clearedAt ? clearedAt.toISOString() : null,
            remarks: data.remarks || null,
          },
          reqInfo,
        },
        tx
      );
    });

    const voucherRoute = `${getWorkspaceBaseUrl(workspace.slug, workspace.isGeneral)}/voucher`;

    if (data.nextStatus === "DISHONORED") {
      await safeNotify(async () => {
        await Promise.all([
          createNotification({
            userId: cheque.voucher.createdById,
            projectId: workspace.id,
            title: `Cheque ${cheque.chequeNo} Dishonored`,
            message: `Bank cheque ${cheque.chequeNo} (${cheque.bankName}, ৳${cheque.amount.toFixed(2)}) for voucher ${cheque.voucher.voucherNo} was marked Dishonored. Void the voucher to reverse the ledger entry.`,
            category: "TREASURY",
            severity: "CRITICAL",
            actionUrl: voucherRoute,
          }),
          notifyUsersByPermission({
            permissionKey: "accounts.voucher.approve",
            projectId: workspace.id,
            excludeUserId: auth.user.id,
            title: `Cheque Dishonored — ${cheque.chequeNo}`,
            message: `${auth.user.name} marked cheque ${cheque.chequeNo} (${cheque.voucher.voucherNo}, ৳${cheque.amount.toFixed(2)}) as Dishonored.`,
            category: "TREASURY",
            severity: "CRITICAL",
            actionUrl: voucherRoute,
          }),
        ]);
      });
    }

    revalidateVoucherPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message:
        data.nextStatus === "DISHONORED"
          ? `Cheque ${cheque.chequeNo} marked Dishonored. You can now void voucher ${cheque.voucher.voucherNo} to reverse the entry.`
          : `Cheque ${cheque.chequeNo} updated to ${data.nextStatus.replace(/_/g, " ")}.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}
