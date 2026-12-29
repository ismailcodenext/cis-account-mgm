"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { seedProjectAccountingDefaults } from "@/lib/accounting-defaults";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { notifyUsersByPermission, safeNotify } from "@/lib/notifications";
import { AuthGuardError, requireActionPermission } from "@/lib/rbac";
import { slugify } from "@/lib/utils";
import type { ActionResult } from "@/types";

const RESERVED_SLUGS = new Set([
  "general",
  "admin",
  "profile",
  "login",
  "api",
  "projects",
  "new",
]);

const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Project code must be at least 2 characters.")
    .max(32, "Project code cannot exceed 32 characters.")
    .regex(
      /^[A-Z0-9_-]+$/,
      "Project code may only contain uppercase letters, numbers, underscores, or hyphens."
    ),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(60, "Slug cannot exceed 60 characters.")
    .optional()
    .or(z.literal("")),
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(120, "Project name cannot exceed 120 characters."),
  donorName: z
    .string()
    .trim()
    .max(160, "Donor name cannot exceed 160 characters.")
    .optional()
    .or(z.literal("")),
  centersCount: z.coerce
    .number()
    .int("Centers count must be a whole number.")
    .min(0, "Centers count cannot be negative.")
    .max(500, "Centers count cannot exceed 500.")
    .default(0),
  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .or(z.literal("")),
});

const updateProjectSchema = z.object({
  id: z.string().trim().cuid("Invalid project identifier."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Project code must be at least 2 characters.")
    .max(32, "Project code cannot exceed 32 characters.")
    .regex(
      /^[A-Z0-9_-]+$/,
      "Project code may only contain uppercase letters, numbers, underscores, or hyphens."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(120, "Project name cannot exceed 120 characters."),
  donorName: z
    .string()
    .trim()
    .max(160, "Donor name cannot exceed 160 characters.")
    .optional()
    .or(z.literal("")),
  centersCount: z.coerce
    .number()
    .int("Centers count must be a whole number.")
    .min(0, "Centers count cannot be negative.")
    .max(500, "Centers count cannot exceed 500."),
  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean(),
});

const toggleProjectStatusSchema = z.object({
  projectId: z.string().trim().cuid("Invalid project identifier."),
  nextActive: z.boolean(),
});

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[ProjectAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

export async function createProjectAction(
  input: z.infer<typeof createProjectSchema>
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const auth = await requireActionPermission("admin.projects.manage");
    const parsed = createProjectSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const computedSlug = slugify(data.slug || data.name || data.code);

    if (!computedSlug || computedSlug.length < 2) {
      return {
        success: false,
        error: "Unable to generate a valid URL slug from the project name.",
        fieldErrors: { slug: ["Enter a valid lowercase URL slug."] },
      };
    }

    if (RESERVED_SLUGS.has(computedSlug) || data.code === "GENERAL") {
      return {
        success: false,
        error: "This project code or URL slug is reserved by the system.",
        fieldErrors: { slug: ["Choose a different code or URL slug."] },
      };
    }

    const [existingCode, existingSlug] = await Promise.all([
      prisma.project.findUnique({
        where: { code: data.code },
        select: { id: true },
      }),
      prisma.project.findUnique({
        where: { slug: computedSlug },
        select: { id: true },
      }),
    ]);

    if (existingCode) {
      return {
        success: false,
        error: `Project code "${data.code}" is already in use.`,
        fieldErrors: { code: ["Code must be unique."] },
      };
    }

    if (existingSlug) {
      return {
        success: false,
        error: `Project URL slug "${computedSlug}" is already in use.`,
        fieldErrors: { slug: ["URL slug must be unique."] },
      };
    }

    const reqInfo = await getRequestMetadata();

    const created = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          code: data.code,
          slug: computedSlug,
          name: data.name,
          donorName: data.donorName || null,
          centersCount: data.centersCount,
          description: data.description || null,
          isGeneral: false,
          isActive: true,
        },
        select: {
          id: true,
          code: true,
          slug: true,
          name: true,
        },
      });

      const seededDefaults = await seedProjectAccountingDefaults(tx, {
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        isGeneral: false,
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: project.id,
          action: "PROJECT_CREATED",
          entityType: "Project",
          entityId: project.id,
          metadata: {
            code: project.code,
            slug: project.slug,
            name: project.name,
            donorName: data.donorName || null,
            centersCount: data.centersCount,
            seededAccountHeads: seededDefaults.headsCreatedOrVerified,
            seededTreasuryAccounts: seededDefaults.treasuryCreatedOrVerified,
          },
          reqInfo,
        },
        tx
      );

      return project;
    });

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "admin.projects.manage",
        projectId: created.id,
        title: "New Project Workspace Created",
        message: `${auth.user.name} created project "${created.name}" (${created.code}) with starter Chart of Accounts and Treasury Accounts.`,
        category: "ADMIN",
        severity: "SUCCESS",
        actionUrl: `/projects/${created.slug}`,
        metadata: { projectId: created.id, code: created.code },
      })
    );

    revalidatePath("/admin/projects");
    revalidatePath("/admin/users");
    revalidatePath("/general");
    revalidatePath("/", "layout");

    return {
      success: true,
      message: `Project "${created.name}" created with starter Chart of Accounts and Treasury Accounts.`,
      data: { id: created.id, slug: created.slug },
    };
  } catch (error) {
    return handleActionError<{ id: string; slug: string }>(error);
  }
}

