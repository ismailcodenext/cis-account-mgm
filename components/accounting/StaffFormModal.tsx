"use client";

import { useEffect, useState, useTransition } from "react";
import Decimal from "decimal.js";
import { AlertCircle, Loader2, PiggyBank, UserPlus } from "lucide-react";
import {
  createStaffMemberAction,
  updateStaffMemberAction,
} from "@/actions/payroll.actions";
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
import { Switch } from "@/components/ui/switch";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";
import { formatBDT } from "@/lib/money";
import type { SerializedStaffMemberRow, TreasuryChannelType } from "@/types";

interface StaffFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: {
    id: string;
    code: string;
    name: string;
    isGeneral: boolean;
  };
  editingStaff: SerializedStaffMemberRow | null;
  onSuccess: (message: string) => void;
}

const FIELD_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

function safeDec(raw: string): Decimal {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return new Decimal(0);
  return new Decimal(cleaned);
}

export function StaffFormModal({
  open,
  onOpenChange,
  workspace,
  editingStaff,
  onSuccess,
}: StaffFormModalProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("");
  const [phone, setPhone] = useState("");
  const [joiningDate, setJoiningDate] = useState(getDhakaTodayYmd());
  const [basicSalary, setBasicSalary] = useState("");
  const [allowances, setAllowances] = useState("0.00");
  const [defaultDeduction, setDefaultDeduction] = useState("0.00");
  const [pfEnabled, setPfEnabled] = useState(false);
  const [pfRate, setPfRate] = useState("0.00");
  const [paymentChannel, setPaymentChannel] =
    useState<TreasuryChannelType>("BANK");
  const [bankOrMfsAccount, setBankOrMfsAccount] = useState("");
  const [isActive, setIsActive] = useState(true);

  const codePrefixHint = workspace.isGeneral
    ? "GEN-001"
    : `${workspace.code.replace(/[^A-Z0-9]/gi, "").slice(0, 4).toUpperCase()}-001`;

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingStaff) {
      setEmployeeCode(editingStaff.employeeCode);
      setFullName(editingStaff.fullName);
      setDesignation(editingStaff.designation);
      setPhone(editingStaff.phone ?? "");
      setJoiningDate(editingStaff.joiningDate);
      setBasicSalary(editingStaff.basicSalary);
      setAllowances(editingStaff.allowances);
      setDefaultDeduction(editingStaff.defaultDeduction);
      setPfEnabled(editingStaff.pfEnabled);
      setPfRate(editingStaff.pfRate);
      setPaymentChannel(editingStaff.paymentChannel);
      setBankOrMfsAccount(editingStaff.bankOrMfsAccount ?? "");
      setIsActive(editingStaff.isActive);
    } else {
      setEmployeeCode("");
      setFullName("");
      setDesignation("");
      setPhone("");
      setJoiningDate(getDhakaTodayYmd());
      setBasicSalary("");
      setAllowances("0.00");
      setDefaultDeduction("0.00");
      setPfEnabled(false);
      setPfRate("0.00");
      setPaymentChannel("BANK");
      setBankOrMfsAccount("");
      setIsActive(true);
    }
  }, [open, editingStaff]);

  const basicDec = safeDec(basicSalary);
  const allowDec = safeDec(allowances);
  const dedDec = safeDec(defaultDeduction);
  const pfRateDec = pfEnabled ? safeDec(pfRate) : new Decimal(0);
  const isPfRateInvalid =
    pfEnabled && (pfRateDec.isNegative() || pfRateDec.gt(50));
  const monthlyPfDec =
    pfEnabled && !isPfRateInvalid
      ? basicDec
          .mul(pfRateDec)
          .div(100)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);
  const netDec = basicDec.plus(allowDec).minus(dedDec).minus(monthlyPfDec);
  const isNegativeNet = netDec.isNegative();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (employeeCode.trim().length < 2) {
      setErrorMsg("Enter an Employee Code (at least 2 characters).");
      return;
    }
    if (fullName.trim().length < 2 || designation.trim().length < 2) {
      setErrorMsg("Enter both Full Name and Designation.");
      return;
    }
    if (isPfRateInvalid) {
      setErrorMsg("Employee PF Rate must be between 0% and 50% of Basic Salary.");
      return;
    }
    if (isNegativeNet) {
      setErrorMsg(
        "Total deductions (Default + Employee PF) cannot exceed Basic Salary + Allowances."
      );
      return;
    }

    startTransition(async () => {
      const payload = {
        projectId: workspace.id,
        employeeCode: employeeCode.trim().toUpperCase(),
        fullName: fullName.trim(),
        designation: designation.trim(),
        phone: phone.trim(),
        basicSalary: basicSalary.trim() || "0",
        allowances: allowances.trim() || "0",
        defaultDeduction: defaultDeduction.trim() || "0",
        pfEnabled,
        pfRate: pfEnabled ? pfRate.trim() || "0" : "0",
        paymentChannel,
        bankOrMfsAccount: bankOrMfsAccount.trim(),
        joiningDate,
      };

      const res = editingStaff
        ? await updateStaffMemberAction({
            ...payload,
            staffId: editingStaff.id,
            isActive,
          })
        : await createStaffMemberAction(payload);

      if (!res.success) {
        setErrorMsg(res.error ?? "Failed to save staff profile.");
        return;
      }

      onOpenChange(false);
      onSuccess(res.message ?? "Staff profile saved.");
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader icon={<UserPlus className="h-4 w-4" />}>
          <DialogTitle>
            {editingStaff
              ? `Edit Staff — ${editingStaff.employeeCode}`
              : `Add Staff Member · ${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")}`}
          </DialogTitle>
          <DialogDescription>
            Configure compensation baseline and payout channel. Employee codes
            are globally unique across CIS workspaces.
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
                  htmlFor="staff-code"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Employee Code *
                </Label>
                <Input
                  id="staff-code"
                  placeholder={`e.g., ${codePrefixHint}`}
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} font-mono uppercase`}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-8">
                <Label
                  htmlFor="staff-name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Full Name *
                </Label>
                <Input
                  id="staff-name"
                  placeholder="e.g., Dr. Farida Yasmin"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
              <div className="min-w-0 w-full sm:col-span-5">
                <Label
                  htmlFor="staff-desig"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Designation *
                </Label>
                <Input
                  id="staff-desig"
                  placeholder="e.g., Medical Officer"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-4">
                <Label
                  htmlFor="staff-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Phone
                </Label>
                <Input
                  id="staff-phone"
                  placeholder="+880 17XX-XXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>

              <div className="min-w-0 w-full sm:col-span-3">
                <Label
                  htmlFor="staff-join"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Joining Date *
                </Label>
                <Input
                  id="staff-join"
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  disabled={isPending}
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            {/* Salary Structure */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:grid-cols-3 min-w-0">
              <div className="min-w-0 w-full">
                <Label
                  htmlFor="staff-basic"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Basic Salary (BDT) *
                </Label>
                <Input
                  id="staff-basic"
                  placeholder="0.00"
                  value={basicSalary}
                  onChange={(e) => setBasicSalary(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="staff-allow"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Allowances (BDT)
                </Label>
                <Input
                  id="staff-allow"
                  placeholder="0.00"
                  value={allowances}
                  onChange={(e) => setAllowances(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>

              <div className="min-w-0 w-full">
                <Label
                  htmlFor="staff-ded"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Default Deduction
                </Label>
                <Input
                  id="staff-ded"
                  placeholder="0.00"
                  value={defaultDeduction}
                  onChange={(e) => setDefaultDeduction(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} text-right font-tabular`}
                />
              </div>
            </div>

            {/* Employee-Only Provident Fund (PF) Configuration */}
            <div className="space-y-3 rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-3.5 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-700">
                    <PiggyBank className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Enable Employee PF Deduction
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Employee-only % of Basic Salary held in GL 2020 Provident
                      Fund Payable (no employer match).
                    </p>
                  </div>
                </div>
                <Switch
                  checked={pfEnabled}
                  onCheckedChange={(checked) => {
                    setPfEnabled(checked);
                    if (checked && safeDec(pfRate).lte(0)) {
                      setPfRate("5.00");
                    }
                  }}
                  disabled={isPending}
                />
              </div>

              {pfEnabled && (
                <div className="grid grid-cols-1 gap-3 border-t border-indigo-200/60 pt-3 sm:grid-cols-12 sm:items-end min-w-0">
                  <div className="min-w-0 w-full sm:col-span-5">
                    <Label
                      htmlFor="staff-pf-rate"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      PF Rate (% of Basic, 0–50%) *
                    </Label>
                    <Input
                      id="staff-pf-rate"
                      placeholder="e.g., 5.00"
                      value={pfRate}
                      onChange={(e) => setPfRate(e.target.value)}
                      disabled={isPending}
                      className={`${FIELD_CLASS} text-right font-tabular font-semibold`}
                    />
                  </div>
                  <div className="min-w-0 sm:col-span-7 flex items-center justify-between rounded-lg border border-indigo-200/80 bg-white/85 px-3 py-2 text-xs">
                    <span className="text-slate-600">
                      Est. Monthly Employee PF
                    </span>
                    <span
                      className={`font-bold font-tabular whitespace-nowrap ${
                        isPfRateInvalid ? "text-red-600" : "text-indigo-700"
                      }`}
                    >
                      {isPfRateInvalid
                        ? "Max 50%"
                        : formatBDT(monthlyPfDec, { showDecimals: true })}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Payout Channel */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 min-w-0">
              <div className="min-w-0 w-full sm:col-span-5">
                <Label className="mb-1 block text-xs font-semibold text-slate-700">
                  Preferred Payout Channel *
                </Label>
                <div className="grid grid-cols-3 gap-1.5 min-w-0">
                  {(["BANK", "MFS", "CASH"] as TreasuryChannelType[]).map(
                    (ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={isPending}
                        onClick={() => setPaymentChannel(ch)}
                        className={`h-9 min-w-0 rounded-lg border text-xs font-semibold cursor-pointer ${
                          paymentChannel === ch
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
                <Label
                  htmlFor="staff-account"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  {paymentChannel === "MFS"
                    ? "MFS Wallet Number (bKash / Nagad / Rocket)"
                    : paymentChannel === "BANK"
                      ? "Bank Name & Account Number"
                      : "Cash Disbursement Note (Optional)"}
                </Label>
                <Input
                  id="staff-account"
                  placeholder={
                    paymentChannel === "MFS"
                      ? "e.g., bKash 017XX-XXXXXX"
                      : paymentChannel === "BANK"
                        ? "e.g., DBBL 105.101.008812"
                        : "Cash counter pickup"
                  }
                  value={bankOrMfsAccount}
                  onChange={(e) => setBankOrMfsAccount(e.target.value)}
                  disabled={isPending}
                  className={`${FIELD_CLASS} font-mono text-xs`}
                />
              </div>
            </div>

            {editingStaff && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800">
                    Active on Payroll Roster
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Inactive staff are excluded from future payroll runs while
                    keeping historical pay sheets intact.
                  </p>
                </div>
                <Switch
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={isPending}
                />
              </div>
            )}
          </DialogBody>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Badge
              variant={isNegativeNet || isPfRateInvalid ? "red" : "emerald"}
              className="font-tabular"
            >
              {isPfRateInvalid
                ? "PF Rate must be 0–50%"
                : isNegativeNet
                  ? "Deductions exceed Gross!"
                  : `Baseline Monthly Net: ${formatBDT(netDec, { showDecimals: true })}${
                      pfEnabled && monthlyPfDec.gt(0)
                        ? ` (PF ${formatBDT(monthlyPfDec)})`
                        : ""
                    }`}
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
                disabled={isPending || isNegativeNet || isPfRateInvalid}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </>
                ) : editingStaff ? (
                  "Save Changes"
                ) : (
                  "Add Staff"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
