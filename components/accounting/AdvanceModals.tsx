"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  ArrowDownLeft,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Loader2,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  createAdvanceAction,
  recordAdvanceAdjustmentAction,
} from "@/actions/advance.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";
import { formatBDT } from "@/lib/money";
import type {
  SimpleExpenseHeadOption,
  SimpleTreasuryOption,
} from "@/lib/batch2c-queries";
import type {
  AdvanceStatusType,
  MfsProviderType,
  SerializedAdvanceRow,
  TreasuryChannelType,
} from "@/types";

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";
const SELECT_TRIGGER_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";
const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";
const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

const ADVANCE_STATUS_LABEL: Record<AdvanceStatusType, string> = {
  PENDING: "Pending",
  PARTIAL: "Partial",
  SETTLED: "Settled",
};

function safeDec(raw: string): Decimal {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

// ============================================================================
// 1. Issue Advance Modal (PV -> Dr 1100 Advance Receivable, Cr Treasury)
// ============================================================================

interface IssueAdvanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  generalProjectId: string;
  treasuryAccounts: SimpleTreasuryOption[];
  onSuccess: (message: string) => void;
}

export function IssueAdvanceModal({
  open,
  onOpenChange,
  generalProjectId,
  treasuryAccounts,
  onSuccess,
}: IssueAdvanceModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [advanceDate, setAdvanceDate] = useState(getDhakaTodayYmd());
  const [accountTitle, setAccountTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<TreasuryChannelType>("CASH");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState(getDhakaTodayYmd());

  useEffect(() => {
    if (!open) return;
    const today = getDhakaTodayYmd();
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "CASH")?.channel ??
      treasuryAccounts[0]?.channel ??
      "CASH";
    const defaultAcc =
      treasuryAccounts.find((t) => t.channel === defaultCh) ??
      treasuryAccounts[0];

    setErrorMsg(null);
    setAdvanceDate(today);
    setAccountTitle("");
    setPurpose("");
    setAmount("");
    setChannel(defaultCh);
    setTreasuryAccountId(defaultAcc?.id ?? "");
    setMfsProvider("");
    setMfsTrxId("");
    setChequeNo("");
    setChequeDate(today);
  }, [open, treasuryAccounts]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  const handleChannelChange = (nextCh: TreasuryChannelType) => {
    setChannel(nextCh);
    const matching = treasuryAccounts.filter((t) => t.channel === nextCh);
    setTreasuryAccountId(matching[0]?.id ?? "");
    if (nextCh === "MFS" && !mfsProvider) {
      setMfsProvider("bKash");
    }
  };

  const parsedAmt = safeDec(amount);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (accountTitle.trim().length < 2) {
      setErrorMsg("Enter the recipient / A/C Title.");
      return;
    }
    if (purpose.trim().length < 3) {
      setErrorMsg("Enter a clear purpose for this advance.");
      return;
    }
    if (parsedAmt.lte(0)) {
      setErrorMsg("Enter a valid positive BDT advance amount.");
      return;
    }
    if (!treasuryAccountId) {
      setErrorMsg(`Select an active GENERAL ${channel} treasury account.`);
      return;
    }

    startTransition(async () => {
      const res = await createAdvanceAction({
        projectId: generalProjectId,
        advanceDate,
        accountTitle: accountTitle.trim(),
        purpose: purpose.trim(),
        amount: amount.trim(),
        channel,
        treasuryAccountId,
        mfsProvider: channel === "MFS" ? mfsProvider : "",
        mfsTrxId: channel === "MFS" ? mfsTrxId.trim() : "",
        cheque:
          channel === "BANK" && chequeNo.trim()
            ? {
                chequeNo: chequeNo.trim(),
                chequeDate: chequeDate || advanceDate,
                payeeName: accountTitle.trim(),
              }
            : undefined,
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to issue advance.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "Advance issued and voucher posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[620px]">
        <DialogHeader icon={<Wallet className="h-4 w-4" />}>
          <DialogTitle>Issue GENERAL Advance (PV)</DialogTitle>
          <DialogDescription>
            Disburse staff or vendor advance. Automatically posts an Approved PV
            voucher (Dr 1100 Advance Receivable, Cr Treasury).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden"
        >
          <DialogBody className="space-y-3.5 py-4 overflow-x-hidden">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
              <div className="min-w-0 w-full sm:col-span-4">
                <Label
                  htmlFor="adv-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Date *
                </Label>
                <Input
                  id="adv-date"
                  type="date"
                  value={advanceDate}
                  onChange={(e) => {
                    setAdvanceDate(e.target.value);
                    if (!chequeNo) setChequeDate(e.target.value);
                  }}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-8">
                <Label
                  htmlFor="adv-title"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  A/C Title (Staff / Vendor Name) *
                </Label>
                <Input
                  id="adv-title"
                  placeholder="e.g., Md. Rafiqul Islam — Field Logistics"
                  value={accountTitle}
                  onChange={(e) => setAccountTitle(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
              <div className="min-w-0 w-full sm:col-span-8">
                <Label
                  htmlFor="adv-purpose"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Purpose *
                </Label>
                <Input
                  id="adv-purpose"
                  placeholder="e.g., Procurement of training workshop supplies"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-4">
                <Label
                  htmlFor="adv-amount"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Amount (BDT) *
                </Label>
                <Input
                  id="adv-amount"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>
            </div>

            {/* Channel & Treasury */}
            <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 min-w-0 overflow-hidden">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                <div className="min-w-0 w-full sm:col-span-5">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Disbursement Channel *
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
                    Paying GENERAL Treasury Account *
                  </Label>
                  {channelAccounts.length > 0 ? (
                    <Select
                      value={treasuryAccountId}
                      onValueChange={setTreasuryAccountId}
                      disabled={isPending}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="Select Treasury Account" />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        {channelAccounts.map((t) => (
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
                    <div className="flex min-h-9 items-center rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs text-amber-800">
                      No active {channel} treasury account in GENERAL.
                    </div>
                  )}
                </div>
              </div>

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
                        <SelectValue placeholder="Select provider" />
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
                      htmlFor="adv-mfs-trx"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Transaction ID (TrxID) *
                    </Label>
                    <Input
                      id="adv-mfs-trx"
                      placeholder="e.g., BKH892310AA"
                      value={mfsTrxId}
                      onChange={(e) => setMfsTrxId(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono uppercase`}
                    />
                  </div>
                </div>
              )}

              {channel === "BANK" && (
                <div className="grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3 sm:grid-cols-2 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="adv-chq-no"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque No. (Optional)
                    </Label>
                    <Input
                      id="adv-chq-no"
                      placeholder="Leave blank for EFT/transfer"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="adv-chq-date"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Date
                    </Label>
                    <Input
                      id="adv-chq-date"
                      type="date"
                      value={chequeDate}
                      onChange={(e) => setChequeDate(e.target.value)}
                      disabled={isPending || !chequeNo.trim()}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
              )}
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge
              variant={parsedAmt.gt(0) ? "blue" : "secondary"}
              className="font-tabular"
            >
              PV Posting: {formatBDT(parsedAmt, { showDecimals: true })}
            </Badge>
            <div className="flex items-center justify-end gap-2">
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
                type="submit"
                size="sm"
                disabled={isPending || parsedAmt.lte(0)}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting PV...
                  </>
                ) : (
                  "Issue & Post PV"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 2. Adjust Advance Modal (JV Expense Settlement OR RV Cash/Bank/MFS Refund)
// ============================================================================

interface AdjustAdvanceModalProps {
  advance: SerializedAdvanceRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  onSuccess: (message: string) => void;
}

export function AdjustAdvanceModal({
  advance,
  open,
  onOpenChange,
  treasuryAccounts,
  expenseHeads,
  onSuccess,
}: AdjustAdvanceModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [settlementMode, setSettlementMode] = useState<
    "EXPENSE_SETTLEMENT" | "CASH_REFUND"
  >("EXPENSE_SETTLEMENT");
  const [adjustmentDate, setAdjustmentDate] = useState(getDhakaTodayYmd());
  const [amount, setAmount] = useState("");
  const [expenseAccountHeadId, setExpenseAccountHeadId] = useState("");
  const [channel, setChannel] = useState<TreasuryChannelType>("CASH");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (!open || !advance) return;
    setErrorMsg(null);
    setSettlementMode("EXPENSE_SETTLEMENT");
    setAdjustmentDate(getDhakaTodayYmd());
    setAmount(advance.balance);
    setExpenseAccountHeadId(expenseHeads[0]?.id ?? "");
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "CASH")?.channel ??
      treasuryAccounts[0]?.channel ??
      "CASH";
    setChannel(defaultCh);
    setTreasuryAccountId(
      treasuryAccounts.find((t) => t.channel === defaultCh)?.id ?? ""
    );
    setMfsProvider("");
    setMfsTrxId("");
    setRemarks("");
  }, [open, advance, expenseHeads, treasuryAccounts]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  if (!advance) return null;

  const remainingDec = new Decimal(advance.balance);
  const enteredDec = safeDec(amount);
  const exceedsBalance = enteredDec.gt(remainingDec);
  const projectedBalance = Decimal.max(
    new Decimal(0),
    remainingDec.minus(enteredDec)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (enteredDec.lte(0)) {
      setErrorMsg("Enter a valid positive adjustment amount.");
      return;
    }
    if (exceedsBalance) {
      setErrorMsg(
        `Adjustment cannot exceed remaining balance (${formatBDT(remainingDec, { showDecimals: true })}).`
      );
      return;
    }

    startTransition(async () => {
      const res = await recordAdvanceAdjustmentAction({
        advanceId: advance.id,
        adjustmentDate,
        settlementMode,
        amount: amount.trim(),
        expenseAccountHeadId:
          settlementMode === "EXPENSE_SETTLEMENT" ? expenseAccountHeadId : "",
        channel: settlementMode === "CASH_REFUND" ? channel : undefined,
        treasuryAccountId:
          settlementMode === "CASH_REFUND" ? treasuryAccountId : "",
        mfsProvider:
          settlementMode === "CASH_REFUND" && channel === "MFS"
            ? mfsProvider
            : "",
        mfsTrxId:
          settlementMode === "CASH_REFUND" && channel === "MFS"
            ? mfsTrxId.trim()
            : "",
        remarks: remarks.trim(),
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to record adjustment.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "Advance adjustment posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader icon={<Receipt className="h-4 w-4" />}>
          <DialogTitle>Adjust Advance — {advance.accountTitle}</DialogTitle>
          <DialogDescription>
            Remaining balance:{" "}
            {formatBDT(advance.balance, { showDecimals: true })} of{" "}
            {formatBDT(advance.amount, { showDecimals: true })}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden"
        >
          <DialogBody className="space-y-3.5 py-4 overflow-x-hidden">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{errorMsg}</span>
              </div>
            )}

            {/* Mode Switcher */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 min-w-0">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setSettlementMode("EXPENSE_SETTLEMENT")}
                className={`flex min-w-0 w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  settlementMode === "EXPENSE_SETTLEMENT"
                    ? "border-[#1668E8] bg-[#1668E8]/[0.08] ring-2 ring-[#1668E8]/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#1668E8]" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Expense Bill Settlement (JV)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Dr Expense Head, Cr 1100 Advance Receivable
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isPending}
                onClick={() => setSettlementMode("CASH_REFUND")}
                className={`flex min-w-0 w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                  settlementMode === "CASH_REFUND"
                    ? "border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-500/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <ArrowDownLeft className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Unspent Cash / Bank Refund (RV)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Dr Cash/Bank/MFS, Cr 1100 Advance Receivable
                  </p>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
              <div className="min-w-0 w-full">
                <Label
                  htmlFor="adj-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Adjustment Date *
                </Label>
                <Input
                  id="adj-date"
                  type="date"
                  value={adjustmentDate}
                  onChange={(e) => setAdjustmentDate(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="adj-amount"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Adjustment Amount (BDT) *
                </Label>
                <Input
                  id="adj-amount"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>
            </div>

            {settlementMode === "EXPENSE_SETTLEMENT" ? (
              <div className="min-w-0 w-full">
                <Label className="mb-1 block text-xs font-semibold text-slate-700">
                  GENERAL Expense Account Head *
                </Label>
                <Select
                  value={expenseAccountHeadId}
                  onValueChange={setExpenseAccountHeadId}
                  disabled={isPending}
                >
                  <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                    <SelectValue placeholder="Select Expense Head" />
                  </SelectTrigger>
                  <SelectContent className={SELECT_CONTENT_CLASS}>
                    {expenseHeads.map((h) => (
                      <SelectItem
                        key={h.id}
                        value={h.id}
                        className={SELECT_ITEM_CLASS}
                      >
                        {h.code} — {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5 min-w-0 overflow-hidden">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                  <div className="min-w-0 w-full sm:col-span-5">
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      Refund Channel *
                    </Label>
                    <div className="grid grid-cols-3 gap-1.5 min-w-0">
                      {(["CASH", "BANK", "MFS"] as TreasuryChannelType[]).map(
                        (ch) => (
                          <button
                            key={ch}
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              setChannel(ch);
                              const match = treasuryAccounts.filter(
                                (t) => t.channel === ch
                              );
                              setTreasuryAccountId(match[0]?.id ?? "");
                              if (ch === "MFS" && !mfsProvider) {
                                setMfsProvider("bKash");
                              }
                            }}
                            className={`h-9 min-w-0 rounded-lg border text-xs font-semibold cursor-pointer ${
                              channel === ch
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-white text-slate-700"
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
                      Receiving GENERAL Treasury Account *
                    </Label>
                    <Select
                      value={treasuryAccountId}
                      onValueChange={setTreasuryAccountId}
                      disabled={isPending}
                    >
                      <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                        <SelectValue placeholder="Select Treasury Account" />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        {channelAccounts.map((t) => (
                          <SelectItem
                            key={t.id}
                            value={t.id}
                            className={SELECT_ITEM_CLASS}
                          >
                            {t.code} — {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {channel === "MFS" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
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
                          <SelectValue placeholder="Select provider" />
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
                        htmlFor="adj-mfs-trx"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Refund TrxID *
                      </Label>
                      <Input
                        id="adj-mfs-trx"
                        placeholder="MFS TrxID"
                        value={mfsTrxId}
                        onChange={(e) => setMfsTrxId(e.target.value)}
                        disabled={isPending}
                        className={`${FIELD_CLASS} font-mono uppercase`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="min-w-0 w-full">
              <Label
                htmlFor="adj-remarks"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Bill Reference / Remarks
              </Label>
              <Input
                id="adj-remarks"
                placeholder="e.g., Submitted verified vendor invoices #104–#108"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge
              variant={exceedsBalance ? "red" : "emerald"}
              className="font-tabular"
            >
              {exceedsBalance
                ? "Exceeds balance!"
                : `Balance After: ${formatBDT(projectedBalance, { showDecimals: true })}`}
            </Badge>
            <div className="flex items-center justify-end gap-2">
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
                type="submit"
                size="sm"
                disabled={isPending || enteredDec.lte(0) || exceedsBalance}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting...
                  </>
                ) : settlementMode === "EXPENSE_SETTLEMENT" ? (
                  "Post Bill Adjustment (JV)"
                ) : (
                  "Post Refund Receipt (RV)"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 3. Advance History Detail Modal
// ============================================================================

interface AdvanceDetailModalProps {
  advance: SerializedAdvanceRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  onOpenAdjust: (advance: SerializedAdvanceRow) => void;
}

export function AdvanceDetailModal({
  advance,
  open,
  onOpenChange,
  canManage,
  onOpenAdjust,
}: AdvanceDetailModalProps) {
  if (!advance) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[660px]">
        <DialogHeader icon={<Eye className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{advance.accountTitle}</DialogTitle>
            <StatusBadge status={ADVANCE_STATUS_LABEL[advance.status]} />
          </div>
          <DialogDescription>
            Issued {advance.advanceDate} · Disbursement Voucher:{" "}
            {advance.disbursementVoucherNo ?? "—"} · By {advance.createdByName}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 overflow-x-hidden">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs space-y-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Purpose
              </p>
              <p className="mt-0.5 text-slate-900 break-words">
                {advance.purpose}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-slate-200/70 pt-2.5">
              <div>
                <p className="text-[10px] uppercase text-slate-500">Issued</p>
                <p className="font-bold text-slate-950 font-tabular">
                  {formatBDT(advance.amount, { showDecimals: true })}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500">Adjusted</p>
                <p className="font-bold text-emerald-700 font-tabular">
                  {formatBDT(advance.adjustedAmount, { showDecimals: true })}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-500">Balance</p>
                <p className="font-bold text-[#0B46B8] font-tabular">
                  {formatBDT(advance.balance, { showDecimals: true })}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Adjustment &amp; Settlement History ({advance.adjustments.length})
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/90 hover:bg-slate-50/90">
                    <TableHead className="px-3 text-[11px]">Date</TableHead>
                    <TableHead className="px-3 text-[11px]">Type &amp; Voucher</TableHead>
                    <TableHead className="px-3 text-[11px]">Remarks</TableHead>
                    <TableHead className="px-3 text-right text-[11px]">
                      Amount
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {advance.adjustments.length > 0 ? (
                    advance.adjustments.map((adj) => (
                      <TableRow key={adj.id} className="border-slate-200/60">
                        <TableCell className="px-3 py-2 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {adj.adjustmentDate}
                        </TableCell>
                        <TableCell className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                adj.settlementMode === "CASH_REFUND"
                                  ? "emerald"
                                  : "blue"
                              }
                              className="text-[10px]"
                            >
                              {adj.settlementMode === "CASH_REFUND"
                                ? "Refund (RV)"
                                : "Expense (JV)"}
                            </Badge>
                            {adj.voucherNo && (
                              <span className="font-mono text-[11px] font-semibold text-slate-800">
                                {adj.voucherNo}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-xs text-slate-600">
                          {adj.remarks || "—"}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-slate-950 whitespace-nowrap">
                          {formatBDT(adj.amount, { showDecimals: true })}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-16 text-center text-xs text-slate-500"
                      >
                        No adjustments recorded yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogBody>

        <DialogFooter className="justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {canManage && advance.status !== "SETTLED" && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenAdjust(advance);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Record Adjustment
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
