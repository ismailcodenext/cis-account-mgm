"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createVoucherAction,
  updateDraftVoucherAction,
} from "@/actions/voucher.actions";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";
import { formatBDT } from "@/lib/money";
import type {
  AccountCategoryType,
  AccountSubTypeValue,
  MfsProviderType,
  PaymentChannelType,
  SerializedVoucherRow,
  TreasuryChannelType,
  VoucherModeType,
} from "@/types";

export interface VoucherAccountHeadOption {
  id: string;
  code: string;
  name: string;
  category: AccountCategoryType;
  subType: AccountSubTypeValue;
}

export interface VoucherTreasuryOption {
  id: string;
  code: string;
  name: string;
  channel: TreasuryChannelType;
  institution: string | null;
  accountNumber: string | null;
  accountHeadId: string;
}

interface VoucherEntryPageClientProps {
  workspace: {
    id: string;
    code: string;
    slug: string;
    name: string;
    isGeneral: boolean;
  };
  basePath: string;
  accountHeads: VoucherAccountHeadOption[];
  treasuryAccounts: VoucherTreasuryOption[];
  initialMode?: VoucherModeType;
  editingVoucher?: SerializedVoucherRow | null;
}

interface SimpleEntryRow {
  key: string;
  accountHeadId: string;
  amount: string;
  lineMemo: string;
}

interface JournalRow {
  key: string;
  accountHeadId: string;
  debit: string;
  credit: string;
  lineMemo: string;
}

const FIELD_CLASS =
  "h-10 min-h-[40px] w-full min-w-0 rounded-xl border border-slate-200/90 bg-white px-3 text-sm shadow-xs focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

const SELECT_TRIGGER_CLASS =
  "h-10 min-h-[40px] w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-xl border border-slate-200/90 bg-white px-3 text-sm shadow-xs [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";

const SELECT_TRIGGER_XS_CLASS =
  "h-10 min-h-[40px] w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-xl border border-slate-200/90 bg-white px-3 text-xs shadow-xs [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";

const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";

const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

const MODE_TABS: Array<{
  value: VoucherModeType;
  label: string;
  code: string;
  icon: typeof ArrowDownLeft;
  inactiveIconTone: string;
}> = [
  {
    value: "RV",
    label: "Receipt",
    code: "RV+",
    icon: ArrowDownLeft,
    inactiveIconTone: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70",
  },
  {
    value: "PV",
    label: "Payment",
    code: "PV−",
    icon: ArrowUpRight,
    inactiveIconTone: "bg-blue-50 text-blue-600 ring-1 ring-blue-200/70",
  },
  {
    value: "CV",
    label: "Contra",
    code: "CV",
    icon: ArrowLeftRight,
    inactiveIconTone: "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70",
  },
  {
    value: "JV",
    label: "Journal",
    code: "JV",
    icon: BookOpenCheck,
    inactiveIconTone: "bg-violet-50 text-violet-600 ring-1 ring-violet-200/70",
  },
];

const CATEGORY_SHORT: Record<AccountCategoryType, string> = {
  ASSET: "Asset",
  LIABILITY: "Liability",
  INCOME: "Income",
  EXPENSE: "Expense",
  EQUITY: "Equity",
};

function makeKey(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function safeParseDecimal(raw: string): Decimal {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return new Decimal(0);
  }
  return new Decimal(cleaned);
}

