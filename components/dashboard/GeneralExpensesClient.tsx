"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBDT, sumMoney } from "@/lib/money";
import type { GeneralAdminExpenseRow } from "@/types";

export function GeneralExpensesClient({
  rows,
}: {
  rows: GeneralAdminExpenseRow[];
}) {
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");

  const categories = useMemo(
    () => Array.from(new Set(rows.map((r) => r.category))),
    [rows]
  );

  const paymentModes = useMemo(() => {
    const defaults = [
      "Cash",
      "Bank",
      "Bank Cheque",
      "bKash",
      "Nagad",
      "Rocket",
      "Journal",
    ];
    return Array.from(new Set([...defaults, ...rows.map((r) => r.paymentMode)]));
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (categoryFilter !== "ALL" && r.category !== categoryFilter)
          return false;
        if (modeFilter !== "ALL" && r.paymentMode !== modeFilter) return false;
        return true;
      }),
    [rows, categoryFilter, modeFilter]
  );

  const filteredTotal = sumMoney(filtered.map((r) => r.amount)).toNumber();

  const columns = useMemo<ColumnDef<GeneralAdminExpenseRow>[]>(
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
        header: "Voucher No.",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {row.original.voucherNo}
          </span>
        ),
      },
      {
        accessorKey: "category",
        header: "Expense Head",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900 text-xs">
              {row.original.category}
            </p>
            <p className="text-[11px] text-slate-500">
              {row.original.particulars}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "paymentMode",
        header: "Channel & Ref",
        cell: ({ row }) => (
          <div>
            <Badge variant="outline" className="text-[11px]">
              {row.original.paymentMode}
            </Badge>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
              {row.original.reference}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "approvedBy",
        header: "Approved By",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700">
            {row.original.approvedBy}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "amount",
        header: "Amount (BDT)",
        cell: ({ row }) => (
          <span className="block text-right font-semibold text-slate-900 font-tabular">
            {formatBDT(row.original.amount)}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="General Administrative Expenses"
        description="Central Head Office non-project administrative expenditure deducted in the consolidated General Variance calculation."
        badge={`Total: ${formatBDT(filteredTotal)}`}
        badgeVariant="amber"
        actions={
          <Button variant="outline" asChild className="rounded-xl">
            <Link href="/general">
              <ArrowLeft className="h-4 w-4" />
              Back to CIS Central
            </Link>
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search voucher, category, particulars, or TrxID/Cheque..."
        emptyMessage="No approved Head Office administrative expenses posted yet."
        renderMobileCard={(item) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.category}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 leading-snug">
                  {item.particulars}
                </p>
              </div>
              <p className="font-heading text-base font-bold text-slate-950 font-tabular whitespace-nowrap shrink-0">
                {formatBDT(item.amount)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-[11px]">
                {item.paymentMode}
              </Badge>
              <StatusBadge status={item.status} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span className="font-mono">
                {item.date} · {item.voucherNo} · {item.reference}
              </span>
              <span>Approved: {item.approvedBy}</span>
            </div>
          </div>
        )}
        toolbarExtra={
          <>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue placeholder="All Expense Heads" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Expense Heads</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={modeFilter} onValueChange={setModeFilter}>
              <SelectTrigger className="w-full sm:w-[155px]">
                <SelectValue placeholder="Payment Mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Channels</SelectItem>
                {paymentModes.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {mode}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />
    </div>
  );
}
