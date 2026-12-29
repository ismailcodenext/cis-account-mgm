"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FolderKanban,
  History,
  PiggyBank,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { PfWithdrawalModal } from "@/components/accounting/PfWithdrawalModal";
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
import type { SimpleTreasuryOption } from "@/lib/batch2c-queries";
import type {
  PfTransactionTypeValue,
  SerializedPfMemberSummaryRow,
  SerializedPfTransactionRow,
} from "@/types";

interface PfWorkspaceClientProps {
  members: SerializedPfMemberSummaryRow[];
  transactions: SerializedPfTransactionRow[];
  workspaceOptions: Array<{
    id: string;
    slug: string;
    label: string;
    isGeneral: boolean;
  }>;
  treasuryByProjectId: Record<string, SimpleTreasuryOption[]>;
  kpis: {
    consolidatedPfBalance: string;
    centralPfBalance: string;
    projectsPfBalance: string;
    totalContributed: string;
    totalWithdrawn: string;
    pfEnrolledStaffCount: number;
  };
  canSettlePf: boolean;
}

const TX_TYPE_BADGE: Record<
  PfTransactionTypeValue,
  { label: string; variant: "emerald" | "red" | "blue" }
> = {
  CONTRIBUTION: { label: "Contribution", variant: "emerald" },
  WITHDRAWAL: { label: "Withdrawal", variant: "red" },
  ADJUSTMENT: { label: "Adjustment", variant: "blue" },
};