function buildInitialState(
  treasuryAccounts: VoucherTreasuryOption[],
  initialMode: VoucherModeType,
  editingVoucher?: SerializedVoucherRow | null
) {
  const today = getDhakaTodayYmd();

  if (editingVoucher) {
    const isRvPv =
      editingVoucher.mode === "RV" || editingVoucher.mode === "PV";
    const ch: TreasuryChannelType =
      editingVoucher.channel === "BANK" || editingVoucher.channel === "MFS"
        ? editingVoucher.channel
        : "CASH";

    const linkedTreasury = treasuryAccounts.find(
      (t) => t.id === editingVoucher.treasuryAccountId
    );
    const counterLines = isRvPv
      ? editingVoucher.lines.filter((line) => {
          if (
            linkedTreasury &&
            line.accountHeadId === linkedTreasury.accountHeadId
          ) {
            return false;
          }
          return editingVoucher.mode === "RV"
            ? new Decimal(line.credit).gt(0)
            : new Decimal(line.debit).gt(0);
        })
      : [];

    return {
      mode: editingVoucher.mode,
      voucherDate: editingVoucher.voucherDate,
      channel: isRvPv ? ch : ("CASH" as TreasuryChannelType),
      treasuryAccountId:
        editingVoucher.mode === "JV"
          ? ""
          : editingVoucher.treasuryAccountId ?? "",
      counterTreasuryAccountId:
        editingVoucher.mode === "CV"
          ? editingVoucher.counterTreasuryAccountId ?? ""
          : "",
      contraAmount:
        editingVoucher.mode === "CV" ? editingVoucher.totalAmount : "",
      payeeOrSource: editingVoucher.payeeOrSource ?? "",
      narration: editingVoucher.narration,
      mfsProvider:
        (editingVoucher.mfsProvider as MfsProviderType | null) ??
        ("" as MfsProviderType | ""),
      mfsTrxId: editingVoucher.mfsTrxId ?? "",
      chequeNo: editingVoucher.chequeRecord?.chequeNo ?? "",
      chequeDate:
        editingVoucher.chequeRecord?.chequeDate ?? editingVoucher.voucherDate,
      chequePayee: editingVoucher.chequeRecord?.payeeName ?? "",
      chequeBankName: editingVoucher.chequeRecord?.bankName ?? "",
      chequeRemarks: editingVoucher.chequeRecord?.remarks ?? "",
      entries:
        isRvPv && counterLines.length > 0
          ? counterLines.map((line, idx) => ({
              key: `entry-${idx}-${line.id}`,
              accountHeadId: line.accountHeadId,
              amount: editingVoucher.mode === "RV" ? line.credit : line.debit,
              lineMemo: line.lineMemo ?? "",
            }))
          : [{ key: "entry-0", accountHeadId: "", amount: "", lineMemo: "" }],
      journalLines:
        editingVoucher.mode === "JV" && editingVoucher.lines.length >= 2
          ? editingVoucher.lines.map((line, idx) => ({
              key: `jv-${idx}-${line.id}`,
              accountHeadId: line.accountHeadId,
              debit: new Decimal(line.debit).gt(0) ? line.debit : "",
              credit: new Decimal(line.credit).gt(0) ? line.credit : "",
              lineMemo: line.lineMemo ?? "",
            }))
          : [
              { key: "jv-0", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
              { key: "jv-1", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
            ],
    };
  }

  const defaultChannel: TreasuryChannelType = treasuryAccounts.find(
    (t) => t.channel === "BANK"
  )
    ? "BANK"
    : treasuryAccounts[0]?.channel ?? "CASH";
  const defaultTreasury =
    treasuryAccounts.find((t) => t.channel === defaultChannel) ??
    treasuryAccounts[0];
  const secondTreasury = treasuryAccounts.find(
    (t) => t.id !== defaultTreasury?.id
  );

  return {
    mode: initialMode,
    voucherDate: today,
    channel: defaultChannel,
    treasuryAccountId: defaultTreasury?.id ?? "",
    counterTreasuryAccountId: secondTreasury?.id ?? "",
    contraAmount: "",
    payeeOrSource: "",
    narration: "",
    mfsProvider: "" as MfsProviderType | "",
    mfsTrxId: "",
    chequeNo: "",
    chequeDate: today,
    chequePayee: "",
    chequeBankName: defaultTreasury?.institution ?? "",
    chequeRemarks: "",
    entries: [{ key: "entry-0", accountHeadId: "", amount: "", lineMemo: "" }],
    journalLines: [
      { key: "jv-0", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
      { key: "jv-1", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
    ],
  };
}

export function VoucherEntryPageClient({
  workspace,
  basePath,
  accountHeads,
  treasuryAccounts,
  initialMode = "PV",
  editingVoucher = null,
}: VoucherEntryPageClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittingMode, setSubmittingMode] = useState<
    "DRAFT" | "SUBMITTED" | null
  >(null);

  const initial = useMemo(
    () => buildInitialState(treasuryAccounts, initialMode, editingVoucher),
    [treasuryAccounts, initialMode, editingVoucher]
  );

  const [mode, setMode] = useState<VoucherModeType>(initial.mode);
  const [voucherDate, setVoucherDate] = useState<string>(initial.voucherDate);
  const [channel, setChannel] = useState<TreasuryChannelType>(initial.channel);
  const [treasuryAccountId, setTreasuryAccountId] = useState<string>(
    initial.treasuryAccountId
  );
  const [counterTreasuryAccountId, setCounterTreasuryAccountId] =
    useState<string>(initial.counterTreasuryAccountId);
  const [contraAmount, setContraAmount] = useState<string>(
    initial.contraAmount
  );
  const [payeeOrSource, setPayeeOrSource] = useState<string>(
    initial.payeeOrSource
  );
  const [narration, setNarration] = useState<string>(initial.narration);
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">(
    initial.mfsProvider
  );
  const [mfsTrxId, setMfsTrxId] = useState<string>(initial.mfsTrxId);

  const [chequeNo, setChequeNo] = useState<string>(initial.chequeNo);
  const [chequeDate, setChequeDate] = useState<string>(initial.chequeDate);
  const [chequePayee, setChequePayee] = useState<string>(initial.chequePayee);
  const [chequeBankName, setChequeBankName] = useState<string>(
    initial.chequeBankName
  );
  const [chequeRemarks] = useState<string>(initial.chequeRemarks);

  const [entries, setEntries] = useState<SimpleEntryRow[]>(initial.entries);
  const [journalLines, setJournalLines] = useState<JournalRow[]>(
    initial.journalLines
  );

  const isEditMode = Boolean(editingVoucher);
  const voucherRegisterPath = `${basePath}/voucher`;
  const workspaceLabel = workspace.isGeneral
    ? "CIS Central"
    : workspace.code.replace(/_/g, " ");

  const channelTreasuries = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  const selectedTreasury = useMemo(
    () => treasuryAccounts.find((t) => t.id === treasuryAccountId) ?? null,
    [treasuryAccounts, treasuryAccountId]
  );

  const selectedCounterTreasury = useMemo(
    () =>
      treasuryAccounts.find((t) => t.id === counterTreasuryAccountId) ?? null,
    [treasuryAccounts, counterTreasuryAccountId]
  );

  const handleChannelChange = (nextChannel: TreasuryChannelType) => {
    setChannel(nextChannel);
    const matching = treasuryAccounts.filter((t) => t.channel === nextChannel);
    const first = matching[0];
    setTreasuryAccountId(first?.id ?? "");
    if (nextChannel === "BANK" && first?.institution) {
      setChequeBankName(first.institution);
    }
    if (nextChannel === "MFS" && !mfsProvider) {
      const inst = first?.institution ?? "";
      if (inst === "bKash" || inst === "Nagad" || inst === "Rocket") {
        setMfsProvider(inst);
      } else {
        setMfsProvider("bKash");
      }
    }
  };

  const handleModeChange = (nextMode: VoucherModeType) => {
    if (isEditMode) return;
    setMode(nextMode);
    setErrorMessage(null);
    if (nextMode === "RV" || nextMode === "PV") {
      const matching = treasuryAccounts.filter((t) => t.channel === channel);
      if (
        matching.length > 0 &&
        !matching.some((t) => t.id === treasuryAccountId)
      ) {
        setTreasuryAccountId(matching[0].id);
      }
    } else if (nextMode === "CV") {
      const srcId = treasuryAccountId || treasuryAccounts[0]?.id || "";
      if (!treasuryAccountId && srcId) {
        setTreasuryAccountId(srcId);
      }
      if (!counterTreasuryAccountId || counterTreasuryAccountId === srcId) {
        const other = treasuryAccounts.find((t) => t.id !== srcId);
        setCounterTreasuryAccountId(other?.id ?? "");
      }
    }
  };

  const eligibleCounterHeads = useMemo(() => {
    const filtered = accountHeads.filter(
      (h) => !selectedTreasury || h.id !== selectedTreasury.accountHeadId
    );
    const priorityOrder: Record<AccountCategoryType, number> =
      mode === "RV"
        ? { INCOME: 0, LIABILITY: 1, ASSET: 2, EQUITY: 3, EXPENSE: 4 }
        : { EXPENSE: 0, ASSET: 1, LIABILITY: 2, EQUITY: 3, INCOME: 4 };
    return [...filtered].sort((a, b) => {
      const pDiff = priorityOrder[a.category] - priorityOrder[b.category];
      return pDiff !== 0 ? pDiff : a.code.localeCompare(b.code);
    });
  }, [accountHeads, selectedTreasury, mode]);

  const contraInvolvesBank =
    mode === "CV" &&
    (selectedTreasury?.channel === "BANK" ||
      selectedCounterTreasury?.channel === "BANK");
  const contraInvolvesMfs =
    mode === "CV" &&
    (selectedTreasury?.channel === "MFS" ||
      selectedCounterTreasury?.channel === "MFS");

  // Exact Decimal.js Live Balance Summary
  const balanceSummary = useMemo(() => {
    if (mode === "RV" || mode === "PV") {
      let total = new Decimal(0);
      for (const row of entries) {
        total = total.plus(safeParseDecimal(row.amount));
      }
      const hasValidRows =
        entries.length > 0 &&
        entries.every(
          (r) => r.accountHeadId && safeParseDecimal(r.amount).gt(0)
        );
      return {
        totalDebit: total,
        totalCredit: total,
        diff: new Decimal(0),
        isBalanced: total.gt(0) && hasValidRows && Boolean(treasuryAccountId),
      };
    }

    if (mode === "CV") {
      const amt = safeParseDecimal(contraAmount);
      const validAccounts =
        Boolean(treasuryAccountId) &&
        Boolean(counterTreasuryAccountId) &&
        treasuryAccountId !== counterTreasuryAccountId;
      return {
        totalDebit: amt,
        totalCredit: amt,
        diff: new Decimal(0),
        isBalanced: amt.gt(0) && validAccounts,
      };
    }

    let dr = new Decimal(0);
    let cr = new Decimal(0);
    let validLineCount = 0;
    let hasInvalidLine = false;
    for (const line of journalLines) {
      const dVal = safeParseDecimal(line.debit);
      const cVal = safeParseDecimal(line.credit);
      if (dVal.gt(0) && cVal.gt(0)) {
        hasInvalidLine = true;
      }
      if (line.accountHeadId && (dVal.gt(0) || cVal.gt(0))) {
        validLineCount++;
      } else if (dVal.gt(0) || cVal.gt(0)) {
        hasInvalidLine = true;
      }
      dr = dr.plus(dVal);
      cr = cr.plus(cVal);
    }
    const diff = dr.minus(cr).abs();
    return {
      totalDebit: dr,
      totalCredit: cr,
      diff,
      isBalanced:
        !hasInvalidLine && validLineCount >= 2 && dr.gt(0) && dr.equals(cr),
    };
  }, [
    mode,
    entries,
    contraAmount,
    treasuryAccountId,
    counterTreasuryAccountId,
    journalLines,
  ]);

  const handleSave = (saveAs: "DRAFT" | "SUBMITTED") => {
    setErrorMessage(null);

    if (!narration.trim() || narration.trim().length < 3) {
      setErrorMessage("Enter Particulars / Narration (at least 3 characters).");
      return;
    }

    if ((mode === "RV" || mode === "PV") && !treasuryAccountId) {
      setErrorMessage("Select an active Treasury Account.");
      return;
    }

    if (
      (mode === "RV" || mode === "PV") &&
      channel === "MFS" &&
      (!mfsProvider || mfsTrxId.trim().length < 3)
    ) {
      setErrorMessage("Select an MFS Provider and enter a valid TrxID.");
      return;
    }

    if (!balanceSummary.isBalanced) {
      setErrorMessage(
        mode === "JV"
          ? "Journal lines must have at least 2 entries with Total Debit equal to Total Credit."
          : "Complete all required accounts and enter valid positive amounts."
      );
      return;
    }

    setSubmittingMode(saveAs);

    const effectiveChannel: PaymentChannelType =
      mode === "JV"
        ? "NON_CASH"
        : mode === "CV"
          ? selectedTreasury?.channel ?? "CASH"
          : channel;

    const payload = {
      projectId: workspace.id,
      voucherDate,
      mode,
      channel: effectiveChannel,
      treasuryAccountId: mode === "JV" ? "" : treasuryAccountId,
      counterTreasuryAccountId: mode === "CV" ? counterTreasuryAccountId : "",
      contraAmount: mode === "CV" ? contraAmount : "",
      payeeOrSource: payeeOrSource.trim(),
      narration: narration.trim(),
      mfsProvider:
        ((mode === "RV" || mode === "PV") && channel === "MFS") ||
        contraInvolvesMfs
          ? mfsProvider
          : "",
      mfsTrxId:
        ((mode === "RV" || mode === "PV") && channel === "MFS") ||
        contraInvolvesMfs
          ? mfsTrxId.trim()
          : "",
      cheque:
        ((mode === "RV" || mode === "PV") && channel === "BANK") ||
        contraInvolvesBank
          ? {
              chequeNo: chequeNo.trim(),
              chequeDate: chequeDate || voucherDate,
              payeeName: chequePayee.trim() || payeeOrSource.trim(),
              bankName:
                chequeBankName.trim() || selectedTreasury?.institution || "",
              remarks: chequeRemarks.trim(),
            }
          : undefined,
      entries:
        mode === "RV" || mode === "PV"
          ? entries.map((e) => ({
              accountHeadId: e.accountHeadId,
              amount: e.amount.trim(),
              lineMemo: e.lineMemo.trim(),
            }))
          : [],
      journalLines:
        mode === "JV"
          ? journalLines
              .filter(
                (l) =>
                  l.accountHeadId &&
                  (safeParseDecimal(l.debit).gt(0) ||
                    safeParseDecimal(l.credit).gt(0))
              )
              .map((l) => ({
                accountHeadId: l.accountHeadId,
                debit: l.debit.trim() || "0",
                credit: l.credit.trim() || "0",
                lineMemo: l.lineMemo.trim(),
              }))
          : [],
      saveAs,
    };

    startTransition(async () => {
      const result = editingVoucher
        ? await updateDraftVoucherAction({
            ...payload,
            voucherId: editingVoucher.id,
          })
        : await createVoucherAction(payload);

      if (!result.success) {
        setSubmittingMode(null);
        setErrorMessage(result.error ?? "Failed to save voucher.");
        return;
      }

      const successMsg = result.message ?? "Voucher saved.";
      router.push(
        `${voucherRegisterPath}?saved=${encodeURIComponent(successMsg)}`
      );
      router.refresh();
    });
  };

  return (
    <div className="flex min-h-[calc(100dvh-10.5rem)] min-w-0 flex-col animate-fade-up">
      <div className="space-y-4">
        {/* Minimal Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="h-9 rounded-xl shrink-0"
            >
              <Link href={voucherRegisterPath}>
                <ArrowLeft className="h-4 w-4" />
                Vouchers
              </Link>
            </Button>
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-slate-950 truncate">
              {editingVoucher
                ? `Edit Voucher · ${editingVoucher.voucherNo}`
                : "New Voucher"}
            </h1>
            <Badge variant="blue" className="shrink-0 font-semibold">
              {workspaceLabel}
            </Badge>
          </div>
        </div>

        {/* Rejection Note Banner (Only on REJECTED Edit) */}
        {editingVoucher?.status === "REJECTED" &&
          editingVoucher.rejectedReason && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <span className="font-semibold">Returned for Revision: </span>
                <span className="break-words">
                  {editingVoucher.rejectedReason}
                </span>
              </div>
            </div>
          )}

        {/* Validation Error Alert */}
        {errorMessage && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/95 px-4 py-3 text-xs font-medium text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{errorMessage}</span>
          </div>
        )}

        {/* High-Visibility 4-Tab Mode Selector Bar */}
        <div
          role="tablist"
          aria-label="Voucher Mode"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/90 bg-slate-100/90 p-1.5 shadow-inner sm:grid-cols-4 min-w-0"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.value;
            const disabled = isPending || (isEditMode && !active);
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={disabled}
                onClick={() => handleModeChange(tab.value)}
                className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? "border-transparent bg-gradient-to-r from-[#0B5CE5] to-[#1D7BFF] text-white shadow-md shadow-blue-600/25 ring-2 ring-blue-500/20"
                    : disabled
                      ? "border-slate-200/80 bg-white/75 text-slate-400 opacity-45 cursor-not-allowed"
                      : "border-slate-200/90 bg-white text-slate-700 shadow-xs hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 cursor-pointer"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      active ? "bg-white/15 text-white" : tab.inactiveIconTone
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-xs sm:text-sm font-bold">
                    {tab.label}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-tight ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.code}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Voucher Entry Glass Card */}
        <GlassSpotlightCard hoverLift={false} className="p-5 sm:p-6 min-w-0">
          <div className="space-y-5 min-w-0">
          {/* Shared Date + Party Row */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 min-w-0">
            <div className="min-w-0 w-full md:col-span-4">
              <Label
                htmlFor="voucher-date"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Voucher Date *
              </Label>
              <DatePicker
                id="voucher-date"
                value={voucherDate}
                onChange={(next) => {
                  setVoucherDate(next);
                  if (!chequeNo) setChequeDate(next);
                }}
                disabled={isPending}
                required
              />
            </div>

            <div className="min-w-0 w-full md:col-span-8">
              <Label
                htmlFor="voucher-payee"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                {mode === "RV"
                  ? "Received From"
                  : mode === "PV"
                    ? "Paid To"
                    : mode === "CV"
                      ? "Custodian / Reference"
                      : "Reference / Party"}
              </Label>
              <Input
                id="voucher-payee"
                placeholder={
                  mode === "RV"
                    ? "Donor or funding source"
                    : mode === "PV"
                      ? "Vendor, payee, or staff name"
                      : mode === "CV"
                        ? "Deposit slip or custodian"
                        : "Reference or party name"
                }
                value={payeeOrSource}
                onChange={(e) => setPayeeOrSource(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </div>

          {/* RV / PV Channel, Treasury & Optional Cheque/MFS */}
          {(mode === "RV" || mode === "PV") && (
            <div className="space-y-4 border-t border-slate-200/75 pt-5 min-w-0">
              <div className="space-y-4 rounded-xl border border-slate-200/85 bg-slate-50/60 p-4 min-w-0">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 min-w-0">
                  <div className="min-w-0 w-full md:col-span-5">
                    <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Payment Channel *
                    </Label>
                    <div className="grid grid-cols-3 gap-2 min-w-0">
                      {(["CASH", "BANK", "MFS"] as TreasuryChannelType[]).map(
                        (ch) => (
                          <button
                            key={ch}
                            type="button"
                            disabled={isPending}
                            onClick={() => handleChannelChange(ch)}
                            className={`h-10 min-w-0 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                              channel === ch
                                ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
                                : "border-slate-200/90 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40"
                            }`}
                          >
                            {ch}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                <div className="min-w-0 w-full md:col-span-7">
                  <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Treasury Account *
                  </Label>
                  {channelTreasuries.length > 0 ? (
                    <Select
                      value={treasuryAccountId}
                      onValueChange={(v) => {
                        setTreasuryAccountId(v);
                        const acc = treasuryAccounts.find((t) => t.id === v);
                        if (acc?.institution && channel === "BANK") {
                          setChequeBankName(acc.institution);
                        }
                      }}
                      disabled={isPending}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="Select Treasury Account" />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        {channelTreasuries.map((t) => (
                          <SelectItem
                            key={t.id}
                            value={t.id}
                            className={SELECT_ITEM_CLASS}
                          >
                            {t.code} — {t.name}
                            {t.institution ? ` (${t.institution})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="flex min-h-9 items-center rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                      No active {channel} treasury account configured.
                    </div>
                  )}
                </div>
              </div>

              {/* MFS Fields */}
              {channel === "MFS" && (
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200/70 pt-3.5 sm:grid-cols-2 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      MFS Provider *
                    </Label>
                    <Select
                      value={mfsProvider}
                      onValueChange={(v) =>
                        setMfsProvider(v as MfsProviderType)
                      }
                      disabled={isPending}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="bKash / Nagad / Rocket" />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        <SelectItem value="bKash">bKash</SelectItem>
                        <SelectItem value="Nagad">Nagad</SelectItem>
                        <SelectItem value="Rocket">Rocket</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="mfs-trx-id"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      TrxID *
                    </Label>
                    <Input
                      id="mfs-trx-id"
                      placeholder="e.g., BKH9482710XA"
                      value={mfsTrxId}
                      onChange={(e) => setMfsTrxId(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono uppercase`}
                    />
                  </div>
                </div>
              )}

              {/* Bank Cheque Fields */}
              {channel === "BANK" && (
                <div className="grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3.5 sm:grid-cols-3 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="chq-no"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Cheque No.
                    </Label>
                    <Input
                      id="chq-no"
                      placeholder="e.g., DBBL-442910"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="chq-date"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Date
                    </Label>
                    <DatePicker
                      id="chq-date"
                      value={chequeDate}
                      onChange={setChequeDate}
                      disabled={isPending || !chequeNo.trim()}
                      clearable
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="chq-payee"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Payee
                    </Label>
                    <Input
                      id="chq-payee"
                      placeholder={payeeOrSource || "Payee name"}
                      value={chequePayee}
                      onChange={(e) => setChequePayee(e.target.value)}
                      disabled={isPending || !chequeNo.trim()}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
              )}
              </div>
            </div>
          )}

          {/* RV / PV Line Items */}
          {(mode === "RV" || mode === "PV") && (
            <div className="space-y-3 border-t border-slate-200/75 pt-5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Line Items
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 rounded-lg text-xs"
                  disabled={isPending}
                  onClick={() =>
                    setEntries((prev) => [
                      ...prev,
                      {
                        key: makeKey("entry"),
                        accountHeadId: "",
                        amount: "",
                        lineMemo: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line
                </Button>
              </div>

              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span className="sm:col-span-5">Account Head</span>
                <span className="sm:col-span-3 pr-2 text-right">
                  Amount (BDT)
                </span>
                <span className="sm:col-span-4 pl-1">Line Memo</span>
              </div>

              <div className="space-y-2.5 min-w-0">
                {entries.map((row, index) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/85 bg-white p-3 sm:grid-cols-12 sm:items-center min-w-0"
                  >
                    <div className="min-w-0 w-full sm:col-span-5">
                      <Select
                        value={row.accountHeadId}
                        onValueChange={(v) =>
                          setEntries((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, accountHeadId: v }
                                : item
                            )
                          )
                        }
                        disabled={isPending}
                      >
                        <SelectTrigger className={SELECT_TRIGGER_XS_CLASS}>
                          <SelectValue
                            placeholder={`Account Head #${index + 1}`}
                          />
                        </SelectTrigger>
                        <SelectContent className={SELECT_CONTENT_CLASS}>
                          {eligibleCounterHeads.map((h) => (
                            <SelectItem
                              key={h.id}
                              value={h.id}
                              className={SELECT_ITEM_CLASS}
                            >
                              {h.code} — {h.name} [{CATEGORY_SHORT[h.category]}]
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="min-w-0 w-full sm:col-span-3">
                      <Input
                        placeholder="0.00"
                        value={row.amount}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, amount: e.target.value }
                                : item
                            )
                          )
                        }
                        disabled={isPending}
                        className={`${FIELD_CLASS} text-right font-tabular`}
                      />
                    </div>

                    <div className="flex min-w-0 w-full items-center gap-1.5 sm:col-span-4">
                      <Input
                        placeholder="Line memo"
                        value={row.lineMemo}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, lineMemo: e.target.value }
                                : item
                            )
                          )
                        }
                        disabled={isPending}
                        className={`${FIELD_CLASS} text-xs`}
                      />
                      {entries.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-10 w-10 shrink-0 rounded-xl text-slate-400 hover:text-rose-600"
                          disabled={isPending}
                          onClick={() =>
                            setEntries((prev) =>
                              prev.filter((item) => item.key !== row.key)
                            )
                          }
                          aria-label="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CV (Contra) Transfer Fields */}
          {mode === "CV" && (
            <div className="border-t border-slate-200/75 pt-5 min-w-0">
              <div className="space-y-4 rounded-xl border border-indigo-200/70 bg-indigo-50/35 p-4 min-w-0">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 min-w-0">
                <div className="min-w-0 w-full">
                  <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    From Account *
                  </Label>
                  <Select
                    value={treasuryAccountId}
                    onValueChange={(v) => {
                      setTreasuryAccountId(v);
                      if (v === counterTreasuryAccountId) {
                        const other = treasuryAccounts.find((t) => t.id !== v);
                        setCounterTreasuryAccountId(other?.id ?? "");
                      }
                    }}
                    disabled={isPending}
                  >
                    <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                      <SelectValue placeholder="Select Source Account" />
                    </SelectTrigger>
                    <SelectContent className={SELECT_CONTENT_CLASS}>
                      {treasuryAccounts.map((t) => (
                        <SelectItem
                          key={t.id}
                          value={t.id}
                          className={SELECT_ITEM_CLASS}
                        >
                          [{t.channel}] {t.code} — {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 w-full">
                  <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    To Account *
                  </Label>
                  <Select
                    value={counterTreasuryAccountId}
                    onValueChange={setCounterTreasuryAccountId}
                    disabled={isPending}
                  >
                    <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                      <SelectValue placeholder="Select Destination Account" />
                    </SelectTrigger>
                    <SelectContent className={SELECT_CONTENT_CLASS}>
                      {treasuryAccounts
                        .filter((t) => t.id !== treasuryAccountId)
                        .map((t) => (
                          <SelectItem
                            key={t.id}
                            value={t.id}
                            className={SELECT_ITEM_CLASS}
                          >
                            [{t.channel}] {t.code} — {t.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 min-w-0">
                <div className="min-w-0 w-full">
                  <Label
                    htmlFor="contra-amount"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Amount (BDT) *
                  </Label>
                  <Input
                    id="contra-amount"
                    placeholder="0.00"
                    value={contraAmount}
                    onChange={(e) => setContraAmount(e.target.value)}
                    disabled={isPending}
                    className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                  />
                </div>

                {contraInvolvesBank && (
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="cv-cheque"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Cheque No.
                    </Label>
                    <Input
                      id="cv-cheque"
                      placeholder="e.g., DBBL-442910"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                )}

                {contraInvolvesMfs && (
                  <>
                    <div className="min-w-0 w-full">
                      <Label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        MFS Provider
                      </Label>
                      <Select
                        value={mfsProvider}
                        onValueChange={(v) =>
                          setMfsProvider(v as MfsProviderType)
                        }
                        disabled={isPending}
                      >
                        <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                          <SelectValue placeholder="bKash / Nagad / Rocket" />
                        </SelectTrigger>
                        <SelectContent className={SELECT_CONTENT_CLASS}>
                          <SelectItem value="bKash">bKash</SelectItem>
                          <SelectItem value="Nagad">Nagad</SelectItem>
                          <SelectItem value="Rocket">Rocket</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0 w-full">
                      <Label
                        htmlFor="cv-mfs-trx"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        TrxID
                      </Label>
                      <Input
                        id="cv-mfs-trx"
                        placeholder="TrxID reference"
                        value={mfsTrxId}
                        onChange={(e) => setMfsTrxId(e.target.value)}
                        disabled={isPending}
                        className={`${FIELD_CLASS} font-mono uppercase`}
                      />
                    </div>
                  </>
                )}
              </div>
              </div>
            </div>
          )}

          {/* JV (Journal) Multi-Line Entries */}
          {mode === "JV" && (
            <div className="space-y-3 border-t border-slate-200/75 pt-5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Journal Lines
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 rounded-lg text-xs"
                  disabled={isPending}
                  onClick={() =>
                    setJournalLines((prev) => [
                      ...prev,
                      {
                        key: makeKey("jv"),
                        accountHeadId: "",
                        debit: "",
                        credit: "",
                        lineMemo: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line
                </Button>
              </div>

              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span className="sm:col-span-5">Account Head</span>
                <span className="sm:col-span-2 pr-2 text-right">
                  Debit (Dr)
                </span>
                <span className="sm:col-span-2 pr-2 text-right">
                  Credit (Cr)
                </span>
                <span className="sm:col-span-3 pl-1">Line Memo</span>
              </div>

              <div className="space-y-2.5 min-w-0">
                {journalLines.map((line, idx) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/85 bg-white p-3 sm:grid-cols-12 sm:items-center min-w-0"
                  >
                    <div className="min-w-0 w-full sm:col-span-5">
                      <Select
                        value={line.accountHeadId}
                        onValueChange={(v) =>
                          setJournalLines((prev) =>
                            prev.map((item) =>
                              item.key === line.key
                                ? { ...item, accountHeadId: v }
                                : item
                            )
                          )
                        }
                        disabled={isPending}
                      >
                        <SelectTrigger className={SELECT_TRIGGER_XS_CLASS}>
                          <SelectValue
                            placeholder={`Account Head #${idx + 1}`}
                          />
                        </SelectTrigger>
                        <SelectContent className={SELECT_CONTENT_CLASS}>
                          {accountHeads.map((h) => (
                            <SelectItem
                              key={h.id}
                              value={h.id}
                              className={SELECT_ITEM_CLASS}
                            >
                              {h.code} — {h.name} [{CATEGORY_SHORT[h.category]}]
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="min-w-0 w-full sm:col-span-2">
                      <Input
                        placeholder="Debit"
                        value={line.debit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setJournalLines((prev) =>
                            prev.map((item) =>
                              item.key === line.key
                                ? {
                                    ...item,
                                    debit: val,
                                    credit: val.trim() ? "" : item.credit,
                                  }
                                : item
                            )
                          );
                        }}
                        disabled={isPending}
                        className={`${FIELD_CLASS} text-right font-tabular text-xs`}
                      />
                    </div>

                    <div className="min-w-0 w-full sm:col-span-2">
                      <Input
                        placeholder="Credit"
                        value={line.credit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setJournalLines((prev) =>
                            prev.map((item) =>
                              item.key === line.key
                                ? {
                                    ...item,
                                    credit: val,
                                    debit: val.trim() ? "" : item.debit,
                                  }
                                : item
                            )
                          );
                        }}
                        disabled={isPending}
                        className={`${FIELD_CLASS} text-right font-tabular text-xs`}
                      />
                    </div>

                    <div className="flex min-w-0 w-full items-center gap-1.5 sm:col-span-3">
                      <Input
                        placeholder="Line memo"
                        value={line.lineMemo}
                        onChange={(e) =>
                          setJournalLines((prev) =>
                            prev.map((item) =>
                              item.key === line.key
                                ? { ...item, lineMemo: e.target.value }
                                : item
                            )
                          )
                        }
                        disabled={isPending}
                        className={`${FIELD_CLASS} text-xs`}
                      />
                      {journalLines.length > 2 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-10 w-10 shrink-0 rounded-xl text-slate-400 hover:text-rose-600"
                          disabled={isPending}
                          onClick={() =>
                            setJournalLines((prev) =>
                              prev.filter((item) => item.key !== line.key)
                            )
                          }
                          aria-label="Remove journal line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Narration */}
          <div className="min-w-0 w-full border-t border-slate-200/75 pt-5">
            <Label
              htmlFor="voucher-narration"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Particulars / Narration *
            </Label>
            <Input
              id="voucher-narration"
              placeholder="Transaction particulars..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              disabled={isPending}
              className={FIELD_CLASS}
            />
          </div>
          </div>
        </GlassSpotlightCard>
      </div>

      {/* Card-Aligned Floating Sticky Bottom Action Bar */}
      <div className="sticky bottom-3 z-20 mt-auto pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-xl px-4 sm:px-5 py-3 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5">
          <div className="flex flex-wrap items-center gap-2">
            {balanceSummary.isBalanced ? (
              <Badge
                variant="emerald"
                className="gap-1.5 px-2.5 py-1 text-xs font-semibold font-tabular"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Dr{" "}
                {formatBDT(balanceSummary.totalDebit, { showDecimals: true })} ·
                Cr{" "}
                {formatBDT(balanceSummary.totalCredit, { showDecimals: true })}
              </Badge>
            ) : balanceSummary.diff.gt(0) ? (
              <Badge
                variant="amber"
                className="gap-1.5 px-2.5 py-1 text-xs font-semibold font-tabular"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                Dr{" "}
                {formatBDT(balanceSummary.totalDebit, { showDecimals: true })} ·
                Cr{" "}
                {formatBDT(balanceSummary.totalCredit, { showDecimals: true })}{" "}
                (Diff {formatBDT(balanceSummary.diff, { showDecimals: true })})
              </Badge>
            ) : (
              <Badge
                variant="secondary"
                className="px-2.5 py-1 text-xs font-medium font-tabular"
              >
                Dr{" "}
                {formatBDT(balanceSummary.totalDebit, { showDecimals: true })} ·
                Cr{" "}
                {formatBDT(balanceSummary.totalCredit, { showDecimals: true })}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              asChild
              disabled={isPending}
              className="rounded-xl"
            >
              <Link href={voucherRegisterPath}>Cancel</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSave("DRAFT")}
              disabled={isPending || !balanceSummary.isBalanced}
              className="rounded-xl"
            >
              {isPending && submittingMode === "DRAFT" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Draft"
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => handleSave("SUBMITTED")}
              disabled={isPending || !balanceSummary.isBalanced}
              className="rounded-xl"
            >
              {isPending && submittingMode === "SUBMITTED" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Submit for Approval"
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
