"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  ListTree,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import {
  createAccountHeadAction,
  deleteAccountHeadAction,
  toggleAccountHeadStatusAction,
  updateAccountHeadAction,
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
import { formatBDT } from "@/lib/money";
import type {
  AccountCategoryType,
  AccountSubTypeValue,
  EntrySideType,
  SerializedAccountHeadRow,
} from "@/types";

interface ChartOfAccountsClientProps {
  workspace: {
    id: string;
    code: string;
    name: string;
    isGeneral: boolean;
  };
  heads: SerializedAccountHeadRow[];
  canManage: boolean;
}

const CATEGORIES: AccountCategoryType[] = [
  "ASSET",
  "LIABILITY",
  "INCOME",
  "EXPENSE",
  "EQUITY",
];

const CATEGORY_BADGE: Record<
  AccountCategoryType,
  "blue" | "red" | "emerald" | "amber" | "indigo"
> = {
  ASSET: "blue",
  LIABILITY: "red",
  INCOME: "emerald",
  EXPENSE: "amber",
  EQUITY: "indigo",
};

const SUBTYPE_LABELS: Record<AccountSubTypeValue, string> = {
  CASH: "Cash Vault",
  BANK: "Bank Account",
  MFS: "Mobile Wallet (MFS)",
  CASH_IN_TRANSIT: "Cash-in-Transit",
  ADVANCE_RECEIVABLE: "Advance Receivable",
  BANK_LOAN: "Bank / Institutional Loan",
  GRANT_INCOME: "Donor Grant Income",
  GENERAL_INCOME: "General Income",
  PROJECT_EXPENSE: "Project Expense",
  ADMIN_EXPENSE: "Admin Expense",
  PAYROLL_EXPENSE: "Payroll Expense",
  EQUITY_RESERVE: "Equity / Fund Reserve",
  OTHER: "Other",
};

const SUBTYPES_BY_CATEGORY: Record<AccountCategoryType, AccountSubTypeValue[]> =
  {
    ASSET: [
      "CASH",
      "BANK",
      "MFS",
      "CASH_IN_TRANSIT",
      "ADVANCE_RECEIVABLE",
      "OTHER",
    ],
    LIABILITY: ["BANK_LOAN", "OTHER"],
    INCOME: ["GRANT_INCOME", "GENERAL_INCOME", "OTHER"],
    EXPENSE: ["PROJECT_EXPENSE", "ADMIN_EXPENSE", "PAYROLL_EXPENSE", "OTHER"],
    EQUITY: ["EQUITY_RESERVE", "OTHER"],
  };

const DEFAULT_OPENING_SIDE: Record<AccountCategoryType, EntrySideType> = {
  ASSET: "DEBIT",
  EXPENSE: "DEBIT",
  LIABILITY: "CREDIT",
  INCOME: "CREDIT",
  EQUITY: "CREDIT",
};

const formSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters.")
    .max(40, "Maximum 40 characters.")
    .regex(/^[A-Za-z0-9._-]+$/, "Invalid characters in code."),
  name: z
    .string()
    .trim()
    .min(2, "Account name is required.")
    .max(160, "Maximum 160 characters."),
  category: z.enum(["ASSET", "LIABILITY", "INCOME", "EXPENSE", "EQUITY"]),
  subType: z.enum([
    "CASH",
    "BANK",
    "MFS",
    "CASH_IN_TRANSIT",
    "ADVANCE_RECEIVABLE",
    "BANK_LOAN",
    "GRANT_INCOME",
    "GENERAL_INCOME",
    "PROJECT_EXPENSE",
    "ADMIN_EXPENSE",
    "PAYROLL_EXPENSE",
    "EQUITY_RESERVE",
    "OTHER",
  ]),
  openingBalance: z
    .string()
    .trim()
    .regex(/^\d*(\.\d{0,2})?$/, "Enter a valid non-negative BDT amount."),
  openingType: z.enum(["DEBIT", "CREDIT"]),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

const FIELD_CLASS =
  "h-9 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

