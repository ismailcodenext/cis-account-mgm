"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Power,
  Smartphone,
  Wallet,
} from "lucide-react";
import {
  createTreasuryAccountAction,
  toggleTreasuryAccountStatusAction,
  updateTreasuryAccountAction,
} from "@/actions/accounting-setup.actions";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatBDT, sumMoney } from "@/lib/money";
import type {
  SerializedTreasuryAccountRow,
  TreasuryChannelType,
} from "@/types";

interface EligibleAssetHead {
  id: string;
  code: string;
  name: string;
  subType: string;
}

interface TreasuryAccountsClientProps {
  workspace: {
    id: string;
    code: string;
    name: string;
    isGeneral: boolean;
  };
  accounts: SerializedTreasuryAccountRow[];
  assetHeads: EligibleAssetHead[];
  canManage: boolean;
}

const formSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Account code is required.")
    .max(40, "Maximum 40 characters.")
    .regex(/^[A-Za-z0-9._-]+$/, "Invalid characters in code."),
  name: z
    .string()
    .trim()
    .min(2, "Treasury account name is required.")
    .max(140, "Maximum 140 characters."),
  channel: z.enum(["CASH", "BANK", "MFS"]),
  accountHeadId: z.string().min(1, "Select or auto-create a ledger head."),
  institution: z.string().trim().max(120).optional(),
  accountNumber: z.string().trim().max(64).optional(),
  branchName: z.string().trim().max(120).optional(),
  openingBalance: z
    .string()
    .trim()
    .regex(/^\d*(\.\d{0,2})?$/, "Enter a valid non-negative BDT amount."),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

const FIELD_CLASS =
  "h-9 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

const CHANNEL_LABEL: Record<TreasuryChannelType, string> = {
  CASH: "Cash",
  BANK: "Bank",
  MFS: "MFS",
};