export async function updateProjectAction(
  input: z.infer<typeof updateProjectSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.projects.manage");
    const parsed = updateProjectSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const existing = await prisma.project.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        code: true,
        slug: true,
        name: true,
        isGeneral: true,
        isActive: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Project workspace not found." };
    }

    if (existing.isGeneral && !data.isActive) {
      return {
        success: false,
        error: "The central GENERAL workspace cannot be archived or deactivated.",
      };
    }

    if (existing.isGeneral && data.code !== existing.code) {
      return {
        success: false,
        error: "The central GENERAL workspace code is locked and cannot be renamed.",
      };
    }

    if (!existing.isGeneral && data.code === "GENERAL") {
      return {
        success: false,
        error: `Project code "GENERAL" is reserved.`,
        fieldErrors: { code: ["Code GENERAL is reserved."] },
      };
    }

    const codeConflict = await prisma.project.findFirst({
      where: { code: data.code, id: { not: existing.id } },
      select: { id: true },
    });
    if (codeConflict) {
      return {
        success: false,
        error: `Another project already uses code "${data.code}".`,
        fieldErrors: { code: ["Code must be unique."] },
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: existing.id },
        data: {
          code: existing.isGeneral ? existing.code : data.code,
          name: data.name,
          donorName: data.donorName || null,
          centersCount: data.centersCount,
          description: data.description || null,
          isActive: existing.isGeneral ? true : data.isActive,
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: existing.id,
          action: "PROJECT_UPDATED",
          entityType: "Project",
          entityId: existing.id,
          metadata: {
            previousCode: existing.code,
            newCode: existing.isGeneral ? existing.code : data.code,
            name: data.name,
            donorName: data.donorName || null,
            centersCount: data.centersCount,
            isActive: existing.isGeneral ? true : data.isActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidatePath("/admin/projects");
    revalidatePath("/admin/users");
    revalidatePath("/general");
    revalidatePath(`/projects/${existing.slug}`);
    revalidatePath("/", "layout");

    return {
      success: true,
      message: `Project "${data.name}" updated successfully.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function toggleProjectStatusAction(
  projectId: string,
  nextActive: boolean
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("admin.projects.manage");
    const parsed = toggleProjectStatusSchema.safeParse({
      projectId,
      nextActive,
    });
    if (!parsed.success) {
      return { success: false, error: "Invalid project status request." };
    }

    const existing = await prisma.project.findUnique({
      where: { id: parsed.data.projectId },
      select: {
        id: true,
        code: true,
        slug: true,
        name: true,
        isGeneral: true,
        isActive: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Project workspace not found." };
    }

    if (existing.isGeneral && !parsed.data.nextActive) {
      return {
        success: false,
        error: "The central GENERAL workspace is protected and cannot be archived.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.nextActive },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: existing.id,
          action: parsed.data.nextActive
            ? "PROJECT_ACTIVATED"
            : "PROJECT_ARCHIVED",
          entityType: "Project",
          entityId: existing.id,
          metadata: {
            code: existing.code,
            name: existing.name,
            previousIsActive: existing.isActive,
            newIsActive: parsed.data.nextActive,
          },
          reqInfo,
        },
        tx
      );
    });

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "admin.projects.manage",
        projectId: existing.id,
        title: parsed.data.nextActive
          ? "Project Workspace Activated"
          : "Project Workspace Archived",
        message: `${auth.user.name} ${parsed.data.nextActive ? "reactivated" : "archived"} workspace "${existing.name}" (${existing.code}).`,
        category: "ADMIN",
        severity: parsed.data.nextActive ? "INFO" : "WARNING",
        actionUrl: "/admin/projects",
        metadata: { projectId: existing.id, isActive: parsed.data.nextActive },
      })
    );

    revalidatePath("/admin/projects");
    revalidatePath("/admin/users");
    revalidatePath("/general");
    revalidatePath(`/projects/${existing.slug}`);
    revalidatePath("/", "layout");

    return {
      success: true,
      message: parsed.data.nextActive
        ? `Project "${existing.name}" is now active.`
        : `Project "${existing.name}" has been archived.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}
