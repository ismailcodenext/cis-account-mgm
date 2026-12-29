"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileEdit,
  Landmark,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { deleteDraftVoucherAction } from "@/actions/voucher.actions";
import {
  VoucherFormModal,
  type VoucherAccountHeadOption,
  type VoucherTreasuryOption,
} from "@/components/accounting/VoucherFormModal";
import { VoucherDetailModal } from "@/components/accounting/VoucherDetailModal";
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
import { formatBDT, sumMoney } from "@/lib/money";
import type {
  PaymentChannelType,
  SerializedVoucherRow,
  VoucherModeType,
  VoucherStatusType,
} from "@/types";

interface VoucherWorkspaceClientProps {
  workspace: {
    id: string;
    code: string;
    slug: string;
    name: string;
    isGeneral: boolean;
  };
  vouchers: SerializedVoucherRow[];
  accountHeads: VoucherAccountHeadOption[];
  treasuryAccounts: VoucherTreasuryOption[];
  currentUserId: string;
  isAdmin: boolean;
  canCreate: boolean;
  canApprove: boolean;
  canVoid: boolean;
  canManageCheques: boolean;
  canCancelCheques: boolean;
}

const STATUS_DISPLAY: Record<VoucherStatusType, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  VOID: "Void",
};

const MODE_BADGE: Record<
  VoucherModeType,
  { label: string; variant: "emerald" | "blue" | "indigo" | "secondary" }
> = {
  RV: { label: "RV+", variant: "emerald" },
  PV: { label: "PV−", variant: "blue" },
  CV: { label: "CV", variant: "indigo" },
  JV: { label: "JV", variant: "secondary" },
};

const CHANNEL_DISPLAY: Record<PaymentChannelType, string> = {
  CASH: "Cash",
  BANK: "Bank",
  MFS: "MFS",
  NON_CASH: "Journal",
};

