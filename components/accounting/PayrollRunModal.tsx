"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Decimal from "decimal.js";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Landmark,
  Loader2,
  Pencil,
  PiggyBank,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import {
  approvePayrollRunAction,
  disbursePayrollRunAction,
  generatePayrollRunAction,
  updatePayrollItemAction,
} from "@/actions/payroll.actions";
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";
import { formatBDT } from "@/lib/money";
import type { SimpleTreasuryOption } from "@/lib/batch2c-queries";
import type {
  MfsProviderType,
  PayrollStatusType,
  SerializedPayrollItemRow,
  SerializedPayrollRunRow,
  TreasuryChannelType,
} from "@/types";

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";
const SELECT_TRIGGER_CLASS =
  "h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0";
const SELECT_CONTENT_CLASS = "max-w-[min(calc(100vw-2rem),36rem)]";
const SELECT_ITEM_CLASS = "whitespace-normal break-words leading-snug";

const RUN_STATUS_LABEL: Record<PayrollStatusType, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  PAID: "Paid",
};

// ============================================================================
// 1. Generate Monthly Payroll Run Modal
// ============================================================================

interface GeneratePayrollRunModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: { id: string; code: string; name: string; isGeneral: boolean };
  activeStaffCount: number;
  monthlyBaselineNet: string;
  onGenerated: (runId: string, message: string) => void;
}

