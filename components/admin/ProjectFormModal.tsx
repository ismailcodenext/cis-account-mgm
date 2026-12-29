"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, FolderKanban, Loader2 } from "lucide-react";
import {
  createProjectAction,
  updateProjectAction,
} from "@/actions/project.actions";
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
import { Textarea } from "@/components/ui/textarea";
import { slugify } from "@/lib/utils";
import type { SerializedProjectRow } from "@/types";

interface ProjectFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingProject: SerializedProjectRow | null;
  onSuccessMessage: (msg: string) => void;
}

const formSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Project code must be at least 2 characters.")
    .max(32, "Maximum 32 characters.")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "Only letters, numbers, underscores, or hyphens allowed."
    ),
  slug: z.string().trim().max(60).optional(),
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(120, "Maximum 120 characters."),
  donorName: z.string().trim().max(160).optional(),
  centersCount: z
    .string()
    .trim()
    .regex(/^\d*$/, "Enter a whole number."),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

const FIELD_CLASS =
  "h-9 rounded-lg border-slate-200/90 bg-white text-sm focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/15";

export function ProjectFormModal({
  open,
  onOpenChange,
  editingProject,
  onSuccessMessage,
}: ProjectFormModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);

  const isEditing = Boolean(editingProject);
  const isGeneral = Boolean(editingProject?.isGeneral);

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
      slug: "",
      name: "",
      donorName: "",
      centersCount: "1",
      description: "",
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    setSlugTouched(false);
    if (editingProject) {
      reset({
        code: editingProject.code,
        slug: editingProject.slug,
        name: editingProject.name,
        donorName: editingProject.donorName ?? "",
        centersCount: String(editingProject.centersCount),
        description: editingProject.description ?? "",
        isActive: editingProject.isActive,
      });
    } else {
      reset({
        code: "",
        slug: "",
        name: "",
        donorName: "",
        centersCount: "1",
        description: "",
        isActive: true,
      });
    }
  }, [open, editingProject, reset]);

  const watchedName = watch("name");
  useEffect(() => {
    if (isEditing || slugTouched) return;
    setValue("slug", slugify(watchedName || ""));
  }, [watchedName, isEditing, slugTouched, setValue]);

  const onSubmit = (values: FormValues) => {
    setServerError(null);
    const parsedCenters = values.centersCount
      ? Number.parseInt(values.centersCount, 10)
      : 0;

    startTransition(async () => {
      const result =
        isEditing && editingProject
          ? await updateProjectAction({
              id: editingProject.id,
              code: values.code.toUpperCase(),
              name: values.name,
              donorName: values.donorName ?? "",
              centersCount: parsedCenters,
              description: values.description ?? "",
              isActive: isGeneral ? true : values.isActive,
            })
          : await createProjectAction({
              code: values.code.toUpperCase(),
              slug: values.slug ?? "",
              name: values.name,
              donorName: values.donorName ?? "",
              centersCount: parsedCenters,
              description: values.description ?? "",
            });

      if (!result.success) {
        setServerError(result.error ?? "Failed to save project workspace.");
        return;
      }

      onSuccessMessage(result.message ?? "Project workspace saved.");
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader icon={<FolderKanban className="h-4 w-4" />}>
          <DialogTitle>
            {isEditing
              ? `Edit Workspace — ${editingProject?.name}`
              : "Create Project Workspace"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update donor details, active centers count, and workspace metadata."
              : "Provision a new isolated project workspace with starter Chart of Accounts and Treasury Accounts."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogBody className="space-y-3.5 py-4">
            {serverError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-x-3.5 gap-y-3 sm:grid-cols-2">
              <div>
                <Label
                  htmlFor="project-name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Project Name *
                </Label>
                <Input
                  id="project-name"
                  placeholder="e.g., Camp 16 Rohingya"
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
                  htmlFor="project-code"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Workspace Code *
                </Label>
                <Input
                  id="project-code"
                  placeholder="e.g., CAMP_16_ROHINGYA"
                  disabled={isPending || isGeneral}
                  className={`${FIELD_CLASS} uppercase font-mono`}
                  {...register("code")}
                />
                {errors.code && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {errors.code.message}
                  </p>
                )}
              </div>

              <div>
                <Label
                  htmlFor="project-slug"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  URL Slug {!isEditing && "*"}
                </Label>
                <Input
                  id="project-slug"
                  placeholder="e.g., camp-16-rohingya"
                  disabled={isPending || isEditing}
                  className={`${FIELD_CLASS} font-mono`}
                  {...register("slug", {
                    onChange: () => setSlugTouched(true),
                  })}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Route: {isGeneral ? "/general" : `/projects/${watch("slug") || "slug"}`}
                </p>
              </div>

              <div>
                <Label
                  htmlFor="project-centers"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Field / Health Centers Count
                </Label>
                <Input
                  id="project-centers"
                  type="number"
                  min={0}
                  max={500}
                  disabled={isPending}
                  className={`${FIELD_CLASS} font-tabular`}
                  {...register("centersCount")}
                />
                {errors.centersCount && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {errors.centersCount.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <Label
                  htmlFor="project-donor"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Donor / Funding Agency
                </Label>
                <Input
                  id="project-donor"
                  placeholder="e.g., UNHCR / Foreign Aid Grant Program"
                  disabled={isPending}
                  className={FIELD_CLASS}
                  {...register("donorName")}
                />
              </div>

              <div className="sm:col-span-2">
                <Label
                  htmlFor="project-description"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Program Description
                </Label>
                <Textarea
                  id="project-description"
                  rows={2}
                  placeholder="Scope, grant purpose, and operational area..."
                  disabled={isPending}
                  className="rounded-lg border-slate-200/90 bg-white text-sm"
                  {...register("description")}
                />
              </div>
            </div>

            {isEditing && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Workspace Active
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {isGeneral
                      ? "Central GENERAL workspace is protected and always active."
                      : "Archived workspaces are hidden from navigation while retaining history."}
                  </p>
                </div>
                <Controller
                  control={control}
                  name="isActive"
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={isPending || isGeneral}
                    />
                  )}
                />
              </div>
            )}
          </DialogBody>

          <DialogFooter className="sm:justify-between">
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              * Starter Chart of Accounts &amp; Treasury accounts are provisioned automatically.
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
                  "Create Project"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
