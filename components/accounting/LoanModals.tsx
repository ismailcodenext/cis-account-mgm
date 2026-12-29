"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  Eye,
  HandCoins,
  Landmark,
  Loader2,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import {
  createLoanAction,
  recordLoanRepaymentAction,
} from "@/actions/loan.actions";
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
import { Switch } from "@/components/ui/switch";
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
  LoanStatusType,
  MfsProviderType,
  SerializedLoanRow,
  TreasuryChannelType,
} from "@/types";

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";
const SELECT_TRIGGER_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";
const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";
const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

const LOAN_STATUS_LABEL: Record<LoanStatusType, string> = {
  ACTIVE: "Active",
  PAID: "Paid",
};

function safeDec(raw: string): Decimal {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

// ============================================================================
// 1. Record Institutional / Bank Loan Drawdown Modal (RV -> Dr Treasury, Cr 2010 Liability)
// ============================================================================

interface CreateLoanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  generalProjectId: string;
  treasuryAccounts: SimpleTreasuryOption[];
  onSuccess: (message: string) => void;
}

export function CreateLoanModal({
  open,
  onOpenChange,
  generalProjectId,
  treasuryAccounts,
  onSuccess,
}: CreateLoanModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [loanDate, setLoanDate] = useState(getDhakaTodayYmd());
  const [lenderTitle, setLenderTitle] = useState("");
  const [loanAccountNo, setLoanAccountNo] = useState("");
  const [principalAmount, setPrincipalAmount] = useState("");
  const [interestAmount, setInterestAmount] = useState("0.00");
  const [interestRate, setInterestRate] = useState("");
  const [monthlyInstallment, setMonthlyInstallment] = useState("0.00");
  const [channel, setChannel] = useState<TreasuryChannelType>("BANK");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (!open) return;
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "BANK")?.channel ??
      treasuryAccounts[0]?.channel ??
      "BANK";
    const defaultAcc =
      treasuryAccounts.find((t) => t.channel === defaultCh) ??
      treasuryAccounts[0];

    setErrorMsg(null);
    setLoanDate(getDhakaTodayYmd());
    setLenderTitle("");
    setLoanAccountNo("");
    setPrincipalAmount("");
    setInterestAmount("0.00");
    setInterestRate("");
    setMonthlyInstallment("0.00");
    setChannel(defaultCh);
    setTreasuryAccountId(defaultAcc?.id ?? "");
    setMfsProvider("");
    setMfsTrxId("");
    setRemarks("");
  }, [open, treasuryAccounts]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  const principalDec = safeDec(principalAmount);
  const interestDec = safeDec(interestAmount);
  const totalScheduled = principalDec.plus(interestDec);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (lenderTitle.trim().length < 2) {
      setErrorMsg("Enter the Bank or Institutional Lender title.");
      return;
    }
    if (principalDec.lte(0)) {
      setErrorMsg("Enter a valid positive Loan Principal Amount.");
      return;
    }
    if (!treasuryAccountId) {
      setErrorMsg(`Select an active GENERAL ${channel} treasury account.`);
      return;
    }

    startTransition(async () => {
      const res = await createLoanAction({
        projectId: generalProjectId,
        loanDate,
        lenderTitle: lenderTitle.trim(),
        loanAccountNo: loanAccountNo.trim(),
        principalAmount: principalAmount.trim(),
        interestAmount: interestAmount.trim() || "0",
        interestRate: interestRate.trim(),
        monthlyInstallment: monthlyInstallment.trim() || "0",
        channel,
        treasuryAccountId,
        mfsProvider: channel === "MFS" ? mfsProvider : "",
        mfsTrxId: channel === "MFS" ? mfsTrxId.trim() : "",
        remarks: remarks.trim(),
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to record institutional loan.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "Loan liability recorded and RV posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[660px]">
        <DialogHeader icon={<HandCoins className="h-4 w-4" />}>
          <DialogTitle>Record Bank / Institutional Loan (Liability)</DialogTitle>
          <DialogDescription>
            Records proceeds strictly as Balance Sheet Liability (RV: Dr
            Treasury, Cr 2010 Bank Loan Payable — never included in Income).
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
                  htmlFor="loan-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Drawdown Date *
                </Label>
                <Input
                  id="loan-date"
                  type="date"
                  value={loanDate}
                  onChange={(e) => setLoanDate(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-5">
                <Label
                  htmlFor="loan-lender"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  A/C Title (Bank / Lender) *
                </Label>
                <Input
                  id="loan-lender"
                  placeholder="e.g., Sonali Bank Institutional Facility"
                  value={lenderTitle}
                  onChange={(e) => setLenderTitle(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-3">
                <Label
                  htmlFor="loan-ac-no"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Loan A/C No.
                </Label>
                <Input
                  id="loan-ac-no"
                  placeholder="e.g., LN-44021"
                  value={loanAccountNo}
                  onChange={(e) => setLoanAccountNo(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 min-w-0">
              <div className="min-w-0 w-full">
                <Label
                  htmlFor="loan-principal"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Loan Amount (BDT) *
                </Label>
                <Input
                  id="loan-principal"
                  placeholder="0.00"
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="loan-interest"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Total Interest (BDT)
                </Label>
                <Input
                  id="loan-interest"
                  placeholder="0.00"
                  value={interestAmount}
                  onChange={(e) => setInterestAmount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="loan-rate"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Rate % (Optional)
                </Label>
                <Input
                  id="loan-rate"
                  placeholder="e.g., 9.50"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="loan-emi"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Monthly Installment
                </Label>
                <Input
                  id="loan-emi"
                  placeholder="0.00"
                  value={monthlyInstallment}
                  onChange={(e) => setMonthlyInstallment(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>
            </div>

            {/* Receiving Treasury */}
            <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3.5 min-w-0 overflow-hidden">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                <div className="min-w-0 w-full sm:col-span-5">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Receipt Channel *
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
                    Deposit Into GENERAL Treasury Account *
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
                <div className="grid grid-cols-1 gap-3 border-t border-indigo-200/60 pt-3 sm:grid-cols-2 min-w-0">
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
                      htmlFor="loan-mfs-trx"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Transaction ID (TrxID) *
                    </Label>
                    <Input
                      id="loan-mfs-trx"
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

            <div className="min-w-0 w-full">
              <Label
                htmlFor="loan-remarks"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Sanction Reference / Notes
              </Label>
              <Input
                id="loan-remarks"
                placeholder="e.g., Board resolution #2026-08, 12-month repayment tenure"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge variant="indigo" className="font-tabular">
              Total Scheduled: {formatBDT(totalScheduled, { showDecimals: true })} (Liability Only)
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
                disabled={isPending || principalDec.lte(0)}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting RV...
                  </>
                ) : (
                  "Record Loan & Post RV"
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
// 2. Record Loan Installment Repayment Modal (PV -> Dr 2010 + Dr 5030, Cr Treasury)
// ============================================================================

interface RepayLoanModalProps {
  loan: SerializedLoanRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  onSuccess: (message: string) => void;
}

export function RepayLoanModal({
  loan,
  open,
  onOpenChange,
  treasuryAccounts,
  expenseHeads,
  onSuccess,
}: RepayLoanModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [repaymentDate, setRepaymentDate] = useState(getDhakaTodayYmd());
  const [principalPaid, setPrincipalPaid] = useState("");
  const [interestPaid, setInterestPaid] = useState("0.00");
  const [interestExpenseHeadId, setInterestExpenseHeadId] =
    useState("__AUTO_5030__");
  const [channel, setChannel] = useState<TreasuryChannelType>("BANK");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState(getDhakaTodayYmd());
  const [remarks, setRemarks] = useState("");
  const [markPaidOnPrincipal, setMarkPaidOnPrincipal] = useState(false);

  useEffect(() => {
    if (!open || !loan) return;
    const today = getDhakaTodayYmd();
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "BANK")?.channel ??
      treasuryAccounts[0]?.channel ??
      "BANK";
    const interestHead5030 = expenseHeads.find((h) => h.code === "5030");

    const remPrincipal = new Decimal(loan.principalRemaining);
    const emi = new Decimal(loan.monthlyInstallment);
    const suggestedPrincipal =
      emi.gt(0) && emi.lte(remPrincipal) ? emi : remPrincipal;

    setErrorMsg(null);
    setRepaymentDate(today);
    setPrincipalPaid(suggestedPrincipal.toFixed(2));
    setInterestPaid("0.00");
    setInterestExpenseHeadId(interestHead5030?.id ?? "__AUTO_5030__");
    setChannel(defaultCh);
    setTreasuryAccountId(
      treasuryAccounts.find((t) => t.channel === defaultCh)?.id ?? ""
    );
    setMfsProvider("");
    setMfsTrxId("");
    setChequeNo("");
    setChequeDate(today);
    setRemarks("");
    setMarkPaidOnPrincipal(false);
  }, [open, loan, treasuryAccounts, expenseHeads]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  if (!loan) return null;

  const principalRemainingDec = new Decimal(loan.principalRemaining);
  const pDec = safeDec(principalPaid);
  const iDec = safeDec(interestPaid);
  const totalPayment = pDec.plus(iDec);
  const exceedsPrincipal = pDec.gt(principalRemainingDec);
  const settlesAllPrincipal =
    !exceedsPrincipal && pDec.equals(principalRemainingDec) && pDec.gt(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (totalPayment.lte(0)) {
      setErrorMsg("Enter a positive Principal and/or Interest payment amount.");
      return;
    }
    if (exceedsPrincipal) {
      setErrorMsg(
        `Principal payment exceeds remaining principal (${formatBDT(principalRemainingDec, { showDecimals: true })}).`
      );
      return;
    }
    if (!treasuryAccountId) {
      setErrorMsg(`Select an active GENERAL ${channel} treasury account.`);
      return;
    }

    startTransition(async () => {
      const res = await recordLoanRepaymentAction({
        loanId: loan.id,
        repaymentDate,
        principalPaid: principalPaid.trim() || "0",
        interestPaid: interestPaid.trim() || "0",
        interestExpenseHeadId: iDec.gt(0) ? interestExpenseHeadId : "",
        channel,
        treasuryAccountId,
        mfsProvider: channel === "MFS" ? mfsProvider : "",
        mfsTrxId: channel === "MFS" ? mfsTrxId.trim() : "",
        cheque:
          channel === "BANK" && chequeNo.trim()
            ? {
                chequeNo: chequeNo.trim(),
                chequeDate: chequeDate || repaymentDate,
                payeeName: loan.lenderTitle,
              }
            : undefined,
        remarks: remarks.trim(),
        markPaidOnPrincipalSettlement:
          settlesAllPrincipal && markPaidOnPrincipal,
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to post loan repayment.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "Loan installment posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader icon={<Receipt className="h-4 w-4" />}>
          <DialogTitle>Record Loan Repayment — {loan.lenderTitle}</DialogTitle>
          <DialogDescription>
            Principal Remaining (GL 2010):{" "}
            {formatBDT(loan.principalRemaining, { showDecimals: true })} · Total
            Schedule Outstanding:{" "}
            {formatBDT(loan.outstanding, { showDecimals: true })}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 min-w-0">
              <div className="min-w-0 w-full">
                <Label
                  htmlFor="rep-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Payment Date *
                </Label>
                <Input
                  id="rep-date"
                  type="date"
                  value={repaymentDate}
                  onChange={(e) => {
                    setRepaymentDate(e.target.value);
                    if (!chequeNo) setChequeDate(e.target.value);
                  }}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="rep-principal"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Principal Paid (Dr 2010)
                </Label>
                <Input
                  id="rep-principal"
                  placeholder="0.00"
                  value={principalPaid}
                  onChange={(e) => setPrincipalPaid(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="rep-interest"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Interest Paid (Expense)
                </Label>
                <Input
                  id="rep-interest"
                  placeholder="0.00"
                  value={interestPaid}
                  onChange={(e) => setInterestPaid(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>
            </div>

            {iDec.gt(0) && (
              <div className="min-w-0 w-full">
                <Label className="mb-1 block text-xs font-semibold text-slate-700">
                  Interest Expense Account Head (GENERAL)
                </Label>
                <Select
                  value={interestExpenseHeadId}
                  onValueChange={setInterestExpenseHeadId}
                  disabled={isPending}
                >
                  <SelectTrigger className={SELECT_TRIGGER_CLASS}>
                    <SelectValue placeholder="Select Interest Expense Head" />
                  </SelectTrigger>
                  <SelectContent className={SELECT_CONTENT_CLASS}>
                    {!expenseHeads.some((h) => h.code === "5030") && (
                      <SelectItem
                        value="__AUTO_5030__"
                        className={SELECT_ITEM_CLASS}
                      >
                        5030 — Bank Loan Interest &amp; Finance Charges (Auto-create)
                      </SelectItem>
                    )}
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
            )}

            {/* Channel & Treasury */}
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
                      htmlFor="rep-mfs-trx"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Transaction ID (TrxID) *
                    </Label>
                    <Input
                      id="rep-mfs-trx"
                      placeholder="MFS TrxID"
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
                      htmlFor="rep-chq-no"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque No. (Optional)
                    </Label>
                    <Input
                      id="rep-chq-no"
                      placeholder="Leave blank for auto-debit / EFT"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="rep-chq-date"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Date
                    </Label>
                    <Input
                      id="rep-chq-date"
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

            {settlesAllPrincipal && new Decimal(loan.interestAmount).gt(0) && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-950">
                    Close Loan as Paid (Early Principal Payoff)
                  </p>
                  <p className="text-[11px] text-emerald-800/85">
                    Full principal is being settled. Enable if remaining
                    scheduled interest is waived.
                  </p>
                </div>
                <Switch
                  checked={markPaidOnPrincipal}
                  onCheckedChange={setMarkPaidOnPrincipal}
                  disabled={isPending}
                />
              </div>
            )}

            <div className="min-w-0 w-full">
              <Label
                htmlFor="rep-remarks"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Installment Remarks
              </Label>
              <Input
                id="rep-remarks"
                placeholder="e.g., Installment #03 — December 2026"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge
              variant={exceedsPrincipal ? "red" : "blue"}
              className="font-tabular"
            >
              {exceedsPrincipal
                ? "Principal exceeds remaining!"
                : `Total PV: ${formatBDT(totalPayment, { showDecimals: true })}`}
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
                disabled={
                  isPending || totalPayment.lte(0) || exceedsPrincipal
                }
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting PV...
                  </>
                ) : (
                  "Post Repayment (PV)"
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
// 3. Loan Schedule & Repayment History Detail Modal (Reconciles GL 2010 Principal)
// ============================================================================

interface LoanDetailModalProps {
  loan: SerializedLoanRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  onOpenRepay: (loan: SerializedLoanRow) => void;
}

export function LoanDetailModal({
  loan,
  open,
  onOpenChange,
  canManage,
  onOpenRepay,
}: LoanDetailModalProps) {
  if (!loan) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px]">
        <DialogHeader icon={<Eye className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{loan.lenderTitle}</DialogTitle>
            <StatusBadge status={LOAN_STATUS_LABEL[loan.status]} />
            <StatusBadge status="Liability Only" />
          </div>
          <DialogDescription>
            Drawdown {loan.loanDate} · Receipt Voucher:{" "}
            {loan.receiptVoucherNo ?? "—"}
            {loan.loanAccountNo ? ` · A/C ${loan.loanAccountNo}` : ""}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 overflow-x-hidden">
          {/* Schedule & GL 2010 Reconciliation Card */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-3.5 text-xs sm:grid-cols-4">
            <div>
              <p className="text-[10px] uppercase text-slate-500">
                Principal Drawn
              </p>
              <p className="mt-0.5 font-bold text-slate-950 font-tabular">
                {formatBDT(loan.principalAmount, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">
                Scheduled Interest
              </p>
              <p className="mt-0.5 font-semibold text-slate-800 font-tabular">
                {formatBDT(loan.interestAmount, { showDecimals: true })}
                {loan.interestRate ? ` (${loan.interestRate}%)` : ""}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-indigo-700 font-semibold">
                Principal Remaining (GL 2010)
              </p>
              <p className="mt-0.5 font-bold text-indigo-800 font-tabular">
                {formatBDT(loan.principalRemaining, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">
                Total Schedule Outstanding
              </p>
              <p className="mt-0.5 font-bold text-[#0B46B8] font-tabular">
                {formatBDT(loan.outstanding, { showDecimals: true })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
            <span>
              Principal paid to date:{" "}
              <strong className="font-tabular text-slate-900">
                {formatBDT(loan.principalPaidTotal, { showDecimals: true })}
              </strong>{" "}
              · Interest expensed:{" "}
              <strong className="font-tabular text-slate-900">
                {formatBDT(loan.interestPaidTotal, { showDecimals: true })}
              </strong>{" "}
              · Monthly EMI:{" "}
              <strong className="font-tabular text-slate-900">
                {formatBDT(loan.monthlyInstallment, { showDecimals: true })}
              </strong>
            </span>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Installment Repayment History ({loan.repayments.length})
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/90 hover:bg-slate-50/90">
                    <TableHead className="px-3 text-[11px]">Date &amp; Voucher</TableHead>
                    <TableHead className="px-3 text-right text-[11px]">
                      Principal
                    </TableHead>
                    <TableHead className="px-3 text-right text-[11px]">
                      Interest
                    </TableHead>
                    <TableHead className="px-3 text-right text-[11px]">
                      Total Paid
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loan.repayments.length > 0 ? (
                    loan.repayments.map((rep) => (
                      <TableRow key={rep.id} className="border-slate-200/60">
                        <TableCell className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-slate-600">
                              {rep.repaymentDate}
                            </span>
                            {rep.voucherNo && (
                              <span className="font-mono text-[11px] font-bold text-[#0B46B8]">
                                {rep.voucherNo}
                              </span>
                            )}
                          </div>
                          {rep.remarks && (
                            <p className="text-[11px] text-slate-500">
                              {rep.remarks}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-indigo-700 whitespace-nowrap">
                          {formatBDT(rep.principalPaid, { showDecimals: true })}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right font-tabular text-xs text-amber-700 whitespace-nowrap">
                          {formatBDT(rep.interestPaid, { showDecimals: true })}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                          {formatBDT(rep.totalPaid, { showDecimals: true })}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-16 text-center text-xs text-slate-500"
                      >
                        No repayments posted yet.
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
          {canManage && loan.status === "ACTIVE" && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onOpenRepay(loan);
              }}
            >
              <Landmark className="h-3.5 w-3.5" />
              Record Installment
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
