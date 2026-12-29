"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import {
  AuthGuardError,
  requireActionPermission,
  requireActionProjectAccessById,
} from "@/lib/rbac";
import type { ActionResult } from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");

const accountCategorySchema = z.enum([
  "ASSET",
  "LIABILITY",
  "INCOME",
  "EXPENSE",
  "EQUITY",
]);

const accountSubTypeSchema = z.enum([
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
]);

const entrySideSchema = z.enum(["DEBIT", "CREDIT"]);
const treasuryChannelSchema = z.enum(["CASH", "BANK", "MFS"]);

function parseNonNegativeMoney(raw: string): {
  ok: true;
  formatted: string;
} | {
  ok: false;
  error: string;
} {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned) {
    return { ok: true, formatted: "0.00" };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return {
      ok: false,
      error: "Enter a valid non-negative BDT amount with up to 2 decimals.",
    };
  }
  const dec = new Decimal(cleaned);
  if (dec.isNegative() || dec.gt(MAX_BDT_DECIMAL)) {
    return {
      ok: false,
      error: "Amount is out of supported financial range.",
    };
  }
  return { ok: true, formatted: dec.toFixed(2) };
}

const createAccountHeadSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Account code must be at least 2 characters.")
    .max(40, "Account code cannot exceed 40 characters.")
    .regex(
      /^[A-Z0-9._-]+$/,
      "Code may only contain uppercase letters, numbers, dots, underscores, or hyphens."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Account head name must be at least 2 characters.")
    .max(160, "Account head name cannot exceed 160 characters."),
  category: accountCategorySchema,
  subType: accountSubTypeSchema,
  openingBalance: z.string().default("0.00"),
  openingType: entrySideSchema,
});

