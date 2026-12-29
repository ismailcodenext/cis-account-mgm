"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import { AlertCircle, Loader2, PiggyBank } from "lucide-react";
import { recordPfWithdrawalAction } from "@/actions/pf.actions";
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
import type { SimpleTreasuryOption } from "@/lib/batch2c-queries";
import type {
  MfsProviderType,
  SerializedPfMemberSummaryRow,
  TreasuryChannelType,
} from "@/types";

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";
const SELECT_TRIGGER_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";
const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";
const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

function safeDec(raw: string): Decimal {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

interface PfWithdrawalModalProps {
  member: SerializedPfMemberSummaryRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treasuryAccounts: SimpleTreasuryOption[];
  onSuccess: (message: string) => void;
}

export function PfWithdrawalModal({
  member,
  open,
  onOpenChange,
  treasuryAccounts,
  onSuccess,
}: PfWithdrawalModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [withdrawalDate, setWithdrawalDate] = useState(getDhakaTodayYmd());
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<TreasuryChannelType>("BANK");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState(getDhakaTodayYmd());
  const [remarks, setRemarks] = useState("");

  useEffect(() => {
    if (!open || !member) return;
    const today = getDhakaTodayYmd();
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "BANK")?.channel ??
      treasuryAccounts[0]?.channel ??
      "BANK";
    const defaultAcc =
      treasuryAccounts.find((t) => t.channel === defaultCh) ??
      treasuryAccounts[0];

    setErrorMsg(null);
    setWithdrawalDate(today);
    setAmount(member.availableBalance);
    setChannel(defaultCh);
    setTreasuryAccountId(defaultAcc?.id ?? "");
    setMfsProvider("");
    setMfsTrxId("");
    setChequeNo("");
    setChequeDate(today);
    setRemarks("");
  }, [open, member, treasuryAccounts]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  if (!member) return null;

  const availableDec = new Decimal(member.availableBalance);
  const enteredDec = safeDec(amount);
  const exceedsAvailable = enteredDec.gt(availableDec);
  const remainingAfter = Decimal.max(
    new Decimal(0),
    availableDec.minus(enteredDec)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (enteredDec.lte(0)) {
      setErrorMsg("Enter a valid positive BDT settlement amount.");
      return;
    }
    if (exceedsAvailable) {
      setErrorMsg(
        `Amount exceeds available PF balance (${formatBDT(availableDec, { showDecimals: true })}).`
      );
      return;
    }
    if (!treasuryAccountId) {
      setErrorMsg(
        `Select an active ${channel} treasury account inside ${member.projectLabel}.`
      );
      return;
    }
    if (remarks.trim().length < 3) {
      setErrorMsg("Enter a clear settlement reason (at least 3 characters).");
      return;
    }

    startTransition(async () => {
      const res = await recordPfWithdrawalAction({
        staffId: member.staffId,
        withdrawalDate,
        amount: amount.trim(),
        channel,
        treasuryAccountId,
        mfsProvider: channel === "MFS" ? mfsProvider : "",
        mfsTrxId: channel === "MFS" ? mfsTrxId.trim() : "",
        cheque:
          channel === "BANK" && chequeNo.trim()
            ? {
                chequeNo: chequeNo.trim(),
                chequeDate: chequeDate || withdrawalDate,
                payeeName: member.fullName,
              }
            : undefined,
        remarks: remarks.trim(),
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to post PF settlement.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "PF settlement posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[620px]">
        <DialogHeader icon={<PiggyBank className="h-4 w-4" />}>
          <DialogTitle>
            PF Settlement / Withdrawal — {member.fullName}
          </DialogTitle>
          <DialogDescription>
            {member.employeeCode} · Workspace: {member.projectLabel} · Available
            PF: {formatBDT(member.availableBalance, { showDecimals: true })}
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

            <div className="rounded-xl border border-indigo-200/75 bg-indigo-50/45 px-3.5 py-2.5 text-xs text-indigo-950">
              Posts an Approved <strong>PV</strong> inside{" "}
              <strong>{member.projectLabel}</strong> (Dr{" "}
              <span className="font-mono font-semibold">
                2020 Provident Fund Payable
              </span>
              , Cr selected {member.projectLabel} Treasury) so workspace Trial
              Balances remain strictly balanced.
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
              <div className="min-w-0 w-full">
                <Label
                  htmlFor="pf-w-date"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Settlement Date *
                </Label>
                <Input
                  id="pf-w-date"
                  type="date"
                  value={withdrawalDate}
                  onChange={(e) => {
                    setWithdrawalDate(e.target.value);
                    if (!chequeNo) setChequeDate(e.target.value);
                  }}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="pf-w-amount"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Withdrawal Amount (BDT) *
                </Label>
                <Input
                  id="pf-w-amount"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>
            </div>

            {/* Channel & Scoped Workspace Treasury */}
            <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 min-w-0 overflow-hidden">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                <div className="min-w-0 w-full sm:col-span-5">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payout Channel *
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
                    Paying {member.projectLabel} Treasury Account *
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
                      No active {channel} treasury account inside{" "}
                      {member.projectLabel}.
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
                      htmlFor="pf-mfs-trx"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Transaction ID (TrxID) *
                    </Label>
                    <Input
                      id="pf-mfs-trx"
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
                      htmlFor="pf-chq-no"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque No. (Optional)
                    </Label>
                    <Input
                      id="pf-chq-no"
                      placeholder="Leave blank for EFT"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="pf-chq-date"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Date
                    </Label>
                    <Input
                      id="pf-chq-date"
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

            <div className="min-w-0 w-full">
              <Label
                htmlFor="pf-remarks"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Settlement Reason / Remarks *
              </Label>
              <Input
                id="pf-remarks"
                placeholder="e.g., Final Provident Fund settlement upon completion of tenure"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge
              variant={exceedsAvailable ? "red" : "emerald"}
              className="font-tabular"
            >
              {exceedsAvailable
                ? "Exceeds available PF!"
                : `PF Balance After: ${formatBDT(remainingAfter, { showDecimals: true })}`}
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
                disabled={isPending || enteredDec.lte(0) || exceedsAvailable}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting PV...
                  </>
                ) : (
                  "Settle & Post PV"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