export function ChartOfAccountsClient({
  workspace,
  heads,
  canManage,
}: ChartOfAccountsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | AccountCategoryType
  >("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHead, setEditingHead] =
    useState<SerializedAccountHeadRow | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "toggle" | "delete";
    head: SerializedAccountHeadRow;
  } | null>(null);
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
      category: "EXPENSE",
      subType: workspace.isGeneral ? "ADMIN_EXPENSE" : "PROJECT_EXPENSE",
      openingBalance: "0.00",
      openingType: "DEBIT",
      isActive: true,
    },
  });

  useEffect(() => {
    if (!modalOpen) return;
    setModalError(null);
    if (editingHead) {
      reset({
        code: editingHead.code,
        name: editingHead.name,
        category: editingHead.category,
        subType: editingHead.subType,
        openingBalance: editingHead.openingBalance,
        openingType: editingHead.openingType,
        isActive: editingHead.isActive,
      });
    } else {
      reset({
        code: "",
        name: "",
        category: "EXPENSE",
        subType: workspace.isGeneral ? "ADMIN_EXPENSE" : "PROJECT_EXPENSE",
        openingBalance: "0.00",
        openingType: "DEBIT",
        isActive: true,
      });
    }
  }, [modalOpen, editingHead, reset, workspace.isGeneral]);

  const selectedCategory = watch("category");
  const availableSubTypes = SUBTYPES_BY_CATEGORY[selectedCategory];

  const handleCategoryChange = (nextCategory: AccountCategoryType) => {
    setValue("category", nextCategory);
    const allowed = SUBTYPES_BY_CATEGORY[nextCategory];
    setValue("subType", allowed[0] ?? "OTHER");
    setValue("openingType", DEFAULT_OPENING_SIDE[nextCategory]);
  };

  const filteredHeads = useMemo(() => {
    if (categoryFilter === "ALL") return heads;
    return heads.filter((h) => h.category === categoryFilter);
  }, [heads, categoryFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<AccountCategoryType, number> = {
      ASSET: 0,
      LIABILITY: 0,
      INCOME: 0,
      EXPENSE: 0,
      EQUITY: 0,
    };
    for (const h of heads) {
      counts[h.category]++;
    }
    return counts;
  }, [heads]);

  const onSubmit = (values: FormValues) => {
    setModalError(null);
    startTransition(async () => {
      const result = editingHead
        ? await updateAccountHeadAction({
            id: editingHead.id,
            code: values.code.toUpperCase(),
            name: values.name,
            category: values.category,
            subType: values.subType,
            openingBalance: values.openingBalance || "0.00",
            openingType: values.openingType,
            isActive: editingHead.isSystem ? true : values.isActive,
          })
        : await createAccountHeadAction({
            projectId: workspace.id,
            code: values.code.toUpperCase(),
            name: values.name,
            category: values.category,
            subType: values.subType,
            openingBalance: values.openingBalance || "0.00",
            openingType: values.openingType,
          });

      if (!result.success) {
        setModalError(result.error ?? "Failed to save account head.");
        return;
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Account head saved.",
      });
      setModalOpen(false);
      router.refresh();
    });
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    const { type, head } = confirmAction;

    startTransition(async () => {
      const result =
        type === "delete"
          ? await deleteAccountHeadAction(head.id)
          : await toggleAccountHeadStatusAction(head.id, !head.isActive);

      setConfirmAction(null);
      if (!result.success) {
        setFeedback({ type: "error", text: result.error ?? "Action failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Account head updated.",
      });
      router.refresh();
    });
  };

  const columns = useMemo<ColumnDef<SerializedAccountHeadRow>[]>(
    () => [
      {
        id: "head",
        accessorFn: (row) => `${row.code} ${row.name} ${row.subType}`,
        header: "Code & Account Head",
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
                {item.isSystem && (
                  <Badge variant="blue" className="gap-1 py-0 text-[10px]">
                    <Lock className="h-2.5 w-2.5" />
                    System
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {SUBTYPE_LABELS[item.subType]}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => (
          <Badge variant={CATEGORY_BADGE[row.original.category]}>
            {row.original.category}
          </Badge>
        ),
      },
      {
        id: "openingBalance",
        accessorFn: (row) => row.openingBalance,
        header: "Opening Balance",
        cell: ({ row }) => (
          <div className="text-right whitespace-nowrap">
            <span className="font-semibold text-slate-900 font-tabular">
              {formatBDT(row.original.openingBalance, { showDecimals: true })}
            </span>
            <span className="ml-1.5 text-[10px] font-bold text-slate-500">
              {row.original.openingType === "DEBIT" ? "Dr" : "Cr"}
            </span>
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
                const canDelete =
                  !item.isSystem &&
                  item.linkedTreasuryCount === 0 &&
                  item.voucherLinesCount === 0;
                return (
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5"
                      onClick={() => {
                        setEditingHead(item);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    {!item.isSystem && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-slate-600"
                        onClick={() =>
                          setConfirmAction({ type: "toggle", head: item })
                        }
                        title={
                          item.isActive ? "Deactivate head" : "Activate head"
                        }
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-rose-600 hover:bg-rose-50"
                        onClick={() =>
                          setConfirmAction({ type: "delete", head: item })
                        }
                        title="Delete custom head"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                );
              },
            } satisfies ColumnDef<SerializedAccountHeadRow>,
          ]
        : []),
    ],
    [canManage]
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title="Chart of Accounts"
        description={`Double-entry ledger account heads isolated under ${workspace.isGeneral ? "CIS Central Workspace" : workspace.name}.`}
        badge={`${heads.length} Heads`}
        badgeVariant="blue"
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setEditingHead(null);
                setModalOpen(true);
              }}
              className="rounded-xl"
            >
              <Plus className="h-4 w-4" />
              Add Account Head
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

      {/* Category Filter Pills & Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 @[1020px]/main:grid-cols-5">
        {CATEGORIES.map((cat) => {
          const isSelected = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(isSelected ? "ALL" : cat)}
              className="text-left cursor-pointer"
            >
              <GlassSpotlightCard
                className={`p-3.5 transition-all ${
                  isSelected
                    ? "ring-2 ring-[#1668E8] border-[#1668E8]/40"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={CATEGORY_BADGE[cat]} className="text-[10px]">
                    {cat}
                  </Badge>
                  <span className="font-heading text-lg font-bold text-slate-950 font-tabular">
                    {categoryCounts[cat]}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {isSelected ? "Showing filtered" : "Click to filter"}
                </p>
              </GlassSpotlightCard>
            </button>
          );
        })}
      </div>

      <DataTable
        columns={columns}
        data={filteredHeads}
        searchPlaceholder="Search account heads by code, name, or type..."
        emptyMessage="No account heads found in this workspace."
        toolbarExtra={
          <Select
            value={categoryFilter}
            onValueChange={(v) =>
              setCategoryFilter(v as "ALL" | AccountCategoryType)
            }
          >
            <SelectTrigger className="w-full sm:w-[165px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              {CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        renderMobileCard={(item) => {
          const canDelete =
            canManage &&
            !item.isSystem &&
            item.linkedTreasuryCount === 0 &&
            item.voucherLinesCount === 0;
          return (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-[#0B46B8]">
                      {item.code}
                    </span>
                    {item.isSystem && (
                      <Badge variant="blue" className="text-[10px] py-0">
                        System
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {SUBTYPE_LABELS[item.subType]}
                  </p>
                </div>
                <Badge variant={CATEGORY_BADGE[item.category]}>
                  {item.category}
                </Badge>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <StatusBadge status={item.isActive ? "Active" : "Inactive"} />
                <span className="font-semibold text-slate-950 font-tabular">
                  {formatBDT(item.openingBalance, { showDecimals: true })}{" "}
                  <span className="text-[10px] text-slate-500">
                    {item.openingType === "DEBIT" ? "Dr" : "Cr"}
                  </span>
                </span>
              </div>

              {canManage && (
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => {
                      setEditingHead(item);
                      setModalOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-rose-600"
                      onClick={() =>
                        setConfirmAction({ type: "delete", head: item })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        }}
      />

      {/* Add / Edit Account Head Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader icon={<ListTree className="h-4 w-4" />}>
            <DialogTitle>
              {editingHead ? `Edit Account Head — ${editingHead.code}` : "Add Account Head"}
            </DialogTitle>
            <DialogDescription>
              Configure double-entry ledger classification and opening balance for{" "}
              {workspace.isGeneral ? "CIS Central" : workspace.name}.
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
                    htmlFor="coa-code"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Account Code *
                  </Label>
                  <Input
                    id="coa-code"
                    placeholder="e.g., 5030"
                    disabled={isPending || Boolean(editingHead?.isSystem)}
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
                    Account Category *
                  </Label>
                  <Controller
                    control={control}
                    name="category"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={(v) =>
                          handleCategoryChange(v as AccountCategoryType)
                        }
                        disabled={isPending || Boolean(editingHead?.isSystem)}
                      >
                        <SelectTrigger className="h-9 rounded-lg border-slate-200/90 bg-white text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="sm:col-span-2">
                  <Label
                    htmlFor="coa-name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Account Head Name *
                  </Label>
                  <Input
                    id="coa-name"
                    placeholder="e.g., Medical Supplies & Clinic Consumables"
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

                <div className="min-w-0 w-full">
                  <Label className="mb-1 block text-xs font-semibold text-slate-700">
                    Sub-Classification *
                  </Label>
                  <Controller
                    control={control}
                    name="subType"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={isPending || Boolean(editingHead?.isSystem)}
                      >
                        <SelectTrigger className="h-9 w-full min-w-0 max-w-full gap-2 overflow-hidden rounded-lg border-slate-200/90 bg-white text-sm [&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>span]:text-left [&>svg]:shrink-0">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-w-[min(calc(100vw-2rem),28rem)]">
                          {availableSubTypes.map((st) => (
                            <SelectItem
                              key={st}
                              value={st}
                              className="whitespace-normal break-words leading-snug"
                            >
                              {SUBTYPE_LABELS[st]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <Label
                      htmlFor="coa-opening"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Opening (BDT)
                    </Label>
                    <Input
                      id="coa-opening"
                      placeholder="0.00"
                      disabled={isPending}
                      className={`${FIELD_CLASS} font-tabular`}
                      {...register("openingBalance")}
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block text-xs font-semibold text-slate-700">
                      Side
                    </Label>
                    <Controller
                      control={control}
                      name="openingType"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={isPending}
                        >
                          <SelectTrigger className="h-9 rounded-lg border-slate-200/90 bg-white text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DEBIT">Dr</SelectItem>
                            <SelectItem value="CREDIT">Cr</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </div>
              </div>

              {editingHead && !editingHead.isSystem && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Active for Posting
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Inactive heads are excluded from new voucher dropdowns.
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
                ) : editingHead ? (
                  "Save Changes"
                ) : (
                  "Create Head"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        destructive={
          confirmAction?.type === "delete" ||
          Boolean(confirmAction?.head.isActive)
        }
        loading={isPending}
        title={
          confirmAction?.type === "delete"
            ? `Delete account head "${confirmAction.head.code}"?`
            : confirmAction?.head.isActive
              ? `Deactivate "${confirmAction.head.code}"?`
              : `Activate "${confirmAction?.head.code}"?`
        }
        description={
          confirmAction?.type === "delete"
            ? "This custom account head has no linked treasury accounts or vouchers and will be permanently removed."
            : confirmAction?.head.isActive
              ? "Deactivating prevents new postings under this account head while preserving existing history."
              : "Activating makes this account head selectable for new voucher postings."
        }
        confirmLabel={
          confirmAction?.type === "delete"
            ? "Delete Head"
            : confirmAction?.head.isActive
              ? "Deactivate"
              : "Activate"
        }
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