const updateAccountHeadSchema = z.object({
  id: z.string().trim().cuid("Invalid account head ID."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Account code must be at least 2 characters.")
    .max(40, "Account code cannot exceed 40 characters.")
    .regex(
      /^[A-Z0-9._-]+$/,
      "Code may only contain uppercase letters, numbers, dots, underscores, or hyphens."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Account head name must be at least 2 characters.")
    .max(160, "Account head name cannot exceed 160 characters."),
  category: accountCategorySchema,
  subType: accountSubTypeSchema,
  openingBalance: z.string().default("0.00"),
  openingType: entrySideSchema,
  isActive: z.boolean(),
});

const toggleIdStatusSchema = z.object({
  id: z.string().trim().cuid("Invalid identifier."),
  nextActive: z.boolean(),
});

const deleteIdSchema = z.object({
  id: z.string().trim().cuid("Invalid identifier."),
});

const createTreasuryAccountSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  accountHeadId: z.string().trim().min(1, "Select a linked account head."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Account code must be at least 2 characters.")
    .max(40, "Account code cannot exceed 40 characters.")
    .regex(
      /^[A-Z0-9._-]+$/,
      "Code may only contain uppercase letters, numbers, dots, underscores, or hyphens."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Treasury account name must be at least 2 characters.")
    .max(140, "Treasury account name cannot exceed 140 characters."),
  channel: treasuryChannelSchema,
  institution: z.string().trim().max(120).optional().or(z.literal("")),
  accountNumber: z.string().trim().max(64).optional().or(z.literal("")),
  branchName: z.string().trim().max(120).optional().or(z.literal("")),
  openingBalance: z.string().default("0.00"),
});

const updateTreasuryAccountSchema = z.object({
  id: z.string().trim().cuid("Invalid treasury account ID."),
  accountHeadId: z.string().trim().cuid("Select a valid linked account head."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Account code must be at least 2 characters.")
    .max(40, "Account code cannot exceed 40 characters.")
    .regex(
      /^[A-Z0-9._-]+$/,
      "Code may only contain uppercase letters, numbers, dots, underscores, or hyphens."
    ),
  name: z
    .string()
    .trim()
    .min(2, "Treasury account name must be at least 2 characters.")
    .max(140, "Treasury account name cannot exceed 140 characters."),
  channel: treasuryChannelSchema,
  institution: z.string().trim().max(120).optional().or(z.literal("")),
  accountNumber: z.string().trim().max(64).optional().or(z.literal("")),
  branchName: z.string().trim().max(120).optional().or(z.literal("")),
  openingBalance: z.string().default("0.00"),
  isActive: z.boolean(),
});

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[AccountingSetupAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function revalidateWorkspaceAccounting(slug: string, isGeneral: boolean) {
  if (isGeneral) {
    revalidatePath("/general");
    revalidatePath("/general/chart-of-accounts");
    revalidatePath("/general/treasury");
    revalidatePath("/general/cashbook");
    revalidatePath("/general/ledger");
    revalidatePath("/general/trial-balance");
  } else {
    revalidatePath(`/projects/${slug}`);
    revalidatePath(`/projects/${slug}/chart-of-accounts`);
    revalidatePath(`/projects/${slug}/treasury`);
    revalidatePath(`/projects/${slug}/cashbook`);
    revalidatePath(`/projects/${slug}/ledger`);
    revalidatePath(`/projects/${slug}/trial-balance`);
  }
  revalidatePath("/admin/projects");
}

/**
 * Synchronizes a linked ASSET AccountHead's openingBalance to the exact Decimal.js
 * sum of all active TreasuryAccounts mapped to it, preventing Cashbook vs. Ledger drift.
 */
async function syncAccountHeadOpeningFromTreasury(
  tx: Prisma.TransactionClient,
  accountHeadId: string
): Promise<void> {
  const activeLinked = await tx.treasuryAccount.findMany({
    where: {
      accountHeadId,
      isActive: true,
    },
    select: { openingBalance: true },
  });

  const sum = activeLinked.reduce(
    (acc, row) => acc.plus(new Decimal(row.openingBalance.toString())),
    new Decimal(0)
  );

  await tx.accountHead.update({
    where: { id: accountHeadId },
    data: {
      openingBalance: sum.toFixed(2),
      openingType: "DEBIT",
    },
  });
}

// ============================================================================
// Chart of Accounts (AccountHead) CRUD
// ============================================================================

export async function createAccountHeadAction(
  input: z.infer<typeof createAccountHeadSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireActionPermission("accounts.coa.manage");
    const parsed = createAccountHeadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);

    const parsedMoney = parseNonNegativeMoney(data.openingBalance);
    if (!parsedMoney.ok) {
      return {
        success: false,
        error: parsedMoney.error,
        fieldErrors: { openingBalance: [parsedMoney.error] },
      };
    }

    const duplicate = await prisma.accountHead.findUnique({
      where: {
        projectId_code: {
          projectId: workspace.id,
          code: data.code,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        success: false,
        error: `Account code "${data.code}" already exists in ${workspace.code.replace(/_/g, " ")}.`,
        fieldErrors: { code: ["Code must be unique within this workspace."] },
      };
    }

    const reqInfo = await getRequestMetadata();

    const created = await prisma.$transaction(async (tx) => {
      const head = await tx.accountHead.create({
        data: {
          projectId: workspace.id,
          code: data.code,
          name: data.name,
          category: data.category,
          subType: data.subType,
          openingBalance: parsedMoney.formatted,
          openingType: data.openingType,
          isSystem: false,
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "ACCOUNT_HEAD_CREATED",
          entityType: "AccountHead",
          entityId: head.id,
          metadata: {
            code: head.code,
            name: head.name,
            category: data.category,
            subType: data.subType,
            openingBalance: parsedMoney.formatted,
            openingType: data.openingType,
          },
          reqInfo,
        },
        tx
      );

      return head;
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Account head "${created.code} — ${created.name}" created.`,
      data: { id: created.id },
    };
  } catch (error) {
    return handleActionError<{ id: string }>(error);
  }
}

export async function updateAccountHeadAction(
  input: z.infer<typeof updateAccountHeadSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("accounts.coa.manage");
    const parsed = updateAccountHeadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const existing = await prisma.accountHead.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        projectId: true,
        code: true,
        name: true,
        category: true,
        subType: true,
        isSystem: true,
        isActive: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Account head not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);

    const parsedMoney = parseNonNegativeMoney(data.openingBalance);
    if (!parsedMoney.ok) {
      return {
        success: false,
        error: parsedMoney.error,
        fieldErrors: { openingBalance: [parsedMoney.error] },
      };
    }

    if (existing.isSystem && !data.isActive) {
      return {
        success: false,
        error: "System account heads are protected and cannot be deactivated.",
      };
    }

    if (!existing.isSystem && data.code !== existing.code) {
      const codeConflict = await prisma.accountHead.findUnique({
        where: {
          projectId_code: {
            projectId: workspace.id,
            code: data.code,
          },
        },
        select: { id: true },
      });
      if (codeConflict) {
        return {
          success: false,
          error: `Account code "${data.code}" already exists in this workspace.`,
          fieldErrors: { code: ["Code must be unique within this workspace."] },
        };
      }
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.accountHead.update({
        where: { id: existing.id },
        data: existing.isSystem
          ? {
              name: data.name,
              openingBalance: parsedMoney.formatted,
              openingType: data.openingType,
            }
          : {
              code: data.code,
              name: data.name,
              category: data.category,
              subType: data.subType,
              openingBalance: parsedMoney.formatted,
              openingType: data.openingType,
              isActive: data.isActive,
            },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "ACCOUNT_HEAD_UPDATED",
          entityType: "AccountHead",
          entityId: existing.id,
          metadata: {
            code: existing.isSystem ? existing.code : data.code,
            name: data.name,
            category: existing.isSystem ? existing.category : data.category,
            subType: existing.isSystem ? existing.subType : data.subType,
            openingBalance: parsedMoney.formatted,
            openingType: data.openingType,
            isSystem: existing.isSystem,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Account head "${data.name}" updated successfully.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function toggleAccountHeadStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("accounts.coa.manage");
    const parsed = toggleIdStatusSchema.safeParse({ id, nextActive });
    if (!parsed.success) {
      return { success: false, error: "Invalid account head status request." };
    }

    const existing = await prisma.accountHead.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        projectId: true,
        code: true,
        name: true,
        isSystem: true,
        _count: {
          select: {
            treasuryAccounts: { where: { isActive: true } },
          },
        },
      },
    });

    if (!existing) {
      return { success: false, error: "Account head not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);

    if (existing.isSystem && !parsed.data.nextActive) {
      return {
        success: false,
        error: "System account heads cannot be deactivated.",
      };
    }

    if (!parsed.data.nextActive && existing._count.treasuryAccounts > 0) {
      return {
        success: false,
        error:
          "Cannot deactivate an account head while active Treasury Accounts are linked to it.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.accountHead.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.nextActive },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: parsed.data.nextActive
            ? "ACCOUNT_HEAD_ACTIVATED"
            : "ACCOUNT_HEAD_DEACTIVATED",
          entityType: "AccountHead",
          entityId: existing.id,
          metadata: {
            code: existing.code,
            name: existing.name,
            isActive: parsed.data.nextActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: parsed.data.nextActive
        ? `Account head "${existing.code}" activated.`
        : `Account head "${existing.code}" deactivated.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function deleteAccountHeadAction(id: string): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("accounts.coa.manage");
    const parsed = deleteIdSchema.safeParse({ id });
    if (!parsed.success) {
      return { success: false, error: "Invalid account head identifier." };
    }

    const existing = await prisma.accountHead.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        projectId: true,
        code: true,
        name: true,
        isSystem: true,
        _count: {
          select: {
            treasuryAccounts: true,
            voucherLines: true,
          },
        },
      },
    });

    if (!existing) {
      return { success: false, error: "Account head not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);

    if (existing.isSystem) {
      return {
        success: false,
        error: "System account heads are protected and cannot be deleted.",
      };
    }

    if (existing._count.treasuryAccounts > 0 || existing._count.voucherLines > 0) {
      return {
        success: false,
        error:
          "This account head is linked to treasury accounts or vouchers and cannot be deleted. Deactivate it instead.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.accountHead.delete({ where: { id: existing.id } });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "ACCOUNT_HEAD_DELETED",
          entityType: "AccountHead",
          entityId: existing.id,
          metadata: {
            code: existing.code,
            name: existing.name,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Account head "${existing.code} — ${existing.name}" deleted.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// Treasury Accounts (Cash, Bank, MFS) CRUD
// ============================================================================

export async function createTreasuryAccountAction(
  input: z.infer<typeof createTreasuryAccountSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireActionPermission("accounts.treasury.manage");
    const parsed = createTreasuryAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);

    const parsedMoney = parseNonNegativeMoney(data.openingBalance);
    if (!parsedMoney.ok) {
      return {
        success: false,
        error: parsedMoney.error,
        fieldErrors: { openingBalance: [parsedMoney.error] },
      };
    }

    const duplicate = await prisma.treasuryAccount.findUnique({
      where: {
        projectId_code: {
          projectId: workspace.id,
          code: data.code,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        success: false,
        error: `Treasury code "${data.code}" already exists in this workspace.`,
        fieldErrors: { code: ["Code must be unique within this workspace."] },
      };
    }

    const reqInfo = await getRequestMetadata();

    const created = await prisma.$transaction(async (tx) => {
      let resolvedHeadId = data.accountHeadId;

      if (resolvedHeadId === "__AUTO__") {
        // Atomically create a dedicated matching ASSET ledger head
        const basePrefix =
          data.channel === "CASH"
            ? "101"
            : data.channel === "BANK"
              ? "102"
              : "103";
        const existingCount = await tx.accountHead.count({
          where: { projectId: workspace.id, subType: data.channel },
        });
        let candidateCode = `${basePrefix}${String(existingCount + 1).padStart(2, "0")}`;
        while (
          await tx.accountHead.findUnique({
            where: {
              projectId_code: { projectId: workspace.id, code: candidateCode },
            },
            select: { id: true },
          })
        ) {
          candidateCode = `${basePrefix}${Math.floor(10 + Math.random() * 89)}`;
        }

        const autoHead = await tx.accountHead.create({
          data: {
            projectId: workspace.id,
            code: candidateCode,
            name: data.name,
            category: "ASSET",
            subType: data.channel,
            openingBalance: parsedMoney.formatted,
            openingType: "DEBIT",
            isSystem: false,
            isActive: true,
          },
          select: { id: true },
        });
        resolvedHeadId = autoHead.id;
      } else {
        const linkedHead = await tx.accountHead.findFirst({
          where: {
            id: resolvedHeadId,
            projectId: workspace.id,
            category: "ASSET",
            isActive: true,
          },
          select: { id: true },
        });

        if (!linkedHead) {
          throw new AuthGuardError(
            403,
            "Selected Account Head must be an active ASSET head within this workspace."
          );
        }
      }

      const account = await tx.treasuryAccount.create({
        data: {
          projectId: workspace.id,
          accountHeadId: resolvedHeadId,
          code: data.code,
          name: data.name,
          channel: data.channel,
          institution: data.institution || null,
          accountNumber: data.accountNumber || null,
          branchName: data.branchName || null,
          openingBalance: parsedMoney.formatted,
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });

      await syncAccountHeadOpeningFromTreasury(tx, resolvedHeadId);

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "TREASURY_ACCOUNT_CREATED",
          entityType: "TreasuryAccount",
          entityId: account.id,
          metadata: {
            code: account.code,
            name: account.name,
            channel: data.channel,
            institution: data.institution || null,
            accountNumber: data.accountNumber || null,
            openingBalance: parsedMoney.formatted,
          },
          reqInfo,
        },
        tx
      );

      return account;
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Treasury account "${created.name}" created successfully.`,
      data: { id: created.id },
    };
  } catch (error) {
    return handleActionError<{ id: string }>(error);
  }
}

export async function updateTreasuryAccountAction(
  input: z.infer<typeof updateTreasuryAccountSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("accounts.treasury.manage");
    const parsed = updateTreasuryAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted validation errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const existing = await prisma.treasuryAccount.findUnique({
      where: { id: data.id },
      select: {
        id: true,
        projectId: true,
        accountHeadId: true,
        code: true,
        name: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Treasury account not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);

    const parsedMoney = parseNonNegativeMoney(data.openingBalance);
    if (!parsedMoney.ok) {
      return {
        success: false,
        error: parsedMoney.error,
        fieldErrors: { openingBalance: [parsedMoney.error] },
      };
    }

    if (data.code !== existing.code) {
      const conflict = await prisma.treasuryAccount.findUnique({
        where: {
          projectId_code: {
            projectId: workspace.id,
            code: data.code,
          },
        },
        select: { id: true },
      });
      if (conflict) {
        return {
          success: false,
          error: `Treasury code "${data.code}" already exists in this workspace.`,
          fieldErrors: { code: ["Code must be unique within this workspace."] },
        };
      }
    }

    const linkedHead = await prisma.accountHead.findFirst({
      where: {
        id: data.accountHeadId,
        projectId: workspace.id,
        category: "ASSET",
      },
      select: { id: true },
    });

    if (!linkedHead) {
      return {
        success: false,
        error: "Linked Account Head must be an ASSET head inside this workspace.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.treasuryAccount.update({
        where: { id: existing.id },
        data: {
          accountHeadId: linkedHead.id,
          code: data.code,
          name: data.name,
          channel: data.channel,
          institution: data.institution || null,
          accountNumber: data.accountNumber || null,
          branchName: data.branchName || null,
          openingBalance: parsedMoney.formatted,
          isActive: data.isActive,
        },
      });

      await syncAccountHeadOpeningFromTreasury(tx, linkedHead.id);
      if (existing.accountHeadId !== linkedHead.id) {
        await syncAccountHeadOpeningFromTreasury(tx, existing.accountHeadId);
      }

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "TREASURY_ACCOUNT_UPDATED",
          entityType: "TreasuryAccount",
          entityId: existing.id,
          metadata: {
            code: data.code,
            name: data.name,
            channel: data.channel,
            institution: data.institution || null,
            openingBalance: parsedMoney.formatted,
            isActive: data.isActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Treasury account "${data.name}" updated successfully.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function toggleTreasuryAccountStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult> {
  try {
    const auth = await requireActionPermission("accounts.treasury.manage");
    const parsed = toggleIdStatusSchema.safeParse({ id, nextActive });
    if (!parsed.success) {
      return {
        success: false,
        error: "Invalid treasury account status request.",
      };
    }

    const existing = await prisma.treasuryAccount.findUnique({
      where: { id: parsed.data.id },
      select: {
        id: true,
        projectId: true,
        accountHeadId: true,
        code: true,
        name: true,
      },
    });

    if (!existing) {
      return { success: false, error: "Treasury account not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);
    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.treasuryAccount.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.nextActive },
      });

      await syncAccountHeadOpeningFromTreasury(tx, existing.accountHeadId);

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: parsed.data.nextActive
            ? "TREASURY_ACCOUNT_ACTIVATED"
            : "TREASURY_ACCOUNT_DEACTIVATED",
          entityType: "TreasuryAccount",
          entityId: existing.id,
          metadata: {
            code: existing.code,
            name: existing.name,
            isActive: parsed.data.nextActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidateWorkspaceAccounting(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: parsed.data.nextActive
        ? `Treasury account "${existing.name}" activated.`
        : `Treasury account "${existing.name}" deactivated.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}
