"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Calendar,
  FilePlus2,
  Landmark,
  RotateCcw,
  Smartphone,
  Wallet,
} from "lucide-react";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBDT } from "@/lib/money";
import type { CashbookSideRow, WorkspaceCashbookReport } from "@/types";

interface CashbookWorkspaceClientProps {
  workspace: {
    code: string;
    name: string;
    isGeneral: boolean;
    basePath: string;
  };
  report: WorkspaceCashbookReport;
}

function fmtCell(value: string): string {
  const dec = new Decimal(value);
  return dec.isZero() ? "—" : formatBDT(dec, { showDecimals: true });
}

function addTwo(a: string, b: string): string {
  return new Decimal(a).plus(new Decimal(b)).toFixed(2);
}

const CHANNEL_LABEL: Record<CashbookSideRow["channel"], string> = {
  CASH: "Cash",
  BANK: "Bank",
  MFS: "MFS",
};

export function CashbookWorkspaceClient({
  workspace,
  report,
}: CashbookWorkspaceClientProps) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState(report.fromYmd);
  const [toDate, setToDate] = useState(report.toYmd);
  const [mobileTab, setMobileTab] = useState<"ALL" | "RECEIVE" | "PAYMENT">(
    "ALL"
  );

  const applyRange = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    router.push(`${workspace.basePath}/cashbook?${params.toString()}`);
  };

  const resetRange = () => {
    router.push(`${workspace.basePath}/cashbook`);
  };

  const grandReceive = useMemo(
    () => ({
      cash: addTwo(report.opening.cash, report.totalReceipts.cash),
      bank: addTwo(report.opening.bank, report.totalReceipts.bank),
      mfs: addTwo(report.opening.mfs, report.totalReceipts.mfs),
      total: addTwo(report.opening.total, report.totalReceipts.total),
    }),
    [report]
  );

  const grandPayment = useMemo(
    () => ({
      cash: addTwo(report.totalPayments.cash, report.closing.cash),
      bank: addTwo(report.totalPayments.bank, report.closing.bank),
      mfs: addTwo(report.totalPayments.mfs, report.closing.mfs),
      total: addTwo(report.totalPayments.total, report.closing.total),
    }),
    [report]
  );

  const combinedRows = useMemo(() => {
    const merged = [...report.receiveRows, ...report.paymentRows].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    if (mobileTab === "RECEIVE") return report.receiveRows;
    if (mobileTab === "PAYMENT") return report.paymentRows;
    return merged;
  }, [report.receiveRows, report.paymentRows, mobileTab]);

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title={`${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")} T-Format Cashbook`}
        description="Live multi-channel Cash, Bank, and MFS receipt & payment register compiled strictly from Approved vouchers."
        badge={`${report.fromYmd} → ${report.toYmd}`}
        badgeVariant="blue"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={`${workspace.basePath}/voucher`}>
              <FilePlus2 className="h-4 w-4" />
              Voucher Register
            </Link>
          </Button>
        }
      />

      {/* Date Range Filter Bar */}
      <GlassSpotlightCard className="p-4" hoverLift={false}>
        <form
          onSubmit={applyRange}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-md flex-1">
            <div>
              <label
                htmlFor="cb-from"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                <Calendar className="h-3 w-3" />
                From Date
              </label>
              <Input
                id="cb-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 rounded-xl bg-white text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cb-to"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                <Calendar className="h-3 w-3" />
                To Date
              </label>
              <Input
                id="cb-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-9 rounded-xl bg-white text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" className="h-9 rounded-xl px-4">
              Apply Period
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={resetRange}
              className="h-9 rounded-xl"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset FY
            </Button>
          </div>
        </form>
      </GlassSpotlightCard>

      {/* Channel Opening -> Movement -> Closing KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Cash Closing</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.closing.cash, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Open {formatBDT(report.opening.cash)} · +{formatBDT(report.totalReceipts.cash)} / −{formatBDT(report.totalPayments.cash)}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Bank Closing</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.closing.bank, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Open {formatBDT(report.opening.bank)} · +{formatBDT(report.totalReceipts.bank)} / −{formatBDT(report.totalPayments.bank)}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">MFS Closing</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700">
              <Smartphone className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.closing.mfs, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Open {formatBDT(report.opening.mfs)} · +{formatBDT(report.totalReceipts.mfs)} / −{formatBDT(report.totalPayments.mfs)}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Combined Treasury
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.closing.total, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Open {formatBDT(report.opening.total)} · {report.receiveRows.length} In / {report.paymentRows.length} Out
          </p>
        </GlassSpotlightCard>
      </div>

      {/* DESKTOP SIDE-BY-SIDE T-FORMAT CASHBOOK (>= 1160px container width) */}
      <div className="hidden @[1160px]/main:grid @[1160px]/main:grid-cols-2 gap-4 items-start">
        {/* LEFT PANE: RECEIVE (+) DEBIT SIDE */}
        <GlassSpotlightCard className="overflow-hidden min-w-0" hoverLift={false}>
          <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 bg-emerald-50/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-heading text-sm font-bold text-emerald-950">
                  Receive (+) — Debit Side
                </h2>
                <p className="text-[11px] text-emerald-800/80">
                  Opening balances, RV receipts &amp; Contra inflows
                </p>
              </div>
            </div>
            <Badge variant="emerald" className="font-tabular">
              {report.receiveRows.length} Entries
            </Badge>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                <TableHead className="px-3 text-[11px]">Date &amp; Head</TableHead>
                <TableHead className="px-2 text-[11px] text-right">Cash</TableHead>
                <TableHead className="px-2 text-[11px] text-right">Bank</TableHead>
                <TableHead className="px-3 text-[11px] text-right">MFS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* Opening Balance B/F Row */}
              <TableRow className="bg-blue-50/50 hover:bg-blue-50/50 border-slate-200/70">
                <TableCell className="px-3 py-2.5">
                  <p className="text-xs font-bold text-[#0B46B8]">
                    Opening Balance (B/F)
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    As of {report.fromYmd}
                  </p>
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {fmtCell(report.opening.cash)}
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {fmtCell(report.opening.bank)}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {fmtCell(report.opening.mfs)}
                </TableCell>
              </TableRow>

              {report.receiveRows.length > 0 ? (
                report.receiveRows.map((row) => (
                  <TableRow key={row.id} className="border-slate-200/60">
                    <TableCell className="px-3 py-2.5 max-w-[230px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-slate-500">
                          {row.date}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#0B46B8]">
                          {row.voucherNo}
                        </span>
                      </div>
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {row.accountLabel}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {row.reference ? `${row.reference} · ` : ""}
                        {row.narration}
                      </p>
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-medium text-emerald-700 whitespace-nowrap">
                      {fmtCell(row.cashAmount)}
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-medium text-emerald-700 whitespace-nowrap">
                      {fmtCell(row.bankAmount)}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-medium text-emerald-700 whitespace-nowrap">
                      {fmtCell(row.mfsAmount)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-20 text-center text-xs text-slate-500"
                  >
                    No approved receipt entries in this period.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            <TableFooter className="border-t border-slate-200 bg-slate-50/90">
              <TableRow className="hover:bg-slate-50/90">
                <TableCell className="px-3 py-2 text-[11px] font-semibold text-slate-600">
                  Period Receipts Subtotal
                </TableCell>
                <TableCell className="px-2 py-2 text-right font-tabular text-xs font-semibold text-emerald-700 whitespace-nowrap">
                  {fmtCell(report.totalReceipts.cash)}
                </TableCell>
                <TableCell className="px-2 py-2 text-right font-tabular text-xs font-semibold text-emerald-700 whitespace-nowrap">
                  {fmtCell(report.totalReceipts.bank)}
                </TableCell>
                <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-emerald-700 whitespace-nowrap">
                  {fmtCell(report.totalReceipts.mfs)}
                </TableCell>
              </TableRow>
              <TableRow className="bg-emerald-50/60 hover:bg-emerald-50/60">
                <TableCell className="px-3 py-2.5 text-xs font-bold text-slate-950">
                  Total Available (Open + In)
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandReceive.cash, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandReceive.bank, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandReceive.mfs, { showDecimals: true })}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </GlassSpotlightCard>

        {/* RIGHT PANE: PAYMENT (-) CREDIT SIDE */}
        <GlassSpotlightCard className="overflow-hidden min-w-0" hoverLift={false}>
          <div className="flex items-center justify-between gap-2 border-b border-rose-200/70 bg-rose-50/60 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white">
                <ArrowUpRight className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-heading text-sm font-bold text-rose-950">
                  Payment (−) — Credit Side
                </h2>
                <p className="text-[11px] text-rose-800/80">
                  PV disbursements, Contra outflows &amp; Closing C/D
                </p>
              </div>
            </div>
            <Badge variant="red" className="font-tabular">
              {report.paymentRows.length} Entries
            </Badge>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                <TableHead className="px-3 text-[11px]">Date &amp; Head</TableHead>
                <TableHead className="px-2 text-[11px] text-right">Cash</TableHead>
                <TableHead className="px-2 text-[11px] text-right">Bank</TableHead>
                <TableHead className="px-3 text-[11px] text-right">MFS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.paymentRows.length > 0 ? (
                report.paymentRows.map((row) => (
                  <TableRow key={row.id} className="border-slate-200/60">
                    <TableCell className="px-3 py-2.5 max-w-[230px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-slate-500">
                          {row.date}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#0B46B8]">
                          {row.voucherNo}
                        </span>
                      </div>
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {row.accountLabel}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {row.reference ? `${row.reference} · ` : ""}
                        {row.narration}
                      </p>
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-medium text-rose-700 whitespace-nowrap">
                      {fmtCell(row.cashAmount)}
                    </TableCell>
                    <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-medium text-rose-700 whitespace-nowrap">
                      {fmtCell(row.bankAmount)}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-medium text-rose-700 whitespace-nowrap">
                      {fmtCell(row.mfsAmount)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-20 text-center text-xs text-slate-500"
                  >
                    No approved payment entries in this period.
                  </TableCell>
                </TableRow>
              )}

              {/* Closing Balance C/D Row */}
              <TableRow className="bg-blue-50/50 hover:bg-blue-50/50 border-slate-200/70">
                <TableCell className="px-3 py-2.5">
                  <p className="text-xs font-bold text-[#0B46B8]">
                    Closing Balance (C/D)
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    As of {report.toYmd}
                  </p>
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {formatBDT(report.closing.cash, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {formatBDT(report.closing.bank, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {formatBDT(report.closing.mfs, { showDecimals: true })}
                </TableCell>
              </TableRow>
            </TableBody>
            <TableFooter className="border-t border-slate-200 bg-slate-50/90">
              <TableRow className="hover:bg-slate-50/90">
                <TableCell className="px-3 py-2 text-[11px] font-semibold text-slate-600">
                  Period Payments Subtotal
                </TableCell>
                <TableCell className="px-2 py-2 text-right font-tabular text-xs font-semibold text-rose-700 whitespace-nowrap">
                  {fmtCell(report.totalPayments.cash)}
                </TableCell>
                <TableCell className="px-2 py-2 text-right font-tabular text-xs font-semibold text-rose-700 whitespace-nowrap">
                  {fmtCell(report.totalPayments.bank)}
                </TableCell>
                <TableCell className="px-3 py-2 text-right font-tabular text-xs font-semibold text-rose-700 whitespace-nowrap">
                  {fmtCell(report.totalPayments.mfs)}
                </TableCell>
              </TableRow>
              <TableRow className="bg-blue-50/70 hover:bg-blue-50/70">
                <TableCell className="px-3 py-2.5 text-xs font-bold text-slate-950">
                  Total Reconciled (Out + Close)
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandPayment.cash, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-2 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandPayment.bank, { showDecimals: true })}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
                  {formatBDT(grandPayment.mfs, { showDecimals: true })}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </GlassSpotlightCard>
      </div>

      {/* COMPACT / MOBILE ZERO-SCROLL VIEW (< 1160px container width) */}
      <div className="block @[1160px]/main:hidden space-y-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                key: "ALL",
                label: `All (${report.receiveRows.length + report.paymentRows.length})`,
              },
              {
                key: "RECEIVE",
                label: `Receive (+) ${report.receiveRows.length}`,
              },
              {
                key: "PAYMENT",
                label: `Payment (−) ${report.paymentRows.length}`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMobileTab(tab.key)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                mobileTab === tab.key
                  ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
                  : "border-slate-200/90 bg-white/85 text-slate-700 hover:bg-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Opening Summary Banner */}
        <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#0B46B8]">
              Opening Balance ({report.fromYmd})
            </span>
            <span className="font-heading text-sm font-bold text-slate-950 font-tabular">
              {formatBDT(report.opening.total, { showDecimals: true })}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600 font-tabular">
            Cash {formatBDT(report.opening.cash)} · Bank{" "}
            {formatBDT(report.opening.bank)} · MFS{" "}
            {formatBDT(report.opening.mfs)}
          </p>
        </div>

        {/* Transaction Cards */}
        {combinedRows.length > 0 ? (
          <div className="space-y-2.5">
            {combinedRows.map((row) => {
              const isReceive = row.side === "RECEIVE";
              return (
                <div
                  key={row.id}
                  className="rounded-2xl border border-white/90 bg-white/90 p-4 ring-1 ring-slate-200/75 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={isReceive ? "emerald" : "red"}
                          className="text-[10px]"
                        >
                          {isReceive ? "Receive (+)" : "Payment (−)"}
                        </Badge>
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {row.voucherNo}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {row.accountLabel}
                      </p>
                      <p className="text-xs text-slate-500">{row.narration}</p>
                    </div>
                    <p
                      className={`font-heading text-sm font-bold font-tabular whitespace-nowrap shrink-0 ${
                        isReceive ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {isReceive ? "+" : "−"}
                      {formatBDT(row.totalAmount, { showDecimals: true })}
                    </p>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={CHANNEL_LABEL[row.channel]} />
                      {row.reference && (
                        <span className="font-mono text-slate-500">
                          {row.reference}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-slate-500">{row.date}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-6 text-center text-xs text-slate-500">
            No approved cashbook movements recorded in this period.
          </div>
        )}

        {/* Closing Reconciliation Footer */}
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-emerald-950">
              Closing Balance ({report.toYmd})
            </span>
            <span className="font-heading text-base font-bold text-emerald-900 font-tabular">
              {formatBDT(report.closing.total, { showDecimals: true })}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-800/80 font-tabular">
            Cash {formatBDT(report.closing.cash)} · Bank{" "}
            {formatBDT(report.closing.bank)} · MFS{" "}
            {formatBDT(report.closing.mfs)}
          </p>
        </div>
      </div>
    </div>
  );
}
