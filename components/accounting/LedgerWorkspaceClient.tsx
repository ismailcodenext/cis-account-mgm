"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  FilePlus2,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBDT } from "@/lib/money";
import type {
  AccountCategoryType,
  AccountSubTypeValue,
  LedgerEntryRow,
  WorkspaceLedgerReport,
} from "@/types";

interface LedgerHeadOption {
  id: string;
  code: string;
  name: string;
  category: AccountCategoryType;
  subType: AccountSubTypeValue;
}

interface LedgerWorkspaceClientProps {
  workspace: {
    code: string;
    name: string;
    isGeneral: boolean;
    basePath: string;
  };
  heads: LedgerHeadOption[];
  report: WorkspaceLedgerReport;
}

const CATEGORY_SHORT: Record<AccountCategoryType, string> = {
  ASSET: "Asset",
  LIABILITY: "Liability",
  INCOME: "Income",
  EXPENSE: "Expense",
  EQUITY: "Equity",
};

export function LedgerWorkspaceClient({
  workspace,
  heads,
  report,
}: LedgerWorkspaceClientProps) {
  const router = useRouter();
  const [selectedHeadId, setSelectedHeadId] = useState(
    report.selectedHead?.id ?? ""
  );
  const [fromDate, setFromDate] = useState(report.fromYmd);
  const [toDate, setToDate] = useState(report.toYmd);

  const navigateWithParams = (headId: string, from: string, to: string) => {
    const params = new URLSearchParams();
    if (headId) params.set("head", headId);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    router.push(`${workspace.basePath}/ledger?${params.toString()}`);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    navigateWithParams(selectedHeadId, fromDate, toDate);
  };

  const handleReset = () => {
    const params = new URLSearchParams();
    if (selectedHeadId) params.set("head", selectedHeadId);
    router.push(`${workspace.basePath}/ledger?${params.toString()}`);
  };

  const columns = useMemo<ColumnDef<LedgerEntryRow>[]>(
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
        id: "voucher",
        accessorFn: (row) => `${row.voucherNo} ${row.mode}`,
        header: "Voucher No.",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <Badge variant="outline" className="font-mono text-[10px]">
              {row.original.mode}
            </Badge>
            <span className="font-mono text-xs font-bold text-[#0B46B8]">
              {row.original.voucherNo}
            </span>
          </div>
        ),
      },
      {
        id: "particulars",
        accessorFn: (row) =>
          `${row.counterpartLabel} ${row.narration} ${row.lineMemo ?? ""}`,
        header: "Counterpart & Particulars",
        cell: ({ row }) => (
          <div className="max-w-[340px] min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {row.original.counterpartLabel}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {row.original.lineMemo
                ? `${row.original.lineMemo} — ${row.original.narration}`
                : row.original.narration}
            </p>
          </div>
        ),
      },
      {
        id: "debit",
        accessorFn: (row) => Number(row.debit),
        header: "Debit (Dr)",
        cell: ({ row }) => {
          const val = new Decimal(row.original.debit);
          return (
            <div className="text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
              {val.gt(0) ? formatBDT(val, { showDecimals: true }) : "—"}
            </div>
          );
        },
      },
      {
        id: "credit",
        accessorFn: (row) => Number(row.credit),
        header: "Credit (Cr)",
        cell: ({ row }) => {
          const val = new Decimal(row.original.credit);
          return (
            <div className="text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
              {val.gt(0) ? formatBDT(val, { showDecimals: true }) : "—"}
            </div>
          );
        },
      },
      {
        id: "runningBalance",
        accessorFn: (row) => Number(row.runningBalance),
        header: "Running Balance",
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
            <span className="font-tabular text-xs font-bold text-slate-950">
              {formatBDT(row.original.runningBalance, { showDecimals: true })}
            </span>
            <Badge
              variant={
                row.original.balanceSide === "DEBIT" ? "blue" : "emerald"
              }
              className="py-0 text-[10px]"
            >
              {row.original.balanceSide === "DEBIT" ? "Dr" : "Cr"}
            </Badge>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title={`${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")} General Ledger`}
        description="Account-head statement with category-aware running balances computed directly from Approved double-entry vouchers."
        badge={
          report.selectedHead
            ? `${report.selectedHead.code} · ${CATEGORY_SHORT[report.selectedHead.category]}`
            : "Ledger"
        }
        badgeVariant="indigo"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={`${workspace.basePath}/voucher`}>
              <FilePlus2 className="h-4 w-4" />
              Voucher Register
            </Link>
          </Button>
        }
      />

      {/* Head Selector & Date Range Filter */}
      <GlassSpotlightCard className="p-4" hoverLift={false}>
        <form
          onSubmit={handleApply}
          className="grid grid-cols-1 gap-3 @[960px]/main:grid-cols-12 @[960px]/main:items-end"
        >
          <div className="min-w-0 w-full @[960px]/main:col-span-5">
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <BookOpen className="h-3 w-3" />
              Account Head
            </label>
            <Select
              value={selectedHeadId}
              onValueChange={(val) => {
                setSelectedHeadId(val);
                navigateWithParams(val, fromDate, toDate);
              }}
            >
              <SelectTrigger className="h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-xl bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0">
                <SelectValue placeholder="Select an Account Head" />
              </SelectTrigger>
              <SelectContent className="max-w-[min(calc(100vw-2rem),36rem)]">
                {heads.map((h) => (
                  <SelectItem
                    key={h.id}
                    value={h.id}
                    className="whitespace-normal break-words leading-snug"
                  >
                    {h.code} — {h.name} [{CATEGORY_SHORT[h.category]}]
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="@[960px]/main:col-span-2">
            <label
              htmlFor="ledger-from"
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              <Calendar className="h-3 w-3" />
              From
            </label>
            <Input
              id="ledger-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 rounded-xl bg-white text-sm"
            />
          </div>

          <div className="@[960px]/main:col-span-2">
            <label
              htmlFor="ledger-to"
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              <Calendar className="h-3 w-3" />
              To
            </label>
            <Input
              id="ledger-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 rounded-xl bg-white text-sm"
            />
          </div>

          <div className="flex items-center gap-2 @[960px]/main:col-span-3 @[960px]/main:justify-end">
            <Button type="submit" size="sm" className="h-9 rounded-xl px-4">
              Apply
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleReset}
              className="h-9 rounded-xl"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset FY
            </Button>
          </div>
        </form>
      </GlassSpotlightCard>

      {/* Account Statement KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Opening Balance
            </p>
            <Badge
              variant={report.openingSide === "DEBIT" ? "blue" : "emerald"}
              className="text-[10px]"
            >
              {report.openingSide === "DEBIT" ? "Dr" : "Cr"}
            </Badge>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.openingBalance, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Brought forward on {report.fromYmd}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Period Debit (Dr)
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.totalDebit, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {report.rows.length} posted transaction(s)
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Period Credit (Cr)
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.totalCredit, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Period {report.fromYmd} → {report.toYmd}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Closing Balance
            </p>
            <span className="flex items-center gap-1.5">
              <Badge
                variant={report.closingSide === "DEBIT" ? "blue" : "emerald"}
                className="text-[10px]"
              >
                {report.closingSide === "DEBIT" ? "Dr" : "Cr"}
              </Badge>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-700">
                <Wallet className="h-3.5 w-3.5" />
              </span>
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.closingBalance, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {report.selectedHead
              ? `Normal ${report.selectedHead.normalSide === "DEBIT" ? "Debit" : "Credit"} account`
              : "No account selected"}
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Ledger Entries DataTable */}
      <DataTable
        columns={columns}
        data={report.rows}
        pageSize={15}
        searchPlaceholder="Search voucher no., counterpart head, or narration..."
        emptyMessage={
          report.selectedHead
            ? `No approved voucher entries posted to ${report.selectedHead.code} — ${report.selectedHead.name} in this period.`
            : "Select an Account Head to view its ledger."
        }
        renderMobileCard={(item) => {
          const dr = new Decimal(item.debit);
          const cr = new Decimal(item.credit);
          return (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {item.mode}
                    </Badge>
                    <span className="font-mono text-xs font-bold text-[#0B46B8]">
                      {item.voucherNo}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {item.counterpartLabel}
                  </p>
                  <p className="text-xs text-slate-500">{item.narration}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                  {item.date}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Debit</p>
                  <p className="font-semibold text-slate-900 font-tabular">
                    {dr.gt(0) ? formatBDT(dr, { showDecimals: true }) : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Credit</p>
                  <p className="font-semibold text-slate-900 font-tabular">
                    {cr.gt(0) ? formatBDT(cr, { showDecimals: true }) : "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-400">Balance</p>
                  <p className="font-bold text-slate-950 font-tabular">
                    {formatBDT(item.runningBalance, { showDecimals: true })}{" "}
                    <span className="text-[10px] text-[#0B46B8]">
                      {item.balanceSide === "DEBIT" ? "Dr" : "Cr"}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          );
        }}
        mobileFooter={
          <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0B46B8]">
                Closing Ledger Balance
              </span>
              <span className="font-heading text-sm font-bold text-slate-950 font-tabular">
                {formatBDT(report.closingBalance, { showDecimals: true })}{" "}
                {report.closingSide === "DEBIT" ? "Dr" : "Cr"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-600 font-tabular">
              Period Dr {formatBDT(report.totalDebit, { showDecimals: true })} ·
              Period Cr {formatBDT(report.totalCredit, { showDecimals: true })}
            </p>
          </div>
        }
      />
    </div>
  );
}
