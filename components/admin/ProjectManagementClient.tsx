"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FolderKanban,
  Landmark,
  ListTree,
  Pencil,
  Plus,
  Power,
  Users,
} from "lucide-react";
import { toggleProjectStatusAction } from "@/actions/project.actions";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ProjectFormModal } from "@/components/admin/ProjectFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SerializedProjectRow } from "@/types";

interface ProjectManagementClientProps {
  projects: SerializedProjectRow[];
}

export function ProjectManagementClient({
  projects,
}: ProjectManagementClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] =
    useState<SerializedProjectRow | null>(null);
  const [confirmTarget, setConfirmTarget] =
    useState<SerializedProjectRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (statusFilter === "ACTIVE" && !p.isActive) return false;
      if (statusFilter === "ARCHIVED" && p.isActive) return false;
      return true;
    });
  }, [projects, statusFilter]);

  const activeProjectsCount = projects.filter(
    (p) => !p.isGeneral && p.isActive
  ).length;
  const totalCenters = projects.reduce(
    (sum, p) => sum + Math.max(p.centersCount, p.registeredCentersCount),
    0
  );
  const totalCoaHeads = projects.reduce(
    (sum, p) => sum + p.accountHeadsCount,
    0
  );
  const totalTreasuryAccounts = projects.reduce(
    (sum, p) => sum + p.treasuryAccountsCount,
    0
  );

  const handleConfirmToggle = () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    startTransition(async () => {
      const result = await toggleProjectStatusAction(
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
        text: result.message ?? "Workspace status updated.",
      });
      router.refresh();
    });
  };

  const columns = useMemo<ColumnDef<SerializedProjectRow>[]>(
    () => [
      {
        id: "workspace",
        accessorFn: (row) =>
          `${row.name} ${row.code} ${row.slug} ${row.donorName ?? ""}`,
        header: "Workspace & Donor",
        cell: ({ row }) => {
          const proj = row.original;
          const href = proj.isGeneral ? "/general" : `/projects/${proj.slug}`;
          return (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href={href}
                  className="font-semibold text-slate-900 hover:text-[#0B46B8] transition-colors"
                >
                  {proj.name}
                </Link>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {proj.code}
                </Badge>
                {proj.isGeneral && (
                  <Badge variant="amber" className="text-[10px] py-0">
                    Central
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 truncate max-w-[340px]">
                {proj.donorName ?? proj.description ?? "Community Initiative Society"}
              </p>
            </div>
          );
        },
      },
      {
        id: "centers",
        accessorFn: (row) =>
          Math.max(row.centersCount, row.registeredCentersCount),
        header: "Centers",
        cell: ({ row }) => {
          const count = Math.max(
            row.original.centersCount,
            row.original.registeredCentersCount
          );
          return (
            <span className="font-tabular text-xs font-semibold text-slate-800 whitespace-nowrap">
              {row.original.isGeneral ? "Head Office" : `${count} Center(s)`}
            </span>
          );
        },
      },
      {
        id: "accounting",
        accessorFn: (row) =>
          `${row.accountHeadsCount} ${row.treasuryAccountsCount}`,
        header: "Accounting Setup",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
            <Badge variant="blue" className="text-[10px] font-tabular">
              {row.original.accountHeadsCount} Heads
            </Badge>
            <Badge variant="indigo" className="text-[10px] font-tabular">
              {row.original.treasuryAccountsCount} Treasury
            </Badge>
          </div>
        ),
      },
      {
        accessorKey: "assignedUsersCount",
        header: "Assigned Users",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 font-tabular whitespace-nowrap">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {row.original.assignedUsersCount}
          </span>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? "Active" : "Archived"} />
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const proj = row.original;
          const href = proj.isGeneral ? "/general" : `/projects/${proj.slug}`;
          return (
            <div className="flex items-center justify-end gap-1">
              {proj.isActive && (
                <Button
                  size="sm"
                  variant="ghost"
                  asChild
                  className="h-8 px-2 text-[#0B46B8] hover:bg-blue-50"
                >
                  <Link href={href} title="Open workspace">
                    Open
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-2.5"
                onClick={() => {
                  setEditingProject(proj);
                  setModalOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              {!proj.isGeneral && (
                <Button
                  size="sm"
                  variant="ghost"
                  className={
                    proj.isActive
                      ? "h-8 px-2 text-amber-700 hover:bg-amber-50"
                      : "h-8 px-2 text-emerald-700 hover:bg-emerald-50"
                  }
                  onClick={() => setConfirmTarget(proj)}
                  title={proj.isActive ? "Archive project" : "Activate project"}
                >
                  {proj.isActive ? (
                    <Archive className="h-3.5 w-3.5" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="space-y-5 animate-fade-up min-w-0">
      <PageHeader
        title="Projects & Workspaces"
        description="Manage CIS central and donor project workspaces with isolated Chart of Accounts and Treasury channels."
        badge={`${projects.length} Workspaces`}
        badgeVariant="blue"
        actions={
          <Button
            onClick={() => {
              setEditingProject(null);
              setModalOpen(true);
            }}
            className="rounded-xl"
          >
            <Plus className="h-4 w-4" />
            New Project
          </Button>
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

      {/* Executive Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-4">
        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Active Donor Projects
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1668E8]/10 text-[#0B46B8]">
              <FolderKanban className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-950 font-tabular">
            {activeProjectsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Plus Central GENERAL workspace
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Total Field Centers
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-950 font-tabular">
            {totalCenters}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Across all active donor programs
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Chart of Accounts Heads
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700">
              <ListTree className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-950 font-tabular">
            {totalCoaHeads}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Isolated ledger heads configured
          </p>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">
              Treasury Accounts
            </p>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-heading text-2xl font-bold text-slate-950 font-tabular">
            {totalTreasuryAccounts}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Cash vaults, Bank accounts &amp; MFS
          </p>
        </GlassSpotlightCard>
      </div>

      <DataTable
        columns={columns}
        data={filteredProjects}
        searchPlaceholder="Search projects by name, code, or donor..."
        emptyMessage="No workspaces match your current filter."
        toolbarExtra={
          <Select
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as "ALL" | "ACTIVE" | "ARCHIVED")
            }
          >
            <SelectTrigger className="w-full sm:w-[155px] h-9 rounded-xl bg-white/85">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">Active Only</SelectItem>
              <SelectItem value="ARCHIVED">Archived Only</SelectItem>
            </SelectContent>
          </Select>
        }
        renderMobileCard={(proj) => {
          const href = proj.isGeneral ? "/general" : `/projects/${proj.slug}`;
          const centerCount = Math.max(
            proj.centersCount,
            proj.registeredCentersCount
          );
          return (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-semibold text-sm text-slate-900">
                      {proj.name}
                    </p>
                    {proj.isGeneral && (
                      <Badge variant="amber" className="text-[10px] py-0">
                        Central
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {proj.code} · {href}
                  </p>
                </div>
                <StatusBadge status={proj.isActive ? "Active" : "Archived"} />
              </div>

              {proj.donorName && (
                <p className="text-xs text-slate-600">{proj.donorName}</p>
              )}

              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Centers</p>
                  <p className="font-semibold text-slate-800 font-tabular">
                    {proj.isGeneral ? "HQ" : centerCount}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Heads</p>
                  <p className="font-semibold text-slate-800 font-tabular">
                    {proj.accountHeadsCount}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">
                    Treasury
                  </p>
                  <p className="font-semibold text-slate-800 font-tabular">
                    {proj.treasuryAccountsCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                {proj.isActive && (
                  <Button size="sm" variant="ghost" asChild className="h-8">
                    <Link href={href}>
                      Open
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => {
                    setEditingProject(proj);
                    setModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                {!proj.isGeneral && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => setConfirmTarget(proj)}
                  >
                    {proj.isActive ? "Archive" : "Activate"}
                  </Button>
                )}
              </div>
            </div>
          );
        }}
      />

      <ProjectFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingProject={editingProject}
        onSuccessMessage={(text) => setFeedback({ type: "success", text })}
      />

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null);
        }}
        destructive={Boolean(confirmTarget?.isActive)}
        loading={isPending}
        title={
          confirmTarget?.isActive
            ? `Archive "${confirmTarget.name}"?`
            : `Activate "${confirmTarget?.name}"?`
        }
        description={
          confirmTarget?.isActive
            ? "Archiving hides this project workspace from navigation menus while preserving all accounting records and audit trails."
            : "Activating restores access to this workspace for all authorized users."
        }
        confirmLabel={
          confirmTarget?.isActive ? "Archive Project" : "Activate Project"
        }
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
}
