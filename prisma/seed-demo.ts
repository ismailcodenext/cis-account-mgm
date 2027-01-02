import {
  Prisma,
  PrismaClient,
  type AccountCategory,
  type AccountSubType,
  type ChequeStatus,
  type EntrySide,
  type PaymentChannel,
  type VoucherMode,
  type VoucherStatus,
} from "@prisma/client";
import Decimal from "decimal.js";
import {
  ensureGeneralInterestHead,
  ensureWorkspacePfHead,
  seedProjectAccountingDefaults,
} from "../lib/accounting-defaults";
import { formatDhakaYmd, isValidYmd, toDhakaNoon } from "../lib/dhaka-date";

const prisma = new PrismaClient();
const ZERO = new Decimal(0);
const DEMO_PREFIX = "cdemo";
const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 };

// ============================================================================
// Deterministic 25-Char Valid CUID Helper (Passes z.string().cuid() everywhere)
// ============================================================================

function demoId(kind: string, seq: number): string {
  const tag = kind
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 4)
    .padEnd(4, "0");
  return `${DEMO_PREFIX}${tag}${String(seq).padStart(16, "0")}`;
}

const DEMO_MARKER_AUDIT_ID = demoId("aud", 1);

class IdCounter {
  private readonly counters = new Map<string, number>();

  constructor(initial?: Record<string, number>) {
    if (initial) {
      for (const [k, v] of Object.entries(initial)) {
        this.counters.set(k, v);
      }
    }
  }

  next(kind: string): string {
    const nextSeq = (this.counters.get(kind) ?? 0) + 1;
    this.counters.set(kind, nextSeq);
    return demoId(kind, nextSeq);
  }
}

// ============================================================================
// Decimal & Date Helpers
// ============================================================================

function d(
  val: { toString(): string } | string | number | null | undefined
): Decimal {
  if (val === null || val === undefined) return ZERO;
  return new Decimal(val.toString());
}

function round2(val: Decimal): Decimal {
  return val.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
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

function addDaysYmd(baseYmd: string, deltaDays: number): string {
  const baseNoon = toDhakaNoon(baseYmd);
  const shifted = new Date(baseNoon.getTime() + deltaDays * 86_400_000);
  return formatDhakaYmd(shifted);
}

function getSixMonthsEndingAt(anchorYmd: string): string[] {
  const baseYear = Number.parseInt(anchorYmd.slice(0, 4), 10);
  const baseMonthIndex = Number.parseInt(anchorYmd.slice(5, 7), 10) - 1;
  const months: string[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const total = baseYear * 12 + baseMonthIndex - offset;
    const yr = Math.floor(total / 12);
    const mo = ((total % 12) + 12) % 12;
    months.push(`${yr}-${String(mo + 1).padStart(2, "0")}`);
  }
  return months;
}

function dateInMonth(ym: string, desiredDay: number, maxYmd: string): string {
  const yr = Number.parseInt(ym.slice(0, 4), 10);
  const mo = Number.parseInt(ym.slice(5, 7), 10);
  const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const clampedDay = Math.max(1, Math.min(desiredDay, lastDay));
  const candidate = `${ym}-${String(clampedDay).padStart(2, "0")}`;
  return candidate > maxYmd ? maxYmd : candidate;
}

function parseCliArgs(argv: string[]): { anchorYmd: string; dryRun: boolean } {
  let anchorYmd = "2026-12-29";
  let dryRun = false;

  for (const arg of argv) {
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--anchor=")) {
      const candidate = arg.slice("--anchor=".length).trim();
      if (!isValidYmd(candidate)) {
        throw new Error(
          `Invalid --anchor date "${candidate}". Expected YYYY-MM-DD (e.g., --anchor=2026-12-29).`
        );
      }
      anchorYmd = candidate;
    }
  }

  return { anchorYmd, dryRun };
}

// ============================================================================
// Opening Balance & Workspace Scenario Configs
// ============================================================================

interface OpeningConfig {
  cash: string;
  bank: string;
  mfs: string;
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

interface ProjectScaleConfig {
  grantTranche: string;
  localContribution: string;
  monthlyBankExp: string;
  monthlyMfsExp: string;
  monthlyCashExp: string;
  contraCash: string;
  contraMfs: string;
  jvReclass: string;
  donorPayee: string;
  vendorPrimary: string;
  vendorMfs: string;
  staffPrefix: string;
  staffBlueprints: Array<{
    fullName: string;
    designation: string;
    phone: string;
    basicSalary: string;
    allowances: string;
    defaultDeduction: string;
    pfEnabled: boolean;
    pfRate: string;
    paymentChannel: PaymentChannel;
    bankOrMfsAccount: string;
  }>;
}

const OPENING_BY_SLUG: Record<string, OpeningConfig> = {
  general: { cash: "150000.00", bank: "1850000.00", mfs: "200000.00" },
  npf: { cash: "120000.00", bank: "2400000.00", mfs: "180000.00" },
  "danish-tv": { cash: "80000.00", bank: "1420000.00", mfs: "100000.00" },
  dfat: { cash: "100000.00", bank: "2100000.00", mfs: "150000.00" },
  "camp-14-rohingya": { cash: "75000.00", bank: "1200000.00", mfs: "125000.00" },
  "camp-15-rohingya": { cash: "65000.00", bank: "1050000.00", mfs: "85000.00" },
};

const GENERIC_PROJECT_OPENING: OpeningConfig = {
  cash: "50000.00",
  bank: "800000.00",
  mfs: "70000.00",
};

const CENTRAL_STAFF_BLUEPRINTS: ProjectScaleConfig["staffBlueprints"] = [
  {
    fullName: "Dr. Mizanur Rahman",
    designation: "Executive Director",
    phone: "+880 1711-220101",
    basicSalary: "95000.00",
    allowances: "25000.00",
    defaultDeduction: "2500.00",
    pfEnabled: true,
    pfRate: "10.00",
    paymentChannel: "BANK",
    bankOrMfsAccount: "Sonali Bank 0102-441201",
  },
  {
    fullName: "Shamima Akter",
    designation: "Finance & Grants Controller",
    phone: "+880 1711-220102",
    basicSalary: "72000.00",
    allowances: "18000.00",
    defaultDeduction: "1500.00",
    pfEnabled: true,
    pfRate: "8.00",
    paymentChannel: "BANK",
    bankOrMfsAccount: "Sonali Bank 0102-441202",
  },
  {
    fullName: "Rafiqul Islam",
    designation: "Senior Accounts Officer",
    phone: "+880 1711-220103",
    basicSalary: "52000.00",
    allowances: "12000.00",
    defaultDeduction: "1000.00",
    pfEnabled: true,
    pfRate: "5.00",
    paymentChannel: "BANK",
    bankOrMfsAccount: "DBBL 105.110.88412",
  },
  {
    fullName: "Taslima Begum",
    designation: "HR & Compliance Coordinator",
    phone: "+880 1711-220104",
    basicSalary: "46000.00",
    allowances: "10000.00",
    defaultDeduction: "500.00",
    pfEnabled: true,
    pfRate: "5.00",
    paymentChannel: "BANK",
    bankOrMfsAccount: "DBBL 105.110.88419",
  },
  {
    fullName: "Sajjad Hossain",
    designation: "Procurement & Logistics Officer",
    phone: "+880 1711-220105",
    basicSalary: "38000.00",
    allowances: "8000.00",
    defaultDeduction: "0.00",
    pfEnabled: true,
    pfRate: "10.00",
    paymentChannel: "MFS",
    bankOrMfsAccount: "bKash 01711-220105",
  },
  {
    fullName: "Abdul Halim",
    designation: "Office Support & Dispatch Assistant",
    phone: "+880 1711-220106",
    basicSalary: "22000.00",
    allowances: "4500.00",
    defaultDeduction: "0.00",
    pfEnabled: false,
    pfRate: "0.00",
    paymentChannel: "CASH",
    bankOrMfsAccount: "Head Office Cash Counter",
  },
];

const PROJECT_SCALES_BY_SLUG: Record<string, ProjectScaleConfig> = {
  npf: {
    grantTranche: "1850000.00",
    localContribution: "240000.00",
    monthlyBankExp: "420000.00",
    monthlyMfsExp: "95000.00",
    monthlyCashExp: "38000.00",
    contraCash: "120000.00",
    contraMfs: "180000.00",
    jvReclass: "45000.00",
    donorPayee: "National Primary Health Fund Secretariat",
    vendorPrimary: "Square Pharmaceuticals & Clinic Supply Ltd.",
    vendorMfs: "Dhaka-Gazipur Field Logistics Pool",
    staffPrefix: "NPF",
    staffBlueprints: [
      {
        fullName: "Dr. Farida Yasmin",
        designation: "Senior Medical Officer (Mirpur)",
        phone: "+880 1712-330201",
        basicSalary: "68000.00",
        allowances: "16000.00",
        defaultDeduction: "1000.00",
        pfEnabled: true,
        pfRate: "10.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 114.105.77201",
      },
      {
        fullName: "Mahbub Alam",
        designation: "Field Project Coordinator (Gazipur)",
        phone: "+880 1712-330202",
        basicSalary: "48000.00",
        allowances: "11000.00",
        defaultDeduction: "500.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 114.105.77209",
      },
      {
        fullName: "Roksana Parvin",
        designation: "Community Paramedic (Narayanganj)",
        phone: "+880 1712-330203",
        basicSalary: "30000.00",
        allowances: "6000.00",
        defaultDeduction: "0.00",
        pfEnabled: false,
        pfRate: "0.00",
        paymentChannel: "MFS",
        bankOrMfsAccount: "bKash 01712-330203",
      },
    ],
  },
  "danish-tv": {
    grantTranche: "1250000.00",
    localContribution: "145000.00",
    monthlyBankExp: "265000.00",
    monthlyMfsExp: "68000.00",
    monthlyCashExp: "26000.00",
    contraCash: "85000.00",
    contraMfs: "130000.00",
    jvReclass: "32000.00",
    donorPayee: "Danish TV Humanitarian Media Trust",
    vendorPrimary: "Khulna Coastal Health & Media Vendors",
    vendorMfs: "Satkhira Outreach Volunteers Stipend",
    staffPrefix: "DTV",
    staffBlueprints: [
      {
        fullName: "Anisur Rahman",
        designation: "Program Lead (Khulna Coastal)",
        phone: "+880 1713-440301",
        basicSalary: "58000.00",
        allowances: "14000.00",
        defaultDeduction: "1000.00",
        pfEnabled: true,
        pfRate: "8.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 126.101.55101",
      },
      {
        fullName: "Sultana Razia",
        designation: "Community Mobilization Officer",
        phone: "+880 1713-440302",
        basicSalary: "36000.00",
        allowances: "7500.00",
        defaultDeduction: "0.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "MFS",
        bankOrMfsAccount: "Nagad 01713-440302",
      },
    ],
  },
  dfat: {
    grantTranche: "1620000.00",
    localContribution: "190000.00",
    monthlyBankExp: "355000.00",
    monthlyMfsExp: "82000.00",
    monthlyCashExp: "34000.00",
    contraCash: "100000.00",
    contraMfs: "160000.00",
    jvReclass: "38000.00",
    donorPayee: "Australian High Commission DFAT Aid Desk",
    vendorPrimary: "Sylhet Maternal Care & Diagnostics Co.",
    vendorMfs: "Sunamganj Haor Mobile Clinic Ops",
    staffPrefix: "DFT",
    staffBlueprints: [
      {
        fullName: "Dr. Nargis Sultana",
        designation: "Maternal Health Specialist (Sylhet)",
        phone: "+880 1714-550401",
        basicSalary: "66000.00",
        allowances: "15000.00",
        defaultDeduction: "1000.00",
        pfEnabled: true,
        pfRate: "10.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 131.110.66201",
      },
      {
        fullName: "Jahirul Islam",
        designation: "Haor Field Operations Officer",
        phone: "+880 1714-550402",
        basicSalary: "42000.00",
        allowances: "9500.00",
        defaultDeduction: "500.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 131.110.66202",
      },
    ],
  },
  "camp-14-rohingya": {
    grantTranche: "1080000.00",
    localContribution: "110000.00",
    monthlyBankExp: "225000.00",
    monthlyMfsExp: "58000.00",
    monthlyCashExp: "24000.00",
    contraCash: "75000.00",
    contraMfs: "115000.00",
    jvReclass: "25000.00",
    donorPayee: "Cox's Bazar Joint Response Grant Pool",
    vendorPrimary: "Ukhiya Medical & Relief Logistics",
    vendorMfs: "Camp 14 Community Health Workers",
    staffPrefix: "C14",
    staffBlueprints: [
      {
        fullName: "Dr. Tanvir Ahmed",
        designation: "Camp 14 Health Post Medical Officer",
        phone: "+880 1815-660501",
        basicSalary: "62000.00",
        allowances: "16000.00",
        defaultDeduction: "1000.00",
        pfEnabled: true,
        pfRate: "8.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 152.104.33101",
      },
      {
        fullName: "Monira Khatun",
        designation: "Protection & Nutrition Officer",
        phone: "+880 1815-660502",
        basicSalary: "39000.00",
        allowances: "9000.00",
        defaultDeduction: "0.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "MFS",
        bankOrMfsAccount: "bKash 01815-660502",
      },
    ],
  },
  "camp-15-rohingya": {
    grantTranche: "960000.00",
    localContribution: "95000.00",
    monthlyBankExp: "198000.00",
    monthlyMfsExp: "52000.00",
    monthlyCashExp: "22000.00",
    contraCash: "70000.00",
    contraMfs: "105000.00",
    jvReclass: "22000.00",
    donorPayee: "Cox's Bazar Emergency Health Consortium",
    vendorPrimary: "Jamtoli Emergency Nutrition & Pharma",
    vendorMfs: "Camp 15 Field Support Stipend",
    staffPrefix: "C15",
    staffBlueprints: [
      {
        fullName: "Dr. Rubina Akter",
        designation: "Camp 15 Primary Health Officer",
        phone: "+880 1816-770601",
        basicSalary: "60000.00",
        allowances: "15000.00",
        defaultDeduction: "500.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 152.104.44201",
      },
      {
        fullName: "Saiful Islam",
        designation: "Camp 15 Logistics & Distribution Lead",
        phone: "+880 1816-770602",
        basicSalary: "35000.00",
        allowances: "8000.00",
        defaultDeduction: "0.00",
        pfEnabled: false,
        pfRate: "0.00",
        paymentChannel: "MFS",
        bankOrMfsAccount: "Nagad 01816-770602",
      },
    ],
  },
};

function getProjectScale(slug: string, code: string, name: string): ProjectScaleConfig {
  const known = PROJECT_SCALES_BY_SLUG[slug];
  if (known) return known;
  const prefix =
    code
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4) || "PRJ";
  return {
    grantTranche: "820000.00",
    localContribution: "85000.00",
    monthlyBankExp: "175000.00",
    monthlyMfsExp: "45000.00",
    monthlyCashExp: "18000.00",
    contraCash: "60000.00",
    contraMfs: "90000.00",
    jvReclass: "18000.00",
    donorPayee: `${name} Grant Partner`,
    vendorPrimary: `${name} Program Supplies Vendor`,
    vendorMfs: `${name} Field Mobilization Team`,
    staffPrefix: prefix,
    staffBlueprints: [
      {
        fullName: `${name} Field Coordinator`,
        designation: "Project Coordinator",
        phone: "+880 1719-880901",
        basicSalary: "48000.00",
        allowances: "10000.00",
        defaultDeduction: "500.00",
        pfEnabled: true,
        pfRate: "5.00",
        paymentChannel: "BANK",
        bankOrMfsAccount: "DBBL 140.101.90101",
      },
      {
        fullName: `${name} Field Assistant`,
        designation: "Community Field Officer",
        phone: "+880 1719-880902",
        basicSalary: "30000.00",
        allowances: "6000.00",
        defaultDeduction: "0.00",
        pfEnabled: false,
        pfRate: "0.00",
        paymentChannel: "MFS",
        bankOrMfsAccount: "bKash 01719-880902",
      },
    ],
  };
}

