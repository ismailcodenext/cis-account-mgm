import { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { logAuditEvent } from "@/lib/audit";
import { getDhakaYear, isValidYmd, toDhakaNoon } from "@/lib/dhaka-date";
import type {
  PaymentChannelType,
  RequestInfo,
  VoucherModeType,
} from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");

export function buildVoucherPrefix(
  projectCode: string,
  isGeneral: boolean,
  mode: VoucherModeType,
  voucherDateYmd: string
): string {
  const shortCode = isGeneral
    ? "GEN"
    : projectCode
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "")
        .slice(0, 14) || "PRJ";
  const year = getDhakaYear(voucherDateYmd);
  return `${shortCode}-${mode}-${year}-`;
}

export async function computeNextVoucherNo(
  tx: Prisma.TransactionClient,
  prefix: string,
  attemptOffset: number
): Promise<string> {
  const latest = await tx.voucher.findFirst({
    where: { voucherNo: { startsWith: prefix } },
    orderBy: { voucherNo: "desc" },
    select: { voucherNo: true },
  });

  let nextSeq = 1;
  if (latest) {
    const suffix = latest.voucherNo.slice(prefix.length);
    const parsedNum = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsedNum) && parsedNum > 0) {
      nextSeq = parsedNum + 1;
    }
  }
  nextSeq += attemptOffset;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

function isVoucherNoUniqueCollision(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = String(error.meta?.target ?? "").toLowerCase();
  return target.includes("voucherno") || target.includes("voucher_no");
}

/**
 * Retries a Prisma transaction up to 5 times exclusively when a concurrent
 * write causes a unique key collision on `vouchers.voucherNo`.
 */
export async function runWithVoucherNumberRetry<T>(
  runner: (attemptOffset: number) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await runner(attempt);
    } catch (error) {
      if (isVoucherNoUniqueCollision(error) && attempt < 4) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw lastError ?? new Error("Unable to allocate unique voucher number.");
}

export interface SystemVoucherLineInput {
  accountHeadId: string;
  debit: string;
  credit: string;
  lineMemo?: string | null;
}

export interface SystemVoucherChequeInput {
  chequeNo: string;
  chequeDate?: string | null;
  payeeName?: string | null;
  bankName?: string | null;
  remarks?: string | null;
}

export interface CreatePostedSystemVoucherParams {
  workspace: {
    id: string;
    code: string;
    isGeneral: boolean;
  };
  actorId: string;
  voucherDateYmd: string;
  mode: VoucherModeType;
  channel: PaymentChannelType;
  treasuryAccountId?: string | null;
  treasuryInstitution?: string | null;
  treasuryName?: string | null;
  payeeOrSource?: string | null;
  narration: string;
  mfsProvider?: string | null;
  mfsTrxId?: string | null;
  cheque?: SystemVoucherChequeInput | null;
  lines: SystemVoucherLineInput[];
  auditSource: string;
  auditMetadata?: Record<string, string | number | boolean | null>;
  reqInfo: RequestInfo;
  attemptOffset: number;
}

/**
 * Atomically creates a balanced, immediately APPROVED double-entry Voucher
 * (plus optional ChequeRecord in PENDING_ENCASHMENT and AuditLog entry) inside
 * an active Prisma transaction for Advance, Loan, or Payroll postings.
 */
