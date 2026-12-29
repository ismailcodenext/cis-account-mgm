"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  PiggyBank,
  Power,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  deleteDraftPayrollRunAction,
  toggleStaffMemberStatusAction,
} from "@/actions/payroll.actions";
import { StaffFormModal } from "@/components/accounting/StaffFormModal";
import {
  GeneratePayrollRunModal,
  PayrollRunDetailModal,
} from "@/components/accounting/PayrollRunModal";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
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
  PayrollStatusType,
  SerializedPayrollRunRow,
  SerializedStaffMemberRow,
  TreasuryChannelType,
} from "@/types";

interface StaffPayrollWorkspaceClientProps {
  workspace: {
    id: string;
    code: string;
    slug: string;
    name: string;
    isGeneral: boolean;
  };
  staff: SerializedStaffMemberRow[];
  runs: SerializedPayrollRunRow[];
  treasuryAccounts: SimpleTreasuryOption[];
  kpis: {
    activeStaffCount: number;
    totalStaffCount: number;
    monthlyBaselineNet: string;
    draftRunsCount: number;
    approvedUnpaidCount: number;
    totalPaidDisbursed: string;
  };
  currentUserId: string;
  isAdmin: boolean;
  canManageStaff: boolean;
  canApprovePayroll: boolean;
  canDisbursePayroll: boolean;
}

const CHANNEL_LABEL: Record<TreasuryChannelType, string> = {
  CASH: "Cash",
  BANK: "Bank",
  MFS: "MFS",
};

const RUN_STATUS_LABEL: Record<PayrollStatusType, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  PAID: "Paid",
};

