"use client";

import { useEffect, useState, useTransition } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  FileCheck2,
  Landmark,
  Loader2,
  Pencil,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  approveVoucherAction,
  rejectVoucherAction,
  submitVoucherAction,
  updateChequeStatusAction,
  voidVoucherAction,
} from "@/actions/voucher.actions";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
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
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";
import { formatBDT } from "@/lib/money";
import type {
  ChequeStatusType,
  SerializedVoucherRow,
  VoucherModeType,
  VoucherStatusType,
} from "@/types";

interface VoucherDetailModalProps {
  voucher: SerializedVoucherRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  isAdmin: boolean;
  canCreate: boolean;
  canApprove: boolean;
  canVoid: boolean;
  canManageCheques: boolean;
  canCancelCheques: boolean;
  onEditDraft: (voucher: SerializedVoucherRow) => void;
  onActionSuccess: (message: string) => void;
}

const STATUS_LABEL: Record<VoucherStatusType, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  VOID: "Void",
};

const CHEQUE_STATUS_LABEL: Record<ChequeStatusType, string> = {
  ISSUED: "Issued",
  PENDING_ENCASHMENT: "Pending Encashment",
  CLEARED: "Cleared",
  DISHONORED: "Dishonored",
  CANCELLED: "Cancelled",
};

const MODE_LABEL: Record<VoucherModeType, string> = {
  RV: "Receipt Voucher (RV+)",
  PV: "Payment Voucher (PV−)",
  CV: "Contra Voucher (CV)",
  JV: "Journal Voucher (JV)",
};

