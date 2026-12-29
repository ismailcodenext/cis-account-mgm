"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  FilePlus2,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  createVoucherAction,
  updateDraftVoucherAction,
} from "@/actions/voucher.actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

interface VoucherFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: {
    id: string;
    code: string;
    name: string;
    isGeneral: boolean;
  };
  accountHeads: VoucherAccountHeadOption[];
  treasuryAccounts: VoucherTreasuryOption[];
  editingVoucher: SerializedVoucherRow | null;
  onSaved: (message: string) => void;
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
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

const SELECT_TRIGGER_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";

const SELECT_TRIGGER_XS_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-xs [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";

const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";

const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

const MODE_META: Array<{
  value: VoucherModeType;
  short: string;
  label: string;
  hint: string;
  icon: typeof ArrowDownLeft;
}> = [
  {
    value: "RV",
    short: "RV+",
    label: "Receipt",
    hint: "Inflow into Cash, Bank, or MFS",
    icon: ArrowDownLeft,
  },
  {
    value: "PV",
    short: "PV−",
    label: "Payment",
    hint: "Outflow via Cash, Cheque, or MFS",
    icon: ArrowUpRight,
  },
  {
    value: "CV",
    short: "CV",
    label: "Contra",
    hint: "Transfer between Cash, Bank & MFS",
    icon: ArrowLeftRight,
  },
  {
    value: "JV",
    short: "JV",
    label: "Journal",
    hint: "Multi-line non-cash Dr = Cr adjustment",
    icon: BookOpenCheck,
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

export function VoucherFormModal({
  open,
  onOpenChange,
  workspace,
  accountHeads,
  treasuryAccounts,
  editingVoucher,
  onSaved,
}: VoucherFormModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittingMode, setSubmittingMode] = useState<
    "DRAFT" | "SUBMITTED" | null
  >(null);

  const [mode, setMode] = useState<VoucherModeType>("PV");
  const [voucherDate, setVoucherDate] = useState<string>(getDhakaTodayYmd());
  const [channel, setChannel] = useState<TreasuryChannelType>("BANK");
  const [treasuryAccountId, setTreasuryAccountId] = useState<string>("");
  const [counterTreasuryAccountId, setCounterTreasuryAccountId] =
    useState<string>("");
  const [contraAmount, setContraAmount] = useState<string>("");
  const [payeeOrSource, setPayeeOrSource] = useState<string>("");
  const [narration, setNarration] = useState<string>("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState<string>("");

  // Cheque fields
  const [chequeNo, setChequeNo] = useState<string>("");
  const [chequeDate, setChequeDate] = useState<string>(getDhakaTodayYmd());
  const [chequePayee, setChequePayee] = useState<string>("");
  const [chequeBankName, setChequeBankName] = useState<string>("");
  const [chequeRemarks, setChequeRemarks] = useState<string>("");

  const [entries, setEntries] = useState<SimpleEntryRow[]>([
    { key: "entry-0", accountHeadId: "", amount: "", lineMemo: "" },
  ]);

  const [journalLines, setJournalLines] = useState<JournalRow[]>([
    { key: "jv-0", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
    { key: "jv-1", accountHeadId: "", debit: "", credit: "", lineMemo: "" },
  ]);

  // Populate form when modal opens
  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setSubmittingMode(null);

    const today = getDhakaTodayYmd();

    if (editingVoucher) {
      setMode(editingVoucher.mode);
      setVoucherDate(editingVoucher.voucherDate);
      setPayeeOrSource(editingVoucher.payeeOrSource ?? "");
      setNarration(editingVoucher.narration);
      setMfsProvider(
        (editingVoucher.mfsProvider as MfsProviderType | null) ?? ""
      );
      setMfsTrxId(editingVoucher.mfsTrxId ?? "");

      if (editingVoucher.chequeRecord) {
        setChequeNo(editingVoucher.chequeRecord.chequeNo);
        setChequeDate(editingVoucher.chequeRecord.chequeDate);
        setChequePayee(editingVoucher.chequeRecord.payeeName);
        setChequeBankName(editingVoucher.chequeRecord.bankName);
        setChequeRemarks(editingVoucher.chequeRecord.remarks ?? "");
      } else {
        setChequeNo("");
        setChequeDate(editingVoucher.voucherDate);
        setChequePayee("");
        setChequeBankName("");
        setChequeRemarks("");
      }

      if (editingVoucher.mode === "RV" || editingVoucher.mode === "PV") {
        const ch: TreasuryChannelType =
          editingVoucher.channel === "BANK" || editingVoucher.channel === "MFS"
            ? editingVoucher.channel
            : "CASH";
        setChannel(ch);
        setTreasuryAccountId(editingVoucher.treasuryAccountId ?? "");
        setCounterTreasuryAccountId("");
        setContraAmount("");

        const linkedTreasury = treasuryAccounts.find(
          (t) => t.id === editingVoucher.treasuryAccountId
        );
        const counterLines = editingVoucher.lines.filter((line) => {
          if (
            linkedTreasury &&
            line.accountHeadId === linkedTreasury.accountHeadId
          ) {
            return false;
          }
          return editingVoucher.mode === "RV"
            ? new Decimal(line.credit).gt(0)
            : new Decimal(line.debit).gt(0);
        });

        setEntries(
          counterLines.length > 0
            ? counterLines.map((line, idx) => ({
                key: `entry-${idx}-${line.id}`,
                accountHeadId: line.accountHeadId,
                amount: editingVoucher.mode === "RV" ? line.credit : line.debit,
                lineMemo: line.lineMemo ?? "",
              }))
            : [{ key: makeKey("entry"), accountHeadId: "", amount: "", lineMemo: "" }]
        );
        setJournalLines([
          { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
          { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
        ]);
      } else if (editingVoucher.mode === "CV") {
        setChannel("CASH");
        setTreasuryAccountId(editingVoucher.treasuryAccountId ?? "");
        setCounterTreasuryAccountId(
          editingVoucher.counterTreasuryAccountId ?? ""
        );
        setContraAmount(editingVoucher.totalAmount);
        setEntries([
          { key: makeKey("entry"), accountHeadId: "", amount: "", lineMemo: "" },
        ]);
        setJournalLines([
          { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
          { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
        ]);
      } else {
        setChannel("CASH");
        setTreasuryAccountId("");
        setCounterTreasuryAccountId("");
        setContraAmount("");
        setEntries([
          { key: makeKey("entry"), accountHeadId: "", amount: "", lineMemo: "" },
        ]);
        setJournalLines(
          editingVoucher.lines.length >= 2
            ? editingVoucher.lines.map((line, idx) => ({
                key: `jv-${idx}-${line.id}`,
                accountHeadId: line.accountHeadId,
                debit: new Decimal(line.debit).gt(0) ? line.debit : "",
                credit: new Decimal(line.credit).gt(0) ? line.credit : "",
                lineMemo: line.lineMemo ?? "",
              }))
            : [
                { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
                { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
              ]
        );
      }
      return;
    }

    // Fresh voucher defaults
    const defaultChannel: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "BANK")
        ? "BANK"
        : treasuryAccounts[0]?.channel ?? "CASH";
    const defaultTreasury =
      treasuryAccounts.find((t) => t.channel === defaultChannel) ??
      treasuryAccounts[0];

    setMode("PV");
    setVoucherDate(today);
    setChannel(defaultChannel);
    setTreasuryAccountId(defaultTreasury?.id ?? "");
    setCounterTreasuryAccountId(
      treasuryAccounts.find((t) => t.id !== defaultTreasury?.id)?.id ?? ""
    );
    setContraAmount("");
    setPayeeOrSource("");
    setNarration("");
    setMfsProvider("");
    setMfsTrxId("");
    setChequeNo("");
    setChequeDate(today);
    setChequePayee("");
    setChequeBankName(defaultTreasury?.institution ?? "");
    setChequeRemarks("");
    setEntries([
      { key: makeKey("entry"), accountHeadId: "", amount: "", lineMemo: "" },
    ]);
    setJournalLines([
      { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
      { key: makeKey("jv"), accountHeadId: "", debit: "", credit: "", lineMemo: "" },
    ]);
  }, [open, editingVoucher, treasuryAccounts]);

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

  // Sync treasury selection when channel changes in RV/PV mode
  const handleChannelChange = (nextChannel: TreasuryChannelType) => {
    setChannel(nextChannel);
    const matching = treasuryAccounts.filter((t) => t.channel === nextChannel);
    const first = matching[0];
    setTreasuryAccountId(first?.id ?? "");
    if (nextChannel === "BANK" && first?.institution && !chequeBankName) {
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

  // Switch mode cleanly
  const handleModeChange = (nextMode: VoucherModeType) => {
    setMode(nextMode);
    setErrorMessage(null);
    if (nextMode === "RV" || nextMode === "PV") {
      const matching = treasuryAccounts.filter((t) => t.channel === channel);
      if (matching.length > 0 && !matching.some((t) => t.id === treasuryAccountId)) {
        setTreasuryAccountId(matching[0].id);
      }
    } else if (nextMode === "CV") {
      if (!treasuryAccountId && treasuryAccounts[0]) {
        setTreasuryAccountId(treasuryAccounts[0].id);
      }
      const srcId = treasuryAccountId || treasuryAccounts[0]?.id || "";
      if (
        !counterTreasuryAccountId ||
        counterTreasuryAccountId === srcId
      ) {
        const other = treasuryAccounts.find((t) => t.id !== srcId);
        setCounterTreasuryAccountId(other?.id ?? "");
      }
    }
  };

  // Counter Account Heads for RV/PV (sorted cleanly by relevance, excluding selected treasury head)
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

  // Exact Decimal.js Live Balance Calculation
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
        isBalanced: total.gt(0) && hasValidRows,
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

    // JV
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
        !hasInvalidLine &&
        validLineCount >= 2 &&
        dr.gt(0) &&
        dr.equals(cr),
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
      setErrorMessage("Please enter a narration (at least 3 characters).");
      return;
    }

    if ((mode === "RV" || mode === "PV") && !treasuryAccountId) {
      setErrorMessage("Please select an active Treasury Account.");
      return;
    }

    if (
      (mode === "RV" || mode === "PV") &&
      channel === "MFS" &&
      (!mfsProvider || mfsTrxId.trim().length < 3)
    ) {
      setErrorMessage(
        "Select an MFS provider (bKash/Nagad/Rocket) and enter a valid TrxID."
      );
      return;
    }

    if (!balanceSummary.isBalanced) {
      setErrorMessage(
        mode === "JV"
          ? "Journal lines must have at least 2 entries with Total Debit equal to Total Credit."
          : "Complete all required accounts and enter valid positive BDT amounts."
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
        (mode !== "JV" && channel === "MFS") || contraInvolvesMfs
          ? mfsProvider
          : "",
      mfsTrxId:
        (mode !== "JV" && channel === "MFS") || contraInvolvesMfs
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

      setSubmittingMode(null);

      if (!result.success) {
        setErrorMessage(result.error ?? "Failed to save voucher.");
        return;
      }

      onOpenChange(false);
      onSaved(result.message ?? "Voucher saved.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[760px]">
        <DialogHeader icon={<FilePlus2 className="h-4 w-4" />}>
          <DialogTitle>
            {editingVoucher
              ? `Edit Voucher — ${editingVoucher.voucherNo}`
              : `Create Double-Entry Voucher · ${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")}`}
          </DialogTitle>
          <DialogDescription>
            Record balanced Receipt (RV+), Payment (PV−), Contra (CV), or
            Journal (JV) transactions in BDT.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden">
          <DialogBody className="space-y-4 py-4 overflow-x-hidden">
            {errorMessage && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{errorMessage}</span>
              </div>
            )}

            {/* Mode Selector Pills */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 min-w-0">
              {MODE_META.map((item) => {
                const Icon = item.icon;
                const active = mode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleModeChange(item.value)}
                    className={`group flex min-w-0 w-full flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? "border-[#1668E8] bg-[#1668E8]/[0.08] ring-2 ring-[#1668E8]/20"
                        : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex w-full min-w-0 items-center justify-between gap-1">
                      <span
                        className={`font-mono text-xs font-bold truncate ${
                          active ? "text-[#0B46B8]" : "text-slate-700"
                        }`}
                      >
                        {item.short}
                      </span>
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? "text-[#1668E8]" : "text-slate-400"
                        }`}
                      />
                    </div>
                    <span className="mt-1 w-full truncate text-xs font-semibold text-slate-900">
                      {item.label}
                    </span>
                    <span className="w-full text-[10px] text-slate-500 leading-tight line-clamp-1">
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Common Metadata Row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
              <div className="min-w-0 w-full sm:col-span-4">
                <Label
                  htmlFor="voucher-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Voucher Date *
                </Label>
                <Input
                  id="voucher-date"
                  type="date"
                  value={voucherDate}
                  onChange={(e) => {
                    setVoucherDate(e.target.value);
                    if (!chequeNo) setChequeDate(e.target.value);
                  }}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-8">
                <Label
                  htmlFor="voucher-payee"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  {mode === "RV"
                    ? "Received From (Donor / Source)"
                    : mode === "PV"
                      ? "Paid To (Payee / Vendor / Staff)"
                      : mode === "CV"
                        ? "Authorized Custodian / Reference"
                        : "Reference / Party (Optional)"}
                </Label>
                <Input
                  id="voucher-payee"
                  placeholder={
                    mode === "RV"
                      ? "e.g., Nippon Foundation Grant Tranche #03"
                      : mode === "PV"
                        ? "e.g., Square Pharmaceuticals / Center Staff"
                        : "e.g., Treasury Bank Deposit Slip"
                  }
                  value={payeeOrSource}
                  onChange={(e) => setPayeeOrSource(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            {/* RV / PV Treasury Channel & Account Selection */}
            {(mode === "RV" || mode === "PV") && (
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 min-w-0 overflow-hidden">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                  <div className="min-w-0 w-full sm:col-span-5">
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      Payment Channel *
                    </Label>
                    <div className="grid grid-cols-3 gap-1.5 min-w-0">
                      {(["CASH", "BANK", "MFS"] as TreasuryChannelType[]).map(
                        (ch) => (
                          <button
                            key={ch}
                            type="button"
                            disabled={isPending}
                            onClick={() => handleChannelChange(ch)}
                            className={`h-9 min-w-0 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                              channel === ch
                                ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {ch}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 w-full sm:col-span-7">
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      {mode === "RV"
                        ? "Deposit Into Treasury Account *"
                        : "Pay From Treasury Account *"}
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
                        No active {channel} treasury account configured in this
                        workspace.
                      </div>
                    )}
                  </div>
                </div>

                {/* MFS Details */}
                {channel === "MFS" && (
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3 sm:grid-cols-2 min-w-0">
                    <div className="min-w-0 w-full">
                      <Label className="mb-1 block text-xs font-semibold text-slate-700">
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
                          <SelectValue placeholder="Select bKash / Nagad / Rocket" />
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
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Transaction ID (TrxID) *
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

                {/* Bank Cheque Details */}
                {channel === "BANK" && (
                  <div className="space-y-2.5 border-t border-slate-200/70 pt-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-slate-700">
                        Bank Cheque Tracking (Optional)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Enter Cheque No. to track encashment clearance
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 min-w-0">
                      <div className="min-w-0 w-full">
                        <Label
                          htmlFor="chq-no"
                          className="mb-1 block text-[11px] font-medium text-slate-600"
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
                          className="mb-1 block text-[11px] font-medium text-slate-600"
                        >
                          Cheque Date
                        </Label>
                        <Input
                          id="chq-date"
                          type="date"
                          value={chequeDate}
                          onChange={(e) => setChequeDate(e.target.value)}
                          disabled={isPending || !chequeNo.trim()}
                          className={FIELD_CLASS}
                        />
                      </div>
                      <div className="min-w-0 w-full">
                        <Label
                          htmlFor="chq-payee"
                          className="mb-1 block text-[11px] font-medium text-slate-600"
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
                  </div>
                )}
              </div>
            )}

            {/* RV / PV Counter Account Head Entry Lines */}
            {(mode === "RV" || mode === "PV") && (
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800">
                      {mode === "RV"
                        ? "Credit Account Heads (Income / Liability / Source)"
                        : "Debit Account Heads (Expense / Asset / Settlement)"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {mode === "RV"
                        ? "Selected Treasury Account is automatically debited for the total."
                        : "Selected Treasury Account is automatically credited for the total."}
                    </p>
                  </div>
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

                <div className="space-y-2 min-w-0">
                  {entries.map((row, index) => (
                    <div
                      key={row.key}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 sm:grid-cols-12 sm:items-center min-w-0"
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
                            <SelectValue placeholder={`Account Head #${index + 1}`} />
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
                          placeholder="Amount (BDT)"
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
                          placeholder="Line memo (optional)"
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
                            className="h-9 w-9 shrink-0 text-slate-400 hover:text-rose-600"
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
              <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3.5 min-w-0 overflow-hidden">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      Source Account — From (Credited) *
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
                        <SelectValue placeholder="Select Source Treasury" />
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
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      Destination Account — To (Debited) *
                    </Label>
                    <Select
                      value={counterTreasuryAccountId}
                      onValueChange={setCounterTreasuryAccountId}
                      disabled={isPending}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="Select Destination Treasury" />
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

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="contra-amount"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Transfer Amount (BDT) *
                    </Label>
                    <Input
                      id="contra-amount"
                      placeholder="0.00"
                      value={contraAmount}
                      onChange={(e) => setContraAmount(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-tabular font-semibold`}
                    />
                  </div>

                  {contraInvolvesBank && (
                    <div className="min-w-0 w-full">
                      <Label
                        htmlFor="cv-cheque"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Cheque No. (Optional)
                      </Label>
                      <Input
                        id="cv-cheque"
                        placeholder="For cheque withdrawal"
                        value={chequeNo}
                        onChange={(e) => setChequeNo(e.target.value)}
                        disabled={isPending}
                        className={`${FIELD_CLASS} font-mono`}
                      />
                    </div>
                  )}

                  {contraInvolvesMfs && (
                    <div className="min-w-0 w-full">
                      <Label
                        htmlFor="cv-mfs-trx"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        MFS TrxID (Optional)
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
                  )}
                </div>
              </div>
            )}

            {/* JV (Journal) Multi-Line Entry Table */}
            {mode === "JV" && (
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800">
                      Double-Entry Journal Lines (Minimum 2 Lines)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Enter either Debit (Dr) or Credit (Cr) per line. Totals
                      must balance exactly.
                    </p>
                  </div>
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

                <div className="space-y-2 min-w-0">
                  {journalLines.map((line, idx) => (
                    <div
                      key={line.key}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 sm:grid-cols-12 sm:items-center min-w-0"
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
                            <SelectValue placeholder={`Account Head #${idx + 1}`} />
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
                          placeholder="Debit (Dr)"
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
                          placeholder="Credit (Cr)"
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
                          placeholder="Memo"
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
                            className="h-9 w-9 shrink-0 text-slate-400 hover:text-rose-600"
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
            <div className="min-w-0 w-full">
              <Label
                htmlFor="voucher-narration"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Particulars / Narration *
              </Label>
              <Input
                id="voucher-narration"
                placeholder="Concise audit description of this transaction..."
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            {/* Live Balance Verification Pill */}
            <div className="flex flex-wrap items-center gap-2">
              {balanceSummary.isBalanced ? (
                <Badge
                  variant="emerald"
                  className="gap-1.5 px-2.5 py-1 text-xs font-semibold font-tabular"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Balanced · Dr = Cr{" "}
                  {formatBDT(balanceSummary.totalDebit, { showDecimals: true })}
                </Badge>
              ) : balanceSummary.diff.gt(0) ? (
                <Badge
                  variant="red"
                  className="gap-1.5 px-2.5 py-1 text-xs font-semibold font-tabular"
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                  Out of balance by{" "}
                  {formatBDT(balanceSummary.diff, { showDecimals: true })}
                </Badge>
              ) : (
                <Badge
                  variant="secondary"
                  className="px-2.5 py-1 text-xs font-medium font-tabular"
                >
                  Dr {formatBDT(balanceSummary.totalDebit, { showDecimals: true })}{" "}
                  · Cr{" "}
                  {formatBDT(balanceSummary.totalCredit, { showDecimals: true })}
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSave("DRAFT")}
                disabled={isPending || !balanceSummary.isBalanced}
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
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