export async function createPostedSystemVoucher(
  tx: Prisma.TransactionClient,
  params: CreatePostedSystemVoucherParams
): Promise<{ id: string; voucherNo: string; totalAmount: string }> {
  if (!isValidYmd(params.voucherDateYmd)) {
    throw new Error("Invalid voucher date format (expected YYYY-MM-DD).");
  }
  if (params.lines.length < 2) {
    throw new Error("Double-entry voucher requires at least 2 lines.");
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  const normalizedLines = params.lines.map((line) => {
    const dr = new Decimal(line.debit || "0");
    const cr = new Decimal(line.credit || "0");
    if (dr.isNegative() || cr.isNegative()) {
      throw new Error("Voucher lines cannot contain negative amounts.");
    }
    if ((dr.gt(0) && cr.gt(0)) || (dr.isZero() && cr.isZero())) {
      throw new Error(
        "Each voucher line must have strictly positive Debit XOR Credit."
      );
    }
    totalDebit = totalDebit.plus(dr);
    totalCredit = totalCredit.plus(cr);
    return {
      accountHeadId: line.accountHeadId,
      debit: dr.toFixed(2),
      credit: cr.toFixed(2),
      lineMemo: line.lineMemo?.trim() || null,
    };
  });

  if (
    totalDebit.lte(0) ||
    !totalDebit.equals(totalCredit) ||
    totalDebit.gt(MAX_BDT_DECIMAL)
  ) {
    throw new Error(
      `System voucher imbalance: Debit ${totalDebit.toFixed(2)} !== Credit ${totalCredit.toFixed(2)}.`
    );
  }

  const totalFormatted = totalDebit.toFixed(2);
  const prefix = buildVoucherPrefix(
    params.workspace.code,
    params.workspace.isGeneral,
    params.mode,
    params.voucherDateYmd
  );
  const voucherNo = await computeNextVoucherNo(
    tx,
    prefix,
    params.attemptOffset
  );

  const now = new Date();
  const voucher = await tx.voucher.create({
    data: {
      voucherNo,
      projectId: params.workspace.id,
      voucherDate: toDhakaNoon(params.voucherDateYmd),
      mode: params.mode,
      channel: params.channel,
      treasuryAccountId: params.treasuryAccountId ?? null,
      counterTreasuryAccountId: null,
      totalAmount: totalFormatted,
      payeeOrSource: params.payeeOrSource?.trim() || null,
      narration: params.narration.trim().slice(0, 500),
      mfsProvider:
        params.channel === "MFS" ? params.mfsProvider?.trim() || null : null,
      mfsTrxId:
        params.channel === "MFS" ? params.mfsTrxId?.trim() || null : null,
      status: "APPROVED",
      createdById: params.actorId,
      approvedById: params.actorId,
      approvedAt: now,
      lines: {
        create: normalizedLines,
      },
    },
    select: {
      id: true,
      voucherNo: true,
    },
  });

  const hasCheque =
    params.channel === "BANK" &&
    Boolean(params.treasuryAccountId) &&
    Boolean(params.cheque?.chequeNo?.trim());

  if (hasCheque && params.treasuryAccountId && params.cheque) {
    const chqDateYmd = isValidYmd(params.cheque.chequeDate)
      ? params.cheque.chequeDate
      : params.voucherDateYmd;

    await tx.chequeRecord.create({
      data: {
        voucherId: voucher.id,
        projectId: params.workspace.id,
        treasuryAccountId: params.treasuryAccountId,
        chequeNo: params.cheque.chequeNo.trim().slice(0, 64),
        chequeDate: toDhakaNoon(chqDateYmd),
        payeeName: (
          params.cheque.payeeName?.trim() ||
          params.payeeOrSource?.trim() ||
          "Payee"
        ).slice(0, 160),
        bankName: (
          params.cheque.bankName?.trim() ||
          params.treasuryInstitution ||
          params.treasuryName ||
          "Bank"
        ).slice(0, 120),
        amount: totalFormatted,
        status: "PENDING_ENCASHMENT",
        remarks: params.cheque.remarks?.trim().slice(0, 255) || null,
      },
    });
  }

  await logAuditEvent(
    {
      actorId: params.actorId,
      projectId: params.workspace.id,
      action: "VOUCHER_APPROVED",
      entityType: "Voucher",
      entityId: voucher.id,
      metadata: {
        voucherNo: voucher.voucherNo,
        mode: params.mode,
        channel: params.channel,
        totalAmount: totalFormatted,
        autoPosted: true,
        sourceModule: params.auditSource,
        hasCheque,
        ...(params.auditMetadata ?? {}),
      },
      reqInfo: params.reqInfo,
    },
    tx
  );

  return {
    id: voucher.id,
    voucherNo: voucher.voucherNo,
    totalAmount: totalFormatted,
  };
}
