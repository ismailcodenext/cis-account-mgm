"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  Loader2,
  ShieldCheck,
  UserCog,
  UserPlus,
} from "lucide-react";
import { createUserAction, updateUserAction } from "@/actions/user.actions";
import {
  Dialog,
  DialogBody,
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
import { cn } from "@/lib/utils";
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

const WORKSPACE_SUBTITLES: Record<string, string> = {
  GENERAL: "Consolidated Hub",
  NPF: "Primary Healthcare Program",
  DANISH_TV: "Media & Health Grant",
  DFAT: "Maternal & Livelihood Aid",
};

function getWorkspaceDisplay(ws: WorkspaceSummary): {
  code: string;
  subtitle: string;
} {
  return {
    code: ws.code.replace(/_/g, " "),
    subtitle: WORKSPACE_SUBTITLES[ws.code] ?? ws.name,
  };
}

const FIELD_INPUT_CLASS =
  "h-9 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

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
        roleId:
          roles.find((r) => r.slug === "project-accountant")?.id ??
          roles[0]?.id ??
          "",
        isActive: true,
        mustChangePassword: false,
        projectIds: [],
      });
    }
  }, [open, editingUser, reset, roles]);

  const selectedRoleId = watch("roleId");
  const selectedProjectIds = watch("projectIds");
  const passwordValue = watch("password");
  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const hasAllProjects = selectedRole?.hasAllProjectsAccess ?? false;
  const canEditWorkspaces =
    !isPending && !hasAllProjects && !(isEditing && !canManage);
  const allWorkspacesSelected =
    workspaces.length > 0 && selectedProjectIds.length >= workspaces.length;

  const toggleProject = (projectId: string, checked: boolean) => {
    const current = new Set(selectedProjectIds);
    if (checked) {
      current.add(projectId);
    } else {
      current.delete(projectId);
    }
    setValue("projectIds", Array.from(current), { shouldDirty: true });
  };

  const handleToggleAllWorkspaces = () => {
    if (!canEditWorkspaces) return;
    setValue(
      "projectIds",
      allWorkspacesSelected ? [] : workspaces.map((w) => w.id),
      { shouldDirty: true }
    );
  };

  const onSubmit = (values: FormValues) => {
    setServerError(null);

    if (!isEditing && (!values.password || values.password.length < 8)) {
      setServerError(
        "Password must be at least 8 characters when creating a user."
      );
      return;
    }

    if (
      isEditing &&
      values.password &&
      values.password.length > 0 &&
      values.password.length < 8
    ) {
      setServerError("Reset password must be at least 8 characters.");
      return;
    }

    startTransition(async () => {
      const result =
        isEditing && editingUser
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
      <DialogContent className="sm:max-w-[660px]">
        <DialogHeader
          icon={
            isEditing ? (
              <UserCog className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )
          }
          className="py-3"
        >
          <DialogTitle>
            {isEditing ? `Edit User — ${editingUser?.name}` : "Create New User"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update profile details, role assignment, and workspace access."
              : "Configure account credentials, role, and workspace access."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="space-y-3 py-3.5">
            {serverError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            {/* Section 1: Credentials & Profile (3 compact 2-column rows) */}
            <div className="grid grid-cols-1 gap-x-3.5 gap-y-2.5 sm:grid-cols-2">
              <div>
                <Label
                  htmlFor="user-name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Full Name *
                </Label>
                <Input
                  id="user-name"
                  placeholder="e.g., Kamrul Hasan"
                  disabled={isPending}
                  className={FIELD_INPUT_CLASS}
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
                  htmlFor="user-designation"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Designation
                </Label>
                <Input
                  id="user-designation"
                  placeholder="e.g., Project Accountant (NPF)"
                  disabled={isPending}
                  className={FIELD_INPUT_CLASS}
                  {...register("designation")}
                />
              </div>

              <div>
                <Label
                  htmlFor="user-email"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Official Email *
                </Label>
                <Input
                  id="user-email"
                  type="email"
                  placeholder="name@cis-bd.org"
                  disabled={isPending}
                  className={FIELD_INPUT_CLASS}
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <Label
                  htmlFor="user-username"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Username *
                </Label>
                <Input
                  id="user-username"
                  placeholder="e.g., npf.accountant"
                  disabled={isPending}
                  className={FIELD_INPUT_CLASS}
                  {...register("username")}
                />
                {errors.username && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div>
                <Label
                  htmlFor="user-phone"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Phone Number
                </Label>
                <Input
                  id="user-phone"
                  placeholder="+880 17XX-XXXXXX"
                  disabled={isPending}
                  className={FIELD_INPUT_CLASS}
                  {...register("phone")}
                />
              </div>

              <div>
                <Label
                  htmlFor="user-password"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  {isEditing
                    ? "Reset Password (optional)"
                    : "Initial Password *"}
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
                  className={FIELD_INPUT_CLASS}
                  {...register("password")}
                />
              </div>
            </div>

            {/* Section 2: Role + Compact Account Controls */}
            <div className="grid grid-cols-1 gap-x-3.5 gap-y-2.5 sm:grid-cols-2 sm:items-start">
              <div>
                <Label className="mb-1 block text-xs font-semibold text-slate-700">
                  Assigned RBAC Role *
                </Label>
                <Controller
                  control={control}
                  name="roleId"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isPending}
                    >
                      <SelectTrigger className="h-9 rounded-lg border-slate-200/90 bg-white text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15">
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
                {errors.roleId ? (
                  <p className="mt-1 text-[11px] text-red-600">
                    {errors.roleId.message}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {hasAllProjects
                      ? "Includes unrestricted access across all active workspaces."
                      : "Permissions apply only to selected workspaces below."}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-tight text-slate-800">
                      Account Active
                    </p>
                    <p className="text-[11px] leading-tight text-slate-500">
                      {isEditingSelf
                        ? "Current account protected"
                        : "Active session access"}
                    </p>
                  </div>
                  <Controller
                    control={control}
                    name="isActive"
                    render={({ field }) => (
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={
                          isPending ||
                          isEditingSelf ||
                          (isEditing && !canManage)
                        }
                      />
                    )}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-tight text-slate-800">
                      Force Password Change
                    </p>
                    <p className="text-[11px] leading-tight text-slate-500">
                      Prompt on next sign-in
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

            {/* Section 3: Compact Workspace Access Scope */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Workspace Access Scope
                </span>

                {hasAllProjects ? (
                  <Badge
                    variant="emerald"
                    className="gap-1 px-2 py-0.5 text-[10px]"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    All via Role
                  </Badge>
                ) : canEditWorkspaces ? (
                  <button
                    type="button"
                    onClick={handleToggleAllWorkspaces}
                    className="text-[11px] font-semibold text-[#0B46B8] transition-colors hover:text-[#1668E8] cursor-pointer"
                  >
                    {allWorkspacesSelected ? "Clear All" : "Select All"}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Select authorized workspaces
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {workspaces.map((ws) => {
                  const isChecked =
                    hasAllProjects || selectedProjectIds.includes(ws.id);
                  const display = getWorkspaceDisplay(ws);

                  return (
                    <label
                      key={ws.id}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-all",
                        isChecked
                          ? "border-blue-500 bg-blue-50/60 ring-1 ring-blue-500/20"
                          : "border-slate-200/90 bg-white",
                        canEditWorkspaces
                          ? "cursor-pointer hover:border-blue-300"
                          : "cursor-not-allowed opacity-75"
                      )}
                    >
                      <Checkbox
                        checked={isChecked}
                        disabled={!canEditWorkspaces}
                        onCheckedChange={(checked) =>
                          toggleProject(ws.id, Boolean(checked))
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold tracking-tight text-slate-900 whitespace-nowrap">
                            {display.code}
                          </span>
                          {ws.isGeneral && (
                            <Badge
                              variant="amber"
                              className="px-1.5 py-0 text-[10px] leading-4"
                            >
                              Central
                            </Badge>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-500">
                          {display.subtitle}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </DialogBody>

          <DialogFooter className="py-2.5 sm:justify-between">
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              {isEditing && passwordValue && passwordValue.length > 0
                ? "Resetting password revokes all active sessions."
                : "* Required fields"}
            </span>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant="outline"
                className="h-9 px-4"
                onClick={() => onOpenChange(false)}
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
                ) : isEditing ? (
                  "Save Changes"
                ) : (
                  "Create User"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