export function TreasuryAccountsClient({
  workspace,
  accounts,
  assetHeads,
  canManage,
}: TreasuryAccountsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [channelFilter, setChannelFilter] = useState<
    "ALL" | TreasuryChannelType
  >("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] =
    useState<SerializedTreasuryAccountRow | null>(null);
  const [confirmTarget, setConfirmTarget] =
    useState<SerializedTreasuryAccountRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: "",
      name: "",
      channel: "BANK",
      accountHeadId: "__AUTO__",
      institution: "",
      accountNumber: "",
      branchName: "",
      openingBalance: "0.00",
      isActive: true,
    },
  });

  useEffect(() => {
    if (!modalOpen) return;
    setModalError(null);
    if (editingAccount) {
      reset({
        code: editingAccount.code,
        name: editingAccount.name,
        channel: editingAccount.channel,
        accountHeadId: editingAccount.accountHeadId,
        institution: editingAccount.institution ?? "",
        accountNumber: editingAccount.accountNumber ?? "",
        branchName: editingAccount.branchName ?? "",
        openingBalance: editingAccount.openingBalance,
        isActive: editingAccount.isActive,
      });
    } else {
      reset({
        code: "",
        name: "",
        channel: "BANK",
        accountHeadId: "__AUTO__",
        institution: "",
        accountNumber: "",
        branchName: "",
        openingBalance: "0.00",
        isActive: true,
      });
    }
  }, [modalOpen, editingAccount, reset]);

  const selectedChannel = watch("channel");

  const filteredAccounts = useMemo(() => {
    if (channelFilter === "ALL") return accounts;
    return accounts.filter((a) => a.channel === channelFilter);
  }, [accounts, channelFilter]);

  // Exact Decimal.js liquidity totals across active accounts
  const channelTotals = useMemo(() => {
    const active = accounts.filter((a) => a.isActive);
    const cash = sumMoney(
      active.filter((a) => a.channel === "CASH").map((a) => a.openingBalance)
    );
    const bank = sumMoney(
      active.filter((a) => a.channel === "BANK").map((a) => a.openingBalance)
    );
    const mfs = sumMoney(
      active.filter((a) => a.channel === "MFS").map((a) => a.openingBalance)
    );
    const total = cash.plus(bank).plus(mfs);
    return {
      cash: cash.toFixed(2),
      bank: bank.toFixed(2),
      mfs: mfs.toFixed(2),
      total: total.toFixed(2),
    };
  }, [accounts]);

  const onSubmit = (values: FormValues) => {
    setModalError(null);
    startTransition(async () => {
      const result = editingAccount
        ? await updateTreasuryAccountAction({
            id: editingAccount.id,
            accountHeadId: values.accountHeadId,
            code: values.code.toUpperCase(),
            name: values.name,
            channel: values.channel,
            institution: values.institution ?? "",
            accountNumber: values.accountNumber ?? "",
            branchName: values.branchName ?? "",
            openingBalance: values.openingBalance || "0.00",
            isActive: values.isActive,
          })
        : await createTreasuryAccountAction({
            projectId: workspace.id,
            accountHeadId: values.accountHeadId,
            code: values.code.toUpperCase(),
            name: values.name,
            channel: values.channel,
            institution: values.institution ?? "",
            accountNumber: values.accountNumber ?? "",
            branchName: values.branchName ?? "",
            openingBalance: values.openingBalance || "0.00",
          });

      if (!result.success) {
        setModalError(result.error ?? "Failed to save treasury account.");
        return;
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Treasury account saved.",
      });
      setModalOpen(false);
      router.refresh();
    });
  };

  const handleConfirmToggle = () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    startTransition(async () => {
      const result = await toggleTreasuryAccountStatusAction(
        target.id,
        !target.isActive
      );
      setConfirmTarget(null);
      if (!result.success) {
        setFeedback({ type: "error", text: result.error ?? "Update failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Treasury account updated.",
      });
      router.refresh();
    });
  };

  const columns = useMemo<ColumnDef<SerializedTreasuryAccountRow>[]>(
    () => [
      {
        id: "account",
        accessorFn: (row) =>
          `${row.code} ${row.name} ${row.institution ?? ""} ${row.accountNumber ?? ""}`,
        header: "Treasury Account",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-[#0B46B8]">
                  {item.code}
                </span>
                <span className="text-sm font-semibold text-slate-900">
                  {item.name}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Ledger: {item.accountHeadCode} — {item.accountHeadName}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: "channel",
        header: "Channel",
        cell: ({ row }) => (
          <StatusBadge status={CHANNEL_LABEL[row.original.channel]} />
        ),
      },
      {
        id: "institution",
        accessorFn: (row) =>
          `${row.institution ?? ""} ${row.branchName ?? ""} ${row.accountNumber ?? ""}`,
        header: "Bank / MFS & Account No.",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="text-xs">
              <p className="font-medium text-slate-800">
                {item.institution ?? "CIS Vault"}
                {item.branchName ? ` · ${item.branchName}` : ""}
              </p>
              {item.accountNumber && (
                <p className="font-mono text-[11px] text-slate-500">
                  {item.accountNumber}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "openingBalance",
        accessorFn: (row) => row.openingBalance,
        header: "Opening Balance",
        cell: ({ row }) => (
          <div className="text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
            {formatBDT(row.original.openingBalance, { showDecimals: true })}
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
      ...(canManage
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
                      className="h-8 px-2.5"
                      onClick={() => {
                        setEditingAccount(item);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-slate-600"
                      onClick={() => setConfirmTarget(item)}
                      title={item.isActive ? "Deactivate" : "Activate"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              },
            } satisfies ColumnDef<SerializedTreasuryAccountRow>,
          ]
        : []),
    ],
    [canManage]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title="Treasury Accounts"
        description={`Cash vaults, bank accounts, and mobile wallets (bKash, Nagad, Rocket) under ${workspace.isGeneral ? "CIS Central Workspace" : workspace.name}.`}
        badge={`${accounts.length} Channels`}
        badgeVariant="indigo"
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setEditingAccount(null);
                setModalOpen(true);
              }}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4" />
              Add Treasury Account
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

      {/* Multi-Channel Opening Liquidity Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Cash Vaults</p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(channelTotals.cash, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Active Cash opening balance
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Bank Accounts
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(channelTotals.bank, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Active Bank opening balance
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Mobile Wallets (MFS)
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700">
              <Smartphone className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(channelTotals.mfs, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            bKash · Nagad · Rocket wallets
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Opening Pool
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-xl font-bold text-slate-950 font-tabular">
            {formatBDT(channelTotals.total, { showDecimals: true })}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Combined active treasury opening
          </p>
        </GlassSpotlightCard>
      </div>

      <DataTable
        columns={columns}
        data={filteredAccounts}
        searchPlaceholder="Search by code, account name, bank, or MFS..."
        emptyMessage="No treasury accounts found for this filter."
        toolbarExtra={
          <Select
            value={channelFilter}
            onValueChange={(v) =>
              setChannelFilter(v as "ALL" | TreasuryChannelType)
            }
          >
            <SelectTrigger className="w-full sm:w-[155px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Channels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Channels</SelectItem>
              <SelectItem value="CASH">Cash Vaults</SelectItem>
              <SelectItem value="BANK">Bank Accounts</SelectItem>
              <SelectItem value="MFS">MFS Wallets</SelectItem>
            </SelectContent>
          </Select>
        }
        renderMobileCard={(item) => (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#0B46B8]">
                  {item.code}
                </span>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {item.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {item.institution ?? "CIS Vault"}
                  {item.branchName ? ` · ${item.branchName}` : ""}
                </p>
              </div>
              <StatusBadge status={CHANNEL_LABEL[item.channel]} />
            </div>

            {item.accountNumber && (
              <p className="font-mono text-xs text-slate-600">
                A/C: {item.accountNumber}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <StatusBadge status={item.isActive ? "Active" : "Inactive"} />
                <Badge variant="outline" className="font-mono text-[10px]">
                  {item.accountHeadCode}
                </Badge>
              </div>
              <span className="font-semibold text-slate-950 font-tabular">
                {formatBDT(item.openingBalance, { showDecimals: true })}
              </span>
            </div>

            {canManage && (
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => {
                    setEditingAccount(item);
                    setModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8"
                  onClick={() => setConfirmTarget(item)}
                >
                  {item.isActive ? "Deactivate" : "Activate"}
                </Button>
              </div>
            )}
          </div>
        )}
      />

      {/* Add / Edit Treasury Account Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader icon={<Landmark className="h-4 w-4" />}>
            <DialogTitle>
              {editingAccount
                ? `Edit Treasury Account — ${editingAccount.code}`
                : "Add Treasury Account"}
            </DialogTitle>
            <DialogDescription>
              Configure Cash, Bank, or MFS wallet channel linked to a workspace ASSET ledger head.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden"
          >
            <DialogBody className="space-y-3.5 py-4 overflow-x-hidden">
              {modalError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-x-3.5 gap-y-3 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="treasury-code"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Channel Code *
                  </Label>
                  <Input
                    id="treasury-code"
                    placeholder="e.g., NPF-BANK-02"
                    disabled={isPending}
                    className={`${FIELD_CLASS} font-mono uppercase`}
                    {...register("code")}
                  />
                  {errors.code && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {errors.code.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Channel Type *
                  </Label>
                  <Controller
                    control={control}
                    name="channel"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v);
                          if (!editingAccount && v === "MFS") {
                            setValue("institution", "bKash");
                          }
                        }}
                        disabled={isPending}
                      >
                        <SelectTrigger className="h-9 rounded-lg border-slate-200/90 bg-white text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CASH">Cash Vault</SelectItem>
                          <SelectItem value="BANK">Bank Account</SelectItem>
                          <SelectItem value="MFS">
                            Mobile Wallet (MFS)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="sm:col-span-2">
                  <Label
                    htmlFor="treasury-name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Account / Wallet Name *
                  </Label>
                  <Input
                    id="treasury-name"
                    placeholder={
                      selectedChannel === "MFS"
                        ? "e.g., Nagad Field Disbursement Wallet"
                        : selectedChannel === "CASH"
                          ? "e.g., Center 01 Petty Cash Box"
                          : "e.g., BRAC Bank Donor Operating A/C"
                    }
                    disabled={isPending}
                    className={FIELD_CLASS}
                    {...register("name")}
                  />
                  {errors.name && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {errors.name.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label
                    htmlFor="treasury-institution"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    {selectedChannel === "MFS"
                      ? "MFS Provider (bKash / Nagad / Rocket)"
                      : selectedChannel === "CASH"
                        ? "Vault Custodian / Location"
                        : "Bank Institution"}
                  </Label>
                  <Input
                    id="treasury-institution"
                    placeholder={
                      selectedChannel === "MFS"
                        ? "bKash, Nagad, or Rocket"
                        : selectedChannel === "CASH"
                          ? "CIS Head Office Vault"
                          : "e.g., Dutch-Bangla Bank PLC"
                    }
                    disabled={isPending}
                    className={FIELD_CLASS}
                    {...register("institution")}
                  />
                </div>

                <div>
                  <Label
                    htmlFor="treasury-account-no"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    {selectedChannel === "MFS"
                      ? "MFS Wallet Number"
                      : "Account Number"}
                  </Label>
                  <Input
                    id="treasury-account-no"
                    placeholder={
                      selectedChannel === "MFS"
                        ? "+880 17XX-XXXXXX"
                        : "e.g., 105.110.0044218"
                    }
                    disabled={isPending}
                    className={`${FIELD_CLASS} font-mono`}
                    {...register("accountNumber")}
                  />
                </div>

                <div>
                  <Label
                    htmlFor="treasury-branch"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Branch / Hub
                  </Label>
                  <Input
                    id="treasury-branch"
                    placeholder="e.g., Dhanmondi Branch"
                    disabled={isPending}
                    className={FIELD_CLASS}
                    {...register("branchName")}
                  />
                </div>

                <div>
                  <Label
                    htmlFor="treasury-opening"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Opening Balance (BDT)
                  </Label>
                  <Input
                    id="treasury-opening"
                    placeholder="0.00"
                    disabled={isPending}
                    className={`${FIELD_CLASS} font-tabular`}
                    {...register("openingBalance")}
                  />
                </div>

                <div className="min-w-0 w-full sm:col-span-2">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Linked ASSET Account Head *
                  </Label>
                  <Controller
                    control={control}
                    name="accountHeadId"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isPending}
                      >
                        <SelectTrigger className="h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0">
                          <SelectValue placeholder="Select linked ledger head" />
                        </SelectTrigger>
                        <SelectContent className="max-w-[min(calc(100vw-2rem),34rem)]">
                          {!editingAccount && (
                            <SelectItem
                              value="__AUTO__"
                              className="whitespace-normal break-words leading-snug"
                            >
                              Auto-create dedicated ASSET ledger head
                            </SelectItem>
                          )}
                          {assetHeads.map((head) => (
                            <SelectItem
                              key={head.id}
                              value={head.id}
                              className="whitespace-normal break-words leading-snug"
                            >
                              {head.code} — {head.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              </div>

              {editingAccount && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Channel Active
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Inactive channels are hidden from voucher payment/receipt selectors.
                    </p>
                  </div>
                  <Controller
                    control={control}
                    name="isActive"
                    render={({ field }) => (
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={isPending}
                      />
                    )}
                  />
                </div>
              )}
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-9 px-4"
                onClick={() => setModalOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" className="h-9 px-4" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingAccount ? (
                  "Save Changes"
                ) : (
                  "Create Account"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null);
        }}
        destructive={Boolean(confirmTarget?.isActive)}
        loading={isPending}
        title={
          confirmTarget?.isActive
            ? `Deactivate "${confirmTarget.name}"?`
            : `Activate "${confirmTarget?.name}"?`
        }
        description={
          confirmTarget?.isActive
            ? "Deactivating prevents new disbursements or receipts through this account while keeping historical ledger entries intact."
            : "Activating enables this treasury channel for voucher postings."
        }
        confirmLabel={confirmTarget?.isActive ? "Deactivate" : "Activate"}
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
}
