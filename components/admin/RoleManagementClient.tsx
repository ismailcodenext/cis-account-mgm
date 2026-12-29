"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import {
  createRoleAction,
  deleteRoleAction,
  updateRoleAction,
} from "@/actions/role.actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { RolePermissionMatrix } from "@/components/admin/RolePermissionMatrix";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SerializedRoleRow } from "@/types";

interface RoleManagementClientProps {
  roles: SerializedRoleRow[];
  canCreate: boolean;
  canEdit: boolean;
  canManage: boolean;
}

export function RoleManagementClient({
  roles,
  canCreate,
  canEdit,
  canManage,
}: RoleManagementClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [mode, setMode] = useState<"edit" | "create">("edit");
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    roles[0]?.id ?? ""
  );

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0];

  const [name, setName] = useState(selectedRole?.name ?? "");
  const [description, setDescription] = useState(
    selectedRole?.description ?? ""
  );
  const [hasAllProjectsAccess, setHasAllProjectsAccess] = useState(
    selectedRole?.hasAllProjectsAccess ?? false
  );
  const [permissionKeys, setPermissionKeys] = useState<string[]>(
    selectedRole?.permissionKeys ?? []
  );

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SerializedRoleRow | null>(
    null
  );

  const selectRoleForEdit = (role: SerializedRoleRow) => {
    setMode("edit");
    setSelectedRoleId(role.id);
    setName(role.name);
    setDescription(role.description ?? "");
    setHasAllProjectsAccess(role.hasAllProjectsAccess);
    setPermissionKeys([...role.permissionKeys]);
    setFeedback(null);
  };

  const startCreateNew = () => {
    setMode("create");
    setSelectedRoleId("");
    setName("");
    setDescription("");
    setHasAllProjectsAccess(false);
    setPermissionKeys(["dashboard.view"]);
    setFeedback(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createRoleAction({
              name,
              description,
              hasAllProjectsAccess,
              permissionKeys,
            })
          : await updateRoleAction({
              id: selectedRoleId,
              name,
              description,
              hasAllProjectsAccess,
              permissionKeys,
            });

      if (!result.success) {
        setFeedback({ type: "error", text: result.error ?? "Failed to save role." });
        return;
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Role saved successfully.",
      });
      if (mode === "create" && result.data?.id) {
        setMode("edit");
        setSelectedRoleId(result.data.id);
      }
      router.refresh();
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteRoleAction(deleteTarget.id);
      setDeleteTarget(null);
      if (!result.success) {
        setFeedback({ type: "error", text: result.error ?? "Delete failed." });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Role deleted.",
      });
      const fallback = roles.find((r) => r.id !== deleteTarget.id);
      if (fallback) selectRoleForEdit(fallback);
      router.refresh();
    });
  };

  const readOnly = mode === "create" ? !canCreate : !canEdit;

  return (
    <div>
      <PageHeader
        title="Roles & Permissions"
        description="Configure RBAC roles and granular Module × Action permission matrices across workspaces."
        badge="Role Governance"
        badgeVariant="emerald"
        actions={
          canCreate ? (
            <Button onClick={startCreateNew}>
              <Plus className="h-4 w-4" />
              Create Custom Role
            </Button>
          ) : null
        }
      />

      {feedback && (
        <div
          className={`mb-5 flex items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Role Directory */}
        <div className="lg:col-span-4 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Configured Roles ({roles.length})
            </h2>
          </div>

          {roles.map((role) => {
            const isSelected = mode === "edit" && role.id === selectedRoleId;
            return (
              <div
                key={role.id}
                onClick={() => selectRoleForEdit(role)}
                className={`rounded-xl border p-4 transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? "border-[#0062FF] bg-white shadow-sm ring-1 ring-[#0062FF]/15"
                    : "border-slate-200 bg-white/80 hover:border-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className={`h-4 w-4 ${
                          isSelected ? "text-[#0062FF]" : "text-slate-400"
                        }`}
                      />
                      <span className="font-semibold text-sm text-slate-900">
                        {role.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                      {role.description || "No description provided."}
                    </p>
                  </div>
                  {role.isSystem && (
                    <Badge variant="secondary" className="shrink-0 gap-1">
                      <Lock className="h-2.5 w-2.5" />
                      System
                    </Badge>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {role.usersCount} user(s)
                    </span>
                    <span>{role.permissionKeys.length} perms</span>
                  </div>
                  {role.hasAllProjectsAccess && (
                    <Badge variant="emerald" className="text-[10px] py-0 gap-1">
                      <Globe className="h-2.5 w-2.5" />
                      All Workspaces
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Role Editor & Permission Matrix */}
        <div className="lg:col-span-8 min-w-0">
          <Card>
            <CardHeader className="border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {mode === "create"
                      ? "Create Custom RBAC Role"
                      : `Configure Role: ${selectedRole?.name ?? ""}`}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {mode === "create"
                      ? "Define a tailored role for specialized CIS program or donor audit teams."
                      : selectedRole?.isSystem
                      ? "Canonical system role — protected from deletion; permissions can be governed carefully."
                      : "Custom role — editable and deletable when no users are assigned."}
                  </CardDescription>
                </div>

                {mode === "edit" &&
                  selectedRole &&
                  !selectedRole.isSystem &&
                  canManage && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => setDeleteTarget(selectedRole)}
                      disabled={isPending}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Role
                    </Button>
                  )}
              </div>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleSave} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="role-name">Role Name *</Label>
                    <Input
                      id="role-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Donor Compliance Reviewer"
                      disabled={readOnly || isPending}
                      required
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
                    <div>
                      <Label className="text-xs font-semibold text-slate-800">
                        All Workspaces Access
                      </Label>
                      <p className="text-[11px] text-slate-500">
                        Automatically grants access to GENERAL and all active
                        projects.
                      </p>
                    </div>
                    <Switch
                      checked={hasAllProjectsAccess}
                      onCheckedChange={setHasAllProjectsAccess}
                      disabled={
                        readOnly ||
                        !canManage ||
                        isPending ||
                        (mode === "edit" && selectedRole?.slug === "admin")
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="role-desc">Role Description</Label>
                  <Textarea
                    id="role-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain the maker/checker authority and reporting scope of this role."
                    disabled={readOnly || isPending}
                  />
                </div>

                <RolePermissionMatrix
                  selectedKeys={permissionKeys}
                  onChange={setPermissionKeys}
                  disabled={readOnly || isPending}
                />

                {!readOnly && (
                  <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                    {mode === "create" && roles[0] && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => selectRoleForEdit(roles[0])}
                        disabled={isPending}
                      >
                        Cancel
                      </Button>
                    )}
                    <Button type="submit" disabled={isPending}>
                      {isPending ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Saving Role...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          {mode === "create" ? "Create Role" : "Save Permissions"}
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        destructive
        loading={isPending}
        title={`Delete custom role "${deleteTarget?.name}"?`}
        description="This action permanently deletes the custom role and its permission mappings."
        confirmLabel="Delete Role"
        onConfirm={handleDelete}
      />
    </div>
  );
}