export function VoucherDetailModal({
  voucher,
  open,
  onOpenChange,
  currentUserId,
  isAdmin,
  canCreate,
  canApprove,
  canVoid,
  canManageCheques,
  canCancelCheques,
  onEditDraft,
  onActionSuccess,
}: VoucherDetailModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reasonMode, setReasonMode] = useState<"REJECT" | "VOID" | null>(null);
  const [reasonText, setReasonText] = useState<string>("");
  const [clearedDate, setClearedDate] = useState<string>(getDhakaTodayYmd());
  const [chequeRemarks, setChequeRemarks] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setReasonMode(null);
    setReasonText("");
    setClearedDate(getDhakaTodayYmd());
    setChequeRemarks("");
  }, [open, voucher?.id]);

  if (!voucher) return null;

  const totalDebit = voucher.lines.reduce(
    (sum, l) => sum.plus(new Decimal(l.debit)),
    new Decimal(0)
  );
  const totalCredit = voucher.lines.reduce(
    (sum, l) => sum.plus(new Decimal(l.credit)),
    new Decimal(0)
  );

  const isSelfMade = voucher.createdById === currentUserId;
  const blockedBySegregation = isSelfMade && !isAdmin;
  const canEdit =
    canCreate && (voucher.status === "DRAFT" || voucher.status === "REJECTED");

  const runAction = (fn: () => Promise<{ success: boolean; message?: string; error?: string }>) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.success) {
        setErrorMsg(res.error ?? "Action failed.");
        return;
      }
      setReasonMode(null);
      setReasonText("");
      onActionSuccess(res.message ?? "Voucher updated.");
    });
  };

  const handleChequeUpdate = (
    nextStatus: "PENDING_ENCASHMENT" | "CLEARED" | "DISHONORED" | "CANCELLED"
  ) => {
    if (!voucher.chequeRecord) return;
    const chequeId = voucher.chequeRecord.id;
    runAction(() =>
      updateChequeStatusAction({
        chequeId,
        nextStatus,
        clearedDate: nextStatus === "CLEARED" ? clearedDate : undefined,
        remarks: chequeRemarks.trim() || undefined,
      })
    );
  };

  const cheque = voucher.chequeRecord;
  const chequeCanUpdate =
    Boolean(cheque) &&
    voucher.status === "APPROVED" &&
    canManageCheques &&
    (cheque?.status === "ISSUED" || cheque?.status === "PENDING_ENCASHMENT");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader icon={<FileCheck2 className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="font-mono">{voucher.voucherNo}</DialogTitle>
            <StatusBadge status={STATUS_LABEL[voucher.status]} />
            <Badge variant="outline" className="text-[11px]">
              {MODE_LABEL[voucher.mode]}
            </Badge>
          </div>
          <DialogDescription>
            Date {voucher.voucherDate} · Total{" "}
            {formatBDT(voucher.totalAmount, { showDecimals: true })} · Created
            by {voucher.createdByName}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 overflow-x-hidden">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {voucher.rejectedReason && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">
                  {voucher.status === "VOID"
                    ? "Void Audit Note"
                    : "Revision / Rejection Note"}
                </p>
                <p className="mt-0.5">{voucher.rejectedReason}</p>
              </div>
            </div>
          )}

          {/* Key Metadata Summary Grid */}
          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Channel &amp; Treasury
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 break-words">
                {voucher.channel === "NON_CASH"
                  ? "Non-Cash Journal Entry"
                  : voucher.mode === "CV"
                    ? `${voucher.treasuryAccountName ?? "Source"} → ${voucher.counterTreasuryAccountName ?? "Destination"}`
                    : `${voucher.channel} · ${voucher.treasuryAccountName ?? "—"}`}
              </p>
              {voucher.mfsTrxId && (
                <p className="mt-0.5 font-mono text-[11px] text-indigo-700 break-all">
                  {voucher.mfsProvider ?? "MFS"} TrxID: {voucher.mfsTrxId}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {voucher.mode === "RV" ? "Source / Donor" : "Payee / Party"}
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 break-words">
                {voucher.payeeOrSource || "—"}
              </p>
              {voucher.approvedByName && (
                <p className="mt-0.5 text-[11px] text-emerald-700">
                  Approved by {voucher.approvedByName}
                </p>
              )}
            </div>

            <div className="min-w-0 sm:col-span-2 border-t border-slate-200/70 pt-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Narration
              </p>
              <p className="mt-0.5 text-slate-800 break-words">
                {voucher.narration}
              </p>
            </div>
          </div>

          {/* Double-Entry Posting Lines */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/90 hover:bg-slate-50/90">
                  <TableHead className="px-3 text-[11px]">Account Head</TableHead>
                  <TableHead className="px-3 text-[11px]">Memo</TableHead>
                  <TableHead className="px-3 text-right text-[11px]">
                    Debit (Dr)
                  </TableHead>
                  <TableHead className="px-3 text-right text-[11px]">
                    Credit (Cr)
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {voucher.lines.map((line) => (
                  <TableRow key={line.id} className="border-slate-200/60">
                    <TableCell className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[#0B46B8]">
                          {line.accountHeadCode}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {line.accountHeadName}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2 text-xs text-slate-500">
                      {line.lineMemo || "—"}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {new Decimal(line.debit).gt(0)
                        ? formatBDT(line.debit, { showDecimals: true })
                        : "—"}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {new Decimal(line.credit).gt(0)
                        ? formatBDT(line.credit, { showDecimals: true })
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter className="border-t border-slate-200 bg-slate-50/90">
                <TableRow className="hover:bg-slate-50/90">
                  <TableCell colSpan={2} className="px-3 py-2 text-xs font-bold text-slate-800">
                    Double-Entry Total (Dr = Cr)
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                    {formatBDT(totalDebit, { showDecimals: true })}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                    {formatBDT(totalCredit, { showDecimals: true })}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          {/* Bank Cheque Lifecycle Panel */}
          {cheque && (
            <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-amber-700" />
                  <span className="text-xs font-bold text-slate-900">
                    Cheque Register · {cheque.chequeNo}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={CHEQUE_STATUS_LABEL[cheque.status]} />
                  {cheque.isOverdue3d && <StatusBadge status="Overdue (>3d)" />}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Bank</p>
                  <p className="font-semibold text-slate-900">
                    {cheque.bankName}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Payee</p>
                  <p className="font-semibold text-slate-900">
                    {cheque.payeeName}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">
                    Cheque Date
                  </p>
                  <p className="font-mono font-medium text-slate-800">
                    {cheque.chequeDate}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">
                    Encashment Status
                  </p>
                  <p className="font-semibold text-slate-900">
                    {cheque.clearedAt
                      ? `Cleared ${cheque.clearedAt.slice(0, 10)}`
                      : cheque.daysPending > 0
                        ? `${cheque.daysPending} days pending`
                        : CHEQUE_STATUS_LABEL[cheque.status]}
                  </p>
                </div>
              </div>

              {cheque.remarks && (
                <p className="text-[11px] text-slate-600">
                  Note: {cheque.remarks}
                </p>
              )}

              {chequeCanUpdate && (
                <div className="space-y-2.5 border-t border-amber-200/70 pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <Label
                        htmlFor="cheque-cleared-date"
                        className="mb-1 block text-[11px] font-semibold text-slate-700"
                      >
                        Bank Clearance Date
                      </Label>
                      <DatePicker
                        id="cheque-cleared-date"
                        size="sm"
                        value={clearedDate}
                        onChange={setClearedDate}
                        disabled={isPending}
                        className="h-8 rounded-lg"
                      />
                    </div>
                    <div>
                      <Label
                        htmlFor="cheque-remarks-input"
                        className="mb-1 block text-[11px] font-semibold text-slate-700"
                      >
                        Clearance Remarks (Optional)
                      </Label>
                      <Input
                        id="cheque-remarks-input"
                        placeholder="e.g., Cleared via BACPS"
                        value={chequeRemarks}
                        onChange={(e) => setChequeRemarks(e.target.value)}
                        disabled={isPending}
                        className="h-8 rounded-lg bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {cheque.status === "ISSUED" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        disabled={isPending}
                        onClick={() => handleChequeUpdate("PENDING_ENCASHMENT")}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Mark Pending Encashment
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs"
                      disabled={isPending}
                      onClick={() => handleChequeUpdate("CLEARED")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Cleared
                    </Button>
                    {cheque.status === "PENDING_ENCASHMENT" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                        disabled={isPending}
                        onClick={() => handleChequeUpdate("DISHONORED")}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Mark Dishonored
                      </Button>
                    )}
                    {canCancelCheques && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs text-slate-600 hover:text-rose-700"
                        disabled={isPending}
                        onClick={() => handleChequeUpdate("CANCELLED")}
                      >
                        Cancel Cheque
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {cheque.status === "DISHONORED" &&
                voucher.status === "APPROVED" &&
                canVoid && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <span>
                      This cheque was dishonored. Void the parent voucher to
                      reverse the bank balance entry.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="h-7 text-xs"
                      onClick={() => {
                        setReasonMode("VOID");
                        setReasonText(
                          `Cheque ${cheque.chequeNo} dishonored by ${cheque.bankName}`
                        );
                      }}
                    >
                      Void Voucher to Reverse
                    </Button>
                  </div>
                )}
            </div>
          )}

          {/* Segregation of Duties Notice for Non-Admin Maker */}
          {voucher.status === "SUBMITTED" &&
            canApprove &&
            blockedBySegregation && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Maker-Checker control active: you created this voucher, so
                  another authorized checker must approve it.
                </span>
              </div>
            )}

          {/* Inline Reject or Void Reason Input */}
          {reasonMode && (
            <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
              <Label
                htmlFor="voucher-action-reason"
                className="block text-xs font-semibold text-rose-900"
              >
                {reasonMode === "REJECT"
                  ? "Reason for Returning Voucher to Maker *"
                  : "Audit Reason for Voiding Posted Voucher *"}
              </Label>
              <Input
                id="voucher-action-reason"
                placeholder={
                  reasonMode === "REJECT"
                    ? "e.g., Attach supplier invoice reference or correct account head"
                    : "e.g., Duplicate entry or dishonored bank cheque reversal"
                }
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                disabled={isPending}
                className="h-9 rounded-lg bg-white text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => {
                    setReasonMode(null);
                    setReasonText("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={isPending || reasonText.trim().length < 3}
                  onClick={() =>
                    runAction(() =>
                      reasonMode === "REJECT"
                        ? rejectVoucherAction(voucher.id, reasonText.trim())
                        : voidVoucherAction(voucher.id, reasonText.trim())
                    )
                  }
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : reasonMode === "REJECT" ? (
                    "Confirm Return"
                  ) : (
                    "Confirm Void"
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogBody>

        <DialogFooter className="flex-wrap justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Close
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => {
                    onOpenChange(false);
                    onEditDraft(voucher);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Voucher
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={() =>
                    runAction(() => submitVoucherAction(voucher.id))
                  }
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Submit for Approval
                </Button>
              </>
            )}

            {voucher.status === "SUBMITTED" && canApprove && !reasonMode && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  disabled={isPending}
                  onClick={() => setReasonMode("REJECT")}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Return / Reject
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending || blockedBySegregation}
                  onClick={() =>
                    runAction(() => approveVoucherAction(voucher.id))
                  }
                  title={
                    blockedBySegregation
                      ? "Maker-Checker policy prevents approving your own voucher"
                      : isSelfMade
                        ? "Admin self-approval (logged in audit trail)"
                        : "Approve and post to live ledgers"
                  }
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isSelfMade && isAdmin
                    ? "Approve (Admin)"
                    : "Approve & Post"}
                </Button>
              </>
            )}

            {voucher.status === "APPROVED" && canVoid && !reasonMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-rose-200 text-rose-700 hover:bg-rose-50"
                disabled={isPending}
                onClick={() => setReasonMode("VOID")}
              >
                <Ban className="h-3.5 w-3.5" />
                Void Voucher
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