export function GeneratePayrollRunModal({
  open,
  onOpenChange,
  workspace,
  activeStaffCount,
  monthlyBaselineNet,
  onGenerated,
}: GeneratePayrollRunModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payrollMonth, setPayrollMonth] = useState(
    getDhakaTodayYmd().slice(0, 7)
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setPayrollMonth(getDhakaTodayYmd().slice(0, 7));
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await generatePayrollRunAction({
        projectId: workspace.id,
        payrollMonth,
      });
      if (!res.success || !res.data) {
        setErrorMsg(res.error ?? "Failed to generate payroll run.");
        return;
      }
      onOpenChange(false);
      onGenerated(res.data.id, res.message ?? "Draft payroll run generated.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader icon={<Calendar className="h-4 w-4" />}>
          <DialogTitle>Generate Monthly Payroll Run</DialogTitle>
          <DialogDescription>
            Creates a Draft payroll sheet for{" "}
            {workspace.isGeneral ? "CIS Central" : workspace.name} from all
            active staff profiles.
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

            <div className="min-w-0 w-full">
              <Label
                htmlFor="payroll-month"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Payroll Month (YYYY-MM) *
              </Label>
              <Input
                id="payroll-month"
                type="month"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                disabled={isPending}
                className={FIELD_CLASS}
              />
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Active Staff Included</span>
                <span className="font-bold text-slate-950 font-tabular">
                  {activeStaffCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Estimated Baseline Net</span>
                <span className="font-bold text-[#0B46B8] font-tabular">
                  {formatBDT(monthlyBaselineNet, { showDecimals: true })}
                </span>
              </div>
              <p className="border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-500">
                Employee-Only PF deductions are calculated from each active
                staff profile and can be adjusted while in Draft status.
              </p>
            </div>
          </DialogBody>

          <DialogFooter>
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
              disabled={isPending || activeStaffCount === 0}
            >
              {isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating...
                </>
              ) : (
                "Generate Draft Sheet"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 2. Payroll Run Detail / Edit Draft / Approve / Disburse PV Modal
// ============================================================================

interface PayrollRunDetailModalProps {
  run: SerializedPayrollRunRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  treasuryAccounts: SimpleTreasuryOption[];
  currentUserId: string;
  isAdmin: boolean;
  canManageStaff: boolean;
  canApprovePayroll: boolean;
  canDisbursePayroll: boolean;
  onActionSuccess: (message: string) => void;
}

export function PayrollRunDetailModal({
  run,
  open,
  onOpenChange,
  workspaceName,
  treasuryAccounts,
  currentUserId,
  isAdmin,
  canManageStaff,
  canApprovePayroll,
  canDisbursePayroll,
  onActionSuccess,
}: PayrollRunDetailModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline DRAFT item edit state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editBasic, setEditBasic] = useState("");
  const [editAllow, setEditAllow] = useState("");
  const [editDed, setEditDed] = useState("");
  const [editPf, setEditPf] = useState("");
  const [editRef, setEditRef] = useState("");

  // Disbursement panel state (APPROVED -> PAID)
  const [disburseDate, setDisburseDate] = useState(getDhakaTodayYmd());
  const [channel, setChannel] = useState<TreasuryChannelType>("BANK");
  const [treasuryAccountId, setTreasuryAccountId] = useState("");
  const [mfsProvider, setMfsProvider] = useState<MfsProviderType | "">("");
  const [mfsTrxId, setMfsTrxId] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState(getDhakaTodayYmd());
  const [narration, setNarration] = useState("");

  useEffect(() => {
    if (!open || !run) return;
    const today = getDhakaTodayYmd();
    const defaultCh: TreasuryChannelType =
      treasuryAccounts.find((t) => t.channel === "BANK")?.channel ??
      treasuryAccounts[0]?.channel ??
      "BANK";
    setErrorMsg(null);
    setEditingItemId(null);
    setDisburseDate(today);
    setChannel(defaultCh);
    setTreasuryAccountId(
      treasuryAccounts.find((t) => t.channel === defaultCh)?.id ?? ""
    );
    setMfsProvider("");
    setMfsTrxId("");
    setChequeNo("");
    setChequeDate(today);
    setNarration("");
  }, [open, run?.id, treasuryAccounts, run]);

  const channelAccounts = useMemo(
    () => treasuryAccounts.filter((t) => t.channel === channel),
    [treasuryAccounts, channel]
  );

  if (!run) return null;

  const isSelfPrepared = run.createdById === currentUserId;
  const blockedByMakerChecker = isSelfPrepared && !isAdmin;
  const totalPfDec = new Decimal(run.totalPf || "0");
  const hasPf = totalPfDec.gt(0);
  const totalSalaryExpenseDec = new Decimal(run.totalNet || "0").plus(
    totalPfDec
  );

  const safeEditDec = (raw: string): Decimal => {
    const cleaned = raw.trim().replace(/,/g, "");
    if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return new Decimal(0);
    return new Decimal(cleaned);
  };

  const startEditItem = (item: SerializedPayrollItemRow) => {
    setErrorMsg(null);
    setEditingItemId(item.id);
    setEditBasic(item.basicSalary);
    setEditAllow(item.allowances);
    setEditDed(item.deductions);
    setEditPf(item.pfDeduction);
    setEditRef(item.paymentRef ?? "");
  };

  const saveEditItem = (itemId: string) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await updatePayrollItemAction({
        itemId,
        basicSalary: editBasic.trim() || "0",
        allowances: editAllow.trim() || "0",
        deductions: editDed.trim() || "0",
        pfDeduction: editPf.trim() || "0",
        paymentRef: editRef.trim(),
      });
      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to update payroll item.");
        return;
      }
      setEditingItemId(null);
      onActionSuccess(res.message ?? "Payroll line updated.");
    });
  };

  const handleApproveRun = () => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await approvePayrollRunAction(run.id);
      if (!res.success) {
        setErrorMsg(res.error ?? "Approval failed.");
        return;
      }
      onActionSuccess(res.message ?? "Payroll run approved.");
    });
  };

  const handleDisburseRun = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!treasuryAccountId) {
      setErrorMsg(`Select an active ${channel} treasury account.`);
      return;
    }

    startTransition(async () => {
      const res = await disbursePayrollRunAction({
        runId: run.id,
        disbursementDate: disburseDate,
        channel,
        treasuryAccountId,
        mfsProvider: channel === "MFS" ? mfsProvider : "",
        mfsTrxId: channel === "MFS" ? mfsTrxId.trim() : "",
        cheque:
          channel === "BANK" && chequeNo.trim()
            ? {
                chequeNo: chequeNo.trim(),
                chequeDate: chequeDate || disburseDate,
              }
            : undefined,
        narration: narration.trim(),
      });

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to disburse payroll.");
        return;
      }
      onActionSuccess(res.message ?? "Payroll disbursed and PV posted.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[780px]">
        <DialogHeader icon={<Users className="h-4 w-4" />}>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle className="font-mono">
              Payroll Sheet · {run.payrollMonth}
            </DialogTitle>
            <StatusBadge status={RUN_STATUS_LABEL[run.status]} />
            {run.voucherNo && (
              <Badge variant="blue" className="font-mono text-[11px]">
                {run.voucherNo}
              </Badge>
            )}
          </div>
          <DialogDescription>
            {workspaceName} · {run.itemsCount} Staff · Prepared by{" "}
            {run.createdByName}
            {run.approvedByName ? ` · Approved by ${run.approvedByName}` : ""}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 overflow-x-hidden">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{errorMsg}</span>
            </div>
          )}

          {/* Totals Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-4">
            <div>
              <p className="text-[10px] uppercase text-slate-500">Total Gross</p>
              <p className="mt-0.5 font-bold text-slate-900 font-tabular">
                {formatBDT(run.totalGross, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-slate-500">
                Other Deductions
              </p>
              <p className="mt-0.5 font-semibold text-rose-700 font-tabular">
                {formatBDT(run.totalDeductions, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-indigo-600 font-semibold">
                Employee PF
              </p>
              <p className="mt-0.5 font-bold text-indigo-700 font-tabular">
                {formatBDT(run.totalPf, { showDecimals: true })}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] uppercase text-[#0B46B8] font-semibold">
                Net Payable
              </p>
              <p className="mt-0.5 font-heading text-sm font-bold text-slate-950 font-tabular">
                {formatBDT(run.totalNet, { showDecimals: true })}
              </p>
            </div>
          </div>

          {/* Payroll Line Items Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/90 hover:bg-slate-50/90">
                  <TableHead className="px-3 text-[11px]">Staff</TableHead>
                  <TableHead className="px-2 text-right text-[11px]">
                    Basic
                  </TableHead>
                  <TableHead className="px-2 text-right text-[11px]">
                    Allowances
                  </TableHead>
                  <TableHead className="px-2 text-right text-[11px]">
                    Deductions
                  </TableHead>
                  <TableHead className="px-2 text-right text-[11px]">
                    PF
                  </TableHead>
                  <TableHead className="px-3 text-right text-[11px]">
                    Net Payable
                  </TableHead>
                  {run.status === "DRAFT" && canManageStaff && (
                    <TableHead className="w-16 px-2 text-right text-[11px]">
                      Edit
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.items.map((item) => {
                  const isEditing = editingItemId === item.id;
                  const liveNet = isEditing
                    ? safeEditDec(editBasic)
                        .plus(safeEditDec(editAllow))
                        .minus(safeEditDec(editDed))
                        .minus(safeEditDec(editPf))
                    : new Decimal(item.netPayable);
                  const itemPfNum = Number(item.pfDeduction);

                  return (
                    <TableRow key={item.id} className="border-slate-200/60">
                      <TableCell className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[#0B46B8]">
                            {item.employeeCode}
                          </span>
                          <span className="text-xs font-semibold text-slate-900">
                            {item.fullName}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {item.designation} · {item.paymentChannel}
                          {item.bankOrMfsAccount
                            ? ` (${item.bankOrMfsAccount})`
                            : ""}
                        </p>
                      </TableCell>

                      {isEditing ? (
                        <>
                          <TableCell className="px-1.5 py-2">
                            <Input
                              value={editBasic}
                              onChange={(e) => setEditBasic(e.target.value)}
                              disabled={isPending}
                              className="h-8 w-20 text-right font-tabular text-xs"
                            />
                          </TableCell>
                          <TableCell className="px-1.5 py-2">
                            <Input
                              value={editAllow}
                              onChange={(e) => setEditAllow(e.target.value)}
                              disabled={isPending}
                              className="h-8 w-20 text-right font-tabular text-xs"
                            />
                          </TableCell>
                          <TableCell className="px-1.5 py-2">
                            <Input
                              value={editDed}
                              onChange={(e) => setEditDed(e.target.value)}
                              disabled={isPending}
                              className="h-8 w-20 text-right font-tabular text-xs"
                            />
                          </TableCell>
                          <TableCell className="px-1.5 py-2">
                            <Input
                              value={editPf}
                              onChange={(e) => setEditPf(e.target.value)}
                              disabled={isPending}
                              className="h-8 w-20 text-right font-tabular text-xs"
                            />
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                            {formatBDT(liveNet, { showDecimals: true })}
                          </TableCell>
                          <TableCell className="px-2 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-emerald-700 hover:bg-emerald-50"
                                disabled={isPending}
                                onClick={() => saveEditItem(item.id)}
                                title="Save"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-slate-500"
                                disabled={isPending}
                                onClick={() => setEditingItemId(null)}
                                title="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="px-2 py-2 text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
                            {formatBDT(item.basicSalary, { showDecimals: true })}
                          </TableCell>
                          <TableCell className="px-2 py-2 text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
                            {formatBDT(item.allowances, { showDecimals: true })}
                          </TableCell>
                          <TableCell className="px-2 py-2 text-right font-tabular text-xs text-rose-700 whitespace-nowrap">
                            {formatBDT(item.deductions, { showDecimals: true })}
                          </TableCell>
                          <TableCell
                            className={`px-2 py-2 text-right font-tabular text-xs whitespace-nowrap ${
                              itemPfNum > 0
                                ? "font-semibold text-indigo-700"
                                : "text-slate-400"
                            }`}
                          >
                            {formatBDT(item.pfDeduction, { showDecimals: true })}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                            {formatBDT(item.netPayable, { showDecimals: true })}
                          </TableCell>
                          {run.status === "DRAFT" && canManageStaff && (
                            <TableCell className="px-2 py-2 text-right">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-slate-500 hover:text-[#0B46B8]"
                                onClick={() => startEditItem(item)}
                                title="Adjust allowances, deductions, or Employee PF"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          )}
                        </>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter className="border-t border-slate-200 bg-slate-50/90">
                <TableRow className="hover:bg-slate-50/90">
                  <TableCell
                    colSpan={4}
                    className="px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    Total Monthly Payroll
                  </TableCell>
                  <TableCell className="px-2 py-2 text-right font-tabular text-xs font-bold text-indigo-700 whitespace-nowrap">
                    {formatBDT(run.totalPf, { showDecimals: true })}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                    {formatBDT(run.totalNet, { showDecimals: true })}
                  </TableCell>
                  {run.status === "DRAFT" && canManageStaff && <TableCell />}
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          {/* Maker-Checker Notice */}
          {run.status === "DRAFT" &&
            canApprovePayroll &&
            blockedByMakerChecker && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Maker-Checker policy active: you prepared this Draft run, so
                  another authorized approver must approve it before
                  disbursement.
                </span>
              </div>
            )}

          {/* Disbursement Panel (APPROVED -> PAID + PV Voucher) */}
          {run.status === "APPROVED" && canDisbursePayroll && (
            <form
              id="payroll-disburse-form"
              onSubmit={handleDisburseRun}
              className="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/45 p-3.5 min-w-0 overflow-hidden"
            >
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-emerald-700" />
                <p className="text-xs font-bold text-emerald-950">
                  {hasPf
                    ? "Disburse Approved Payroll & Post 3-Line PV (Salary + Employee PF)"
                    : "Disburse Approved Payroll & Post PV (Dr 5020 Staff Salary, Cr Treasury)"}
                </p>
              </div>

              {hasPf && (
                <div className="rounded-lg border border-indigo-200/80 bg-white/85 px-3 py-2 text-[11px] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-indigo-800">
                    <PiggyBank className="h-3.5 w-3.5 shrink-0" />
                    <span>Balanced 3-Line Double-Entry Preview</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-3 pt-0.5 font-tabular">
                    <div>
                      <span className="text-slate-500">Dr 5020 Salary: </span>
                      <strong className="text-slate-900">
                        {formatBDT(totalSalaryExpenseDec, {
                          showDecimals: true,
                        })}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Cr Treasury: </span>
                      <strong className="text-emerald-700">
                        {formatBDT(run.totalNet, { showDecimals: true })}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Cr 2020 PF: </span>
                      <strong className="text-indigo-700">
                        {formatBDT(totalPfDec, { showDecimals: true })}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
                <div className="min-w-0 w-full sm:col-span-3">
                  <Label
                    htmlFor="pay-disb-date"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Payment Date *
                  </Label>
                  <Input
                    id="pay-disb-date"
                    type="date"
                    value={disburseDate}
                    onChange={(e) => {
                      setDisburseDate(e.target.value);
                      if (!chequeNo) setChequeDate(e.target.value);
                    }}
                    disabled={isPending}
                    className={FIELD_CLASS}
                  />
                </div>

                <div className="min-w-0 w-full sm:col-span-4">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Channel *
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

                <div className="min-w-0 w-full sm:col-span-5">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Paying Treasury Account *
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
                      htmlFor="pay-mfs-trx"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Batch Transaction ID (TrxID) *
                    </Label>
                    <Input
                      id="pay-mfs-trx"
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="pay-chq-no"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Salary Cheque No. (Optional)
                    </Label>
                    <Input
                      id="pay-chq-no"
                      placeholder="Leave blank for bank advice / EFT"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div className="min-w-0 w-full">
                    <Label
                      htmlFor="pay-chq-date"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Cheque Date
                    </Label>
                    <Input
                      id="pay-chq-date"
                      type="date"
                      value={chequeDate}
                      onChange={(e) => setChequeDate(e.target.value)}
                      disabled={isPending || !chequeNo.trim()}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
              )}

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="pay-narration"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Disbursement Note (Optional)
                </Label>
                <Input
                  id="pay-narration"
                  placeholder={`e.g., Bank salary advice #${run.payrollMonth}`}
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>
            </form>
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
            {run.status === "DRAFT" && canApprovePayroll && (
              <Button
                type="button"
                size="sm"
                disabled={isPending || blockedByMakerChecker}
                onClick={handleApproveRun}
                title={
                  blockedByMakerChecker
                    ? "Maker-Checker policy prevents approving your own payroll run"
                    : "Approve payroll run for disbursement"
                }
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {isSelfPrepared && isAdmin
                  ? "Approve Payroll (Admin)"
                  : "Approve Payroll Run"}
              </Button>
            )}

            {run.status === "APPROVED" && canDisbursePayroll && (
              <Button
                type="submit"
                form="payroll-disburse-form"
                size="sm"
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting PV...
                  </>
                ) : (
                  <>
                    <Landmark className="h-3.5 w-3.5" />
                    Disburse &amp; Post PV (
                    {formatBDT(run.totalNet, { showDecimals: true })})
                  </>
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