export function PfWorkspaceClient({
  members,
  transactions,
  workspaceOptions,
  treasuryByProjectId,
  kpis,
  canSettlePf,
}: PfWorkspaceClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"MEMBERS" | "LEDGER">("MEMBERS");
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("ALL");
  const [settleTargetId, setSettleTargetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const settleTarget = useMemo(
    () => members.find((m) => m.staffId === settleTargetId) ?? null,
    [members, settleTargetId]
  );

  const filteredMembers = useMemo(
    () =>
      workspaceFilter === "ALL"
        ? members
        : members.filter((m) => m.projectId === workspaceFilter),
    [members, workspaceFilter]
  );

  const filteredTransactions = useMemo(
    () =>
      workspaceFilter === "ALL"
        ? transactions
        : transactions.filter((t) => t.projectId === workspaceFilter),
    [transactions, workspaceFilter]
  );

  const handleSuccess = (message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const memberColumns = useMemo<ColumnDef<SerializedPfMemberSummaryRow>[]>(
    () => [
      {
        id: "staff",
        accessorFn: (row) =>
          `${row.employeeCode} ${row.fullName} ${row.designation} ${row.projectLabel}`,
        header: "Staff Member",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-[#0B46B8]">
                {row.original.employeeCode}
              </span>
              <span className="text-xs font-semibold text-slate-900">
                {row.original.fullName}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {row.original.designation}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "projectLabel",
        header: "Workspace",
        cell: ({ row }) => (
          <Badge
            variant={row.original.isGeneral ? "blue" : "outline"}
            className="text-[11px] whitespace-nowrap"
          >
            {row.original.projectLabel}
          </Badge>
        ),
      },
      {
        id: "pfRate",
        accessorFn: (row) => Number(row.pfRate),
        header: "PF Rate",
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            {row.original.pfEnabled && Number(row.original.pfRate) > 0 ? (
              <Badge variant="indigo" className="font-tabular text-[11px]">
                {row.original.pfRate}% Basic
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                Paused
              </Badge>
            )}
            <p className="mt-0.5 text-[10px] text-slate-500 font-tabular">
              ~{formatBDT(row.original.monthlyPfEstimate)}/mo
            </p>
          </div>
        ),
      },
      {
        id: "totalContributed",
        accessorFn: (row) => Number(row.totalContributed),
        header: "Contributed",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-medium text-emerald-700 whitespace-nowrap">
            {formatBDT(row.original.totalContributed, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "totalWithdrawn",
        accessorFn: (row) => Number(row.totalWithdrawn),
        header: "Withdrawn",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-rose-700 whitespace-nowrap">
            {formatBDT(row.original.totalWithdrawn, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "availableBalance",
        accessorFn: (row) => Number(row.availableBalance),
        header: "PF Balance",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-indigo-800 whitespace-nowrap">
            {formatBDT(row.original.availableBalance, { showDecimals: true })}
          </div>
        ),
      },
      ...(canSettlePf
        ? [
            {
              id: "actions",
              header: "Actions",
              enableSorting: false,
              cell: ({ row }) => {
                const item = row.original;
                const hasBalance = new Decimal(item.availableBalance).gt(0);
                return (
                  <div className="flex items-center justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      disabled={!hasBalance}
                      onClick={() => setSettleTargetId(item.staffId)}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Settle
                    </Button>
                  </div>
                );
              },
            } satisfies ColumnDef<SerializedPfMemberSummaryRow>,
          ]
        : []),
    ],
    [canSettlePf]
  );

  const ledgerColumns = useMemo<ColumnDef<SerializedPfTransactionRow>[]>(
    () => [
      {
        accessorKey: "txDate",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.txDate}
          </span>
        ),
      },
      {
        id: "staff",
        accessorFn: (row) =>
          `${row.employeeCode} ${row.fullName} ${row.projectLabel} ${row.voucherNo ?? ""} ${row.remarks ?? ""}`,
        header: "Employee & Workspace",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-[#0B46B8]">
                {row.original.employeeCode}
              </span>
              <span className="text-xs font-semibold text-slate-900">
                {row.original.fullName}
              </span>
              <Badge
                variant={row.original.isGeneral ? "blue" : "outline"}
                className="py-0 text-[10px]"
              >
                {row.original.projectLabel}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-500 truncate max-w-[260px]">
              {row.original.remarks || "Provident Fund Entry"}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => {
          const cfg = TX_TYPE_BADGE[row.original.type];
          return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
        },
      },
      {
        id: "reference",
        accessorFn: (row) => `${row.voucherNo ?? ""} ${row.payrollMonth ?? ""}`,
        header: "Voucher / Month",
        cell: ({ row }) => (
          <div className="space-y-0.5 whitespace-nowrap">
            {row.original.voucherNo && (
              <p className="font-mono text-xs font-semibold text-slate-800">
                {row.original.voucherNo}
              </p>
            )}
            {row.original.payrollMonth && (
              <p className="font-mono text-[10px] text-slate-500">
                Payroll {row.original.payrollMonth}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "amount",
        accessorFn: (row) => Number(row.amount),
        header: "Amount (BDT)",
        cell: ({ row }) => {
          const isOut = row.original.type === "WITHDRAWAL";
          return (
            <div
              className={`text-right font-tabular text-xs font-bold whitespace-nowrap ${
                isOut ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              {isOut ? "−" : "+"}
              {formatBDT(row.original.amount, { showDecimals: true })}
            </div>
          );
        },
      },
    ],
    []
  );

  const workspaceSelect = (
    <Select value={workspaceFilter} onValueChange={setWorkspaceFilter}>
      <SelectTrigger className="w-full sm:w-[200px] h-9 rounded-xl bg-white/85">
        <SelectValue placeholder="All Workspaces" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">All Workspaces</SelectItem>
        {workspaceOptions.map((ws) => (
          <SelectItem key={ws.id} value={ws.id}>
            {ws.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title="Provident Fund (PF)"
        description="Unified employee-only Provident Fund ledger across CIS Central and active project workspaces (deducted from Basic Salary to Liability GL 2020, zero employer matching)."
        badge="Employee-Only PF"
        badgeVariant="indigo"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/general/staff-payroll">
              <Users className="h-4 w-4" />
              CIS Central Salary
            </Link>
          </Button>
        }
      />

      {/* Employee-Only PF Accounting Governance Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200/85 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-950">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            <strong>Employee-Only Liability Control:</strong> Deductions from
            staff Basic Salary credit{" "}
            <span className="font-mono font-semibold">
              2020 Provident Fund Payable
            </span>{" "}
            on payroll disbursement. Configure per-staff PF % inside each
            workspace&apos;s Staff Directory.
          </span>
        </div>
        <StatusBadge status="Liability Only" />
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
              Consolidated PF Balance
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-700">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-indigo-800 font-tabular">
            {formatBDT(kpis.consolidatedPfBalance, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            In {formatBDT(kpis.totalContributed)} · Out{" "}
            {formatBDT(kpis.totalWithdrawn)}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              CIS Central PF Pool
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.centralPfBalance, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Head Office staff PF payable
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Projects PF Pool
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <FolderKanban className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.projectsPfBalance, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Across authorized project workspaces
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              PF-Enrolled Staff
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {kpis.pfEnrolledStaffCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Active staff with PF % enabled
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("MEMBERS")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "MEMBERS"
              ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
              : "border-slate-200/90 bg-white/85 text-slate-700 hover:bg-white"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Member PF Balances ({filteredMembers.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("LEDGER")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "LEDGER"
              ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
              : "border-slate-200/90 bg-white/85 text-slate-700 hover:bg-white"
          }`}
        >
          <History className="h-3.5 w-3.5" />
          PF Transaction Ledger ({filteredTransactions.length})
        </button>
      </div>

      {/* TAB 1: Member PF Balances */}
      {activeTab === "MEMBERS" && (
        <DataTable
          columns={memberColumns}
          data={filteredMembers}
          searchPlaceholder="Search employee code, name, designation, or workspace..."
          emptyMessage="No PF-enrolled staff or PF balances yet. Enable PF % in any staff profile and disburse a payroll run."
          toolbarExtra={workspaceSelect}
          renderMobileCard={(item) => {
            const hasBalance = new Decimal(item.availableBalance).gt(0);
            return (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#0B46B8]">
                        {item.employeeCode}
                      </span>
                      <Badge
                        variant={item.isGeneral ? "blue" : "outline"}
                        className="py-0 text-[10px]"
                      >
                        {item.projectLabel}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-950">
                      {item.fullName}
                    </p>
                    <p className="text-xs text-slate-500">{item.designation}</p>
                  </div>
                  {item.pfEnabled && Number(item.pfRate) > 0 ? (
                    <Badge variant="indigo" className="font-tabular shrink-0">
                      {item.pfRate}%
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="shrink-0">
                      Paused
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">In</p>
                    <p className="font-medium text-emerald-700 font-tabular">
                      {formatBDT(item.totalContributed)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Out</p>
                    <p className="font-medium text-rose-700 font-tabular">
                      {formatBDT(item.totalWithdrawn)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-indigo-600">
                      Balance
                    </p>
                    <p className="font-bold text-indigo-800 font-tabular">
                      {formatBDT(item.availableBalance)}
                    </p>
                  </div>
                </div>

                {canSettlePf && hasBalance && (
                  <div className="flex justify-end border-t border-slate-100 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => setSettleTargetId(item.staffId)}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Settle PF
                    </Button>
                  </div>
                )}
              </div>
            );
          }}
          mobileFooter={
            <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-indigo-950">
                  Consolidated PF Liability
                </span>
                <span className="font-heading text-sm font-bold text-indigo-800 font-tabular">
                  {formatBDT(kpis.consolidatedPfBalance, {
                    showDecimals: true,
                  })}
                </span>
              </div>
            </div>
          }
        />
      )}

      {/* TAB 2: PF Transaction Ledger */}
      {activeTab === "LEDGER" && (
        <DataTable
          columns={ledgerColumns}
          data={filteredTransactions}
          searchPlaceholder="Search employee, voucher no., payroll month, or remarks..."
          emptyMessage="No Provident Fund transactions posted yet."
          toolbarExtra={workspaceSelect}
          renderMobileCard={(item) => {
            const isOut = item.type === "WITHDRAWAL";
            const cfg = TX_TYPE_BADGE[item.type];
            return (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={cfg.variant} className="text-[10px]">
                        {isOut ? (
                          <ArrowUpRight className="mr-0.5 h-3 w-3" />
                        ) : (
                          <ArrowDownLeft className="mr-0.5 h-3 w-3" />
                        )}
                        {cfg.label}
                      </Badge>
                      <span className="font-mono text-xs font-bold text-[#0B46B8]">
                        {item.employeeCode}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-950">
                      {item.fullName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.remarks || "Provident Fund Entry"}
                    </p>
                  </div>
                  <p
                    className={`font-heading text-sm font-bold font-tabular whitespace-nowrap shrink-0 ${
                      isOut ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {isOut ? "−" : "+"}
                    {formatBDT(item.amount, { showDecimals: true })}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <span>
                    {item.projectLabel}
                    {item.voucherNo ? ` · ${item.voucherNo}` : ""}
                  </span>
                  <span className="font-mono">{item.txDate}</span>
                </div>
              </div>
            );
          }}
        />
      )}

      {/* Settlement / Withdrawal Modal */}
      <PfWithdrawalModal
        member={settleTarget}
        open={Boolean(settleTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSettleTargetId(null);
        }}
        treasuryAccounts={
          settleTarget
            ? treasuryByProjectId[settleTarget.projectId] ?? []
            : []
        }
        onSuccess={handleSuccess}
      />
    </div>
  );
}