export function VoucherWorkspaceClient({
  workspace,
  vouchers,
  accountHeads,
  treasuryAccounts,
  currentUserId,
  isAdmin,
  canCreate,
  canApprove,
  canVoid,
  canManageCheques,
  canCancelCheques,
}: VoucherWorkspaceClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [modeFilter, setModeFilter] = useState<"ALL" | VoucherModeType>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | VoucherStatusType>(
    "ALL"
  );
  const [channelFilter, setChannelFilter] = useState<
    "ALL" | PaymentChannelType
  >("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] =
    useState<SerializedVoucherRow | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] =
    useState<SerializedVoucherRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedVoucher = useMemo(
    () => vouchers.find((v) => v.id === selectedVoucherId) ?? null,
    [vouchers, selectedVoucherId]
  );

  const filteredVouchers = useMemo(
    () =>
      vouchers.filter((v) => {
        if (modeFilter !== "ALL" && v.mode !== modeFilter) return false;
        if (statusFilter !== "ALL" && v.status !== statusFilter) return false;
        if (channelFilter !== "ALL" && v.channel !== channelFilter)
          return false;
        return true;
      }),
    [vouchers, modeFilter, statusFilter, channelFilter]
  );

  // Exact Decimal.js KPI summaries
  const summary = useMemo(() => {
    const approved = vouchers.filter((v) => v.status === "APPROVED");
    const submitted = vouchers.filter((v) => v.status === "SUBMITTED");
    const draftOrRejected = vouchers.filter(
      (v) => v.status === "DRAFT" || v.status === "REJECTED"
    );
    const pendingCheques = approved.filter(
      (v) =>
        v.chequeRecord &&
        (v.chequeRecord.status === "ISSUED" ||
          v.chequeRecord.status === "PENDING_ENCASHMENT")
    );
    const overdueCheques = pendingCheques.filter(
      (v) => v.chequeRecord?.isOverdue3d
    );

    return {
      approvedCount: approved.length,
      approvedTotal: sumMoney(approved.map((v) => v.totalAmount)).toFixed(2),
      submittedCount: submitted.length,
      submittedTotal: sumMoney(submitted.map((v) => v.totalAmount)).toFixed(2),
      pendingChequesCount: pendingCheques.length,
      overdueChequesCount: overdueCheques.length,
      draftOrRejectedCount: draftOrRejected.length,
    };
  }, [vouchers]);

  const handleSuccess = (message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteDraftVoucherAction(target.id);
      setDeleteTarget(null);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Delete failed." });
        return;
      }
      if (selectedVoucherId === target.id) {
        setSelectedVoucherId(null);
      }
      handleSuccess(res.message ?? "Draft deleted.");
    });
  };

  const columns = useMemo<ColumnDef<SerializedVoucherRow>[]>(
    () => [
      {
        id: "voucher",
        accessorFn: (row) =>
          `${row.voucherNo} ${row.voucherDate} ${row.payeeOrSource ?? ""} ${row.narration} ${row.chequeRecord?.chequeNo ?? ""} ${row.mfsTrxId ?? ""}`,
        header: "Voucher & Date",
        cell: ({ row }) => {
          const item = row.original;
          const modeCfg = MODE_BADGE[item.mode];
          return (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={modeCfg.variant} className="font-mono text-[10px]">
                  {modeCfg.label}
                </Badge>
                <span className="font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                  {item.voucherNo}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                {item.voucherDate}
              </p>
            </div>
          );
        },
      },
      {
        id: "particulars",
        accessorFn: (row) => `${row.payeeOrSource ?? ""} ${row.narration}`,
        header: "Particulars & Party",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="max-w-[300px] min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {item.payeeOrSource || item.narration}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {item.narration}
              </p>
            </div>
          );
        },
      },
      {
        id: "channel",
        accessorFn: (row) =>
          `${row.channel} ${row.treasuryAccountName ?? ""} ${row.chequeRecord?.chequeNo ?? ""} ${row.mfsTrxId ?? ""}`,
        header: "Channel & Reference",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={CHANNEL_DISPLAY[item.channel]} />
                {item.chequeRecord?.isOverdue3d && (
                  <StatusBadge status="Overdue (>3d)" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                {item.chequeRecord
                  ? `CHQ ${item.chequeRecord.chequeNo}`
                  : item.mfsTrxId
                    ? `${item.mfsProvider ?? "MFS"} · ${item.mfsTrxId}`
                    : item.treasuryAccountName ?? "Double-Entry JV"}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={STATUS_DISPLAY[row.original.status]} />
        ),
      },
      {
        id: "amount",
        accessorFn: (row) => Number(row.totalAmount),
        header: "Amount (BDT)",
        cell: ({ row }) => (
          <div className="text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
            {formatBDT(row.original.totalAmount, { showDecimals: true })}
          </div>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const editable =
            canCreate &&
            (item.status === "DRAFT" || item.status === "REJECTED");
          return (
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-2.5"
                onClick={() => setSelectedVoucherId(item.id)}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
              {editable && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-slate-600"
                    onClick={() => {
                      setEditingVoucher(item);
                      setFormOpen(true);
                    }}
                    title="Edit Voucher"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-slate-500 hover:text-rose-600"
                    onClick={() => setDeleteTarget(item)}
                    title="Delete Draft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [canCreate]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title={`${workspace.isGeneral ? "CIS Central" : workspace.code.replace(/_/g, " ")} Vouchers`}
        description={`Double-entry Receipt (RV+), Payment (PV−), Contra (CV), and Journal (JV) register with Maker-Checker control and bank cheque tracking.`}
        badge={`${vouchers.length} Vouchers`}
        badgeVariant="blue"
        actions={
          canCreate ? (
            <Button
              onClick={() => {
                setEditingVoucher(null);
                setFormOpen(true);
              }}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4" />
              New Voucher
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
              Posted Volume
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <FileCheck2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(summary.approvedTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.approvedCount} approved voucher(s)
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Awaiting Approval
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {summary.submittedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 font-tabular">
            Value: {formatBDT(summary.submittedTotal)}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Pending Cheques
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {summary.pendingChequesCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.overdueChequesCount > 0
              ? `${summary.overdueChequesCount} overdue (>3 days)`
              : "All cheques within 3-day SLA"}
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Drafts &amp; Returned
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <FileEdit className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {summary.draftOrRejectedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Editable by authorized makers
          </p>
        </GlassSpotlightCard>
      </div>

      {/* Voucher Register Table */}
      <DataTable
        columns={columns}
        data={filteredVouchers}
        searchPlaceholder="Search voucher no, party, narration, cheque no, or MFS TrxID..."
        emptyMessage="No vouchers recorded in this workspace yet. Create a voucher to begin live accounting."
        onRowClick={(row) => setSelectedVoucherId(row.id)}
        toolbarExtra={
          <>
            <Select
              value={modeFilter}
              onValueChange={(v) => setModeFilter(v as "ALL" | VoucherModeType)}
            >
              <SelectTrigger className="w-full sm:w-[130px] h-9 rounded-xl bg-white/85">
                <SelectValue placeholder="All Modes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Modes</SelectItem>
                <SelectItem value="RV">RV+ Receipt</SelectItem>
                <SelectItem value="PV">PV− Payment</SelectItem>
                <SelectItem value="CV">CV Contra</SelectItem>
                <SelectItem value="JV">JV Journal</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) =>
                setStatusFilter(v as "ALL" | VoucherStatusType)
              }
            >
              <SelectTrigger className="w-full sm:w-[140px] h-9 rounded-xl bg-white/85">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="SUBMITTED">Submitted</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
                <SelectItem value="VOID">Void</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={channelFilter}
              onValueChange={(v) =>
                setChannelFilter(v as "ALL" | PaymentChannelType)
              }
            >
              <SelectTrigger className="w-full sm:w-[135px] h-9 rounded-xl bg-white/85">
                <SelectValue placeholder="All Channels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Channels</SelectItem>
                <SelectItem value="CASH">Cash</SelectItem>
                <SelectItem value="BANK">Bank</SelectItem>
                <SelectItem value="MFS">MFS</SelectItem>
                <SelectItem value="NON_CASH">Journal</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
        renderMobileCard={(item) => {
          const modeCfg = MODE_BADGE[item.mode];
          const editable =
            canCreate &&
            (item.status === "DRAFT" || item.status === "REJECTED");
          return (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={modeCfg.variant} className="font-mono text-[10px]">
                      {modeCfg.label}
                    </Badge>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {item.voucherNo}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {item.payeeOrSource || item.narration}
                  </p>
                  <p className="text-xs text-slate-500 line-clamp-2">
                    {item.narration}
                  </p>
                </div>
                <p className="font-heading text-sm font-bold text-slate-950 font-tabular whitespace-nowrap shrink-0">
                  {formatBDT(item.totalAmount, { showDecimals: true })}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={STATUS_DISPLAY[item.status]} />
                  <StatusBadge status={CHANNEL_DISPLAY[item.channel]} />
                  {item.chequeRecord?.isOverdue3d && (
                    <StatusBadge status="Overdue (>3d)" />
                  )}
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {item.voucherDate}
                </span>
              </div>

              {editable && (
                <div
                  className="flex justify-end gap-2 border-t border-slate-100 pt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => {
                      setEditingVoucher(item);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-rose-600"
                    onClick={() => setDeleteTarget(item)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              )}
            </div>
          );
        }}
      />

      {/* Create / Edit Voucher Modal */}
      <VoucherFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        workspace={workspace}
        accountHeads={accountHeads}
        treasuryAccounts={treasuryAccounts}
        editingVoucher={editingVoucher}
        onSaved={handleSuccess}
      />

      {/* Detail / Approval / Cheque Lifecycle Modal */}
      <VoucherDetailModal
        voucher={selectedVoucher}
        open={Boolean(selectedVoucher)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedVoucherId(null);
        }}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        canCreate={canCreate}
        canApprove={canApprove}
        canVoid={canVoid}
        canManageCheques={canManageCheques}
        canCancelCheques={canCancelCheques}
        onEditDraft={(v) => {
          setEditingVoucher(v);
          setFormOpen(true);
        }}
        onActionSuccess={handleSuccess}
      />

      {/* Confirm Delete Draft Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteTarget(null);
        }}
        title="Delete Draft Voucher?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.voucherNo} (${formatBDT(deleteTarget.totalAmount, { showDecimals: true })})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Draft"
        destructive
        loading={isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
