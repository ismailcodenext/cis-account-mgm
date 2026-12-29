"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ListTree,
  RotateCcw,
  Scale,
} from "lucide-react";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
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
  TrialBalanceEntryRow,
  WorkspaceTrialBalanceReport,
} from "@/types";

interface TrialBalanceWorkspaceClientProps {
  workspace: {
    code: string;
    name: string;
    isGeneral: boolean;
    basePath: string;
  };
  report: WorkspaceTrialBalanceReport;
}

const CATEGORY_BADGE: Record<
  AccountCategoryType,
  { label: string; variant: "blue" | "indigo" | "emerald" | "amber" | "secondary" }
> = {
  ASSET: { label: "Asset", variant: "blue" },
  LIABILITY: { label: "Liability", variant: "indigo" },
  INCOME: { label: "Income", variant: "emerald" },
  EXPENSE: { label: "Expense", variant: "amber" },
  EQUITY: { label: "Equity", variant: "secondary" },
};

function fmtZeroDash(raw: string): string {
  const val = new Decimal(raw);
  return val.isZero() ? "—" : formatBDT(val, { showDecimals: true });
}

export function TrialBalanceWorkspaceClient({
  workspace,
  report,
}: TrialBalanceWorkspaceClientProps) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState(report.fromYmd);
  const [toDate, setToDate] = useState(report.toYmd);
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | AccountCategoryType
  >("ALL");

  const filteredRows = useMemo(() => {
    if (categoryFilter === "ALL") return report.rows;
    return report.rows.filter((r) => r.category === categoryFilter);
  }, [report.rows, categoryFilter]);

  const applyRange = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    router.push(`${workspace.basePath}/trial-balance?${params.toString()}`);
  };

  const resetRange = () => {
    router.push(`${workspace.basePath}/trial-balance`);
  };

  const columns = useMemo<ColumnDef<TrialBalanceEntryRow>[]>(
    () => [
      {
        accessorKey: "slNo",
        header: "SL",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-500">
            {String(row.original.slNo).padStart(2, "0")}
          </span>
        ),
      },
      {
        id: "account",
        accessorFn: (row) => `${row.code} ${row.name} ${row.category}`,
        header: "Account Head",
        cell: ({ row }) => (
          <Link
            href={`${workspace.basePath}/ledger?head=${row.original.accountHeadId}&from=${report.fromYmd}&to=${report.toYmd}`}
            className="group inline-flex items-center gap-1.5 hover:text-[#0B46B8]"
          >
            <span className="font-mono text-xs font-bold text-[#0B46B8]">
              {row.original.code}
            </span>
            <span className="text-xs font-semibold text-slate-900 group-hover:text-[#0B46B8] group-hover:underline">
              {row.original.name}
            </span>
          </Link>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => {
          const cfg = CATEGORY_BADGE[row.original.category];
          return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
        },
      },
      {
        id: "opening",
        accessorFn: (row) =>
          Number(row.openingDebit) || -Number(row.openingCredit),
        header: "Opening",
        cell: ({ row }) => {
          const dr = new Decimal(row.original.openingDebit);
          const cr = new Decimal(row.original.openingCredit);
          if (dr.isZero() && cr.isZero()) {
            return (
              <span className="block text-right text-xs text-slate-400">—</span>
            );
          }
          return (
            <div className="text-right font-tabular text-xs font-medium text-slate-700 whitespace-nowrap">
              {dr.gt(0)
                ? `${formatBDT(dr, { showDecimals: true })} Dr`
                : `${formatBDT(cr, { showDecimals: true })} Cr`}
            </div>
          );
        },
      },
      {
        id: "periodDr",
        accessorFn: (row) => Number(row.periodDebit),
        header: "Period Dr",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {fmtZeroDash(row.original.periodDebit)}
          </div>
        ),
      },
      {
        id: "periodCr",
        accessorFn: (row) => Number(row.periodCredit),
        header: "Period Cr",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {fmtZeroDash(row.original.periodCredit)}
          </div>
        ),
      },
      {
        id: "closingDebit",
        accessorFn: (row) => Number(row.closingDebit),
        header: "Closing Debit (Dr)",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
            {fmtZeroDash(row.original.closingDebit)}
          </div>
        ),
      },
      {
        id: "closingCredit",
        accessorFn: (row) => Number(row.closingCredit),
        header: "Closing Credit (Cr)",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
            {fmtZeroDash(row.original.closingCredit)}
          </div>
        ),
      },
    ],
    [workspace.basePath, report.fromYmd, report.toYmd]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title={`${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")} Trial Balance`}
        description="Real-time Debit and Credit schedule aggregated from opening balances and Approved double-entry vouchers."
        badge={report.isClosingBalanced ? "Balanced" : "Opening Diff"}
        badgeVariant={report.isClosingBalanced ? "emerald" : "amber"}
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={`${workspace.basePath}/chart-of-accounts`}>
              <ListTree className="h-4 w-4" />
              Chart of Accounts
            </Link>
          </Button>
        }
      />

      {/* Equilibrium Verification Banner */}
      {report.isClosingBalanced ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/90 bg-emerald-50/85 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">
                Trial Balance In Equilibrium — Total Debit equals Total Credit
              </p>
              <p className="text-emerald-800/80 font-tabular">
                Closing Dr{" "}
                {formatBDT(report.totalClosingDebit, { showDecimals: true })} =
                Closing Cr{" "}
                {formatBDT(report.totalClosingCredit, { showDecimals: true })}
              </p>
            </div>
          </div>
          <StatusBadge status="Balanced" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Opening Balance Equity Difference:{" "}
                <span className="font-tabular">
                  {formatBDT(report.openingBalanceDiff, { showDecimals: true })}
                </span>
              </p>
              <p className="mt-0.5 text-amber-900/80">
                {report.isPeriodBalanced
                  ? "All approved period vouchers are perfectly balanced (Period Dr = Period Cr). Balance opening amounts against Equity head 3010 (Accumulated Fund & Reserves) in Chart of Accounts."
                  : "Review opening balances and posted entries to restore Debit = Credit equilibrium."}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="outline" className="rounded-xl bg-white">
            <Link href={`${workspace.basePath}/chart-of-accounts`}>
              Adjust Opening Equity
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      )}

      {/* Date Range Filter */}
      <GlassSpotlightCard className="p-4" hoverLift={false}>
        <form
          onSubmit={applyRange}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-md flex-1">
            <div>
              <label
                htmlFor="tb-from"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                <Calendar className="h-3 w-3" />
                From Date
              </label>
              <Input
                id="tb-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 rounded-xl bg-white text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="tb-to"
                className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                <Calendar className="h-3 w-3" />
                To Date
              </label>
              <Input
                id="tb-to"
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

      {/* Summary Totals Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <p className="text-xs font-semibold text-slate-500">
            Period Movement (Dr = Cr)
          </p>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(report.totalPeriodDebit, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Cr {formatBDT(report.totalPeriodCredit, { showDecimals: true })}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <p className="text-xs font-semibold text-slate-500">
            Total Closing Debit (Dr)
          </p>
          <p className="mt-2 font-heading text-xl font-bold text-[#0B46B8] font-tabular">
            {formatBDT(report.totalClosingDebit, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Assets &amp; Expenditure balances
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <p className="text-xs font-semibold text-slate-500">
            Total Closing Credit (Cr)
          </p>
          <p className="mt-2 font-heading text-xl font-bold text-emerald-700 font-tabular">
            {formatBDT(report.totalClosingCredit, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Income, Liability &amp; Equity balances
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Active Heads Included
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Scale className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {report.rows.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Click any head to drill into its Ledger
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Trial Balance Schedule */}
      <DataTable
        columns={columns}
        data={filteredRows}
        pageSize={25}
        searchPlaceholder="Search account code, head name, or category..."
        emptyMessage="No non-zero account head balances in this period. Post an approved voucher or configure opening balances to populate the Trial Balance."
        toolbarExtra={
          <Select
            value={categoryFilter}
            onValueChange={(v) =>
              setCategoryFilter(v as "ALL" | AccountCategoryType)
            }
          >
            <SelectTrigger className="w-full sm:w-[160px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              <SelectItem value="ASSET">Assets</SelectItem>
              <SelectItem value="LIABILITY">Liabilities</SelectItem>
              <SelectItem value="INCOME">Income</SelectItem>
              <SelectItem value="EXPENSE">Expenses</SelectItem>
              <SelectItem value="EQUITY">Equity</SelectItem>
            </SelectContent>
          </Select>
        }
        renderMobileCard={(item) => {
          const cfg = CATEGORY_BADGE[item.category];
          return (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <Link
                  href={`${workspace.basePath}/ledger?head=${item.accountHeadId}&from=${report.fromYmd}&to=${report.toYmd}`}
                  className="min-w-0"
                >
                  <span className="font-mono text-xs font-bold text-[#0B46B8]">
                    {item.code}
                  </span>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {item.name}
                  </p>
                </Link>
                <Badge variant={cfg.variant} className="shrink-0">
                  {cfg.label}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">
                    Closing Debit (Dr)
                  </p>
                  <p className="font-bold text-slate-950 font-tabular">
                    {fmtZeroDash(item.closingDebit)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-400">
                    Closing Credit (Cr)
                  </p>
                  <p className="font-bold text-slate-950 font-tabular">
                    {fmtZeroDash(item.closingCredit)}
                  </p>
                </div>
              </div>
            </div>
          );
        }}
        mobileFooter={
          <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4 text-xs">
            <p className="font-bold uppercase tracking-wider text-[#0B46B8]">
              Trial Balance Totals
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] uppercase text-slate-500">
                  Closing Debit (Dr)
                </p>
                <p className="font-heading text-sm font-bold text-slate-950 font-tabular">
                  {formatBDT(report.totalClosingDebit, { showDecimals: true })}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-slate-500">
                  Closing Credit (Cr)
                </p>
                <p className="font-heading text-sm font-bold text-slate-950 font-tabular">
                  {formatBDT(report.totalClosingCredit, { showDecimals: true })}
                </p>
              </div>
            </div>
          </div>
        }
      />
    </div>
  );
}
