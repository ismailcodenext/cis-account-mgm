"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CheckCircle2,
  LogOut,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
  UserCheck,
  UserX,
  AlertCircle,
} from "lucide-react";
import {
  forceLogoutUserAction,
  toggleUserStatusAction,
} from "@/actions/user.actions";
import { DataTable } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { UserFormModal } from "@/components/admin/UserFormModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime, getInitials } from "@/lib/utils";
import type { SerializedUserRow, WorkspaceSummary } from "@/types";

interface RoleOption {
  id: string;
  name: string;
  slug: string;
  hasAllProjectsAccess: boolean;
}

interface UserManagementClientProps {
  currentUserId: string;
  users: SerializedUserRow[];
  roles: RoleOption[];
  workspaces: WorkspaceSummary[];
  canCreate: boolean;
  canEdit: boolean;
  canManage: boolean;
}

export function UserManagementClient({
  currentUserId,
  users,
  roles,
  workspaces,
  canCreate,
  canEdit,
  canManage,
}: UserManagementClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SerializedUserRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    type: "toggle" | "logout";
    user: SerializedUserRow | null;
  }>({ open: false, type: "toggle", user: null });

  const filteredUsers = useMemo(() => {
    const now = Date.now();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.roleId !== roleFilter) return false;
      const isLocked = Boolean(
        u.lockedUntil && new Date(u.lockedUntil).getTime() > now
      );
      if (statusFilter === "ACTIVE" && !u.isActive) return false;
      if (statusFilter === "INACTIVE" && u.isActive) return false;
      if (statusFilter === "LOCKED" && !isLocked) return false;
      return true;
    });
  }, [users, roleFilter, statusFilter]);

  const activeCount = users.filter((u) => u.isActive).length;
  const totalSessions = users.reduce((sum, u) => sum + u.activeSessionsCount, 0);

  const handleConfirmAction = () => {
    const target = confirmState.user;
    if (!target) return;

    startTransition(async () => {
      const result =
        confirmState.type === "toggle"
          ? await toggleUserStatusAction(target.id, !target.isActive)
          : await forceLogoutUserAction(target.id);

      setConfirmState({ open: false, type: "toggle", user: null });

      if (!result.success) {
        setFeedback({ type: "error", text: result.error ?? "Action failed." });
        return;
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Action completed.",
      });
      router.refresh();
    });
  };

  const columns = useMemo<ColumnDef<SerializedUserRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: "User",
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = u.id === currentUserId;
          return (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-semibold text-white">
                {getInitials(u.name)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-900 truncate">
                    {u.name}
                  </span>
                  {isSelf && (
                    <Badge variant="blue" className="text-[10px] py-0">
                      You
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-500 truncate">
                  {u.email} · @{u.username}
                </p>
                {u.designation && (
                  <p className="text-[11px] text-slate-400 truncate">
                    {u.designation}
                  </p>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "roleName",
        header: "Role",
        cell: ({ row }) => (
          <div className="space-y-1">
            <Badge
              variant={
                row.original.roleSlug === "admin"
                  ? "default"
                  : row.original.roleSlug === "external-auditor"
                  ? "indigo"
                  : "secondary"
              }
            >
              {row.original.roleName}
            </Badge>
          </div>
        ),
      },
      {
        id: "workspaces",
        header: "Workspace Access",
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          if (u.roleHasAllProjectsAccess) {
            return <Badge variant="emerald">All Workspaces</Badge>;
          }
          if (u.projectCodes.length === 0) {
            return (
              <span className="text-xs text-red-600 font-medium">
                None assigned
              </span>
            );
          }
          return (
            <div className="flex flex-wrap gap-1 max-w-[200px]">
              {u.projectCodes.map((code) => (
                <Badge key={code} variant="outline" className="text-[11px]">
                  {code}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "isActive",
        header: "Status & Sessions",
        cell: ({ row }) => {
          const u = row.original;
          const isLocked = Boolean(
            u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now()
          );
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                {u.isActive ? (
                  <Badge variant="emerald" className="gap-1">
                    <UserCheck className="h-3 w-3" />
                    Active
                  </Badge>
                ) : (
                  <Badge variant="red" className="gap-1">
                    <UserX className="h-3 w-3" />
                    Inactive
                  </Badge>
                )}
                {isLocked && (
                  <Badge variant="amber" className="gap-1">
                    <ShieldAlert className="h-3 w-3" />
                    Locked
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {u.activeSessionsCount} live session(s)
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Login",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600">
            {formatDateTime(row.original.lastLoginAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = u.id === currentUserId;
          return (
            <div className="flex items-center gap-1.5">
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingUser(u);
                    setModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
              {canManage && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isSelf && u.isActive}
                    title={
                      isSelf && u.isActive
                        ? "Cannot deactivate your own account"
                        : u.isActive
                        ? "Deactivate & revoke all sessions"
                        : "Activate user"
                    }
                    className={
                      u.isActive
                        ? "text-red-600 hover:text-red-700 hover:bg-red-50"
                        : "text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
                    }
                    onClick={() =>
                      setConfirmState({ open: true, type: "toggle", user: u })
                    }
                  >
                    <Power className="h-3.5 w-3.5" />
                    {u.isActive ? "Deactivate" : "Activate"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={u.activeSessionsCount === 0}
                    title="Force logout all active sessions"
                    onClick={() =>
                      setConfirmState({ open: true, type: "logout", user: u })
                    }
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [canEdit, canManage, currentUserId]
  );

  return (
    <div>
      <PageHeader
        title="User Management"
        description="Create accounts, assign RBAC roles, enforce multi-project isolation, and instantly revoke active sessions."
        badge="Active Directory"
        badgeVariant="emerald"
        actions={
          canCreate ? (
            <Button
              onClick={() => {
                setEditingUser(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New User
            </Button>
          ) : null
        }
      />

      {/* Quick Live Metrics */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Registered Users
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-tabular">
            {users.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {activeCount} active · {users.length - activeCount} inactive
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Active DB Sessions
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 font-tabular">
            {totalSessions}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Encrypted server-verified sessions
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Protected Workspaces
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-tabular">
            {workspaces.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {workspaces.map((w) => w.code).join(" · ")}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-4 flex items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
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
            className="text-xs underline cursor-pointer"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <DataTable
        columns={columns}
        data={filteredUsers}
        searchPlaceholder="Search by name, email, username, or designation..."
        renderMobileCard={(u) => {
          const isSelf = u.id === currentUserId;
          const isLocked = Boolean(
            u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now()
          );
          return (
            <div className="space-y-3">
              {/* Top Row: Avatar, Identity & Status */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-semibold text-white">
                    {getInitials(u.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm text-slate-950 truncate">
                        {u.name}
                      </span>
                      {isSelf && (
                        <Badge variant="blue" className="text-[10px] py-0">
                          You
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {u.email}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      @{u.username}
                      {u.designation ? ` · ${u.designation}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {u.isActive ? (
                    <Badge variant="emerald" className="gap-1">
                      <UserCheck className="h-3 w-3" />
                      Active
                    </Badge>
                  ) : (
                    <Badge variant="red" className="gap-1">
                      <UserX className="h-3 w-3" />
                      Inactive
                    </Badge>
                  )}
                  {isLocked && (
                    <Badge variant="amber" className="gap-1">
                      <ShieldAlert className="h-3 w-3" />
                      Locked
                    </Badge>
                  )}
                </div>
              </div>

              {/* Role, Workspaces & Sessions */}
              <div className="space-y-2 border-t border-slate-100 pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge
                    variant={
                      u.roleSlug === "admin"
                        ? "default"
                        : u.roleSlug === "external-auditor"
                          ? "indigo"
                          : "secondary"
                    }
                  >
                    {u.roleName}
                  </Badge>
                  <span className="text-[11px] text-slate-500">
                    {u.activeSessionsCount} session(s) ·{" "}
                    {formatDateTime(u.lastLoginAt)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {u.roleHasAllProjectsAccess ? (
                    <Badge variant="emerald" className="text-[10px]">
                      All Workspaces
                    </Badge>
                  ) : u.projectCodes.length > 0 ? (
                    u.projectCodes.map((code) => (
                      <Badge
                        key={code}
                        variant="outline"
                        className="text-[10px]"
                      >
                        {code}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs font-medium text-red-600">
                      No workspaces assigned
                    </span>
                  )}
                </div>
              </div>

              {/* Full-Width Tactile Action Row */}
              {(canEdit || canManage) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 min-h-[38px] rounded-xl"
                      onClick={() => {
                        setEditingUser(u);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  )}
                  {canManage && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf && u.isActive}
                        className={`flex-1 min-h-[38px] rounded-xl ${
                          u.isActive
                            ? "text-red-600 hover:text-red-700 hover:bg-red-50"
                            : "text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"
                        }`}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            type: "toggle",
                            user: u,
                          })
                        }
                      >
                        <Power className="h-3.5 w-3.5" />
                        {u.isActive ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={u.activeSessionsCount === 0}
                        aria-label="Force logout"
                        className="min-h-[38px] rounded-xl px-3"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            type: "logout",
                            user: u,
                          })
                        }
                      >
                        <LogOut className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        }}
        toolbarExtra={
          <>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-full sm:w-[175px]">
                <SelectValue placeholder="Filter by role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Roles</SelectItem>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[145px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
                <SelectItem value="LOCKED">Locked</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      <UserFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingUser={editingUser}
        currentUserId={currentUserId}
        roles={roles}
        workspaces={workspaces}
        canManage={canManage}
        onSuccessMessage={(msg) => setFeedback({ type: "success", text: msg })}
      />

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(open) =>
          setConfirmState((prev) => ({ ...prev, open }))
        }
        loading={isPending}
        destructive={
          confirmState.type === "logout" ||
          Boolean(confirmState.user?.isActive)
        }
        title={
          confirmState.type === "logout"
            ? `Force Logout ${confirmState.user?.name}?`
            : confirmState.user?.isActive
            ? `Deactivate ${confirmState.user?.name}?`
            : `Activate ${confirmState.user?.name}?`
        }
        description={
          confirmState.type === "logout"
            ? `This will immediately revoke all ${confirmState.user?.activeSessionsCount ?? 0} active session(s) for ${confirmState.user?.email}. They will be signed out on their next request.`
            : confirmState.user?.isActive
            ? `Deactivating ${confirmState.user?.email} immediately revokes all active database sessions and prevents future sign-in until reactivated.`
            : `Reactivating ${confirmState.user?.email} will restore login access and clear any brute-force lockout counters.`
        }
        confirmLabel={
          confirmState.type === "logout"
            ? "Terminate Sessions"
            : confirmState.user?.isActive
            ? "Deactivate & Kill Sessions"
            : "Activate Account"
        }
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