// ============================================================================
// Workspace Context & Voucher Helper
// ============================================================================

interface WorkspaceContext {
  id: string;
  code: string;
  slug: string;
  name: string;
  isGeneral: boolean;
  headsByCode: Map<string, { id: string; code: string; name: string }>;
  cashTreasury: { id: string; accountHeadId: string; name: string; institution: string };
  bankTreasury: { id: string; accountHeadId: string; name: string; institution: string };
  mfsTreasury: { id: string; accountHeadId: string; name: string; institution: string };
}

class VoucherNoAllocator {
  private readonly nextSeqByPrefix = new Map<string, number>();

  async next(
    projectCode: string,
    isGeneral: boolean,
    mode: VoucherMode,
    dateYmd: string
  ): Promise<string> {
    const shortCode = isGeneral
      ? "GEN"
      : projectCode
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, "")
          .slice(0, 14) || "PRJ";
    const year = dateYmd.slice(0, 4);
    const prefix = `${shortCode}-${mode}-${year}-`;

    let seq = this.nextSeqByPrefix.get(prefix);
    if (seq === undefined) {
      const latest = await prisma.voucher.findFirst({
        where: { voucherNo: { startsWith: prefix } },
        orderBy: { voucherNo: "desc" },
        select: { voucherNo: true },
      });
      seq = 1;
      if (latest) {
        const suffix = latest.voucherNo.slice(prefix.length);
        const parsed = Number.parseInt(suffix, 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          seq = parsed + 1;
        }
      }
    }

    this.nextSeqByPrefix.set(prefix, seq + 1);
    return `${prefix}${String(seq).padStart(4, "0")}`;
  }
}

interface SeedVoucherInput {
  ws: WorkspaceContext;
  dateYmd: string;
  mode: VoucherMode;
  channel: PaymentChannel;
  treasuryAccountId?: string | null;
  counterTreasuryAccountId?: string | null;
  payeeOrSource?: string | null;
  narration: string;
  mfsProvider?: string | null;
  mfsTrxId?: string | null;
  status: VoucherStatus;
  createdById: string;
  approvedById?: string | null;
  lines: Array<{
    accountHeadId: string;
    debit: string;
    credit: string;
    lineMemo?: string | null;
  }>;
  cheque?: {
    chequeNo: string;
    chequeDateYmd?: string;
    payeeName: string;
    bankName: string;
    status: ChequeStatus;
    clearedAtYmd?: string | null;
    remarks?: string | null;
  } | null;
}

async function insertBalancedDemoVoucher(
  ids: IdCounter,
  vno: VoucherNoAllocator,
  input: SeedVoucherInput
): Promise<{ id: string; voucherNo: string; totalAmount: string }> {
  let totalDr = ZERO;
  let totalCr = ZERO;

  const normalizedLines = input.lines.map((line) => {
    const dr = round2(d(line.debit));
    const cr = round2(d(line.credit));
    if (dr.isNegative() || cr.isNegative()) {
      throw new Error(`Negative voucher line in "${input.narration}"`);
    }
    if ((dr.gt(0) && cr.gt(0)) || (dr.isZero() && cr.isZero())) {
      throw new Error(`Line must have Dr XOR Cr in "${input.narration}"`);
    }
    totalDr = totalDr.plus(dr);
    totalCr = totalCr.plus(cr);
    return {
      id: ids.next("vln"),
      accountHeadId: line.accountHeadId,
      debit: dr.toFixed(2),
      credit: cr.toFixed(2),
      lineMemo: line.lineMemo ?? null,
    };
  });

  if (totalDr.lte(0) || !totalDr.equals(totalCr)) {
    throw new Error(
      `Unbalanced demo voucher "${input.narration}": Dr ${totalDr.toFixed(2)} !== Cr ${totalCr.toFixed(2)}`
    );
  }

  const voucherId = ids.next("vch");
  const voucherNo = await vno.next(
    input.ws.code,
    input.ws.isGeneral,
    input.mode,
    input.dateYmd
  );
  const totalAmount = totalDr.toFixed(2);
  const voucherDate = toDhakaNoon(input.dateYmd);
  const approvedAt =
    input.status === "APPROVED"
      ? toDhakaNoon(input.dateYmd)
      : null;

  await prisma.$transaction(async (tx) => {
    await tx.voucher.create({
      data: {
        id: voucherId,
        voucherNo,
        projectId: input.ws.id,
        voucherDate,
        mode: input.mode,
        channel: input.channel,
        treasuryAccountId: input.treasuryAccountId ?? null,
        counterTreasuryAccountId: input.counterTreasuryAccountId ?? null,
        totalAmount,
        payeeOrSource: input.payeeOrSource ?? null,
        narration: input.narration.slice(0, 500),
        mfsProvider: input.channel === "MFS" ? input.mfsProvider ?? "bKash" : null,
        mfsTrxId: input.channel === "MFS" ? input.mfsTrxId ?? null : null,
        status: input.status,
        createdById: input.createdById,
        approvedById: input.status === "APPROVED" ? (input.approvedById ?? input.createdById) : null,
        approvedAt,
        lines: {
          create: normalizedLines,
        },
      },
    });

    if (input.cheque && input.treasuryAccountId) {
      const chqYmd = input.cheque.chequeDateYmd ?? input.dateYmd;
      await tx.chequeRecord.create({
        data: {
          id: ids.next("chq"),
          voucherId,
          projectId: input.ws.id,
          treasuryAccountId: input.treasuryAccountId,
          chequeNo: input.cheque.chequeNo,
          chequeDate: toDhakaNoon(chqYmd),
          payeeName: input.cheque.payeeName.slice(0, 160),
          bankName: input.cheque.bankName.slice(0, 120),
          amount: totalAmount,
          status: input.cheque.status,
          clearedAt: input.cheque.clearedAtYmd
            ? toDhakaNoon(input.cheque.clearedAtYmd)
            : null,
          remarks: input.cheque.remarks ?? null,
        },
      });
    }
  }, TX_OPTIONS);

  return { id: voucherId, voucherNo, totalAmount };
}

// ============================================================================
// Self-Verification Engine (Reads Back Live DB and Enforces All 5 Invariants)
// ============================================================================

