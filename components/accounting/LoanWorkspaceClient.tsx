"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  HandCoins,
  Landmark,
  Plus,
  Receipt,
  ShieldAlert,
} from "lucide-react";
import {
  CreateLoanModal,
  LoanDetailModal,
  RepayLoanModal,
} from "@/components/accounting/LoanModals";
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
import type { LoanStatusType, SerializedLoanRow } from "@/types";

interface LoanWorkspaceClientProps {
  generalProjectId: string;
  loans: SerializedLoanRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  expenseHeads: SimpleExpenseHeadOption[];
  kpis: {
    totalPrincipal: string;
    totalScheduledInterest: string;
    totalRepaid: string;
    totalOutstanding: string;
    glLoanLiability: string;
    activeLoansCount: number;
    paidLoansCount: number;
  };
  canManage: boolean;
}

const STATUS_LABEL: Record<LoanStatusType, string> = {
  ACTIVE: "Active",
  PAID: "Paid",
};

export function LoanWorkspaceClient({
  generalProjectId,
  loans,
  treasuryAccounts,
  expenseHeads,
  kpis,
  canManage,
}: LoanWorkspaceClientProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<"ALL" | LoanStatusType>(
    "ALL"
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [repayTargetId, setRepayTargetId] = useState<string | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const repayTarget = useMemo(
    () => loans.find((l) => l.id === repayTargetId) ?? null,
    [loans, repayTargetId]
  );
  const detailTarget = useMemo(
    () => loans.find((l) => l.id === detailTargetId) ?? null,
    [loans, detailTargetId]
  );

  const filtered = useMemo(
    () =>
      statusFilter === "ALL"
        ? loans
        : loans.filter((l) => l.status === statusFilter),
    [loans, statusFilter]
  );

  const handleSuccess = (message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const columns = useMemo<ColumnDef<SerializedLoanRow>[]>(
    () => [
      {
        accessorKey: "loanDate",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.loanDate}
          </span>
        ),
      },
      {
        id: "lenderTitle",
        accessorFn: (row) =>
          `${row.lenderTitle} ${row.loanAccountNo ?? ""} ${row.receiptVoucherNo ?? ""}`,
        header: "A/C Title (Lender)",
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[220px]">
            <p className="truncate text-xs font-semibold text-slate-900">
              {row.original.lenderTitle}
            </p>
            <p className="truncate font-mono text-[10px] text-slate-500">
              {row.original.loanAccountNo
                ? `A/C ${row.original.loanAccountNo}`
                : ""}
              {row.original.loanAccountNo && row.original.receiptVoucherNo
                ? " · "
                : ""}
              {row.original.receiptVoucherNo ?? ""}
            </p>
          </div>
        ),
      },
      {
        id: "principalAmount",
        accessorFn: (row) => Number(row.principalAmount),
        header: "Loan Amount",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
            {formatBDT(row.original.principalAmount, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "interestAmount",
        accessorFn: (row) => Number(row.interestAmount),
        header: "Interest",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {formatBDT(row.original.interestAmount, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "monthlyInstallment",
        accessorFn: (row) => Number(row.monthlyInstallment),
        header: "Monthly Installment",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {formatBDT(row.original.monthlyInstallment, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "outstanding",
        accessorFn: (row) => Number(row.outstanding),
        header: "Outstanding",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-indigo-800 whitespace-nowrap">
            {formatBDT(row.original.outstanding, { showDecimals: true })}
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
              {canManage && item.status === "ACTIVE" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setRepayTargetId(item.id)}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Repay
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-slate-600"
                onClick={() => setDetailTargetId(item.id)}
                title="View Repayment History"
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
        title="CIS Central Institutional & Bank Loans"
        description="Balance-sheet loan liabilities (GL 2010), installment repayments, and interest tracking. Strictly excluded from Income and General Variance."
        badge="Liability Only"
        badgeVariant="indigo"
        actions={
          canManage ? (
            <Button
              onClick={() => setCreateOpen(true)}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4" />
              Record Loan Drawdown
            </Button>
          ) : undefined
        }
      />

      {/* Accounting Classification Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200/85 bg-indigo-50/75 px-4 py-2.5 text-xs text-indigo-950">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            <strong>Strict Liability Governance:</strong> Loan receipts credit{" "}
            <span className="font-mono font-semibold">
              2010 Bank &amp; Institutional Loan Payable
            </span>{" "}
            and are never counted as Grant or General Income.
          </span>
        </div>
        <Badge variant="indigo" className="font-tabular shrink-0">
          GL 2010 Principal: {formatBDT(kpis.glLoanLiability, { showDecimals: true })}
        </Badge>
      </div>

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
              Total Principal Drawn
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700">
              <HandCoins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.totalPrincipal, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Scheduled interest:{" "}
            {formatBDT(kpis.totalScheduledInterest, { showDecimals: true })}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Repaid
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-emerald-700 font-tabular">
            {formatBDT(kpis.totalRepaid, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis.paidLoansCount} facility paid in full
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Schedule Outstanding
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-indigo-800 font-tabular">
            {formatBDT(kpis.totalOutstanding, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Principal + Scheduled Interest − Paid
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Active Facilities
            </p>
            <Badge variant="indigo">Liability</Badge>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {kpis.activeLoansCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            GL 2010 Balance: {formatBDT(kpis.glLoanLiability)}
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Loan Schedule DataTable */}
      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search lender bank, loan A/C no, or voucher no..."
        emptyMessage="No institutional or bank loans recorded in GENERAL."
        onRowClick={(row) => setDetailTargetId(row.id)}
        toolbarExtra={
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as "ALL" | LoanStatusType)}
          >
            <SelectTrigger className="w-full sm:w-[140px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="PAID">Paid</SelectItem>
            </SelectContent>
          </Select>
        }
        renderMobileCard={(item) => (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-950">
                  {item.lenderTitle}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  {item.loanDate}
                  {item.loanAccountNo ? ` · A/C ${item.loanAccountNo}` : ""}
                </p>
              </div>
              <StatusBadge status={STATUS_LABEL[item.status]} />
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-2.5 text-xs">
              <div>
                <p className="text-[10px] uppercase text-slate-400">
                  Loan Amount
                </p>
                <p className="font-semibold text-slate-900 font-tabular">
                  {formatBDT(item.principalAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-slate-400">
                  Interest
                </p>
                <p className="font-medium text-slate-700 font-tabular">
                  {formatBDT(item.interestAmount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400">
                  Monthly EMI
                </p>
                <p className="font-medium text-slate-700 font-tabular">
                  {formatBDT(item.monthlyInstallment)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-indigo-600">
                  Outstanding
                </p>
                <p className="font-bold text-indigo-800 font-tabular">
                  {formatBDT(item.outstanding)}
                </p>
              </div>
            </div>

            <div
              className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-slate-500">
                {item.receiptVoucherNo ?? "Liability Facility"}
              </span>
              {canManage && item.status === "ACTIVE" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setRepayTargetId(item.id)}
                >
                  Repay
                </Button>
              )}
            </div>
          </div>
        )}
        mobileFooter={
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-indigo-950">
                Total Schedule Outstanding
              </span>
              <span className="font-heading text-sm font-bold text-indigo-800 font-tabular">
                {formatBDT(kpis.totalOutstanding, { showDecimals: true })}
              </span>
            </div>
          </div>
        }
      />

      {/* Modals */}
      <CreateLoanModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        generalProjectId={generalProjectId}
        treasuryAccounts={treasuryAccounts}
        onSuccess={handleSuccess}
      />

      <RepayLoanModal
        loan={repayTarget}
        open={Boolean(repayTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRepayTargetId(null);
        }}
        treasuryAccounts={treasuryAccounts}
        expenseHeads={expenseHeads}
        onSuccess={handleSuccess}
      />

      <LoanDetailModal
        loan={detailTarget}
        open={Boolean(detailTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDetailTargetId(null);
        }}
        canManage={canManage}
        onOpenRepay={(ln) => setRepayTargetId(ln.id)}
      />
    </div>
  );
}
