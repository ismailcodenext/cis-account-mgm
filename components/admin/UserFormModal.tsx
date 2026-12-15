"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { createUserAction, updateUserAction } from "@/actions/user.actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import type { SerializedUserRow, WorkspaceSummary } from "@/types";

interface RoleOption {
  id: string;
  name: string;
  slug: string;
  hasAllProjectsAccess: boolean;
}

interface UserFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingUser: SerializedUserRow | null;
  currentUserId: string;
  roles: RoleOption[];
  workspaces: WorkspaceSummary[];
  canManage: boolean;
  onSuccessMessage: (msg: string) => void;
}

const formSchema = z.object({
  name: z.string().trim().min(2, "Full name is required."),
  email: z.string().trim().email("Valid email address is required."),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .regex(
      /^[a-z0-9._-]+$/i,
      "Only letters, numbers, dots, underscores, or hyphens allowed."
    ),
  password: z.string().optional(),
  phone: z.string().optional(),
  designation: z.string().optional(),
  roleId: z.string().min(1, "Select a role."),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  projectIds: z.array(z.string()),
});

type FormValues = z.infer<typeof formSchema>;

export function UserFormModal({
  open,
  onOpenChange,
  editingUser,
  currentUserId,
  roles,
  workspaces,
  canManage,
  onSuccessMessage,
}: UserFormModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const isEditing = Boolean(editingUser);
  const isEditingSelf = editingUser?.id === currentUserId;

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
      name: "",
      email: "",
      username: "",
      password: "",
      phone: "",
      designation: "",
      roleId: roles[0]?.id ?? "",
      isActive: true,
      mustChangePassword: false,
      projectIds: [],
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (editingUser) {
      reset({
        name: editingUser.name,
        email: editingUser.email,
        username: editingUser.username,
        password: "",
        phone: editingUser.phone ?? "",
        designation: editingUser.designation ?? "",
        roleId: editingUser.roleId,
        isActive: editingUser.isActive,
        mustChangePassword: editingUser.mustChangePassword,
        projectIds: editingUser.projectIds,
      });
    } else {
      reset({
        name: "",
        email: "",
        username: "",
        password: "",
        phone: "",
        designation: "",
        roleId: roles.find((r) => r.slug === "project-accountant")?.id ?? roles[0]?.id ?? "",
        isActive: true,
        mustChangePassword: false,
        projectIds: [],
      });
    }
  }, [open, editingUser, reset, roles]);

  const selectedRoleId = watch("roleId");
  const selectedProjectIds = watch("projectIds");
  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const hasAllProjects = selectedRole?.hasAllProjectsAccess ?? false;

  const toggleProject = (projectId: string, checked: boolean) => {
    const current = new Set(selectedProjectIds);
    if (checked) {
      current.add(projectId);
    } else {
      current.delete(projectId);
    }
    setValue("projectIds", Array.from(current), { shouldDirty: true });
  };

  const onSubmit = (values: FormValues) => {
    setServerError(null);

    if (!isEditing && (!values.password || values.password.length < 8)) {
      setServerError("Password must be at least 8 characters when creating a user.");
      return;
    }

    if (isEditing && values.password && values.password.length > 0 && values.password.length < 8) {
      setServerError("Reset password must be at least 8 characters.");
      return;
    }

    startTransition(async () => {
      const result = isEditing && editingUser
        ? await updateUserAction({
            id: editingUser.id,
            name: values.name,
            email: values.email,
            username: values.username.toLowerCase(),
            newPassword: values.password || "",
            phone: values.phone || "",
            designation: values.designation || "",
            roleId: values.roleId,
            isActive: values.isActive,
            mustChangePassword: values.mustChangePassword,
            projectIds: hasAllProjects
              ? workspaces.map((w) => w.id)
              : values.projectIds,
          })
        : await createUserAction({
            name: values.name,
            email: values.email,
            username: values.username.toLowerCase(),
            password: values.password ?? "",
            phone: values.phone || "",
            designation: values.designation || "",
            roleId: values.roleId,
            isActive: values.isActive,
            mustChangePassword: values.mustChangePassword,
            projectIds: hasAllProjects
              ? workspaces.map((w) => w.id)
              : values.projectIds,
          });

      if (!result.success) {
        setServerError(result.error ?? "Failed to save user.");
        return;
      }

      onSuccessMessage(result.message ?? "User saved successfully.");
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 max-h-[90dvh] w-[calc(100vw-2rem)] sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-slate-100 bg-white px-5 py-4 pr-11 sm:px-6">
          <DialogTitle>
            {isEditing ? `Edit User — ${editingUser?.name}` : "Create New User"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update profile details, role assignment, workspace isolation scope, or reset password."
              : "Provision a new CIS user account with role permissions and allowed project workspaces."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto space-y-5 px-5 py-4 sm:px-6">
          {serverError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="user-name">Full Name *</Label>
              <Input
                id="user-name"
                placeholder="e.g., Kamrul Hasan"
                disabled={isPending}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-red-600">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-designation">Designation</Label>
              <Input
                id="user-designation"
                placeholder="e.g., Project Accountant (NPF)"
                disabled={isPending}
                {...register("designation")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-email">Official Email *</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="name@cis-bd.org"
                disabled={isPending}
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-username">Username *</Label>
              <Input
                id="user-username"
                placeholder="e.g., npf.accountant"
                disabled={isPending}
                {...register("username")}
              />
              {errors.username && (
                <p className="text-xs text-red-600">{errors.username.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-phone">Phone Number</Label>
              <Input
                id="user-phone"
                placeholder="+880 17XX-XXXXXX"
                disabled={isPending}
                {...register("phone")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-password">
                {isEditing ? "Reset Password (optional)" : "Initial Password *"}
              </Label>
              <Input
                id="user-password"
                type="password"
                placeholder={
                  isEditing
                    ? "Leave blank to keep existing"
                    : "Minimum 8 characters"
                }
                disabled={isPending}
                {...register("password")}
              />
              {isEditing && (
                <p className="text-[11px] text-slate-500">
                  Setting a new password immediately revokes all active sessions.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <Label>Assigned RBAC Role *</Label>
              <Controller
                control={control}
                name="roleId"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isPending}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                          {r.hasAllProjectsAccess ? " (All Workspaces)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.roleId && (
                <p className="text-xs text-red-600">{errors.roleId.message}</p>
              )}
            </div>

            <div className="flex flex-col justify-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-semibold text-slate-800">
                    Account Active
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    {isEditingSelf
                      ? "Cannot deactivate your own account."
                      : "Deactivating terminates all DB sessions."}
                  </p>
                </div>
                <Controller
                  control={control}
                  name="isActive"
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isPending || isEditingSelf || (isEditing && !canManage)}
                    />
                  )}
                />
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                <div>
                  <Label className="text-xs font-semibold text-slate-800">
                    Force Password Change
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    Require password update at next sign-in.
                  </p>
                </div>
                <Controller
                  control={control}
                  name="mustChangePassword"
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isPending}
                    />
                  )}
                />
              </div>
            </div>
          </div>

          {/* Workspace Access Assignment */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Workspace &amp; Project Access Scope
                </h4>
                <p className="text-xs text-slate-500">
                  Users can only access checked workspaces; all others return HTTP
                  403 Forbidden.
                </p>
              </div>
              {hasAllProjects && (
                <Badge variant="emerald" className="gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  Auto-All via Role
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {workspaces.map((ws) => {
                const isChecked =
                  hasAllProjects || selectedProjectIds.includes(ws.id);
                return (
                  <label
                    key={ws.id}
                    className={`flex items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                      isChecked
                        ? "border-slate-900/30 bg-white"
                        : "border-slate-200 bg-white/60"
                    } ${
                      hasAllProjects || (isEditing && !canManage)
                        ? "opacity-75 cursor-not-allowed"
                        : "cursor-pointer hover:border-slate-400"
                    }`}
                  >
                    <Checkbox
                      checked={isChecked}
                      disabled={isPending || hasAllProjects || (isEditing && !canManage)}
                      onCheckedChange={(checked) =>
                        toggleProject(ws.id, Boolean(checked))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {ws.code}
                        </span>
                        {ws.isGeneral && (
                          <Badge variant="amber" className="text-[10px] py-0">
                            Central
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {ws.name}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          </div>

          <DialogFooter className="shrink-0 border-t border-slate-100 bg-slate-50/75 px-5 py-3.5 sm:px-6">
            <Button
              type="button"
              variant="outline"
              className="min-h-[40px] sm:min-h-[36px]"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="min-h-[40px] sm:min-h-[36px]"
              disabled={isPending}
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Create User"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
