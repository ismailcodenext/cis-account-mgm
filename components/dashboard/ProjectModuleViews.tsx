"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CheckCircle2,
  Eye,
  Info,
  Plus,
  Scale,
  ShieldAlert,
} from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBDT, sumMoney } from "@/lib/money";
import type {
  AdvanceRow,
  CashbookRow,
  LedgerRow,
  LoanRow,
  StaffPayrollRow,
  TrialBalanceRow,
  VoucherRow,
} from "@/lib/dummy-data";

function ModuleActionControl({
  label,
  canAct,
}: {
  label: string;
  canAct: boolean;
}) {
  if (!canAct) {
    return (
      <Badge variant="indigo" className="gap-1.5 py-1 px-2.5">
        <Eye className="h-3.5 w-3.5" />
        Read-Only Access
      </Badge>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      disabled
      className="rounded-xl"
      title="Entry controls follow active fiscal period governance"
    >
      <Plus className="h-4 w-4" />
      {label}
    </Button>
  );
}

/* =========================== 1. CASHBOOK =========================== */
export function CashbookModuleView({
  projectName,
  projectCode,
  rows,
}: {
  projectName: string;
  projectCode: string;
  rows: CashbookRow[];
}) {
  const [channelFilter, setChannelFilter] = useState("ALL");

  const filtered = useMemo(
    () =>
      rows.filter((r) => channelFilter === "ALL" || r.channel === channelFilter),
    [rows, channelFilter]
  );

  const columns = useMemo<ColumnDef<CashbookRow>[]>(
    () => [
      {
        accessorKey: "date",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.date}
          </span>
        ),
      },
      {
        accessorKey: "voucherNo",
        header: "Voucher & Center",
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-slate-900">
              {row.original.voucherNo}
            </p>
            <p className="text-[11px] text-slate-500">{row.original.center}</p>
          </div>
        ),
      },
      {
        accessorKey: "particulars",
        header: "Particulars & Ref",
        cell: ({ row }) => (
          <div className="max-w-[260px]">
            <p className="text-xs font-medium text-slate-900">
              {row.original.particulars}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Badge variant="outline" className="text-[10px] py-0">
                {row.original.channel}
              </Badge>
              <span className="font-mono text-[11px] text-slate-500">
                {row.original.trxOrChequeRef}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: "cash",
        header: "Cash (Dr / Cr)",
        cell: ({ row }) => {
          const { cashDr, cashCr } = row.original;
          if (!cashDr && !cashCr) return <span className="text-slate-300">—</span>;
          return (
            <span
              className={`font-tabular text-xs font-semibold ${
                cashDr ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {cashDr ? `+${formatBDT(cashDr)}` : `-${formatBDT(cashCr)}`}
            </span>
          );
        },
      },
      {
        id: "bank",
        header: "Bank (Dr / Cr)",
        cell: ({ row }) => {
          const { bankDr, bankCr } = row.original;
          if (!bankDr && !bankCr) return <span className="text-slate-300">—</span>;
          return (
            <span
              className={`font-tabular text-xs font-semibold ${
                bankDr ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {bankDr ? `+${formatBDT(bankDr)}` : `-${formatBDT(bankCr)}`}
            </span>
          );
        },
      },
      {
        id: "mfs",
        header: "MFS (Dr / Cr)",
        cell: ({ row }) => {
          const { mfsDr, mfsCr } = row.original;
          if (!mfsDr && !mfsCr) return <span className="text-slate-300">—</span>;
          return (
            <span
              className={`font-tabular text-xs font-semibold ${
                mfsDr ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {mfsDr ? `+${formatBDT(mfsDr)}` : `-${formatBDT(mfsCr)}`}
            </span>
          );
        },
      },
      {
        accessorKey: "runningBalance",
        header: "Running Balance",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-slate-900">
            {formatBDT(row.original.runningBalance)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Cashbook`}
        description={`Triple-column Cash, Bank, and Mobile Financial Services (bKash / Nagad / Rocket) book for ${projectName}.`}
        badge="Module 1 of 6"
        badgeVariant="emerald"
      />
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search voucher, particulars, center, or TrxID/Cheque..."
        renderMobileCard={(item) => {
          const totalDr = item.cashDr + item.bankDr + item.mfsDr;
          const totalCr = item.cashCr + item.bankCr + item.mfsCr;
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {item.voucherNo}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {item.date}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900 leading-snug">
                    {item.particulars}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {item.center} · Ref: <span className="font-mono">{item.trxOrChequeRef}</span>
                  </p>
                </div>
                <Badge
                  variant={
                    item.channel === "Bank"
                      ? "emerald"
                      : item.channel === "Cash"
                        ? "secondary"
                        : "indigo"
                  }
                  className="shrink-0"
                >
                  {item.channel}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Debit (In)
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-emerald-700 font-tabular whitespace-nowrap">
                    {totalDr > 0 ? formatBDT(totalDr) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Credit (Out)
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-800 font-tabular whitespace-nowrap">
                    {totalCr > 0 ? formatBDT(totalCr) : "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Balance
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                    {formatBDT(item.runningBalance)}
                  </p>
                </div>
              </div>
            </div>
          );
        }}
        toolbarExtra={
          <Select value={channelFilter} onValueChange={setChannelFilter}>
            <SelectTrigger className="w-full sm:w-[165px]">
              <SelectValue placeholder="All Channels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Channels</SelectItem>
              <SelectItem value="Cash">Cash</SelectItem>
              <SelectItem value="Bank">Bank</SelectItem>
              <SelectItem value="bKash">bKash</SelectItem>
              <SelectItem value="Nagad">Nagad</SelectItem>
              <SelectItem value="Rocket">Rocket</SelectItem>
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}

/* =========================== 2. TRIAL BALANCE =========================== */
export function TrialBalanceModuleView({
  projectName,
  projectCode,
  rows,
}: {
  projectName: string;
  projectCode: string;
  rows: TrialBalanceRow[];
}) {
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) => categoryFilter === "ALL" || r.category === categoryFilter
      ),
    [rows, categoryFilter]
  );

  const totalClosingDebit = sumMoney(rows.map((r) => r.closingDebit)).toNumber();
  const totalClosingCredit = sumMoney(rows.map((r) => r.closingCredit)).toNumber();
  const isBalanced = totalClosingDebit === totalClosingCredit;

  const columns = useMemo<ColumnDef<TrialBalanceRow>[]>(
    () => [
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-700">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: "head",
        header: "Account Head",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900 text-xs">
              {row.original.head}
            </p>
            {row.original.note && (
              <Badge variant="indigo" className="mt-1 text-[10px] py-0">
                {row.original.note}
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.category === "Liability"
                ? "indigo"
                : row.original.category === "Fund / Income"
                ? "emerald"
                : row.original.category === "Expenditure"
                ? "amber"
                : "secondary"
            }
          >
            {row.original.category}
          </Badge>
        ),
      },
      {
        accessorKey: "openingBalance",
        header: "Opening",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-slate-600">
            {formatBDT(row.original.openingBalance)}
          </span>
        ),
      },
      {
        accessorKey: "closingDebit",
        header: "Closing Debit (Dr)",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-semibold text-slate-900">
            {row.original.closingDebit > 0
              ? formatBDT(row.original.closingDebit)
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "closingCredit",
        header: "Closing Credit (Cr)",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-semibold text-slate-900">
            {row.original.closingCredit > 0
              ? formatBDT(row.original.closingCredit)
              : "—"}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Trial Balance`}
        description={`Double-entry balanced debit and credit schedule for ${projectName}.`}
        badge="Module 2 of 6"
        badgeVariant="emerald"
      />

      <div className="mb-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/90 bg-white/82 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Closing Debit (Dr)
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 font-tabular">
            {formatBDT(totalClosingDebit)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/90 bg-white/82 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Closing Credit (Cr)
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 font-tabular">
            {formatBDT(totalClosingCredit)}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Trial Balance Verification
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            {isBalanced ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <Scale className="h-5 w-5 text-red-600" />
            )}
            <p className="text-lg font-bold text-emerald-900">
              {isBalanced ? "Balanced (Diff: ৳0)" : "Out of Balance"}
            </p>
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        pageSize={20}
        searchPlaceholder="Search account code or account head..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  {item.code}
                </span>
                <p className="text-sm font-semibold text-slate-950 leading-snug">
                  {item.head}
                </p>
                {item.note && (
                  <Badge variant="indigo" className="mt-1 text-[10px] py-0">
                    {item.note}
                  </Badge>
                )}
              </div>
              <Badge
                variant={
                  item.category === "Liability"
                    ? "indigo"
                    : item.category === "Fund / Income"
                      ? "emerald"
                      : item.category === "Expenditure"
                        ? "amber"
                        : "secondary"
                }
                className="shrink-0"
              >
                {item.category}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Closing Debit (Dr)
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {item.closingDebit > 0 ? formatBDT(item.closingDebit) : "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Closing Credit (Cr)
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {item.closingCredit > 0 ? formatBDT(item.closingCredit) : "—"}
                </p>
              </div>
            </div>
          </div>
        )}
        mobileFooter={
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/85 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Balanced Totals
              </span>
              <Badge variant="emerald">
                {isBalanced ? "DR = CR · ৳0 Diff" : "Out of Balance"}
              </Badge>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div>
                <p className="text-[10px] uppercase text-emerald-700">Total Dr</p>
                <p className="text-sm font-bold text-emerald-950 font-tabular whitespace-nowrap">
                  {formatBDT(totalClosingDebit)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-emerald-700">Total Cr</p>
                <p className="text-sm font-bold text-emerald-950 font-tabular whitespace-nowrap">
                  {formatBDT(totalClosingCredit)}
                </p>
              </div>
            </div>
          </div>
        }
        toolbarExtra={
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              <SelectItem value="Asset">Asset</SelectItem>
              <SelectItem value="Liability">Liability</SelectItem>
              <SelectItem value="Fund / Income">Fund / Income</SelectItem>
              <SelectItem value="Expenditure">Expenditure</SelectItem>
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}

/* =========================== 3. LEDGER =========================== */
export function LedgerModuleView({
  projectName,
  projectCode,
  rows,
}: {
  projectName: string;
  projectCode: string;
  rows: LedgerRow[];
}) {
  const [headFilter, setHeadFilter] = useState("ALL");
  const heads = useMemo(
    () => Array.from(new Set(rows.map((r) => r.accountHead))),
    [rows]
  );

  const filtered = useMemo(
    () =>
      rows.filter((r) => headFilter === "ALL" || r.accountHead === headFilter),
    [rows, headFilter]
  );

  const columns = useMemo<ColumnDef<LedgerRow>[]>(
    () => [
      {
        accessorKey: "date",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {row.original.date}
          </span>
        ),
      },
      {
        accessorKey: "voucherNo",
        header: "Voucher",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {row.original.voucherNo}
          </span>
        ),
      },
      {
        accessorKey: "accountHead",
        header: "Account Head",
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {row.original.accountCode} · {row.original.accountHead}
            </p>
            <p className="text-[11px] text-slate-500">{row.original.center}</p>
          </div>
        ),
      },
      {
        accessorKey: "narration",
        header: "Narration",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700">{row.original.narration}</span>
        ),
      },
      {
        accessorKey: "debit",
        header: "Debit (Dr)",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-semibold text-slate-900">
            {row.original.debit > 0 ? formatBDT(row.original.debit) : "—"}
          </span>
        ),
      },
      {
        accessorKey: "credit",
        header: "Credit (Cr)",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-semibold text-emerald-700">
            {row.original.credit > 0 ? formatBDT(row.original.credit) : "—"}
          </span>
        ),
      },
      {
        accessorKey: "runningBalance",
        header: "Balance",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-slate-900">
            {formatBDT(row.original.runningBalance)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} General Ledger`}
        description={`Account head-wise transaction ledger for ${projectName}.`}
        badge="Module 3 of 6"
        badgeVariant="emerald"
      />
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search voucher, account head, center, or narration..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {item.voucherNo}
                  </span>
                  <span className="text-[11px] text-slate-500">{item.date}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-950">
                  {item.accountCode} · {item.accountHead}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600 leading-snug">
                  {item.narration}
                </p>
              </div>
              <Badge variant="outline" className="shrink-0 text-[10px]">
                {item.center}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Debit
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 font-tabular whitespace-nowrap">
                  {item.debit > 0 ? formatBDT(item.debit) : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Credit
                </p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700 font-tabular whitespace-nowrap">
                  {item.credit > 0 ? formatBDT(item.credit) : "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Balance
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {formatBDT(item.runningBalance)}
                </p>
              </div>
            </div>
          </div>
        )}
        toolbarExtra={
          <Select value={headFilter} onValueChange={setHeadFilter}>
            <SelectTrigger className="w-full sm:w-[230px]">
              <SelectValue placeholder="All Account Heads" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Account Heads</SelectItem>
              {heads.map((h) => (
                <SelectItem key={h} value={h}>
                  {h}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}

/* =========================== 4. VOUCHER =========================== */
export function VoucherModuleView({
  projectName,
  projectCode,
  rows,
  canCreate,
}: {
  projectName: string;
  projectCode: string;
  rows: VoucherRow[];
  canCreate: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [instrumentFilter, setInstrumentFilter] = useState("ALL");

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (statusFilter !== "ALL" && r.voucherStatus !== statusFilter)
          return false;
        if (
          instrumentFilter !== "ALL" &&
          r.instrumentStatus !== instrumentFilter
        )
          return false;
        return true;
      }),
    [rows, statusFilter, instrumentFilter]
  );

  const columns = useMemo<ColumnDef<VoucherRow>[]>(
    () => [
      {
        accessorKey: "voucherNo",
        header: "Voucher No.",
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-slate-900">
              {row.original.voucherNo}
            </p>
            <p className="text-[11px] text-slate-500">
              {row.original.date} · {row.original.type}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "payee",
        header: "Payee / Party",
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-medium text-slate-900">
              {row.original.payee}
            </p>
            <p className="text-[11px] text-slate-500">{row.original.center}</p>
          </div>
        ),
      },
      {
        accessorKey: "paymentMode",
        header: "Mode & Cheque No.",
        cell: ({ row }) => (
          <div>
            <Badge variant="outline" className="text-[10px]">
              {row.original.paymentMode}
            </Badge>
            <p className="mt-0.5 font-mono text-[11px] text-slate-600">
              {row.original.chequeNo}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "mfsTrxId",
        header: "MFS TrxID",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-indigo-700">
            {row.original.mfsTrxId}
          </span>
        ),
      },
      {
        accessorKey: "voucherStatus",
        header: "Voucher Status",
        cell: ({ row }) => <StatusBadge status={row.original.voucherStatus} />,
      },
      {
        accessorKey: "instrumentStatus",
        header: "Cheque / Inst. Status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.instrumentStatus} />
        ),
      },
      {
        accessorKey: "amount",
        header: "Amount (BDT)",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-slate-900">
            {formatBDT(row.original.amount)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Vouchers & Instruments`}
        description={`Maker-checker voucher register with Cheque lifecycle and MFS TrxID controls for ${projectName}.`}
        badge="Module 4 of 6"
        badgeVariant="emerald"
        actions={<ModuleActionControl label="New Voucher" canAct={canCreate} />}
      />
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search voucher no, payee, cheque no, or MFS TrxID..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {item.voucherNo}
                  </span>
                  <StatusBadge status={item.voucherStatus} />
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-950">
                  {item.payee}
                </p>
                <p className="text-[11px] text-slate-500">
                  {item.date} · {item.type} · {item.center}
                </p>
              </div>
              <p className="font-heading text-base font-bold text-slate-950 font-tabular whitespace-nowrap shrink-0">
                {formatBDT(item.amount)}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="text-[10px]">
                  {item.paymentMode}
                </Badge>
                {item.chequeNo !== "—" && (
                  <span className="font-mono text-[11px] text-slate-600">
                    {item.chequeNo}
                  </span>
                )}
                {item.mfsTrxId !== "—" && (
                  <span className="font-mono text-[11px] text-indigo-700">
                    {item.mfsTrxId}
                  </span>
                )}
              </div>
              <StatusBadge status={item.instrumentStatus} />
            </div>
          </div>
        )}
        toolbarExtra={
          <>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[155px]">
                <SelectValue placeholder="Voucher Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Vouchers</SelectItem>
                <SelectItem value="Draft">Draft</SelectItem>
                <SelectItem value="Submitted">Submitted</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
              </SelectContent>
            </Select>

            <Select value={instrumentFilter} onValueChange={setInstrumentFilter}>
              <SelectTrigger className="w-full sm:w-[185px]">
                <SelectValue placeholder="Cheque Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Cheque Statuses</SelectItem>
                <SelectItem value="Unused">Unused</SelectItem>
                <SelectItem value="Issued">Issued</SelectItem>
                <SelectItem value="Pending Encashment">
                  Pending Encashment
                </SelectItem>
                <SelectItem value="Cleared">Cleared</SelectItem>
                <SelectItem value="Void">Void</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />
    </div>
  );
}

/* =========================== 5. ADVANCE =========================== */
export function AdvanceModuleView({
  projectName,
  projectCode,
  rows,
  canCreate,
}: {
  projectName: string;
  projectCode: string;
  rows: AdvanceRow[];
  canCreate: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(
    () =>
      rows.filter((r) => statusFilter === "ALL" || r.status === statusFilter),
    [rows, statusFilter]
  );

  const columns = useMemo<ColumnDef<AdvanceRow>[]>(
    () => [
      {
        accessorKey: "refNo",
        header: "Advance Ref",
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-slate-900">
              {row.original.refNo}
            </p>
            <p className="text-[11px] text-slate-500">{row.original.date}</p>
          </div>
        ),
      },
      {
        accessorKey: "staffOrVendor",
        header: "Recipient & Center",
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {row.original.staffOrVendor}
            </p>
            <p className="text-[11px] text-slate-500">
              {row.original.center} · {row.original.purpose}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "issuedAmount",
        header: "Issued",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-slate-700">
            {formatBDT(row.original.issuedAmount)}
          </span>
        ),
      },
      {
        accessorKey: "settledAmount",
        header: "Settled",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-emerald-700">
            {formatBDT(row.original.settledAmount)}
          </span>
        ),
      },
      {
        accessorKey: "balanceDue",
        header: "Balance Due",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-slate-900">
            {formatBDT(row.original.balanceDue)}
          </span>
        ),
      },
      {
        accessorKey: "agingDays",
        header: "Aging",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600">
            {row.original.agingDays > 0 ? `${row.original.agingDays}d` : "—"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Staff & Vendor Advances`}
        description={`Advance disbursement, bill adjustment, and aging tracking for ${projectName}.`}
        badge="Module 5 of 6"
        badgeVariant="emerald"
        actions={<ModuleActionControl label="Issue Advance" canAct={canCreate} />}
      />
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search advance ref, staff/vendor, center, or purpose..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.staffOrVendor}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                  {item.purpose}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  <span className="font-mono">{item.refNo}</span> · {item.center} · {item.date}
                  {item.agingDays > 0 ? ` · ${item.agingDays}d aging` : ""}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Issued
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-800 font-tabular whitespace-nowrap">
                  {formatBDT(item.issuedAmount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Settled
                </p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700 font-tabular whitespace-nowrap">
                  {formatBDT(item.settledAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Due
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {formatBDT(item.balanceDue)}
                </p>
              </div>
            </div>
          </div>
        )}
        toolbarExtra={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-[155px]">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="Unsettled">Unsettled</SelectItem>
              <SelectItem value="Partial">Partial</SelectItem>
              <SelectItem value="Overdue">Overdue</SelectItem>
              <SelectItem value="Settled">Settled</SelectItem>
            </SelectContent>
          </Select>
        }
      />
    </div>
  );
}

/* =========================== 6. LOAN (LIABILITY) =========================== */
export function LoanModuleView({
  projectName,
  projectCode,
  rows,
  canCreate,
}: {
  projectName: string;
  projectCode: string;
  rows: LoanRow[];
  canCreate: boolean;
}) {
  const totalLiability = sumMoney(
    rows.map((r) => r.outstandingLiability)
  ).toNumber();

  const columns = useMemo<ColumnDef<LoanRow>[]>(
    () => [
      {
        accessorKey: "facilityNo",
        header: "Facility Ref",
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-slate-900">
              {row.original.facilityNo}
            </p>
            <p className="text-[11px] text-slate-500">
              Drawdown: {row.original.drawdownDate}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "lender",
        header: "Lender / Institution",
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {row.original.lender}
            </p>
            <p className="text-[11px] text-slate-500">
              Rate: {row.original.interestRate} · Next Due:{" "}
              {row.original.nextInstallmentDate}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "classification",
        header: "Accounting Treatment",
        cell: ({ row }) => (
          <StatusBadge status={row.original.classification} />
        ),
      },
      {
        accessorKey: "principal",
        header: "Principal",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-slate-700">
            {formatBDT(row.original.principal)}
          </span>
        ),
      },
      {
        accessorKey: "repaid",
        header: "Repaid",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-emerald-700">
            {formatBDT(row.original.repaid)}
          </span>
        ),
      },
      {
        accessorKey: "outstandingLiability",
        header: "Outstanding Liability",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-indigo-700">
            {formatBDT(row.original.outstandingLiability)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Bank & Institutional Loans`}
        description={`Loan drawdown and repayment schedule for ${projectName}.`}
        badge="Module 6 of 6 · Liability Only"
        badgeVariant="indigo"
        actions={
          <ModuleActionControl label="Record Repayment" canAct={canCreate} />
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm text-indigo-950">
        <ShieldAlert className="h-5 w-5 shrink-0 text-indigo-600 mt-0.5" />
        <div>
          <p className="font-semibold">
            Accounting Control Rule: Strictly Liability — Excluded from Income
          </p>
          <p className="text-xs text-indigo-900/80 mt-0.5">
            Outstanding Loan Balance ({formatBDT(totalLiability)}) is recorded
            exclusively under Balance Sheet Liabilities (Account 2010) and is{" "}
            <strong>never</strong> added to Project Income or GENERAL
            Consolidated Variance.
          </p>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="Search facility ref or lender..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.lender}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  {item.facilityNo} · Drawdown {item.drawdownDate}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Rate {item.interestRate} · Next Due {item.nextInstallmentDate}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <StatusBadge status={item.classification} />
                <StatusBadge status={item.status} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Principal
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-800 font-tabular whitespace-nowrap">
                  {formatBDT(item.principal)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Repaid
                </p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700 font-tabular whitespace-nowrap">
                  {formatBDT(item.repaid)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-indigo-600">
                  Outstanding
                </p>
                <p className="mt-0.5 text-xs font-bold text-indigo-700 font-tabular whitespace-nowrap">
                  {formatBDT(item.outstandingLiability)}
                </p>
              </div>
            </div>
          </div>
        )}
      />
    </div>
  );
}

/* =========================== 7. STAFF & PAYROLL =========================== */
export function StaffPayrollModuleView({
  projectName,
  projectCode,
  rows,
  canCreate,
}: {
  projectName: string;
  projectCode: string;
  rows: StaffPayrollRow[];
  canCreate: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(
    () =>
      rows.filter((r) => statusFilter === "ALL" || r.status === statusFilter),
    [rows, statusFilter]
  );

  const totalNet = sumMoney(rows.map((r) => r.netPayable)).toNumber();
  const totalGross = sumMoney(
    rows.map((r) => r.basicSalary + r.allowances)
  ).toNumber();
  const totalDeductions = sumMoney(rows.map((r) => r.deductions)).toNumber();

  const columns = useMemo<ColumnDef<StaffPayrollRow>[]>(
    () => [
      {
        accessorKey: "staffId",
        header: "Staff",
        cell: ({ row }) => (
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {row.original.name}
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              {row.original.staffId} · {row.original.designation}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "center",
        header: "Center",
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[11px]">
            {row.original.center}
          </Badge>
        ),
      },
      {
        accessorKey: "basicSalary",
        header: "Basic",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-slate-700">
            {formatBDT(row.original.basicSalary)}
          </span>
        ),
      },
      {
        accessorKey: "allowances",
        header: "Allowances",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-emerald-700">
            +{formatBDT(row.original.allowances)}
          </span>
        ),
      },
      {
        accessorKey: "deductions",
        header: "PF / TDS",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs text-red-600">
            -{formatBDT(row.original.deductions)}
          </span>
        ),
      },
      {
        accessorKey: "netPayable",
        header: "Net Payable",
        cell: ({ row }) => (
          <span className="block text-right font-tabular text-xs font-bold text-slate-900">
            {formatBDT(row.original.netPayable)}
          </span>
        ),
      },
      {
        accessorKey: "paymentChannel",
        header: "Disbursement",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600">
            {row.original.paymentChannel}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    []
  );

  return (
    <div>
      <PageHeader
        title={`${projectCode} Staff & Monthly Payroll`}
        description={`Project staff roster, PF/TDS deductions, and Bank/MFS salary disbursement register for ${projectName}.`}
        badge="December 2026 Run"
        badgeVariant="blue"
        actions={
          <ModuleActionControl label="Prepare Payroll Draft" canAct={canCreate} />
        }
      />

      <div className="mb-5 grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-white/90 bg-white/82 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Project Staff
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 font-tabular">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl border border-white/90 bg-white/82 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Gross Payroll
          </p>
          <p className="mt-1.5 text-xl font-bold text-slate-900 font-tabular">
            {formatBDT(totalGross)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/90 bg-white/82 p-4 ring-1 ring-slate-200/70 shadow-xs backdrop-blur-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            PF &amp; Tax Deductions
          </p>
          <p className="mt-1.5 text-xl font-bold text-amber-700 font-tabular">
            {formatBDT(totalDeductions)}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Net Disbursement
          </p>
          <p className="mt-1.5 text-xl font-bold text-emerald-900 font-tabular">
            {formatBDT(totalNet)}
          </p>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search staff ID, name, designation, or center..."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.name}
                </p>
                <p className="text-xs text-slate-600">{item.designation}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  {item.staffId} · {item.center} · {item.paymentChannel}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 border border-slate-100">
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  Gross
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 font-tabular whitespace-nowrap">
                  {formatBDT(item.basicSalary + item.allowances)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase text-slate-500">
                  PF / TDS
                </p>
                <p className="mt-0.5 text-xs font-semibold text-rose-600 font-tabular whitespace-nowrap">
                  -{formatBDT(item.deductions)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-emerald-700">
                  Net Pay
                </p>
                <p className="mt-0.5 text-xs font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {formatBDT(item.netPayable)}
                </p>
              </div>
            </div>
          </div>
        )}
        toolbarExtra={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-[165px]">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="Draft">Draft</SelectItem>
              <SelectItem value="Pending Approval">Pending Approval</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Paid">Paid</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
        <Info className="h-3.5 w-3.5" />
        <span>
          Payroll approval integrates directly with Voucher posting and
          Bank/bKash/Nagad disbursement advice.
        </span>
      </div>
    </div>
  );
}