export function StaffPayrollWorkspaceClient({
  workspace,
  staff,
  runs,
  treasuryAccounts,
  kpis,
  currentUserId,
  isAdmin,
  canManageStaff,
  canApprovePayroll,
  canDisbursePayroll,
}: StaffPayrollWorkspaceClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<"RUNS" | "STAFF">("RUNS");
  const [staffStatusFilter, setStaffStatusFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE"
  >("ALL");

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] =
    useState<SerializedStaffMemberRow | null>(null);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const [confirmToggleStaff, setConfirmToggleStaff] =
    useState<SerializedStaffMemberRow | null>(null);
  const [confirmDeleteRun, setConfirmDeleteRun] =
    useState<SerializedPayrollRunRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) ?? null,
    [runs, selectedRunId]
  );

  const filteredStaff = useMemo(() => {
    if (staffStatusFilter === "ACTIVE") return staff.filter((s) => s.isActive);
    if (staffStatusFilter === "INACTIVE")
      return staff.filter((s) => !s.isActive);
    return staff;
  }, [staff, staffStatusFilter]);

  const handleSuccess = (message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const handleConfirmToggleStaff = () => {
    if (!confirmToggleStaff) return;
    const target = confirmToggleStaff;
    startTransition(async () => {
      const res = await toggleStaffMemberStatusAction(
        target.id,
        !target.isActive
      );
      setConfirmToggleStaff(null);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Update failed." });
        return;
      }
      handleSuccess(res.message ?? "Staff status updated.");
    });
  };

  const handleConfirmDeleteRun = () => {
    if (!confirmDeleteRun) return;
    const target = confirmDeleteRun;
    startTransition(async () => {
      const res = await deleteDraftPayrollRunAction(target.id);
      setConfirmDeleteRun(null);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Delete failed." });
        return;
      }
      if (selectedRunId === target.id) setSelectedRunId(null);
      handleSuccess(res.message ?? "Draft payroll deleted.");
    });
  };

  const runColumns = useMemo<ColumnDef<SerializedPayrollRunRow>[]>(
    () => [
      {
        id: "month",
        accessorFn: (row) =>
          `${row.payrollMonth} ${row.voucherNo ?? ""} ${row.createdByName}`,
        header: "Payroll Month",
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-bold text-slate-950">
              {row.original.payrollMonth}
            </p>
            <p className="text-[11px] text-slate-500">
              {row.original.itemsCount} staff · By {row.original.createdByName}
            </p>
          </div>
        ),
      },
      {
        id: "totalGross",
        accessorFn: (row) => Number(row.totalGross),
        header: "Total Gross",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {formatBDT(row.original.totalGross, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "totalDeductions",
        accessorFn: (row) => Number(row.totalDeductions),
        header: "Deductions",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-rose-700 whitespace-nowrap">
            {formatBDT(row.original.totalDeductions, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "totalPf",
        accessorFn: (row) => Number(row.totalPf),
        header: "Employee PF",
        cell: ({ row }) => {
          const pfVal = Number(row.original.totalPf);
          return (
            <div
              className={`text-right font-tabular text-xs whitespace-nowrap ${
                pfVal > 0 ? "font-semibold text-indigo-700" : "text-slate-400"
              }`}
            >
              {formatBDT(row.original.totalPf, { showDecimals: true })}
            </div>
          );
        },
      },
      {
        id: "totalNet",
        accessorFn: (row) => Number(row.totalNet),
        header: "Net Payable",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
            {formatBDT(row.original.totalNet, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "voucher",
        accessorFn: (row) => row.voucherNo ?? "",
        header: "Linked Voucher",
        cell: ({ row }) =>
          row.original.voucherNo ? (
            <Badge variant="blue" className="font-mono text-[11px]">
              {row.original.voucherNo}
            </Badge>
          ) : (
            <span className="text-xs text-slate-400">Pending Payment</span>
          ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={RUN_STATUS_LABEL[row.original.status]} />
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
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                onClick={() => setSelectedRunId(item.id)}
              >
                <Eye className="h-3.5 w-3.5" />
                {item.status === "DRAFT"
                  ? "Review"
                  : item.status === "APPROVED" && canDisbursePayroll
                    ? "Disburse"
                    : "Sheet"}
              </Button>
              {canManageStaff && item.status === "DRAFT" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-slate-500 hover:text-rose-600"
                  onClick={() => setConfirmDeleteRun(item)}
                  title="Delete Draft Payroll Run"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canManageStaff, canDisbursePayroll]
  );

  const staffColumns = useMemo<ColumnDef<SerializedStaffMemberRow>[]>(
    () => [
      {
        id: "staff",
        accessorFn: (row) =>
          `${row.employeeCode} ${row.fullName} ${row.designation} ${row.phone ?? ""}`,
        header: "Employee & Designation",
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
              {row.original.phone ? ` · ${row.original.phone}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "channel",
        accessorFn: (row) =>
          `${row.paymentChannel} ${row.bankOrMfsAccount ?? ""}`,
        header: "Payout Channel",
        cell: ({ row }) => (
          <div>
            <StatusBadge status={CHANNEL_LABEL[row.original.paymentChannel]} />
            {row.original.bankOrMfsAccount && (
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 max-w-[160px] truncate">
                {row.original.bankOrMfsAccount}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "basic",
        accessorFn: (row) => Number(row.basicSalary),
        header: "Basic",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {formatBDT(row.original.basicSalary, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "allowances",
        accessorFn: (row) => Number(row.allowances),
        header: "Allowances",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs text-slate-700 whitespace-nowrap">
            {formatBDT(row.original.allowances, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "employeePf",
        accessorFn: (row) => Number(row.monthlyPfAmount),
        header: "Employee PF",
        cell: ({ row }) =>
          row.original.pfEnabled && Number(row.original.pfRate) > 0 ? (
            <div className="text-right whitespace-nowrap">
              <Badge variant="indigo" className="py-0 text-[10px] font-tabular">
                {row.original.pfRate}%
              </Badge>
              <p className="mt-0.5 text-[10px] text-indigo-700 font-tabular">
                {formatBDT(row.original.monthlyPfAmount, { showDecimals: true })}
                /mo
              </p>
            </div>
          ) : (
            <div className="text-right text-xs text-slate-400">—</div>
          ),
      },
      {
        id: "netSalary",
        accessorFn: (row) => Number(row.netSalary),
        header: "Net Baseline",
        cell: ({ row }) => (
          <div className="text-right font-tabular text-xs font-bold text-slate-950 whitespace-nowrap">
            {formatBDT(row.original.netSalary, { showDecimals: true })}
          </div>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? "Active" : "Inactive"} />
        ),
      },
      ...(canManageStaff
        ? [
            {
              id: "actions",
              header: "Actions",
              enableSorting: false,
              cell: ({ row }) => {
                const item = row.original;
                return (
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => {
                        setEditingStaff(item);
                        setStaffModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-slate-600"
                      onClick={() => setConfirmToggleStaff(item)}
                      title={item.isActive ? "Deactivate" : "Activate"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              },
            } satisfies ColumnDef<SerializedStaffMemberRow>,
          ]
        : []),
    ],
    [canManageStaff]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title={`${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")} Staff & Payroll`}
        description={`Staff roster, Employee-Only PF configuration (GL 2020), Maker-Checker monthly payroll runs, and direct PV voucher postings to GL 5020 under ${workspace.isGeneral ? "CIS Central" : workspace.name}.`}
        badge={`${kpis.activeStaffCount} Active Staff`}
        badgeVariant="blue"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {workspace.isGeneral && (
              <Button variant="outline" className="rounded-xl" asChild>
                <Link href="/general/pf">
                  <PiggyBank className="h-4 w-4" />
                  PF Ledger
                </Link>
              </Button>
            )}
            {canManageStaff && (
              <>
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => {
                    setEditingStaff(null);
                    setStaffModalOpen(true);
                  }}
                >
                  <UserPlus className="h-4 w-4" />
                  Add Staff
                </Button>
                <Button
                  className="rounded-xl"
                  onClick={() => setGenerateOpen(true)}
                >
                  <Calendar className="h-4 w-4" />
                  Generate Payroll Run
                </Button>
              </>
            )}
          </div>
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
            <p className="text-xs font-semibold text-slate-500">Active Staff</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {kpis.activeStaffCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis.totalStaffCount} total profiles in workspace
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Monthly Baseline Net
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(kpis.monthlyBaselineNet, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Active roster Gross − Ded − Employee PF
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Open Payroll Runs
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {kpis.draftRunsCount + kpis.approvedUnpaidCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis.draftRunsCount} Draft · {kpis.approvedUnpaidCount} Approved
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Paid Payroll
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-emerald-700 font-tabular">
            {formatBDT(kpis.totalPaidDisbursed, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Posted to GL 5020 Staff Salary
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("RUNS")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "RUNS"
              ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
              : "border-slate-200/90 bg-white/85 text-slate-700 hover:bg-white"
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          Monthly Payroll Runs ({runs.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("STAFF")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "STAFF"
              ? "border-[#1668E8] bg-[#1668E8] text-white shadow-xs"
              : "border-slate-200/90 bg-white/85 text-slate-700 hover:bg-white"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Staff Directory ({staff.length})
        </button>
      </div>

      {/* TAB 1: Monthly Payroll Runs */}
      {activeTab === "RUNS" && (
        <DataTable
          columns={runColumns}
          data={runs}
          searchPlaceholder="Search payroll month (YYYY-MM), voucher no., or preparer..."
          emptyMessage="No monthly payroll runs created yet. Add active staff and generate a monthly payroll run."
          onRowClick={(row) => setSelectedRunId(row.id)}
          renderMobileCard={(item) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-slate-950">
                    {item.payrollMonth}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.itemsCount} staff · By {item.createdByName}
                  </p>
                </div>
                <StatusBadge status={RUN_STATUS_LABEL[item.status]} />
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Gross</p>
                  <p className="font-medium text-slate-800 font-tabular">
                    {formatBDT(item.totalGross)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-400">
                    Other Ded.
                  </p>
                  <p className="font-medium text-rose-700 font-tabular">
                    {formatBDT(item.totalDeductions)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-indigo-500">
                    Employee PF
                  </p>
                  <p className="font-semibold text-indigo-700 font-tabular">
                    {formatBDT(item.totalPf)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase text-slate-400">
                    Net Payable
                  </p>
                  <p className="font-bold text-slate-950 font-tabular">
                    {formatBDT(item.totalNet)}
                  </p>
                </div>
              </div>

              <div
                className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="font-mono text-slate-500">
                  {item.voucherNo ?? "Not yet disbursed"}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setSelectedRunId(item.id)}
                >
                  Open Sheet
                </Button>
              </div>
            </div>
          )}
          mobileFooter={
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-950">
                  Total Disbursed Payroll
                </span>
                <span className="font-heading text-sm font-bold text-emerald-800 font-tabular">
                  {formatBDT(kpis.totalPaidDisbursed, { showDecimals: true })}
                </span>
              </div>
            </div>
          }
        />
      )}

      {/* TAB 2: Staff Directory */}
      {activeTab === "STAFF" && (
        <DataTable
          columns={staffColumns}
          data={filteredStaff}
          searchPlaceholder="Search employee code, name, designation, or phone..."
          emptyMessage="No staff members found in this workspace yet."
          toolbarExtra={
            <Select
              value={staffStatusFilter}
              onValueChange={(v) =>
                setStaffStatusFilter(v as "ALL" | "ACTIVE" | "INACTIVE")
              }
            >
              <SelectTrigger className="w-full sm:w-[140px] h-9 rounded-xl bg-white/85">
                <SelectValue placeholder="All Staff" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Staff</SelectItem>
                <SelectItem value="ACTIVE">Active Only</SelectItem>
                <SelectItem value="INACTIVE">Inactive Only</SelectItem>
              </SelectContent>
            </Select>
          }
          renderMobileCard={(item) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-bold text-[#0B46B8]">
                    {item.employeeCode}
                  </span>
                  <p className="mt-0.5 text-sm font-semibold text-slate-950">
                    {item.fullName}
                  </p>
                  <p className="text-xs text-slate-500">{item.designation}</p>
                </div>
                <StatusBadge status={item.isActive ? "Active" : "Inactive"} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={CHANNEL_LABEL[item.paymentChannel]} />
                  {item.pfEnabled && Number(item.pfRate) > 0 && (
                    <Badge variant="indigo" className="text-[10px] font-tabular">
                      PF {item.pfRate}%
                    </Badge>
                  )}
                </div>
                <span className="font-bold text-slate-950 font-tabular">
                  Net {formatBDT(item.netSalary, { showDecimals: true })}
                </span>
              </div>

              {canManageStaff && (
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      setEditingStaff(item);
                      setStaffModalOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs"
                    onClick={() => setConfirmToggleStaff(item)}
                  >
                    {item.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              )}
            </div>
          )}
          mobileFooter={
            <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0B46B8]">
                  Active Monthly Baseline Net
                </span>
                <span className="font-heading text-sm font-bold text-slate-950 font-tabular">
                  {formatBDT(kpis.monthlyBaselineNet, { showDecimals: true })}
                </span>
              </div>
            </div>
          }
        />
      )}

      {/* Modals */}
      <StaffFormModal
        open={staffModalOpen}
        onOpenChange={setStaffModalOpen}
        workspace={workspace}
        editingStaff={editingStaff}
        onSuccess={handleSuccess}
      />

      <GeneratePayrollRunModal
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        workspace={workspace}
        activeStaffCount={kpis.activeStaffCount}
        monthlyBaselineNet={kpis.monthlyBaselineNet}
        onGenerated={(runId, msg) => {
          handleSuccess(msg);
          setActiveTab("RUNS");
          setSelectedRunId(runId);
        }}
      />

      <PayrollRunDetailModal
        run={selectedRun}
        open={Boolean(selectedRun)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedRunId(null);
        }}
        workspaceName={workspace.isGeneral ? "CIS Central" : workspace.name}
        treasuryAccounts={treasuryAccounts}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        canManageStaff={canManageStaff}
        canApprovePayroll={canApprovePayroll}
        canDisbursePayroll={canDisbursePayroll}
        onActionSuccess={handleSuccess}
      />

      <ConfirmDialog
        open={Boolean(confirmToggleStaff)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirmToggleStaff(null);
        }}
        destructive={Boolean(confirmToggleStaff?.isActive)}
        loading={isPending}
        title={
          confirmToggleStaff?.isActive
            ? `Deactivate "${confirmToggleStaff.fullName}"?`
            : `Activate "${confirmToggleStaff?.fullName}"?`
        }
        description={
          confirmToggleStaff?.isActive
            ? "Deactivating excludes this staff member from future payroll runs while preserving all historical pay sheets."
            : "Activating includes this staff member in future monthly payroll runs."
        }
        confirmLabel={
          confirmToggleStaff?.isActive ? "Deactivate" : "Activate"
        }
        onConfirm={handleConfirmToggleStaff}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteRun)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirmDeleteRun(null);
        }}
        destructive
        loading={isPending}
        title={`Delete Draft Payroll (${confirmDeleteRun?.payrollMonth})?`}
        description="Permanently delete this Draft payroll run and its draft items? This cannot be undone."
        confirmLabel="Delete Draft"
        onConfirm={handleConfirmDeleteRun}
      />
    </div>
  );
}