async function verifySeededIntegrity(workspaces: WorkspaceContext[]): Promise<void> {
  console.log("\nRunning Post-Seed Accounting Integrity Assertions...");

  // 1. Verify every cdemo voucher satisfies Sum(Dr) === Sum(Cr) === totalAmount
  const demoVouchers = await prisma.voucher.findMany({
    where: { id: { startsWith: DEMO_PREFIX } },
    select: {
      id: true,
      voucherNo: true,
      totalAmount: true,
      lines: { select: { debit: true, credit: true } },
    },
  });

  for (const v of demoVouchers) {
    let sumDr = ZERO;
    let sumCr = ZERO;
    for (const l of v.lines) {
      sumDr = sumDr.plus(d(l.debit));
      sumCr = sumCr.plus(d(l.credit));
    }
    const headerAmt = d(v.totalAmount);
    if (!sumDr.equals(sumCr) || !sumDr.equals(headerAmt)) {
      throw new Error(
        `ASSERTION FAILED [Voucher ${v.voucherNo}]: Dr=${sumDr.toFixed(2)}, Cr=${sumCr.toFixed(2)}, totalAmount=${headerAmt.toFixed(2)}`
      );
    }
  }
  console.log(
    `  ✔ Assertion 1: All ${demoVouchers.length} demo vouchers satisfy exact Dr = Cr = totalAmount.`
  );

  // 2, 3, 4. Per-workspace Trial Balance, Cashbook-vs-Ledger Parity & PF Sub-Ledger Parity
  for (const ws of workspaces) {
    const [heads, approvedLines, treasuries, approvedCashVouchers, pfTxRows] =
      await Promise.all([
        prisma.accountHead.findMany({
          where: { projectId: ws.id },
          select: {
            id: true,
            code: true,
            category: true,
            subType: true,
            openingBalance: true,
            openingType: true,
          },
        }),
        prisma.voucherLine.findMany({
          where: { voucher: { projectId: ws.id, status: "APPROVED" } },
          select: { accountHeadId: true, debit: true, credit: true },
        }),
        prisma.treasuryAccount.findMany({
          where: { projectId: ws.id, isActive: true },
          select: {
            id: true,
            channel: true,
            accountHeadId: true,
            openingBalance: true,
          },
        }),
        prisma.voucher.findMany({
          where: {
            projectId: ws.id,
            status: "APPROVED",
            mode: { in: ["RV", "PV", "CV"] },
          },
          select: {
            mode: true,
            totalAmount: true,
            treasuryAccount: { select: { channel: true, accountHeadId: true } },
            counterTreasuryAccount: {
              select: { channel: true, accountHeadId: true },
            },
            lines: { select: { accountHeadId: true, debit: true, credit: true } },
          },
        }),
        prisma.providentFundTransaction.findMany({
          where: { projectId: ws.id },
          select: { type: true, amount: true },
        }),
      ]);

    const lineAgg = new Map<string, { dr: Decimal; cr: Decimal }>();
    for (const l of approvedLines) {
      const prev = lineAgg.get(l.accountHeadId) ?? { dr: ZERO, cr: ZERO };
      prev.dr = prev.dr.plus(d(l.debit));
      prev.cr = prev.cr.plus(d(l.credit));
      lineAgg.set(l.accountHeadId, prev);
    }

    let openDr = ZERO;
    let openCr = ZERO;
    let perDr = ZERO;
    let perCr = ZERO;
    let closeDr = ZERO;
    let closeCr = ZERO;

    const ledgerClosingSignedDrById = new Map<string, Decimal>();
    const ledgerClosingSignedDrByCode = new Map<string, Decimal>();

    for (const h of heads) {
      const ob = d(h.openingBalance);
      const hOpenDr = h.openingType === "DEBIT" ? ob : ZERO;
      const hOpenCr = h.openingType === "CREDIT" ? ob : ZERO;
      const mv = lineAgg.get(h.id) ?? { dr: ZERO, cr: ZERO };
      const netCloseDr = hOpenDr.minus(hOpenCr).plus(mv.dr).minus(mv.cr);
      ledgerClosingSignedDrById.set(h.id, netCloseDr);
      ledgerClosingSignedDrByCode.set(h.code, netCloseDr);

      openDr = openDr.plus(hOpenDr);
      openCr = openCr.plus(hOpenCr);
      perDr = perDr.plus(mv.dr);
      perCr = perCr.plus(mv.cr);
      if (netCloseDr.gt(0)) closeDr = closeDr.plus(netCloseDr);
      else if (netCloseDr.lt(0)) closeCr = closeCr.plus(netCloseDr.abs());
    }

    if (!openDr.equals(openCr) || !perDr.equals(perCr) || !closeDr.equals(closeCr)) {
      throw new Error(
        `ASSERTION FAILED [Trial Balance ${ws.code}]: Open(${openDr.toFixed(2)} vs ${openCr.toFixed(2)}), Period(${perDr.toFixed(2)} vs ${perCr.toFixed(2)}), Close(${closeDr.toFixed(2)} vs ${closeCr.toFixed(2)})`
      );
    }

    // Cashbook closing using exact Treasury head line flow
    const cb = { CASH: ZERO, BANK: ZERO, MFS: ZERO };
    for (const t of treasuries) {
      const ch = t.channel === "BANK" || t.channel === "MFS" ? t.channel : "CASH";
      cb[ch] = cb[ch].plus(d(t.openingBalance));
    }
    for (const v of approvedCashVouchers) {
      const raw = d(v.totalAmount);
      if (v.mode === "RV" && v.treasuryAccount) {
        const ch =
          v.treasuryAccount.channel === "BANK" ||
          v.treasuryAccount.channel === "MFS"
            ? v.treasuryAccount.channel
            : "CASH";
        const matched = v.lines
          .filter((l) => l.accountHeadId === v.treasuryAccount?.accountHeadId)
          .reduce((acc, l) => acc.plus(d(l.debit)), ZERO);
        cb[ch] = cb[ch].plus(matched.gt(0) ? matched : raw);
      } else if (v.mode === "PV" && v.treasuryAccount) {
        const ch =
          v.treasuryAccount.channel === "BANK" ||
          v.treasuryAccount.channel === "MFS"
            ? v.treasuryAccount.channel
            : "CASH";
        const matched = v.lines
          .filter((l) => l.accountHeadId === v.treasuryAccount?.accountHeadId)
          .reduce((acc, l) => acc.plus(d(l.credit)), ZERO);
        cb[ch] = cb[ch].minus(matched.gt(0) ? matched : raw);
      } else if (v.mode === "CV" && v.treasuryAccount && v.counterTreasuryAccount) {
        const src =
          v.treasuryAccount.channel === "BANK" ||
          v.treasuryAccount.channel === "MFS"
            ? v.treasuryAccount.channel
            : "CASH";
        const dst =
          v.counterTreasuryAccount.channel === "BANK" ||
          v.counterTreasuryAccount.channel === "MFS"
            ? v.counterTreasuryAccount.channel
            : "CASH";
        cb[src] = cb[src].minus(raw);
        cb[dst] = cb[dst].plus(raw);
      }
    }

    const headIdsByChannel = {
      CASH: new Set<string>(),
      BANK: new Set<string>(),
      MFS: new Set<string>(),
    };
    for (const t of treasuries) {
      const ch = t.channel === "BANK" || t.channel === "MFS" ? t.channel : "CASH";
      headIdsByChannel[ch].add(t.accountHeadId);
    }
    const sumChannelLedger = (idsSet: Set<string>) =>
      Array.from(idsSet).reduce(
        (acc, hid) => acc.plus(ledgerClosingSignedDrById.get(hid) ?? ZERO),
        ZERO
      );

    const lCash = sumChannelLedger(headIdsByChannel.CASH);
    const lBank = sumChannelLedger(headIdsByChannel.BANK);
    const lMfs = sumChannelLedger(headIdsByChannel.MFS);

    if (!cb.CASH.equals(lCash) || !cb.BANK.equals(lBank) || !cb.MFS.equals(lMfs)) {
      throw new Error(
        `ASSERTION FAILED [Cashbook vs Ledger ${ws.code}]: CASH(${cb.CASH.toFixed(2)} vs ${lCash.toFixed(2)}), BANK(${cb.BANK.toFixed(2)} vs ${lBank.toFixed(2)}), MFS(${cb.MFS.toFixed(2)} vs ${lMfs.toFixed(2)})`
      );
    }

    // PF sub-ledger vs GL 2020 Credit closing balance
    let pfSubLedger = ZERO;
    for (const tx of pfTxRows) {
      const amt = d(tx.amount);
      pfSubLedger =
        tx.type === "WITHDRAWAL"
          ? pfSubLedger.minus(amt)
          : pfSubLedger.plus(amt);
    }
    const gl2020CreditClosing = (
      ledgerClosingSignedDrByCode.get("2020") ?? ZERO
    ).negated();
    if (!pfSubLedger.equals(gl2020CreditClosing)) {
      throw new Error(
        `ASSERTION FAILED [PF Parity ${ws.code}]: pf_transactions=${pfSubLedger.toFixed(2)} vs GL2020=${gl2020CreditClosing.toFixed(2)}`
      );
    }
  }
  console.log(
    `  ✔ Assertions 2–4: Trial Balance (Dr=Cr), Cashbook=Ledger (1010/1020/1030 incl. 3-line Payroll PVs), and PF=GL2020 verified across all ${workspaces.length} active workspace(s).`
  );

  // 5. CIS Central Loan Sub-Ledger vs GL 2010 Parity & Zero BANK_LOAN in INCOME
  const generalWs = workspaces.find((w) => w.isGeneral);
  if (generalWs) {
    const [loans, loanHead, loanLines, misclassifiedLoanHeads] =
      await Promise.all([
        prisma.loanRecord.findMany({
          where: { projectId: generalWs.id },
          select: {
            principalAmount: true,
            repayments: { select: { principalPaid: true } },
          },
        }),
        prisma.accountHead.findUnique({
          where: { projectId_code: { projectId: generalWs.id, code: "2010" } },
          select: { id: true, openingBalance: true, openingType: true },
        }),
        prisma.voucherLine.findMany({
          where: {
            accountHead: { projectId: generalWs.id, code: "2010" },
            voucher: { projectId: generalWs.id, status: "APPROVED" },
          },
          select: { debit: true, credit: true },
        }),
        prisma.accountHead.count({
          where: { category: "INCOME", subType: "BANK_LOAN" },
        }),
      ]);

    if (misclassifiedLoanHeads > 0) {
      throw new Error(
        `ASSERTION FAILED: Found ${misclassifiedLoanHeads} BANK_LOAN head(s) classified as INCOME.`
      );
    }

    let subLedgerPrincipal = ZERO;
    for (const loan of loans) {
      const repaidPrincipal = loan.repayments.reduce(
        (acc, r) => acc.plus(d(r.principalPaid)),
        ZERO
      );
      subLedgerPrincipal = subLedgerPrincipal.plus(
        Decimal.max(ZERO, d(loan.principalAmount).minus(repaidPrincipal))
      );
    }

    let gl2010Balance = loanHead
      ? loanHead.openingType === "CREDIT"
        ? d(loanHead.openingBalance)
        : d(loanHead.openingBalance).negated()
      : ZERO;
    for (const l of loanLines) {
      gl2010Balance = gl2010Balance.plus(d(l.credit).minus(d(l.debit)));
    }

    if (!subLedgerPrincipal.equals(gl2010Balance)) {
      throw new Error(
        `ASSERTION FAILED [Loan Parity CIS Central]: Loan Sub-Ledger Principal=${subLedgerPrincipal.toFixed(2)} vs GL2010=${gl2010Balance.toFixed(2)}`
      );
    }
    console.log(
      `  ✔ Assertion 5: CIS Central Loan Principal (${subLedgerPrincipal.toFixed(2)}) === GL 2010 Credit Balance, zero loans in Income.`
    );
  }
}

// ============================================================================
// Main Orchestrator
// ============================================================================

