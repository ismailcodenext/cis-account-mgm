"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  AdjustAdvanceModal,
  AdvanceDetailModal,
  IssueAdvanceModal,
} from "@/components/accounting/AdvanceModals";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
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
import { formatBDT } from "@/lib/money";
import type {
  SimpleExpenseHeadOption,
  SimpleTreasuryOption,
} from "@/lib/batch2c-queries";
import type { AdvanceStatusType, SerializedAdvanceRow } from "@/types";

interface AdvanceWorkspaceClientProps {
  generalProjectId: string;
  advances: SerializedAdvanceRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  kpis: {
    totalDisbursed: string;
    totalAdjusted: string;
    totalOutstanding: string;
    openCount: number;
    settledCount: number;
  };
  canManage: boolean;
}

const STATUS_LABEL: Record<AdvanceStatusType, string> = {
  PENDING: "Pending",
  PARTIAL: "Partial",
  SETTLED: "Settled",
};

export function AdvanceWorkspaceClient({
  generalProjectId,
  advances,
  treasuryAccounts,
  expenseHeads,
  kpis,
  canManage,
}: AdvanceWorkspaceClientProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<"ALL" | AdvanceStatusType>(
    "ALL"
  );
  const [issueOpen, setIssueOpen] = useState(false);
  const [adjustTargetId, setAdjustTargetId] = useState<string | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const adjustTarget = useMemo(
    () => advances.find((a) => a.id === adjustTargetId) ?? null,
    [advances, adjustTargetId]
  );
  const detailTarget = useMemo(
    () => advances.find((a) => a.id === detailTargetId) ?? null,
    [advances, detailTargetId]
  );

  const filtered = useMemo(
    () =>
      statusFilter === "ALL"
        ? advances
        : advances.filter((a) => a.status === statusFilter),
    [advances, statusFilter]
  );

  const handleSuccess = (message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const columns = useMemo<ColumnDef<SerializedAdvanceRow>[]>(
    () => [
      {
        accessorKey: "advanceDate",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.advanceDate}
          </span>
        ),
      },
      {
        id: "accountTitle",
        accessorFn: (row) =>
          `${row.accountTitle} ${row.purpose} ${row.disbursementVoucherNo ?? ""}`,
        header: "A/C Title",
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[200px]">
            <p className="truncate text-xs font-semibold text-slate-900">
              {row.original.accountTitle}
            </p>
            {row.original.disbursementVoucherNo && (
              <p className="font-mono text-[10px] text-[#0B46B8]">
                {row.original.disbursementVoucherNo}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "purpose",
        header: "Purpose",
        cell: ({ row }) => (
          <p className="max-w-[230px] truncate text-xs text-slate-600">
            {row.original.purpose}
          </p>
        ),
      },
      {
        id: "amount",
        accessorFn: (row) => Number(row.amount),
        header: "Amount",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
            {formatBDT(row.original.amount, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "adjustedAmount",
        accessorFn: (row) => Number(row.adjustedAmount),
        header: "Adjusted",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-medium text-emerald-700 whitespace-nowrap">
            {formatBDT(row.original.adjustedAmount, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "balance",
        accessorFn: (row) => Number(row.balance),
        header: "Balance",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
            {formatBDT(row.original.balance, { showDecimals: true })}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={STATUS_LABEL[row.original.status]} />
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {canManage && item.status !== "SETTLED" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setAdjustTargetId(item.id)}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Adjust
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-slate-600"
                onClick={() => setDetailTargetId(item.id)}
                title="View Adjustment History"
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        },
      },
    ],
    [canManage]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title="CIS Central Advances"
        description="Centralized staff and vendor advance disbursements, bill adjustments (JV), and unspent refunds (RV) linked to GL 1100."
        badge="CIS Central"
        badgeVariant="blue"
        actions={
          canManage ? (
            <Button
              onClick={() => setIssueOpen(true)}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4" />
              Issue Advance
            </Button>
          ) : undefined
        }
      />

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50/90 text-emerald-800"
              : "border-red-200 bg-red-50/90 text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Disbursed
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.totalDisbursed, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {advances.length} total advance record(s)
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Adjusted
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-emerald-700 font-tabular">
            {formatBDT(kpis.totalAdjusted, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis.settledCount} fully settled record(s)
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Outstanding Receivable
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.totalOutstanding, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Unadjusted balance (GL 1100)
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Open Advances
            </p>
            <Badge variant={kpis.openCount > 0 ? "amber" : "emerald"}>
              {kpis.openCount > 0 ? "Action Needed" : "Clear"}
            </Badge>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {kpis.openCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Pending or partially adjusted
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Advance Register Table */}
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search A/C title, purpose, or voucher no..."
        emptyMessage="No advances recorded in GENERAL yet."
        onRowClick={(row) => setDetailTargetId(row.id)}
        toolbarExtra={
          <Select
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as "ALL" | AdvanceStatusType)
            }
          >
            <SelectTrigger className="w-full sm:w-[145px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="PARTIAL">Partial</SelectItem>
              <SelectItem value="SETTLED">Settled</SelectItem>
            </SelectContent>
          </Select>
        }
        renderMobileCard={(item) => (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.accountTitle}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                  {item.purpose}
                </p>
              </div>
              <StatusBadge status={STATUS_LABEL[item.status]} />
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div>
                <p className="text-[10px] uppercase text-slate-400">Amount</p>
                <p className="font-semibold text-slate-900 font-tabular">
                  {formatBDT(item.amount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400">Adjusted</p>
                <p className="font-semibold text-emerald-700 font-tabular">
                  {formatBDT(item.adjustedAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-slate-400">Balance</p>
                <p className="font-bold text-slate-950 font-tabular">
                  {formatBDT(item.balance)}
                </p>
              </div>
            </div>

            <div
              className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-slate-500">
                {item.advanceDate}
                {item.disbursementVoucherNo
                  ? ` · ${item.disbursementVoucherNo}`
                  : ""}
              </span>
              {canManage && item.status !== "SETTLED" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setAdjustTargetId(item.id)}
                >
                  Adjust
                </Button>
              )}
            </div>
          </div>
        )}
        mobileFooter={
          <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0B46B8]">
                Total Unadjusted Advance Balance
              </span>
              <span className="font-heading text-sm font-bold text-slate-950 font-tabular">
                {formatBDT(kpis.totalOutstanding, { showDecimals: true })}
              </span>
            </div>
          </div>
        }
      />

      {/* Modals */}
      <IssueAdvanceModal
        open={issueOpen}
        onOpenChange={setIssueOpen}
        generalProjectId={generalProjectId}
        treasuryAccounts={treasuryAccounts}
        onSuccess={handleSuccess}
      />

      <AdjustAdvanceModal
        advance={adjustTarget}
        open={Boolean(adjustTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setAdjustTargetId(null);
        }}
        treasuryAccounts={treasuryAccounts}
        expenseHeads={expenseHeads}
        onSuccess={handleSuccess}
      />

      <AdvanceDetailModal
        advance={detailTarget}
        open={Boolean(detailTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDetailTargetId(null);
        }}
        canManage={canManage}
        onOpenAdjust={(adv) => setAdjustTargetId(adv.id)}
      />
    </div>
  );
}