async function main(): Promise<void> {
  const { anchorYmd, dryRun } = parseCliArgs(process.argv.slice(2));
  const months = getSixMonthsEndingAt(anchorYmd); // e.g. ["2026-07", ..., "2026-12"]
  const [m0, m1, m2, m3, m4, m5] = months;

  console.log("==============================================================");
  console.log("  CIS Accounts — Reversible Balanced FY 2026-27 Demo Seeder");
  console.log(`  Anchor Date: ${anchorYmd} | 6-Month Window: ${m0} .. ${m5}`);
  console.log(`  Mode: ${dryRun ? "DRY RUN (no database writes)" : "LIVE WRITE"}`);
  console.log("==============================================================\n");

  // 1. Idempotency Guard
  const [existingMarker, existingDemoVouchers, existingDemoStaff] =
    await Promise.all([
      prisma.auditLog.findUnique({
        where: { id: DEMO_MARKER_AUDIT_ID },
        select: { id: true, createdAt: true },
      }),
      prisma.voucher.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
      prisma.staffMember.count({ where: { id: { startsWith: DEMO_PREFIX } } }),
    ]);

  if (existingMarker) {
    console.log(
      `Demo data is already seeded (marker ${DEMO_MARKER_AUDIT_ID}, created ${existingMarker.createdAt.toISOString()}).`
    );
    console.log(
      "Run `npx tsx prisma/cleanup-demo.ts` first if you want to re-seed cleanly."
    );
    return;
  }

  if (existingDemoVouchers > 0 || existingDemoStaff > 0) {
    throw new Error(
      `Partial demo records detected (vouchers=${existingDemoVouchers}, staff=${existingDemoStaff}) without completion marker. Run \`npx tsx prisma/cleanup-demo.ts\` first to clean up cleanly.`
    );
  }

  // 2. Discover Active Workspaces & Users
  const activeProjects = await prisma.project.findMany({
    where: { isActive: true },
    orderBy: [{ isGeneral: "desc" }, { createdAt: "asc" }, { name: "asc" }],
    select: {
      id: true,
      code: true,
      slug: true,
      name: true,
      isGeneral: true,
    },
  });

  const generalProject = activeProjects.find((p) => p.isGeneral);
  if (!generalProject) {
    throw new Error(
      "No active CIS Central (isGeneral=true) workspace found. Run `npx prisma db seed` first."
    );
  }

  const users = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      name: true,
      role: { select: { slug: true } },
    },
  });
  if (users.length === 0) {
    throw new Error("No active users found. Run `npx prisma db seed` first.");
  }

  const findUser = (email: string, roleSlug?: string) =>
    users.find((u) => u.email === email) ??
    (roleSlug ? users.find((u) => u.role.slug === roleSlug) : undefined) ??
    users[0];

  const adminUser = findUser("admin@cis-bd.org", "admin");
  const managerUser = findUser("manager@cis-bd.org", "accounts-manager");
  const projectMakerUser = findUser(
    "npf.accountant@cis-bd.org",
    "project-accountant"
  );
  const hrMakerUser = findUser("hr@cis-bd.org", "hr-admin-officer");

  const pickDistinctApprover = (makerId: string): string => {
    if (adminUser.id !== makerId) return adminUser.id;
    if (managerUser.id !== makerId) return managerUser.id;
    const alt = users.find((u) => u.id !== makerId);
    return alt ? alt.id : makerId;
  };

  console.log(
    `Discovered ${activeProjects.length} active workspace(s): ${activeProjects
      .map((p) => (p.isGeneral ? "CIS Central (general)" : `${p.name} (${p.slug})`))
      .join(", ")}`
  );

  if (dryRun) {
    console.log("\n[DRY RUN] Planned demo opening balances:");
    for (const p of activeProjects) {
      const ob = OPENING_BY_SLUG[p.slug] ?? GENERIC_PROJECT_OPENING;
      const total = d(ob.cash).plus(ob.bank).plus(ob.mfs);
      console.log(
        `  • ${p.isGeneral ? "CIS Central" : p.name}: Cash ${ob.cash} + Bank ${ob.bank} + MFS ${ob.mfs} = Reserves Cr ${total.toFixed(2)}`
      );
    }
    console.log(
      "\n[DRY RUN] Would seed Jul–Dec vouchers/cheques, 4 CIS Central advances, 2 institutional loans, staff + paid/open payroll runs with Employee-Only PF, 1 PF withdrawal, and run 5 post-seed integrity assertions."
    );
    return;
  }

  const ids = new IdCounter({ aud: 1 }); // aud:1 reserved for DEMO_MARKER_AUDIT_ID
  const vno = new VoucherNoAllocator();

  // 3. Ensure Accounting Defaults + Create Optional Non-System Sub-Heads + Apply Opening Deltas
  const workspaces: WorkspaceContext[] = [];
  const openingDeltasByWorkspace: WorkspaceOpeningDeltaRecord[] = [];
  let customHeadsCreated = 0;

  for (const proj of activeProjects) {
    await seedProjectAccountingDefaults(prisma, {
      projectId: proj.id,
      projectCode: proj.code,
      projectName: proj.name,
      isGeneral: proj.isGeneral,
    });
    await ensureWorkspacePfHead(prisma, proj.id);
    if (proj.isGeneral) {
      await ensureGeneralInterestHead(prisma, proj.id);
    }

    // Add realistic non-system demo sub-heads (skips if code already exists)
    const customBlueprints: Array<{
      code: string;
      name: string;
      category: AccountCategory;
      subType: AccountSubType;
      openingType: EntrySide;
    }> = proj.isGeneral
      ? [
          {
            code: "5040",
            name: "Head Office Rent & Utilities",
            category: "EXPENSE",
            subType: "ADMIN_EXPENSE",
            openingType: "DEBIT",
          },
          {
            code: "5050",
            name: "Office Supplies & IT Infrastructure",
            category: "EXPENSE",
            subType: "ADMIN_EXPENSE",
            openingType: "DEBIT",
          },
          {
            code: "5060",
            name: "Audit, Legal & NGOAB Compliance Fees",
            category: "EXPENSE",
            subType: "ADMIN_EXPENSE",
            openingType: "DEBIT",
          },
        ]
      : [
          {
            code: "4020",
            name: "Local Donor & Community Contributions",
            category: "INCOME",
            subType: "GENERAL_INCOME",
            openingType: "CREDIT",
          },
          {
            code: "5040",
            name: "Clinic & Center Operational Utilities",
            category: "EXPENSE",
            subType: "PROJECT_EXPENSE",
            openingType: "DEBIT",
          },
          {
            code: "5050",
            name: "Medical Supplies & Field Materials",
            category: "EXPENSE",
            subType: "PROJECT_EXPENSE",
            openingType: "DEBIT",
          },
          {
            code: "5060",
            name: "Training & Community Outreach",
            category: "EXPENSE",
            subType: "PROJECT_EXPENSE",
            openingType: "DEBIT",
          },
        ];

    for (const bp of customBlueprints) {
      const existing = await prisma.accountHead.findUnique({
        where: { projectId_code: { projectId: proj.id, code: bp.code } },
        select: { id: true },
      });
      if (!existing) {
        await prisma.accountHead.create({
          data: {
            id: ids.next("head"),
            projectId: proj.id,
            code: bp.code,
            name: bp.name,
            category: bp.category,
            subType: bp.subType,
            openingBalance: "0.00",
            openingType: bp.openingType,
            isSystem: false,
            isActive: true,
          },
        });
        customHeadsCreated++;
      }
    }

    const [heads, treasuries] = await Promise.all([
      prisma.accountHead.findMany({
        where: { projectId: proj.id },
        select: { id: true, code: true, name: true, openingBalance: true, openingType: true },
      }),
      prisma.treasuryAccount.findMany({
        where: { projectId: proj.id, isActive: true },
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          channel: true,
          accountHeadId: true,
          institution: true,
          accountNumber: true,
          openingBalance: true,
        },
      }),
    ]);

    const headsByCode = new Map<string, { id: string; code: string; name: string }>();
    for (const h of heads) {
      headsByCode.set(h.code, { id: h.id, code: h.code, name: h.name });
    }

    const pickTreasury = (channel: PaymentChannel) => {
      const list = treasuries.filter((t) => t.channel === channel);
      const preferred = list.find((t) => t.code.endsWith("-01")) ?? list[0];
      if (!preferred) {
        throw new Error(
          `Missing active ${channel} TreasuryAccount for workspace ${proj.code}.`
        );
      }
      return preferred;
    };

    const cashAcc = pickTreasury("CASH");
    const bankAcc = pickTreasury("BANK");
    const mfsAcc = pickTreasury("MFS");
    const reserveHead = heads.find((h) => h.code === "3010");
    if (!reserveHead) {
      throw new Error(`Missing 3010 AccountHead in workspace ${proj.code}.`);
    }

    // Apply balanced incremental opening balances (small per-workspace transaction)
    const obCfg = OPENING_BY_SLUG[proj.slug] ?? GENERIC_PROJECT_OPENING;
    const cashDelta = d(obCfg.cash);
    const bankDelta = d(obCfg.bank);
    const mfsDelta = d(obCfg.mfs);
    const totalDelta = cashDelta.plus(bankDelta).plus(mfsDelta);
    const linkedHeadIds = Array.from(
      new Set([cashAcc.accountHeadId, bankAcc.accountHeadId, mfsAcc.accountHeadId])
    );

    await prisma.$transaction(async (tx) => {
      await tx.treasuryAccount.update({
        where: { id: cashAcc.id },
        data: {
          openingBalance: d(cashAcc.openingBalance).plus(cashDelta).toFixed(2),
          accountNumber: cashAcc.accountNumber ?? `${proj.code}-VAULT-01`,
        },
      });
      await tx.treasuryAccount.update({
        where: { id: bankAcc.id },
        data: {
          openingBalance: d(bankAcc.openingBalance).plus(bankDelta).toFixed(2),
          accountNumber:
            bankAcc.accountNumber ??
            (proj.isGeneral
              ? "0102-0200048192"
              : `105.110.${String(104200 + workspaces.length * 137)}`),
        },
      });
      await tx.treasuryAccount.update({
        where: { id: mfsAcc.id },
        data: {
          openingBalance: d(mfsAcc.openingBalance).plus(mfsDelta).toFixed(2),
          accountNumber:
            mfsAcc.accountNumber ??
            `01711-${String(880100 + workspaces.length * 11)}`,
        },
      });

      // Exact syncAccountHeadOpeningFromTreasury parity
      for (const headId of linkedHeadIds) {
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

      const freshReserve = await tx.accountHead.findUniqueOrThrow({
        where: { id: reserveHead.id },
        select: { openingBalance: true, openingType: true },
      });
      const nextReserve = applySignedCreditDelta(
        d(freshReserve.openingBalance),
        freshReserve.openingType,
        totalDelta
      );
      await tx.accountHead.update({
        where: { id: reserveHead.id },
        data: nextReserve,
      });
    }, TX_OPTIONS);

    openingDeltasByWorkspace.push({
      projectId: proj.id,
      projectSlug: proj.slug,
      projectCode: proj.code,
      cashAccountId: cashAcc.id,
      cashDelta: cashDelta.toFixed(2),
      bankAccountId: bankAcc.id,
      bankDelta: bankDelta.toFixed(2),
      mfsAccountId: mfsAcc.id,
      mfsDelta: mfsDelta.toFixed(2),
      linkedHeadIds,
      reserveHeadId: reserveHead.id,
      totalReserveCreditDelta: totalDelta.toFixed(2),
    });

    workspaces.push({
      id: proj.id,
      code: proj.code,
      slug: proj.slug,
      name: proj.name,
      isGeneral: proj.isGeneral,
      headsByCode,
      cashTreasury: {
        id: cashAcc.id,
        accountHeadId: cashAcc.accountHeadId,
        name: cashAcc.name,
        institution: cashAcc.institution ?? "CIS Cash Vault",
      },
      bankTreasury: {
        id: bankAcc.id,
        accountHeadId: bankAcc.accountHeadId,
        name: bankAcc.name,
        institution: bankAcc.institution ?? "Bank",
      },
      mfsTreasury: {
        id: mfsAcc.id,
        accountHeadId: mfsAcc.accountHeadId,
        name: mfsAcc.name,
        institution: mfsAcc.institution ?? "bKash",
      },
    });
  }

  console.log(
    `  ✔ Provisioned defaults, ${customHeadsCreated} custom sub-head(s), and balanced Opening Balances across ${workspaces.length} workspace(s).`
  );

  // Immediately persist reversible opening-balance marker? Wait — save marker at the end after full seed,
  // OR save marker right after opening balances so if a later step fails over WAN, cleanup-demo.ts can revert cleanly!
  // Saving the marker right after opening balances (and updating counts at end) guarantees safe recovery on WAN interrupts!
  await prisma.auditLog.create({
    data: {
      id: DEMO_MARKER_AUDIT_ID,
      userId: adminUser.id,
      projectId: generalProject.id,
      action: "DEMO_DATA_SEEDED",
      entityType: "System",
      entityId: DEMO_MARKER_AUDIT_ID,
      metadata: {
        status: "IN_PROGRESS",
        anchorYmd,
        months,
        openingDeltasByWorkspace,
      } as unknown as Prisma.InputJsonValue,
      ipAddress: "127.0.0.1",
      userAgent: "prisma/seed-demo.ts",
    },
  });

  const headId = (ws: WorkspaceContext, code: string): string => {
    const found = ws.headsByCode.get(code);
    if (!found) {
      throw new Error(`AccountHead ${code} not found in workspace ${ws.code}.`);
    }
    return found.id;
  };

  let chequeSeq = 41001;
  let mfsSeq = 820100;
  const nextChequeNo = (prefix: string) => `${prefix}-${++chequeSeq}`;
  const nextMfsTrx = (provider: string) =>
    `${provider.slice(0, 2).toUpperCase()}26${++mfsSeq}BD`;

  const centralWs = workspaces.find((w) => w.isGeneral)!;
  const nonGeneralWorkspaces = workspaces.filter((w) => !w.isGeneral);

  // ==========================================================================
  // 4. Seed Core 6-Month Vouchers & Cheques — CIS Central
  // ==========================================================================
  const centralMaker = managerUser.id;
  const centralApprover = pickDistinctApprover(centralMaker);

  // Two unrestricted administrative overhead income receipts (Jul & Oct)
  for (const [idx, ym] of [m0, m3].entries()) {
    await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: dateInMonth(ym, 6, anchorYmd),
      mode: "RV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "CIS Unrestricted Overhead & Institutional Contribution",
      narration: `FY 2026-27 Central Administrative Overhead Allocation Tranche #${idx + 1}`,
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        {
          accountHeadId: centralWs.bankTreasury.accountHeadId,
          debit: "650000.00",
          credit: "0.00",
          lineMemo: "Bank deposit — Head Office overhead allocation",
        },
        {
          accountHeadId: headId(centralWs, "4010"),
          debit: "0.00",
          credit: "650000.00",
          lineMemo: "Unrestricted General Income",
        },
      ],
    });
  }

  // Monthly CIS Central Head Office Expenses (Jul–Dec)
  for (let i = 0; i < months.length; i++) {
    const ym = months[i];
    const isLastMonth = i === months.length - 1;
    const rentDateYmd = isLastMonth
      ? addDaysYmd(anchorYmd, -9)
      : dateInMonth(ym, 9, anchorYmd);
    const rentAmount = i % 2 === 0 ? "135000.00" : "142000.00";

    // Bank Cheque PV — Rent & Utilities (Dec cheque stays PENDING_ENCASHMENT > 3d!)
    await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: rentDateYmd,
      mode: "PV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "Dhanmondi Commercial Plaza Trust & DESCO",
      narration: `Head Office premises rent, electricity, and utility bills (${ym})`,
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        {
          accountHeadId: headId(centralWs, "5040"),
          debit: rentAmount,
          credit: "0.00",
          lineMemo: `Head Office rent & utilities (${ym})`,
        },
        {
          accountHeadId: centralWs.bankTreasury.accountHeadId,
          debit: "0.00",
          credit: rentAmount,
        },
      ],
      cheque: {
        chequeNo: nextChequeNo("SB"),
        chequeDateYmd: rentDateYmd,
        payeeName: "Dhanmondi Commercial Plaza Trust",
        bankName: centralWs.bankTreasury.institution,
        status: isLastMonth ? "PENDING_ENCASHMENT" : "CLEARED",
        clearedAtYmd: isLastMonth ? null : addDaysYmd(rentDateYmd, 2),
        remarks: isLastMonth
          ? "Awaiting landlord bank clearing"
          : "Cleared per monthly bank statement",
      },
    });

    // MFS PV — IT, Cloud & Office Supplies
    const mfsAmt = i % 2 === 0 ? "34500.00" : "29000.00";
    const provider = i % 2 === 0 ? "bKash" : "Nagad";
    await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: dateInMonth(ym, 16, anchorYmd),
      mode: "PV",
      channel: "MFS",
      treasuryAccountId: centralWs.mfsTreasury.id,
      payeeOrSource: "Star Tech & Central Office Stationery Mart",
      narration: `Head Office internet, toner, stationery, and IT maintenance (${ym})`,
      mfsProvider: provider,
      mfsTrxId: nextMfsTrx(provider),
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        {
          accountHeadId: headId(centralWs, "5050"),
          debit: mfsAmt,
          credit: "0.00",
        },
        {
          accountHeadId: centralWs.mfsTreasury.accountHeadId,
          debit: "0.00",
          credit: mfsAmt,
        },
      ],
    });

    // Cash PV — Petty Office Hospitality & Local Conveyance
    const cashAmt = "16500.00";
    await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: dateInMonth(ym, 22, anchorYmd),
      mode: "PV",
      channel: "CASH",
      treasuryAccountId: centralWs.cashTreasury.id,
      payeeOrSource: "Head Office Petty Cash Disbursement",
      narration: `Central office conveyance, courier, and meeting refreshments (${ym})`,
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        {
          accountHeadId: headId(centralWs, "5010"),
          debit: cashAmt,
          credit: "0.00",
        },
        {
          accountHeadId: centralWs.cashTreasury.accountHeadId,
          debit: "0.00",
          credit: cashAmt,
        },
      ],
    });
  }

  // CIS Central Contra (Bank -> Cash & Bank -> MFS) + JV Compliance Reclassification
  await insertBalancedDemoVoucher(ids, vno, {
    ws: centralWs,
    dateYmd: dateInMonth(m2, 11, anchorYmd),
    mode: "CV",
    channel: "BANK",
    treasuryAccountId: centralWs.bankTreasury.id,
    counterTreasuryAccountId: centralWs.cashTreasury.id,
    payeeOrSource: "Head Office Cash Vault Replenishment",
    narration: "Contra withdrawal from Sonali Bank to replenish Head Office Petty Cash",
    status: "APPROVED",
    createdById: centralMaker,
    approvedById: centralApprover,
    lines: [
      {
        accountHeadId: centralWs.cashTreasury.accountHeadId,
        debit: "100000.00",
        credit: "0.00",
        lineMemo: "Petty cash replenishment",
      },
      {
        accountHeadId: centralWs.bankTreasury.accountHeadId,
        debit: "0.00",
        credit: "100000.00",
      },
    ],
  });

  await insertBalancedDemoVoucher(ids, vno, {
    ws: centralWs,
    dateYmd: dateInMonth(m4, 12, anchorYmd),
    mode: "CV",
    channel: "BANK",
    treasuryAccountId: centralWs.bankTreasury.id,
    counterTreasuryAccountId: centralWs.mfsTreasury.id,
    payeeOrSource: "bKash Corporate Wallet Top-Up",
    narration: "Contra transfer from Sonali Bank to Head Office bKash corporate wallet",
    status: "APPROVED",
    createdById: centralMaker,
    approvedById: centralApprover,
    lines: [
      {
        accountHeadId: centralWs.mfsTreasury.accountHeadId,
        debit: "150000.00",
        credit: "0.00",
      },
      {
        accountHeadId: centralWs.bankTreasury.accountHeadId,
        debit: "0.00",
        credit: "150000.00",
      },
    ],
  });

  await insertBalancedDemoVoucher(ids, vno, {
    ws: centralWs,
    dateYmd: dateInMonth(m3, 24, anchorYmd),
    mode: "JV",
    channel: "NON_CASH",
    payeeOrSource: "NGOAB Statutory Audit Adjustment",
    narration: "Journal reclassification of NGOAB external audit filing costs to 5060",
    status: "APPROVED",
    createdById: centralMaker,
    approvedById: centralApprover,
    lines: [
      {
        accountHeadId: headId(centralWs, "5060"),
        debit: "25000.00",
        credit: "0.00",
        lineMemo: "NGOAB audit & legal compliance allocation",
      },
      {
        accountHeadId: headId(centralWs, "5050"),
        debit: "0.00",
        credit: "25000.00",
        lineMemo: "Reclassified from central supplies",
      },
    ],
  });

  // CIS Central Open Maker-Checker Queue (1 DRAFT + 1 SUBMITTED)
  await insertBalancedDemoVoucher(ids, vno, {
    ws: centralWs,
    dateYmd: addDaysYmd(anchorYmd, -2),
    mode: "PV",
    channel: "BANK",
    treasuryAccountId: centralWs.bankTreasury.id,
    payeeOrSource: "Rahman & Associates Chartered Accountants",
    narration: "Interim statutory audit consultancy installment (awaiting submission)",
    status: "DRAFT",
    createdById: centralMaker,
    lines: [
      { accountHeadId: headId(centralWs, "5060"), debit: "48000.00", credit: "0.00" },
      { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "0.00", credit: "48000.00" },
    ],
  });

  await insertBalancedDemoVoucher(ids, vno, {
    ws: centralWs,
    dateYmd: addDaysYmd(anchorYmd, -1),
    mode: "PV",
    channel: "MFS",
    treasuryAccountId: centralWs.mfsTreasury.id,
    payeeOrSource: "Dhaka Power & Fiber Broadband Services",
    narration: "Head Office backup fiber link and UPS battery replacement",
    mfsProvider: "bKash",
    mfsTrxId: nextMfsTrx("bKash"),
    status: "SUBMITTED",
    createdById: centralMaker,
    lines: [
      { accountHeadId: headId(centralWs, "5050"), debit: "22500.00", credit: "0.00" },
      { accountHeadId: centralWs.mfsTreasury.accountHeadId, debit: "0.00", credit: "22500.00" },
    ],
  });

  console.log("  ✔ Seeded CIS Central 6-month vouchers, contra/JV, pending cheque, and Maker-Checker queue.");

  // ==========================================================================
  // 5. Seed Core 6-Month Vouchers & Cheques — Every Active Project
  // ==========================================================================
  const projMaker = projectMakerUser.id;
  const projApprover = pickDistinctApprover(projMaker);

  for (let pIdx = 0; pIdx < nonGeneralWorkspaces.length; pIdx++) {
    const ws = nonGeneralWorkspaces[pIdx];
    const scale = getProjectScale(ws.slug, ws.code, ws.name);

    for (let i = 0; i < months.length; i++) {
      const ym = months[i];
      const isLastMonth = i === months.length - 1;

      // Income every month: Foreign Grant on even months (Jul/Sep/Nov), Local Contribution on odd months (Aug/Oct/Dec)
      if (i % 2 === 0) {
        await insertBalancedDemoVoucher(ids, vno, {
          ws,
          dateYmd: dateInMonth(ym, 5, anchorYmd),
          mode: "RV",
          channel: "BANK",
          treasuryAccountId: ws.bankTreasury.id,
          payeeOrSource: scale.donorPayee,
          narration: `${ws.name} donor grant disbursement installment (${ym})`,
          status: "APPROVED",
          createdById: projMaker,
          approvedById: projApprover,
          lines: [
            {
              accountHeadId: ws.bankTreasury.accountHeadId,
              debit: scale.grantTranche,
              credit: "0.00",
              lineMemo: "Wire transfer credit to project operating bank",
            },
            {
              accountHeadId: headId(ws, "4010"),
              debit: "0.00",
              credit: scale.grantTranche,
              lineMemo: `Donor Grant Income (${ym})`,
            },
          ],
        });
      } else {
        await insertBalancedDemoVoucher(ids, vno, {
          ws,
          dateYmd: dateInMonth(ym, 7, anchorYmd),
          mode: "RV",
          channel: "BANK",
          treasuryAccountId: ws.bankTreasury.id,
          payeeOrSource: `${ws.name} Co-Funding & Local Partner Contribution`,
          narration: `${ws.name} local co-funding receipt (${ym})`,
          status: "APPROVED",
          createdById: projMaker,
          approvedById: projApprover,
          lines: [
            {
              accountHeadId: ws.bankTreasury.accountHeadId,
              debit: scale.localContribution,
              credit: "0.00",
            },
            {
              accountHeadId: headId(ws, "4020"),
              debit: "0.00",
              credit: scale.localContribution,
            },
          ],
        });
      }

      // Monthly Bank Cheque Expense (First 2 projects keep Dec cheque PENDING_ENCASHMENT > 3d)
      const keepPendingCheque = isLastMonth && pIdx < 2;
      const bankExpDate = keepPendingCheque
        ? addDaysYmd(anchorYmd, -(7 - pIdx))
        : dateInMonth(ym, 12, anchorYmd);
      const bankExpHead = i % 2 === 0 ? "5050" : "5010";

      await insertBalancedDemoVoucher(ids, vno, {
        ws,
        dateYmd: bankExpDate,
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: ws.bankTreasury.id,
        payeeOrSource: scale.vendorPrimary,
        narration: `${ws.name} medical & operational procurement batch (${ym})`,
        status: "APPROVED",
        createdById: projMaker,
        approvedById: projApprover,
        lines: [
          {
            accountHeadId: headId(ws, bankExpHead),
            debit: scale.monthlyBankExp,
            credit: "0.00",
          },
          {
            accountHeadId: ws.bankTreasury.accountHeadId,
            debit: "0.00",
            credit: scale.monthlyBankExp,
          },
        ],
        cheque: {
          chequeNo: nextChequeNo("DB"),
          chequeDateYmd: bankExpDate,
          payeeName: scale.vendorPrimary,
          bankName: ws.bankTreasury.institution,
          status: keepPendingCheque ? "PENDING_ENCASHMENT" : "CLEARED",
          clearedAtYmd: keepPendingCheque ? null : addDaysYmd(bankExpDate, 2),
          remarks: keepPendingCheque
            ? "Supplier cheque presented — pending clearing"
            : "Cleared on bank statement",
        },
      });

      // Monthly MFS Field Outreach Expense
      const mfsProvider = i % 2 === 0 ? "bKash" : "Nagad";
      await insertBalancedDemoVoucher(ids, vno, {
        ws,
        dateYmd: dateInMonth(ym, 18, anchorYmd),
        mode: "PV",
        channel: "MFS",
        treasuryAccountId: ws.mfsTreasury.id,
        payeeOrSource: scale.vendorMfs,
        narration: `${ws.name} field outreach, community awareness & volunteer stipends (${ym})`,
        mfsProvider,
        mfsTrxId: nextMfsTrx(mfsProvider),
        status: "APPROVED",
        createdById: projMaker,
        approvedById: projApprover,
        lines: [
          {
            accountHeadId: headId(ws, "5060"),
            debit: scale.monthlyMfsExp,
            credit: "0.00",
          },
          {
            accountHeadId: ws.mfsTreasury.accountHeadId,
            debit: "0.00",
            credit: scale.monthlyMfsExp,
          },
        ],
      });

      // Monthly Cash Center Utilities & Local Transport
      await insertBalancedDemoVoucher(ids, vno, {
        ws,
        dateYmd: dateInMonth(ym, 23, anchorYmd),
        mode: "PV",
        channel: "CASH",
        treasuryAccountId: ws.cashTreasury.id,
        payeeOrSource: `${ws.name} Field Center Petty Cash`,
        narration: `${ws.name} center utilities, generator fuel, and local transport (${ym})`,
        status: "APPROVED",
        createdById: projMaker,
        approvedById: projApprover,
        lines: [
          {
            accountHeadId: headId(ws, "5040"),
            debit: scale.monthlyCashExp,
            credit: "0.00",
          },
          {
            accountHeadId: ws.cashTreasury.accountHeadId,
            debit: "0.00",
            credit: scale.monthlyCashExp,
          },
        ],
      });
    }

    // Contra Transfers (Bank -> Cash in Aug, Bank -> MFS in Nov)
    await insertBalancedDemoVoucher(ids, vno, {
      ws,
      dateYmd: dateInMonth(m1, 14, anchorYmd),
      mode: "CV",
      channel: "BANK",
      treasuryAccountId: ws.bankTreasury.id,
      counterTreasuryAccountId: ws.cashTreasury.id,
      payeeOrSource: `${ws.name} Petty Cash Replenishment`,
      narration: `Contra withdrawal from bank to ${ws.name} field petty cash vault`,
      status: "APPROVED",
      createdById: projMaker,
      approvedById: projApprover,
      lines: [
        { accountHeadId: ws.cashTreasury.accountHeadId, debit: scale.contraCash, credit: "0.00" },
        { accountHeadId: ws.bankTreasury.accountHeadId, debit: "0.00", credit: scale.contraCash },
      ],
    });

    await insertBalancedDemoVoucher(ids, vno, {
      ws,
      dateYmd: dateInMonth(m4, 10, anchorYmd),
      mode: "CV",
      channel: "BANK",
      treasuryAccountId: ws.bankTreasury.id,
      counterTreasuryAccountId: ws.mfsTreasury.id,
      payeeOrSource: `${ws.name} MFS Wallet Funding`,
      narration: `Contra transfer from bank to ${ws.name} bKash field disbursement wallet`,
      status: "APPROVED",
      createdById: projMaker,
      approvedById: projApprover,
      lines: [
        { accountHeadId: ws.mfsTreasury.accountHeadId, debit: scale.contraMfs, credit: "0.00" },
        { accountHeadId: ws.bankTreasury.accountHeadId, debit: "0.00", credit: scale.contraMfs },
      ],
    });

    // JV Reclassification (Oct)
    await insertBalancedDemoVoucher(ids, vno, {
      ws,
      dateYmd: dateInMonth(m3, 25, anchorYmd),
      mode: "JV",
      channel: "NON_CASH",
      payeeOrSource: "Donor Budget Line Reclassification",
      narration: `Journal adjustment aligning field training materials to 5060 (${ws.name})`,
      status: "APPROVED",
      createdById: projMaker,
      approvedById: projApprover,
      lines: [
        { accountHeadId: headId(ws, "5060"), debit: scale.jvReclass, credit: "0.00" },
        { accountHeadId: headId(ws, "5010"), debit: "0.00", credit: scale.jvReclass },
      ],
    });

    // Open Maker-Checker Queue on first 2 active projects
    if (pIdx < 2) {
      await insertBalancedDemoVoucher(ids, vno, {
        ws,
        dateYmd: addDaysYmd(anchorYmd, -2),
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: ws.bankTreasury.id,
        payeeOrSource: scale.vendorPrimary,
        narration: `${ws.name} emergency medical kit replenishment (Draft for review)`,
        status: "DRAFT",
        createdById: projMaker,
        lines: [
          { accountHeadId: headId(ws, "5050"), debit: "64000.00", credit: "0.00" },
          { accountHeadId: ws.bankTreasury.accountHeadId, debit: "0.00", credit: "64000.00" },
        ],
      });

      await insertBalancedDemoVoucher(ids, vno, {
        ws,
        dateYmd: addDaysYmd(anchorYmd, -1),
        mode: "PV",
        channel: "MFS",
        treasuryAccountId: ws.mfsTreasury.id,
        payeeOrSource: scale.vendorMfs,
        narration: `${ws.name} December community workshop facilitation (Submitted for approval)`,
        mfsProvider: "bKash",
        mfsTrxId: nextMfsTrx("bKash"),
        status: "SUBMITTED",
        createdById: projMaker,
        lines: [
          { accountHeadId: headId(ws, "5060"), debit: "31500.00", credit: "0.00" },
          { accountHeadId: ws.mfsTreasury.accountHeadId, debit: "0.00", credit: "31500.00" },
        ],
      });
    }
  }

  console.log(
    `  ✔ Seeded 6-month vouchers, contra/JV, cheques, and Maker-Checker queues across ${nonGeneralWorkspaces.length} project(s).`
  );

  // ==========================================================================
  // 6. CIS Central Advances (4 Records: PENDING, PARTIAL, SETTLED JV+RV, SETTLED JV)
  // ==========================================================================
  const advHeadId = headId(centralWs, "1100");

  // Adv 1: PENDING (45,000 Cash)
  {
    const advDateYmd = dateInMonth(m5, 10, anchorYmd);
    const v = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: advDateYmd,
      mode: "PV",
      channel: "CASH",
      treasuryAccountId: centralWs.cashTreasury.id,
      payeeOrSource: "Sajjad Hossain — Annual Procurement Travel Advance",
      narration: "Advance issued for Sylhet & Cox's Bazar regional procurement verification",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: advHeadId, debit: "45000.00", credit: "0.00" },
        { accountHeadId: centralWs.cashTreasury.accountHeadId, debit: "0.00", credit: "45000.00" },
      ],
    });
    await prisma.advanceRecord.create({
      data: {
        id: ids.next("adv"),
        projectId: centralWs.id,
        advanceDate: toDhakaNoon(advDateYmd),
        accountTitle: "Sajjad Hossain — Procurement Travel Imprest",
        purpose: "Regional field verification travel & hotel advance (Sylhet & Cox's Bazar)",
        amount: "45000.00",
        adjustedAmount: "0.00",
        status: "PENDING",
        disbursementVoucherId: v.id,
        createdById: centralMaker,
      },
    });
  }

  // Adv 2: PARTIAL (120,000 Bank -> 75,000 JV adjustment, 45,000 remaining)
  {
    const advDateYmd = dateInMonth(m4, 8, anchorYmd);
    const adjDateYmd = dateInMonth(m4, 24, anchorYmd);
    const disbV = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: advDateYmd,
      mode: "PV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "Rafiqul Islam — Annual Audit Workshop Advance",
      narration: "Advance disbursed for CIS annual finance & NGOAB workshop arrangements",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: advHeadId, debit: "120000.00", credit: "0.00" },
        { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "0.00", credit: "120000.00" },
      ],
    });
    const adjV = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: adjDateYmd,
      mode: "JV",
      channel: "NON_CASH",
      payeeOrSource: "Rafiqul Islam — Partial Bill Settlement",
      narration: "Partial bill adjustment against Annual Audit Workshop advance",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: headId(centralWs, "5010"), debit: "75000.00", credit: "0.00" },
        { accountHeadId: advHeadId, debit: "0.00", credit: "75000.00" },
      ],
    });
    const advId = ids.next("adv");
    await prisma.$transaction(async (tx) => {
      await tx.advanceRecord.create({
        data: {
          id: advId,
          projectId: centralWs.id,
          advanceDate: toDhakaNoon(advDateYmd),
          accountTitle: "Rafiqul Islam — Annual Audit Workshop",
          purpose: "Venue booking, training kits, and regional accountant travel logistics",
          amount: "120000.00",
          adjustedAmount: "75000.00",
          status: "PARTIAL",
          disbursementVoucherId: disbV.id,
          createdById: centralMaker,
        },
      });
      await tx.advanceAdjustment.create({
        data: {
          id: ids.next("adj"),
          advanceId: advId,
          adjustmentDate: toDhakaNoon(adjDateYmd),
          amount: "75000.00",
          voucherId: adjV.id,
          remarks: "Verified hotel venue & printed workshop manuals bills",
        },
      });
    }, TX_OPTIONS);
  }

  // Adv 3: SETTLED via JV (68,000) + RV Cash Refund (12,000)
  {
    const advDateYmd = dateInMonth(m2, 12, anchorYmd);
    const jvDateYmd = dateInMonth(m2, 25, anchorYmd);
    const rvDateYmd = dateInMonth(m2, 28, anchorYmd);
    const disbV = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: advDateYmd,
      mode: "PV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "Taslima Begum — Recruitment Drive Advance",
      narration: "Advance for district-level medical staff recruitment & interview logistics",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: advHeadId, debit: "80000.00", credit: "0.00" },
        { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "0.00", credit: "80000.00" },
      ],
    });
    const jvAdj = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: jvDateYmd,
      mode: "JV",
      channel: "NON_CASH",
      payeeOrSource: "Taslima Begum — Expense Bill Settlement",
      narration: "Expense adjustment for district recruitment drive vouchers",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: headId(centralWs, "5010"), debit: "68000.00", credit: "0.00" },
        { accountHeadId: advHeadId, debit: "0.00", credit: "68000.00" },
      ],
    });
    const rvRefund = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: rvDateYmd,
      mode: "RV",
      channel: "CASH",
      treasuryAccountId: centralWs.cashTreasury.id,
      payeeOrSource: "Taslima Begum — Unspent Advance Cash Refund",
      narration: "Cash refund of unspent recruitment drive advance balance",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: centralWs.cashTreasury.accountHeadId, debit: "12000.00", credit: "0.00" },
        { accountHeadId: advHeadId, debit: "0.00", credit: "12000.00" },
      ],
    });
    const advId = ids.next("adv");
    await prisma.$transaction(async (tx) => {
      await tx.advanceRecord.create({
        data: {
          id: advId,
          projectId: centralWs.id,
          advanceDate: toDhakaNoon(advDateYmd),
          accountTitle: "Taslima Begum — Regional Recruitment Drive",
          purpose: "Interview board travel & testing materials for field health staff",
          amount: "80000.00",
          adjustedAmount: "80000.00",
          status: "SETTLED",
          disbursementVoucherId: disbV.id,
          createdById: centralMaker,
        },
      });
      await tx.advanceAdjustment.createMany({
        data: [
          {
            id: ids.next("adj"),
            advanceId: advId,
            adjustmentDate: toDhakaNoon(jvDateYmd),
            amount: "68000.00",
            voucherId: jvAdj.id,
            remarks: "Submitted verified travel & venue bills",
          },
          {
            id: ids.next("adj"),
            advanceId: advId,
            adjustmentDate: toDhakaNoon(rvDateYmd),
            amount: "12000.00",
            voucherId: rvRefund.id,
            remarks: "Unspent balance refunded to Head Office Cash Vault",
          },
        ],
      });
    }, TX_OPTIONS);
  }

  // Adv 4: SETTLED via Full JV (60,000 MFS)
  {
    const advDateYmd = dateInMonth(m1, 14, anchorYmd);
    const jvDateYmd = dateInMonth(m1, 28, anchorYmd);
    const disbV = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: advDateYmd,
      mode: "PV",
      channel: "MFS",
      treasuryAccountId: centralWs.mfsTreasury.id,
      payeeOrSource: "Bengal AC & Electrical Maintenance",
      narration: "Advance to contractor for Head Office generator & AC overhaul",
      mfsProvider: "bKash",
      mfsTrxId: nextMfsTrx("bKash"),
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: advHeadId, debit: "60000.00", credit: "0.00" },
        { accountHeadId: centralWs.mfsTreasury.accountHeadId, debit: "0.00", credit: "60000.00" },
      ],
    });
    const jvAdj = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: jvDateYmd,
      mode: "JV",
      channel: "NON_CASH",
      payeeOrSource: "Bengal AC & Electrical Maintenance",
      narration: "Full final invoice settlement for Head Office generator & AC maintenance",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: headId(centralWs, "5040"), debit: "60000.00", credit: "0.00" },
        { accountHeadId: advHeadId, debit: "0.00", credit: "60000.00" },
      ],
    });
    const advId = ids.next("adv");
    await prisma.$transaction(async (tx) => {
      await tx.advanceRecord.create({
        data: {
          id: advId,
          projectId: centralWs.id,
          advanceDate: toDhakaNoon(advDateYmd),
          accountTitle: "Bengal AC & Electrical — Facility Maintenance",
          purpose: "Head Office backup generator servicing & electrical safety upgrades",
          amount: "60000.00",
          adjustedAmount: "60000.00",
          status: "SETTLED",
          disbursementVoucherId: disbV.id,
          createdById: centralMaker,
        },
      });
      await tx.advanceAdjustment.create({
        data: {
          id: ids.next("adj"),
          advanceId: advId,
          adjustmentDate: toDhakaNoon(jvDateYmd),
          amount: "60000.00",
          voucherId: jvAdj.id,
          remarks: "Final completion certificate & VAT invoice adjusted",
        },
      });
    }, TX_OPTIONS);
  }

  console.log("  ✔ Seeded 4 CIS Central Advances (1 Pending, 1 Partial, 2 Settled) linked to GL 1100.");

  // ==========================================================================
  // 7. CIS Central Institutional & Bank Loans (2 Records: 1 ACTIVE + 1 PAID)
  //    STRICT LIABILITY ONLY (GL 2010) — NEVER INCOME! Interest -> GL 5030
  // ==========================================================================
  const loanLiabilityHeadId = headId(centralWs, "2010");
  const loanInterestHeadId = headId(centralWs, "5030");

  // Loan 1: ACTIVE — Sonali Bank PLC Working Capital Loan (12,00,000 Principal, 3 repayments)
  {
    const loanDateYmd = dateInMonth(m2, 5, anchorYmd);
    const rvDrawdown = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: loanDateYmd,
      mode: "RV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "Sonali Bank PLC — Corporate Credit Desk",
      narration: "Institutional Working Capital Loan drawdown (Liability GL 2010 — excluded from Income)",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "1200000.00", credit: "0.00" },
        { accountHeadId: loanLiabilityHeadId, debit: "0.00", credit: "1200000.00" },
      ],
    });

    const loanId = ids.next("lon");
    const repayMonths = [m3, m4, m5];
    const repaymentsData: Array<{
      id: string;
      loanId: string;
      repaymentDate: Date;
      principalPaid: string;
      interestPaid: string;
      totalPaid: string;
      voucherId: string;
      remarks: string;
    }> = [];

    for (let r = 0; r < repayMonths.length; r++) {
      const repYmd = dateInMonth(repayMonths[r], 5, anchorYmd);
      const pvRepay = await insertBalancedDemoVoucher(ids, vno, {
        ws: centralWs,
        dateYmd: repYmd,
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: centralWs.bankTreasury.id,
        payeeOrSource: "Sonali Bank PLC — Loan Installment Debit",
        narration: `Sonali Bank Working Capital Loan EMI #${r + 1} (Principal 1,00,000 + Interest 9,000)`,
        status: "APPROVED",
        createdById: centralMaker,
        approvedById: centralApprover,
        lines: [
          {
            accountHeadId: loanLiabilityHeadId,
            debit: "100000.00",
            credit: "0.00",
            lineMemo: `Loan principal repayment #${r + 1}`,
          },
          {
            accountHeadId: loanInterestHeadId,
            debit: "9000.00",
            credit: "0.00",
            lineMemo: `Loan interest charge #${r + 1}`,
          },
          {
            accountHeadId: centralWs.bankTreasury.accountHeadId,
            debit: "0.00",
            credit: "109000.00",
          },
        ],
      });
      repaymentsData.push({
        id: ids.next("lrp"),
        loanId,
        repaymentDate: toDhakaNoon(repYmd),
        principalPaid: "100000.00",
        interestPaid: "9000.00",
        totalPaid: "109000.00",
        voucherId: pvRepay.id,
        remarks: `Monthly EMI #${r + 1} auto-debited via Sonali Bank`,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.loanRecord.create({
        data: {
          id: loanId,
          projectId: centralWs.id,
          loanDate: toDhakaNoon(loanDateYmd),
          lenderTitle: "Sonali Bank PLC — Working Capital Facility",
          loanAccountNo: "SB-WC-2026-041",
          principalAmount: "1200000.00",
          interestAmount: "108000.00",
          interestRate: "9.00",
          monthlyInstallment: "109000.00",
          totalPaid: "327000.00",
          status: "ACTIVE",
          receiptVoucherId: rvDrawdown.id,
          createdById: centralMaker,
        },
      });
      await tx.loanRepayment.createMany({ data: repaymentsData });
    }, TX_OPTIONS);
  }

  // Loan 2: PAID — BRAC Bank Short-Term Bridge Loan (4,00,000 Principal + 16,000 Interest fully repaid)
  {
    const loanDateYmd = dateInMonth(m0, 10, anchorYmd);
    const rvDrawdown = await insertBalancedDemoVoucher(ids, vno, {
      ws: centralWs,
      dateYmd: loanDateYmd,
      mode: "RV",
      channel: "BANK",
      treasuryAccountId: centralWs.bankTreasury.id,
      payeeOrSource: "BRAC Bank PLC — NGO Liquidity Desk",
      narration: "Short-term institutional bridge loan drawdown (Liability GL 2010 — excluded from Income)",
      status: "APPROVED",
      createdById: centralMaker,
      approvedById: centralApprover,
      lines: [
        { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "400000.00", credit: "0.00" },
        { accountHeadId: loanLiabilityHeadId, debit: "0.00", credit: "400000.00" },
      ],
    });

    const loanId = ids.next("lon");
    const repaymentsData: Array<{
      id: string;
      loanId: string;
      repaymentDate: Date;
      principalPaid: string;
      interestPaid: string;
      totalPaid: string;
      voucherId: string;
      remarks: string;
    }> = [];

    for (const [idx, ym] of [m1, m2].entries()) {
      const repYmd = dateInMonth(ym, 10, anchorYmd);
      const pvRepay = await insertBalancedDemoVoucher(ids, vno, {
        ws: centralWs,
        dateYmd: repYmd,
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: centralWs.bankTreasury.id,
        payeeOrSource: "BRAC Bank PLC — Bridge Loan Settlement",
        narration: `BRAC Bank Short-Term Bridge Loan installment #${idx + 1} (Principal 2,00,000 + Interest 8,000)`,
        status: "APPROVED",
        createdById: centralMaker,
        approvedById: centralApprover,
        lines: [
          { accountHeadId: loanLiabilityHeadId, debit: "200000.00", credit: "0.00" },
          { accountHeadId: loanInterestHeadId, debit: "8000.00", credit: "0.00" },
          { accountHeadId: centralWs.bankTreasury.accountHeadId, debit: "0.00", credit: "208000.00" },
        ],
      });
      repaymentsData.push({
        id: ids.next("lrp"),
        loanId,
        repaymentDate: toDhakaNoon(repYmd),
        principalPaid: "200000.00",
        interestPaid: "8000.00",
        totalPaid: "208000.00",
        voucherId: pvRepay.id,
        remarks: idx === 1 ? "Final bridge loan settlement" : "First bridge loan installment",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.loanRecord.create({
        data: {
          id: loanId,
          projectId: centralWs.id,
          loanDate: toDhakaNoon(loanDateYmd),
          lenderTitle: "BRAC Bank PLC — Short-Term Bridge Loan",
          loanAccountNo: "BB-BL-2026-019",
          principalAmount: "400000.00",
          interestAmount: "16000.00",
          interestRate: "8.00",
          monthlyInstallment: "208000.00",
          totalPaid: "416000.00",
          status: "PAID",
          receiptVoucherId: rvDrawdown.id,
          createdById: centralMaker,
        },
      });
      await tx.loanRepayment.createMany({ data: repaymentsData });
    }, TX_OPTIONS);
  }

  console.log("  ✔ Seeded 2 CIS Central Institutional Loans (1 Active, 1 Paid) under GL 2010 & GL 5030.");

  // ==========================================================================
  // 8. Staff Roster, Monthly Payroll Runs & Employee-Only PF (GL 5020 + GL 2020)
  // ==========================================================================
  const existingStaffCodes = new Set(
    (await prisma.staffMember.findMany({ select: { employeeCode: true } })).map(
      (s) => s.employeeCode.toUpperCase()
    )
  );

  const allocateEmployeeCode = (prefix: string, seq: number): string => {
    let candidate = `${prefix}-${String(seq).padStart(3, "0")}`;
    let bump = 0;
    while (existingStaffCodes.has(candidate.toUpperCase())) {
      bump++;
      candidate = `${prefix}-D${String(seq + bump).padStart(2, "0")}`;
    }
    existingStaffCodes.add(candidate.toUpperCase());
    return candidate;
  };

  interface SeededStaffRecord {
    id: string;
    projectId: string;
    employeeCode: string;
    fullName: string;
    basicSalary: Decimal;
    allowances: Decimal;
    defaultDeduction: Decimal;
    pfEnabled: boolean;
    pfRate: Decimal;
  }

  const seededStaffByProjectId = new Map<string, SeededStaffRecord[]>();
  let totalStaffSeeded = 0;

  for (const ws of workspaces) {
    const blueprints = ws.isGeneral
      ? CENTRAL_STAFF_BLUEPRINTS
      : getProjectScale(ws.slug, ws.code, ws.name).staffBlueprints;
    const prefix = ws.isGeneral
      ? "GEN"
      : getProjectScale(ws.slug, ws.code, ws.name).staffPrefix;

    const createdList: SeededStaffRecord[] = [];
    for (let i = 0; i < blueprints.length; i++) {
      const bp = blueprints[i];
      const staffId = ids.next("stf");
      const employeeCode = allocateEmployeeCode(prefix, i + 1);
      const joinYmd = dateInMonth(m0, 1 + i, anchorYmd);

      await prisma.staffMember.create({
        data: {
          id: staffId,
          projectId: ws.id,
          employeeCode,
          fullName: bp.fullName,
          designation: bp.designation,
          phone: bp.phone,
          basicSalary: bp.basicSalary,
          allowances: bp.allowances,
          defaultDeduction: bp.defaultDeduction,
          pfEnabled: bp.pfEnabled,
          pfRate: bp.pfEnabled ? bp.pfRate : "0.00",
          paymentChannel: bp.paymentChannel,
          bankOrMfsAccount: bp.bankOrMfsAccount,
          joiningDate: toDhakaNoon(joinYmd),
          isActive: true,
        },
      });

      createdList.push({
        id: staffId,
        projectId: ws.id,
        employeeCode,
        fullName: bp.fullName,
        basicSalary: d(bp.basicSalary),
        allowances: d(bp.allowances),
        defaultDeduction: d(bp.defaultDeduction),
        pfEnabled: bp.pfEnabled,
        pfRate: bp.pfEnabled ? d(bp.pfRate) : ZERO,
      });
      totalStaffSeeded++;
    }
    seededStaffByProjectId.set(ws.id, createdList);
  }

  let totalRunsSeeded = 0;
  let totalPfContribsSeeded = 0;
  const payrollMaker = hrMakerUser.id;
  const payrollApprover = pickDistinctApprover(payrollMaker);

  async function seedMonthlyPayrollRun(params: {
    ws: WorkspaceContext;
    payrollMonth: string;
    status: "DRAFT" | "APPROVED" | "PAID";
    disburseDay: number;
  }): Promise<void> {
    const existingSlot = await prisma.payrollRun.findUnique({
      where: {
        projectId_payrollMonth: {
          projectId: params.ws.id,
          payrollMonth: params.payrollMonth,
        },
      },
      select: { id: true },
    });
    if (existingSlot) {
      console.log(
        `  ↷ Skipping occupied payroll slot ${params.ws.code} ${params.payrollMonth}.`
      );
      return;
    }

    const staffList = seededStaffByProjectId.get(params.ws.id) ?? [];
    if (staffList.length === 0) return;

    let totalGross = ZERO;
    let totalDeductions = ZERO;
    let totalPf = ZERO;
    let totalNet = ZERO;

    const itemRows = staffList.map((s) => {
      const gross = s.basicSalary.plus(s.allowances);
      const pf =
        s.pfEnabled && s.pfRate.gt(0)
          ? round2(s.basicSalary.mul(s.pfRate).div(100))
          : ZERO;
      const net = gross.minus(s.defaultDeduction).minus(pf);

      totalGross = totalGross.plus(gross);
      totalDeductions = totalDeductions.plus(s.defaultDeduction);
      totalPf = totalPf.plus(pf);
      totalNet = totalNet.plus(net);

      return {
        id: ids.next("pit"),
        staffId: s.id,
        employeeCode: s.employeeCode,
        basicSalary: s.basicSalary.toFixed(2),
        allowances: s.allowances.toFixed(2),
        deductions: s.defaultDeduction.toFixed(2),
        pfDeduction: pf.toFixed(2),
        netPayable: net.toFixed(2),
        paymentRef:
          params.status === "PAID"
            ? `SAL-${params.payrollMonth.replace("-", "")}-${s.employeeCode}`
            : null,
      };
    });

    const runId = ids.next("prn");
    let linkedVoucherId: string | null = null;
    const disburseYmd = dateInMonth(
      params.payrollMonth,
      params.disburseDay,
      anchorYmd
    );

    if (params.status === "PAID") {
      const salaryExpense = totalNet.plus(totalPf);
      const salaryHeadId = headId(params.ws, "5020");
      const pfHeadId = headId(params.ws, "2020");

      const voucherLines: SeedVoucherInput["lines"] = [
        {
          accountHeadId: salaryHeadId,
          debit: salaryExpense.toFixed(2),
          credit: "0.00",
          lineMemo: `Monthly staff salary expense (${params.payrollMonth})`,
        },
        {
          accountHeadId: params.ws.bankTreasury.accountHeadId,
          debit: "0.00",
          credit: totalNet.toFixed(2),
          lineMemo: `Net salary disbursement (${params.payrollMonth})`,
        },
      ];

      if (totalPf.gt(0)) {
        voucherLines.push({
          accountHeadId: pfHeadId,
          debit: "0.00",
          credit: totalPf.toFixed(2),
          lineMemo: `Employee-only PF payable withheld (${params.payrollMonth})`,
        });
      }

      const pv = await insertBalancedDemoVoucher(ids, vno, {
        ws: params.ws,
        dateYmd: disburseYmd,
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: params.ws.bankTreasury.id,
        payeeOrSource: `${params.ws.isGeneral ? "CIS Central" : params.ws.name} Staff Payroll (${params.payrollMonth})`,
        narration: `Monthly payroll disbursement for ${params.payrollMonth} (${staffList.length} staff${totalPf.gt(0) ? `, Employee PF ৳${totalPf.toFixed(2)}` : ""})`,
        status: "APPROVED",
        createdById: payrollMaker,
        approvedById: payrollApprover,
        lines: voucherLines,
      });
      linkedVoucherId = pv.id;
    }

    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.create({
        data: {
          id: runId,
          projectId: params.ws.id,
          payrollMonth: params.payrollMonth,
          totalGross: totalGross.toFixed(2),
          totalDeductions: totalDeductions.toFixed(2),
          totalPf: totalPf.toFixed(2),
          totalNet: totalNet.toFixed(2),
          status: params.status,
          voucherId: linkedVoucherId,
          createdById: payrollMaker,
          approvedById:
            params.status === "DRAFT" ? null : payrollApprover,
          items: {
            create: itemRows.map((row) => ({
              id: row.id,
              staffId: row.staffId,
              basicSalary: row.basicSalary,
              allowances: row.allowances,
              deductions: row.deductions,
              pfDeduction: row.pfDeduction,
              netPayable: row.netPayable,
              paymentRef: row.paymentRef,
            })),
          },
        },
      });

      if (params.status === "PAID" && totalPf.gt(0)) {
        const pfRows = itemRows
          .filter((row) => d(row.pfDeduction).gt(0))
          .map((row) => ({
            id: ids.next("pft"),
            projectId: params.ws.id,
            staffId: row.staffId,
            payrollRunId: runId,
            voucherId: linkedVoucherId,
            txDate: toDhakaNoon(disburseYmd),
            type: "CONTRIBUTION" as const,
            amount: row.pfDeduction,
            remarks: `Employee PF deduction from ${params.payrollMonth} payroll`,
            createdById: payrollApprover,
          }));
        if (pfRows.length > 0) {
          await tx.providentFundTransaction.createMany({ data: pfRows });
          totalPfContribsSeeded += pfRows.length;
        }
      }
    }, TX_OPTIONS);

    totalRunsSeeded++;
  }

  // CIS Central: 3 PAID runs (Sep, Oct, Nov) + 1 APPROVED run (Dec ready for 3-line disbursement)
  for (const ym of [m2, m3, m4]) {
    await seedMonthlyPayrollRun({
      ws: centralWs,
      payrollMonth: ym,
      status: "PAID",
      disburseDay: 27,
    });
  }
  await seedMonthlyPayrollRun({
    ws: centralWs,
    payrollMonth: m5,
    status: "APPROVED",
    disburseDay: 27,
  });

  // Active Projects: 2 PAID runs (Oct, Nov) + 1 DRAFT run (Dec) on first active project
  for (let i = 0; i < nonGeneralWorkspaces.length; i++) {
    const ws = nonGeneralWorkspaces[i];
    for (const ym of [m3, m4]) {
      await seedMonthlyPayrollRun({
        ws,
        payrollMonth: ym,
        status: "PAID",
        disburseDay: 26,
      });
    }
    if (i === 0) {
      await seedMonthlyPayrollRun({
        ws,
        payrollMonth: m5,
        status: "DRAFT",
        disburseDay: 26,
      });
    }
  }

  // 1 Employee PF Withdrawal in CIS Central (10,000 for GEN-001 when contributed balance >= 10,000)
  const centralStaff = seededStaffByProjectId.get(centralWs.id) ?? [];
  const withdrawalMember = centralStaff.find(
    (s) => s.pfEnabled && s.pfRate.gt(0)
  );
  let pfWithdrawalsSeeded = 0;
  if (withdrawalMember) {
    const contribSum = await prisma.providentFundTransaction.aggregate({
      where: { staffId: withdrawalMember.id, type: "CONTRIBUTION" },
      _sum: { amount: true },
    });
    const availablePf = d(contribSum._sum.amount);
    if (availablePf.gte("10000.00")) {
      const wdDateYmd = dateInMonth(m5, 18, anchorYmd);
      const wdAmount = "10000.00";
      const wdVoucher = await insertBalancedDemoVoucher(ids, vno, {
        ws: centralWs,
        dateYmd: wdDateYmd,
        mode: "PV",
        channel: "BANK",
        treasuryAccountId: centralWs.bankTreasury.id,
        payeeOrSource: `${withdrawalMember.fullName} (${withdrawalMember.employeeCode})`,
        narration: `Employee Provident Fund partial settlement (${withdrawalMember.employeeCode})`,
        status: "APPROVED",
        createdById: payrollApprover,
        approvedById: pickDistinctApprover(payrollApprover),
        lines: [
          {
            accountHeadId: headId(centralWs, "2020"),
            debit: wdAmount,
            credit: "0.00",
            lineMemo: `Employee PF settlement — ${withdrawalMember.employeeCode}`,
          },
          {
            accountHeadId: centralWs.bankTreasury.accountHeadId,
            debit: "0.00",
            credit: wdAmount,
            lineMemo: "Bank settlement to employee account",
          },
        ],
      });

      await prisma.providentFundTransaction.create({
        data: {
          id: ids.next("pft"),
          projectId: centralWs.id,
          staffId: withdrawalMember.id,
          payrollRunId: null,
          voucherId: wdVoucher.id,
          txDate: toDhakaNoon(wdDateYmd),
          type: "WITHDRAWAL",
          amount: wdAmount,
          remarks: `Approved partial Employee PF settlement (${wdVoucher.voucherNo})`,
          createdById: payrollApprover,
        },
      });
      pfWithdrawalsSeeded = 1;
    }
  }

  console.log(
    `  ✔ Seeded ${totalStaffSeeded} staff, ${totalRunsSeeded} payroll runs, ${totalPfContribsSeeded} PF contributions, and ${pfWithdrawalsSeeded} PF withdrawal.`
  );

  // ==========================================================================
  // 9. Seed 4 Realistic Unread Notifications for Admin & Accounts Manager
  // ==========================================================================
  const notifyUserIds = Array.from(new Set([adminUser.id, managerUser.id]));
  let notificationsSeeded = 0;
  for (const uid of notifyUserIds) {
    const items = [
      {
        id: ids.next("ntf"),
        userId: uid,
        projectId: centralWs.id,
        title: "December Payroll Approved & Ready for Disbursement",
        message: `CIS Central ${m5} payroll sheet is approved and ready for 3-line PV posting with Employee PF.`,
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: "/general/staff-payroll",
      },
      {
        id: ids.next("ntf"),
        userId: uid,
        projectId: centralWs.id,
        title: "Consolidated Employee PF Balance Updated",
        message:
          "Employee-only Provident Fund deductions and partial settlement entries are synchronized with GL 2020.",
        category: "TREASURY",
        severity: "SUCCESS",
        actionUrl: "/general/pf",
      },
      {
        id: ids.next("ntf"),
        userId: uid,
        projectId: centralWs.id,
        title: "Submitted Vouchers Awaiting Checker Approval",
        message:
          "Review open Submitted vouchers under CIS Central and active project workspaces.",
        category: "APPROVAL",
        severity: "WARNING",
        actionUrl: "/general/voucher",
      },
    ];
    await prisma.notification.createMany({ data: items });
    notificationsSeeded += items.length;
  }

  // Finalize completion marker
  await prisma.auditLog.update({
    where: { id: DEMO_MARKER_AUDIT_ID },
    data: {
      metadata: {
        status: "COMPLETED",
        anchorYmd,
        months,
        workspacesSeeded: workspaces.length,
        customHeadsCreated,
        staffSeeded: totalStaffSeeded,
        payrollRunsSeeded: totalRunsSeeded,
        pfContributionsSeeded: totalPfContribsSeeded,
        notificationsSeeded,
        openingDeltasByWorkspace,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  // ==========================================================================
  // 10. Mandatory Post-Seed Integrity Assertions
  // ==========================================================================
  await verifySeededIntegrity(workspaces);

  console.log("\n==============================================================");
  console.log("  FY 2026-27 Demo Seed Completed & Verified Successfully!");
  console.log("  To cleanly remove all demo records later, run:");
  console.log("    npx tsx prisma/cleanup-demo.ts");
  console.log("==============================================================\n");
}

main()
  .catch((err) => {
    console.error("\n[seed-demo] ERROR:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
