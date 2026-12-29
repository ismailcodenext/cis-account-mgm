"use server";

import { revalidatePath } from "next/cache";
import Decimal from "decimal.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureWorkspacePfHead } from "@/lib/accounting-defaults";
import { getRequestMetadata, logAuditEvent } from "@/lib/audit";
import { isValidYmd, toDhakaNoon } from "@/lib/dhaka-date";
import {
  createNotification,
  notifyUsersByPermission,
  safeNotify,
} from "@/lib/notifications";
import {
  AuthGuardError,
  hasAnyPermission,
  requireActionAnyPermission,
  requireActionProjectAccessById,
} from "@/lib/rbac";
import {
  createPostedSystemVoucher,
  runWithVoucherNumberRetry,
} from "@/lib/voucher-engine";
import type { ActionResult } from "@/types";

const MAX_BDT_DECIMAL = new Decimal("9999999999999.99");

// Staff Directory + DRAFT Payroll Runs
const STAFF_MANAGE_PERMS = [
  "staff_payroll.create",
  "staff_payroll.edit",
  "payroll.manage",
];
// Strictly Payroll Approval (NEVER `payroll.manage` so HR/Admin Officer cannot self-approve)
const PAYROLL_APPROVE_PERMS = ["staff_payroll.approve"];
const VOUCHER_APPROVE_PERMS = ["accounts.voucher.approve", "voucher.approve"];

const ymdSchema = z
  .string()
  .trim()
  .refine((val) => isValidYmd(val), "Enter a valid date (YYYY-MM-DD).");

const payrollMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Select a valid payroll month (YYYY-MM).");

const chequeSchema = z
  .object({
    chequeNo: z.string().trim().max(64).optional().or(z.literal("")),
    chequeDate: z.string().trim().optional().or(z.literal("")),
    payeeName: z.string().trim().max(160).optional().or(z.literal("")),
    bankName: z.string().trim().max(120).optional().or(z.literal("")),
    remarks: z.string().trim().max(255).optional().or(z.literal("")),
  })
  .optional();

const staffPayloadSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  employeeCode: z
    .string()
    .trim()
    .min(2, "Employee code must be at least 2 characters.")
    .max(32, "Maximum 32 characters.")
    .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, hyphens, dots, or underscores."),
  fullName: z
    .string()
    .trim()
    .min(2, "Full name is required.")
    .max(140, "Maximum 140 characters."),
  designation: z
    .string()
    .trim()
    .min(2, "Designation is required.")
    .max(120, "Maximum 120 characters."),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  basicSalary: z.string().trim().min(1, "Enter basic salary."),
  allowances: z.string().trim().default("0"),
  defaultDeduction: z.string().trim().default("0"),
  pfEnabled: z.boolean().default(false),
  pfRate: z.string().trim().default("0"),
  paymentChannel: z.enum(["CASH", "BANK", "MFS"]),
  bankOrMfsAccount: z.string().trim().max(80).optional().or(z.literal("")),
  joiningDate: ymdSchema,
});

const updateStaffPayloadSchema = staffPayloadSchema.extend({
  staffId: z.string().trim().cuid("Invalid staff ID."),
  isActive: z.boolean(),
});

const generateRunSchema = z.object({
  projectId: z.string().trim().cuid("Invalid workspace ID."),
  payrollMonth: payrollMonthSchema,
});

const updatePayrollItemSchema = z.object({
  itemId: z.string().trim().cuid("Invalid payroll item ID."),
  basicSalary: z.string().trim().min(1, "Enter basic salary."),
  allowances: z.string().trim().default("0"),
  deductions: z.string().trim().default("0"),
  pfDeduction: z.string().trim().default("0"),
  paymentRef: z.string().trim().max(80).optional().or(z.literal("")),
});

const runIdSchema = z.object({
  runId: z.string().trim().cuid("Invalid payroll run ID."),
});

const disburseRunSchema = z.object({
  runId: z.string().trim().cuid("Invalid payroll run ID."),
  disbursementDate: ymdSchema,
  channel: z.enum(["CASH", "BANK", "MFS"]),
  treasuryAccountId: z.string().trim().cuid("Select a paying Treasury Account."),
  mfsProvider: z
    .enum(["bKash", "Nagad", "Rocket"])
    .optional()
    .or(z.literal("")),
  mfsTrxId: z.string().trim().max(64).optional().or(z.literal("")),
  cheque: chequeSchema,
  narration: z.string().trim().max(400).optional().or(z.literal("")),
});

function parseNonNegativeMoney(raw: string): Decimal | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned) return new Decimal(0);
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  if (dec.isNegative() || dec.gt(MAX_BDT_DECIMAL)) return null;
  return dec;
}

function parsePfRate(raw: string): Decimal | null {
  const cleaned = raw.trim();
  if (!cleaned) return new Decimal(0);
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const dec = new Decimal(cleaned);
  if (dec.isNegative() || dec.gt(50)) return null;
  return dec;
}

function computeEmployeePf(
  basicSalary: Decimal,
  pfEnabled: boolean,
  pfRate: Decimal
): Decimal {
  if (!pfEnabled || pfRate.lte(0) || basicSalary.lte(0)) {
    return new Decimal(0);
  }
  return basicSalary
    .mul(pfRate)
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function handleActionError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AuthGuardError) {
    return { success: false, error: error.message };
  }
  console.error("[PayrollAction] Unexpected error:", error);
  return {
    success: false,
    error: "An unexpected server error occurred. Please try again.",
  };
}

function getWorkspacePayrollPath(slug: string, isGeneral: boolean): string {
  return isGeneral ? "/general/staff-payroll" : `/projects/${slug}/staff-payroll`;
}

function revalidatePayrollPaths(slug: string, isGeneral: boolean) {
  revalidatePath("/general");
  revalidatePath("/general/expenses");
  revalidatePath("/general/staff-payroll");
  revalidatePath("/general/pf");
  revalidatePath("/general/voucher");
  revalidatePath("/general/cashbook");
  revalidatePath("/general/ledger");
  revalidatePath("/general/trial-balance");
  revalidatePath("/projects");

  if (!isGeneral) {
    revalidatePath(`/projects/${slug}`);
    revalidatePath(`/projects/${slug}/staff-payroll`);
    revalidatePath(`/projects/${slug}/voucher`);
    revalidatePath(`/projects/${slug}/cashbook`);
    revalidatePath(`/projects/${slug}/ledger`);
    revalidatePath(`/projects/${slug}/trial-balance`);
  }
}

// ============================================================================
// 1. Create Staff Member (Global Employee Code Uniqueness Checked)
// ============================================================================

export async function createStaffMemberAction(
  input: z.infer<typeof staffPayloadSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = staffPayloadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted staff profile errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);
    const code = data.employeeCode.toUpperCase();

    const basic = parseNonNegativeMoney(data.basicSalary);
    const allowances = parseNonNegativeMoney(data.allowances);
    const deduction = parseNonNegativeMoney(data.defaultDeduction);
    const parsedPfRate = data.pfEnabled
      ? parsePfRate(data.pfRate)
      : new Decimal(0);

    if (!basic || !allowances || !deduction) {
      return {
        success: false,
        error: "Salary, allowances, and deduction must be valid non-negative BDT values.",
      };
    }
    if (!parsedPfRate) {
      return {
        success: false,
        error: "PF rate must be between 0% and 50% (up to 2 decimal places).",
      };
    }
    const monthlyPf = computeEmployeePf(basic, data.pfEnabled, parsedPfRate);
    const net = basic.plus(allowances).minus(deduction).minus(monthlyPf);
    if (net.isNegative()) {
      return {
        success: false,
        error: "Default deduction plus PF cannot exceed gross salary (Basic + Allowances).",
      };
    }

    // StaffMember.employeeCode is globally @unique across all CIS workspaces
    const duplicate = await prisma.staffMember.findUnique({
      where: { employeeCode: code },
      select: { id: true, project: { select: { code: true } } },
    });
    if (duplicate) {
      const prefixHint = workspace.isGeneral
        ? "GEN-001"
        : `${workspace.code.replace(/[^A-Z0-9]/gi, "").slice(0, 4).toUpperCase()}-001`;
      return {
        success: false,
        error: `Employee code "${code}" is already assigned in ${duplicate.project.code.replace(/_/g, " ")}. Use a unique workspace-prefixed code (e.g., ${prefixHint}).`,
        fieldErrors: { employeeCode: ["Employee code must be globally unique."] },
      };
    }

    const reqInfo = await getRequestMetadata();

    const created = await prisma.$transaction(async (tx) => {
      const staff = await tx.staffMember.create({
        data: {
          projectId: workspace.id,
          employeeCode: code,
          fullName: data.fullName,
          designation: data.designation,
          phone: data.phone || null,
          basicSalary: basic.toFixed(2),
          allowances: allowances.toFixed(2),
          defaultDeduction: deduction.toFixed(2),
          pfEnabled: data.pfEnabled && parsedPfRate.gt(0),
          pfRate: (data.pfEnabled ? parsedPfRate : new Decimal(0)).toFixed(2),
          paymentChannel: data.paymentChannel,
          bankOrMfsAccount: data.bankOrMfsAccount || null,
          joiningDate: toDhakaNoon(data.joiningDate),
          isActive: true,
        },
        select: { id: true, employeeCode: true, fullName: true },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "STAFF_CREATED",
          entityType: "StaffMember",
          entityId: staff.id,
          metadata: {
            employeeCode: staff.employeeCode,
            fullName: staff.fullName,
            netSalary: net.toFixed(2),
            pfEnabled: data.pfEnabled && parsedPfRate.gt(0),
            pfRate: parsedPfRate.toFixed(2),
            paymentChannel: data.paymentChannel,
          },
          reqInfo,
        },
        tx
      );

      return staff;
    });

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Staff member "${created.fullName}" (${created.employeeCode}) added.`,
      data: { id: created.id },
    };
  } catch (error) {
    return handleActionError<{ id: string }>(error);
  }
}

// ============================================================================
// 2. Update Staff Member
// ============================================================================

export async function updateStaffMemberAction(
  input: z.infer<typeof updateStaffPayloadSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = updateStaffPayloadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted staff profile errors.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    const existing = await prisma.staffMember.findUnique({
      where: { id: data.staffId },
      select: { id: true, projectId: true, employeeCode: true },
    });
    if (!existing) {
      return { success: false, error: "Staff profile not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);
    const code = data.employeeCode.toUpperCase();

    const basic = parseNonNegativeMoney(data.basicSalary);
    const allowances = parseNonNegativeMoney(data.allowances);
    const deduction = parseNonNegativeMoney(data.defaultDeduction);
    const parsedPfRate = data.pfEnabled
      ? parsePfRate(data.pfRate)
      : new Decimal(0);

    if (!basic || !allowances || !deduction) {
      return {
        success: false,
        error: "Salary, allowances, and deduction must be valid non-negative BDT values.",
      };
    }
    if (!parsedPfRate) {
      return {
        success: false,
        error: "PF rate must be between 0% and 50% (up to 2 decimal places).",
      };
    }
    const monthlyPf = computeEmployeePf(basic, data.pfEnabled, parsedPfRate);
    const net = basic.plus(allowances).minus(deduction).minus(monthlyPf);
    if (net.isNegative()) {
      return {
        success: false,
        error: "Default deduction plus PF cannot exceed gross salary (Basic + Allowances).",
      };
    }

    if (code !== existing.employeeCode) {
      const duplicate = await prisma.staffMember.findUnique({
        where: { employeeCode: code },
        select: { id: true },
      });
      if (duplicate) {
        return {
          success: false,
          error: `Employee code "${code}" is already in use across CIS.`,
          fieldErrors: { employeeCode: ["Employee code must be globally unique."] },
        };
      }
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.staffMember.update({
        where: { id: existing.id },
        data: {
          employeeCode: code,
          fullName: data.fullName,
          designation: data.designation,
          phone: data.phone || null,
          basicSalary: basic.toFixed(2),
          allowances: allowances.toFixed(2),
          defaultDeduction: deduction.toFixed(2),
          pfEnabled: data.pfEnabled && parsedPfRate.gt(0),
          pfRate: (data.pfEnabled ? parsedPfRate : new Decimal(0)).toFixed(2),
          paymentChannel: data.paymentChannel,
          bankOrMfsAccount: data.bankOrMfsAccount || null,
          joiningDate: toDhakaNoon(data.joiningDate),
          isActive: data.isActive,
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "STAFF_UPDATED",
          entityType: "StaffMember",
          entityId: existing.id,
          metadata: {
            employeeCode: code,
            fullName: data.fullName,
            netSalary: net.toFixed(2),
            pfEnabled: data.pfEnabled && parsedPfRate.gt(0),
            pfRate: parsedPfRate.toFixed(2),
            isActive: data.isActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Staff member "${data.fullName}" updated successfully.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 3. Toggle Staff Active Status (Soft Deactivation Only — Preserves History)
// ============================================================================

export async function toggleStaffMemberStatusAction(
  staffId: string,
  nextActive: boolean
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = z
      .object({
        staffId: z.string().trim().cuid(),
        nextActive: z.boolean(),
      })
      .safeParse({ staffId, nextActive });

    if (!parsed.success) {
      return { success: false, error: "Invalid staff status update request." };
    }

    const existing = await prisma.staffMember.findUnique({
      where: { id: parsed.data.staffId },
      select: { id: true, projectId: true, employeeCode: true, fullName: true },
    });
    if (!existing) {
      return { success: false, error: "Staff profile not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);
    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.staffMember.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.nextActive },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: parsed.data.nextActive
            ? "STAFF_ACTIVATED"
            : "STAFF_DEACTIVATED",
          entityType: "StaffMember",
          entityId: existing.id,
          metadata: {
            employeeCode: existing.employeeCode,
            fullName: existing.fullName,
            isActive: parsed.data.nextActive,
          },
          reqInfo,
        },
        tx
      );
    });

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: parsed.data.nextActive
        ? `"${existing.fullName}" activated for payroll runs.`
        : `"${existing.fullName}" deactivated (historical payroll sheets preserved).`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 4. Generate Monthly Payroll Run (DRAFT)
// ============================================================================

export async function generatePayrollRunAction(
  input: z.infer<typeof generateRunSchema>
): Promise<ActionResult<{ id: string; payrollMonth: string }>> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = generateRunSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.flatten().fieldErrors.payrollMonth?.[0] ??
          "Select a valid payroll month (YYYY-MM).",
      };
    }

    const data = parsed.data;
    const workspace = requireActionProjectAccessById(auth, data.projectId);

    const existingRun = await prisma.payrollRun.findUnique({
      where: {
        projectId_payrollMonth: {
          projectId: workspace.id,
          payrollMonth: data.payrollMonth,
        },
      },
      select: { id: true, status: true },
    });

    if (existingRun) {
      return {
        success: false,
        error: `A payroll run for ${data.payrollMonth} already exists in this workspace (${existingRun.status}).`,
      };
    }

    const activeStaff = await prisma.staffMember.findMany({
      where: { projectId: workspace.id, isActive: true },
      orderBy: { employeeCode: "asc" },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        basicSalary: true,
        allowances: true,
        defaultDeduction: true,
        pfEnabled: true,
        pfRate: true,
      },
    });

    if (activeStaff.length === 0) {
      return {
        success: false,
        error:
          "Add at least one active staff member in this workspace before generating a monthly payroll run.",
      };
    }

    let totalGross = new Decimal(0);
    let totalDeductions = new Decimal(0);
    let totalPf = new Decimal(0);
    let totalNet = new Decimal(0);
    const seenStaffIds = new Set<string>();
    const itemsToCreate: Array<{
      staffId: string;
      basicSalary: string;
      allowances: string;
      deductions: string;
      pfDeduction: string;
      netPayable: string;
    }> = [];

    for (const s of activeStaff) {
      if (seenStaffIds.has(s.id)) continue;
      seenStaffIds.add(s.id);

      const basic = new Decimal(s.basicSalary.toString());
      const allow = new Decimal(s.allowances.toString());
      const ded = new Decimal(s.defaultDeduction.toString());
      const pfRate = new Decimal(s.pfRate.toString());
      const pfAmt = computeEmployeePf(basic, s.pfEnabled, pfRate);
      const gross = basic.plus(allow);
      const net = gross.minus(ded).minus(pfAmt);

      if (net.isNegative()) {
        return {
          success: false,
          error: `Staff member ${s.employeeCode} (${s.fullName}) has a negative net salary after PF deduction. Fix their deduction or PF rate first.`,
        };
      }

      totalGross = totalGross.plus(gross);
      totalDeductions = totalDeductions.plus(ded);
      totalPf = totalPf.plus(pfAmt);
      totalNet = totalNet.plus(net);

      itemsToCreate.push({
        staffId: s.id,
        basicSalary: basic.toFixed(2),
        allowances: allow.toFixed(2),
        deductions: ded.toFixed(2),
        pfDeduction: pfAmt.toFixed(2),
        netPayable: net.toFixed(2),
      });
    }

    const reqInfo = await getRequestMetadata();

    const created = await prisma.$transaction(async (tx) => {
      const run = await tx.payrollRun.create({
        data: {
          projectId: workspace.id,
          payrollMonth: data.payrollMonth,
          totalGross: totalGross.toFixed(2),
          totalDeductions: totalDeductions.toFixed(2),
          totalPf: totalPf.toFixed(2),
          totalNet: totalNet.toFixed(2),
          status: "DRAFT",
          createdById: auth.user.id,
          items: {
            create: itemsToCreate,
          },
        },
        select: { id: true, payrollMonth: true },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "PAYROLL_RUN_CREATED",
          entityType: "PayrollRun",
          entityId: run.id,
          metadata: {
            payrollMonth: run.payrollMonth,
            staffCount: itemsToCreate.length,
            totalPf: totalPf.toFixed(2),
            totalNet: totalNet.toFixed(2),
          },
          reqInfo,
        },
        tx
      );

      return run;
    });

    await safeNotify(() =>
      notifyUsersByPermission({
        permissionKey: "staff_payroll.approve",
        projectId: workspace.id,
        excludeUserId: auth.user.id,
        title: `Draft Payroll ${created.payrollMonth} Ready`,
        message: `${auth.user.name} generated ${created.payrollMonth} draft payroll for ${workspace.name} (${itemsToCreate.length} staff, Net ৳${totalNet.toFixed(2)}).`,
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: getWorkspacePayrollPath(workspace.slug, workspace.isGeneral),
      })
    );

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Draft payroll run for ${created.payrollMonth} generated (${itemsToCreate.length} staff, Net ৳${totalNet.toFixed(2)}).`,
      data: created,
    };
  } catch (error) {
    return handleActionError<{ id: string; payrollMonth: string }>(error);
  }
}

// ============================================================================
// 5. Update DRAFT Payroll Item & Recompute Parent Run Totals
// ============================================================================

export async function updatePayrollItemAction(
  input: z.infer<typeof updatePayrollItemSchema>
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = updatePayrollItemSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please enter valid non-negative salary figures.",
      };
    }

    const data = parsed.data;
    const basic = parseNonNegativeMoney(data.basicSalary);
    const allowances = parseNonNegativeMoney(data.allowances);
    const deductions = parseNonNegativeMoney(data.deductions);
    const pfDeduction = parseNonNegativeMoney(data.pfDeduction);

    if (!basic || !allowances || !deductions || !pfDeduction) {
      return {
        success: false,
        error: "Basic salary, allowances, deductions, and PF must be valid non-negative BDT amounts.",
      };
    }

    const netPayable = basic
      .plus(allowances)
      .minus(deductions)
      .minus(pfDeduction);
    if (netPayable.isNegative()) {
      return {
        success: false,
        error: "Deductions plus PF cannot exceed gross salary (Basic + Allowances).",
      };
    }

    const existingItem = await prisma.payrollItem.findUnique({
      where: { id: data.itemId },
      select: {
        id: true,
        payrollRunId: true,
        staff: { select: { employeeCode: true, fullName: true } },
        payrollRun: {
          select: { id: true, projectId: true, payrollMonth: true, status: true },
        },
      },
    });

    if (!existingItem) {
      return { success: false, error: "Payroll line item not found." };
    }

    const workspace = requireActionProjectAccessById(
      auth,
      existingItem.payrollRun.projectId
    );

    if (existingItem.payrollRun.status !== "DRAFT") {
      return {
        success: false,
        error: "Only Draft payroll runs can be edited.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.payrollItem.update({
        where: { id: existingItem.id },
        data: {
          basicSalary: basic.toFixed(2),
          allowances: allowances.toFixed(2),
          deductions: deductions.toFixed(2),
          pfDeduction: pfDeduction.toFixed(2),
          netPayable: netPayable.toFixed(2),
          paymentRef: data.paymentRef || null,
        },
      });

      const allItems = await tx.payrollItem.findMany({
        where: { payrollRunId: existingItem.payrollRunId },
        select: {
          basicSalary: true,
          allowances: true,
          deductions: true,
          pfDeduction: true,
          netPayable: true,
        },
      });

      let totalGross = new Decimal(0);
      let totalDeductions = new Decimal(0);
      let totalPf = new Decimal(0);
      let totalNet = new Decimal(0);
      for (const it of allItems) {
        totalGross = totalGross
          .plus(new Decimal(it.basicSalary.toString()))
          .plus(new Decimal(it.allowances.toString()));
        totalDeductions = totalDeductions.plus(
          new Decimal(it.deductions.toString())
        );
        totalPf = totalPf.plus(new Decimal(it.pfDeduction.toString()));
        totalNet = totalNet.plus(new Decimal(it.netPayable.toString()));
      }

      await tx.payrollRun.update({
        where: { id: existingItem.payrollRunId },
        data: {
          totalGross: totalGross.toFixed(2),
          totalDeductions: totalDeductions.toFixed(2),
          totalPf: totalPf.toFixed(2),
          totalNet: totalNet.toFixed(2),
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "PAYROLL_ITEM_UPDATED",
          entityType: "PayrollRun",
          entityId: existingItem.payrollRunId,
          metadata: {
            payrollMonth: existingItem.payrollRun.payrollMonth,
            employeeCode: existingItem.staff.employeeCode,
            pfDeduction: pfDeduction.toFixed(2),
            netPayable: netPayable.toFixed(2),
            runTotalPf: totalPf.toFixed(2),
            runTotalNet: totalNet.toFixed(2),
          },
          reqInfo,
        },
        tx
      );
    });

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Updated ${existingItem.staff.fullName} (Net Payable: ৳${netPayable.toFixed(2)}).`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 6. Delete DRAFT Payroll Run
// ============================================================================

export async function deleteDraftPayrollRunAction(
  runId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(STAFF_MANAGE_PERMS);
    const parsed = runIdSchema.safeParse({ runId });
    if (!parsed.success) {
      return { success: false, error: "Invalid payroll run ID." };
    }

    const existing = await prisma.payrollRun.findUnique({
      where: { id: parsed.data.runId },
      select: { id: true, projectId: true, payrollMonth: true, status: true },
    });
    if (!existing) {
      return { success: false, error: "Payroll run not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existing.projectId);
    if (existing.status !== "DRAFT") {
      return {
        success: false,
        error: "Only Draft payroll runs can be deleted.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.delete({ where: { id: existing.id } });
      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "PAYROLL_RUN_DELETED",
          entityType: "PayrollRun",
          entityId: existing.id,
          metadata: { payrollMonth: existing.payrollMonth },
          reqInfo,
        },
        tx
      );
    });

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Draft payroll run ${existing.payrollMonth} deleted.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 7. Approve DRAFT Payroll Run (STRICTLY `staff_payroll.approve` + Maker-Checker)
// ============================================================================

export async function approvePayrollRunAction(
  runId: string
): Promise<ActionResult> {
  try {
    const auth = await requireActionAnyPermission(PAYROLL_APPROVE_PERMS);
    const parsed = runIdSchema.safeParse({ runId });
    if (!parsed.success) {
      return { success: false, error: "Invalid payroll run ID." };
    }

    const run = await prisma.payrollRun.findUnique({
      where: { id: parsed.data.runId },
      select: {
        id: true,
        projectId: true,
        payrollMonth: true,
        totalNet: true,
        status: true,
        createdById: true,
        _count: { select: { items: true } },
      },
    });

    if (!run) {
      return { success: false, error: "Payroll run not found." };
    }

    const workspace = requireActionProjectAccessById(auth, run.projectId);

    if (run.status !== "DRAFT") {
      return {
        success: false,
        error: "Only Draft payroll runs can be approved.",
      };
    }
    if (run._count.items === 0 || new Decimal(run.totalNet.toString()).lte(0)) {
      return {
        success: false,
        error: "Cannot approve an empty or zero-value payroll run.",
      };
    }

    const isSelfApproval = run.createdById === auth.user.id;
    const isAdmin = auth.user.role.slug === "admin";
    if (isSelfApproval && !isAdmin) {
      return {
        success: false,
        error:
          "Segregation of duties: you cannot approve a payroll run that you prepared. Another authorized checker must approve it.",
      };
    }

    const reqInfo = await getRequestMetadata();

    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.update({
        where: { id: run.id },
        data: {
          status: "APPROVED",
          approvedById: auth.user.id,
        },
      });

      await logAuditEvent(
        {
          actorId: auth.user.id,
          projectId: workspace.id,
          action: "PAYROLL_RUN_APPROVED",
          entityType: "PayrollRun",
          entityId: run.id,
          metadata: {
            payrollMonth: run.payrollMonth,
            totalNet: run.totalNet.toFixed(2),
            selfApproved: isSelfApproval,
          },
          reqInfo,
        },
        tx
      );
    });

    const payrollUrl = getWorkspacePayrollPath(
      workspace.slug,
      workspace.isGeneral
    );
    if (!isSelfApproval) {
      await safeNotify(() =>
        createNotification({
          userId: run.createdById,
          projectId: workspace.id,
          title: `Payroll ${run.payrollMonth} Approved`,
          message: `${auth.user.name} approved ${run.payrollMonth} payroll for ${workspace.name} (Net ৳${run.totalNet.toFixed(2)}). Ready for disbursement.`,
          category: "APPROVAL",
          severity: "SUCCESS",
          actionUrl: payrollUrl,
        })
      );
    }

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: isSelfApproval
        ? `Payroll ${run.payrollMonth} approved (Admin override recorded in audit log). Ready for disbursement.`
        : `Payroll ${run.payrollMonth} approved and ready for disbursement.`,
    };
  } catch (error) {
    return handleActionError(error);
  }
}

// ============================================================================
// 8. Disburse APPROVED Payroll Run -> Posts APPROVED PV (Dr 5020, Cr Treasury)
// ============================================================================

export async function disbursePayrollRunAction(
  input: z.infer<typeof disburseRunSchema>
): Promise<ActionResult<{ voucherNo: string }>> {
  try {
    const auth = await requireActionAnyPermission(PAYROLL_APPROVE_PERMS);
    if (!hasAnyPermission(auth, VOUCHER_APPROVE_PERMS)) {
      return {
        success: false,
        error:
          "Forbidden: disbursing payroll requires both Payroll Approval and Voucher Approval permissions.",
      };
    }

    const parsed = disburseRunSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Please fix the highlighted payroll disbursement fields.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const data = parsed.data;
    if (data.channel === "MFS") {
      if (!data.mfsProvider || !data.mfsTrxId || data.mfsTrxId.trim().length < 3) {
        return {
          success: false,
          error: "Select an MFS provider and enter a valid payroll TrxID.",
        };
      }
    }

    const existingRun = await prisma.payrollRun.findUnique({
      where: { id: data.runId },
      select: {
        id: true,
        projectId: true,
        payrollMonth: true,
        createdById: true,
      },
    });
    if (!existingRun) {
      return { success: false, error: "Payroll run not found." };
    }

    const workspace = requireActionProjectAccessById(auth, existingRun.projectId);
    const reqInfo = await getRequestMetadata();

    const txOutcome = await runWithVoucherNumberRetry((attemptOffset) =>
      prisma.$transaction(async (tx) => {
        const run = await tx.payrollRun.findUnique({
          where: { id: existingRun.id },
          select: {
            id: true,
            payrollMonth: true,
            totalPf: true,
            totalNet: true,
            status: true,
            voucherId: true,
            items: {
              select: {
                staffId: true,
                pfDeduction: true,
              },
            },
          },
        });

        if (!run) {
          return { error: "Payroll run not found." } as const;
        }
        if (run.status !== "APPROVED" || run.voucherId) {
          return {
            error:
              "Only Approved (unpaid) payroll runs can be disbursed to the accounting books.",
          } as const;
        }

        const totalNet = new Decimal(run.totalNet.toString());
        const totalPf = run.items.reduce(
          (sum, it) => sum.plus(new Decimal(it.pfDeduction.toString())),
          new Decimal(0)
        );
        if (totalNet.lte(0)) {
          return {
            error: "Payroll net total must be greater than zero.",
          } as const;
        }

        const [treasury, payrollHead] = await Promise.all([
          tx.treasuryAccount.findFirst({
            where: {
              id: data.treasuryAccountId,
              projectId: workspace.id,
              isActive: true,
            },
            select: {
              id: true,
              name: true,
              channel: true,
              institution: true,
              accountHeadId: true,
            },
          }),
          tx.accountHead.findFirst({
            where: {
              projectId: workspace.id,
              subType: "PAYROLL_EXPENSE",
              category: "EXPENSE",
              isActive: true,
            },
            orderBy: { code: "asc" },
            select: { id: true, code: true, name: true },
          }),
        ]);

        if (!treasury || treasury.channel !== data.channel) {
          return {
            error:
              "Selected paying Treasury Account is inactive or does not match the chosen channel.",
          } as const;
        }
        if (!payrollHead) {
          return {
            error:
              "Active Staff Salary & Allowances (5020 PAYROLL_EXPENSE) Account Head not found in this workspace.",
          } as const;
        }

        const totalNetStr = totalNet.toFixed(2);
        const totalPfStr = totalPf.toFixed(2);
        const totalSalaryExpense = totalNet.plus(totalPf);
        const totalSalaryExpenseStr = totalSalaryExpense.toFixed(2);
        const staffCount = run.items.length;
        const wsDisplay = workspace.isGeneral ? "CIS Central" : workspace.name;
        const defaultNarration =
          totalPf.gt(0)
            ? `${wsDisplay} Staff Payroll Disbursement (${run.payrollMonth}) — ${staffCount} staff (Net ৳${totalNetStr}, Employee PF ৳${totalPfStr})`
            : `${wsDisplay} Staff Payroll Disbursement (${run.payrollMonth}) — ${staffCount} staff`;

        const postingLines: Array<{
          accountHeadId: string;
          debit: string;
          credit: string;
          lineMemo: string;
        }> = [
          {
            accountHeadId: payrollHead.id,
            debit: totalSalaryExpenseStr,
            credit: "0.00",
            lineMemo:
              totalPf.gt(0)
                ? `Monthly salary expense (${run.payrollMonth}) — Net ৳${totalNetStr} + Employee PF ৳${totalPfStr}`
                : `Monthly salary expense (${run.payrollMonth}) — ${staffCount} staff`,
          },
          {
            accountHeadId: treasury.accountHeadId,
            debit: "0.00",
            credit: totalNetStr,
            lineMemo: `Net salary payout (${run.payrollMonth})`,
          },
        ];

        if (totalPf.gt(0)) {
          const pfHead = await ensureWorkspacePfHead(tx, workspace.id);
          postingLines.push({
            accountHeadId: pfHead.id,
            debit: "0.00",
            credit: totalPfStr,
            lineMemo: `Employee Provident Fund withheld (${run.payrollMonth})`,
          });
        }

        const voucher = await createPostedSystemVoucher(tx, {
          workspace: {
            id: workspace.id,
            code: workspace.code,
            isGeneral: workspace.isGeneral,
          },
          actorId: auth.user.id,
          voucherDateYmd: data.disbursementDate,
          mode: "PV",
          channel: data.channel,
          treasuryAccountId: treasury.id,
          treasuryInstitution: treasury.institution,
          treasuryName: treasury.name,
          payeeOrSource: `${wsDisplay} Staff Payroll (${run.payrollMonth})`,
          narration: data.narration?.trim() || defaultNarration,
          mfsProvider: data.mfsProvider || null,
          mfsTrxId: data.mfsTrxId || null,
          cheque:
            data.channel === "BANK" && data.cheque?.chequeNo?.trim()
              ? {
                  chequeNo: data.cheque.chequeNo.trim(),
                  chequeDate: data.cheque.chequeDate || data.disbursementDate,
                  payeeName:
                    data.cheque.payeeName ||
                    `${wsDisplay} Salary Disbursement`,
                  bankName:
                    data.cheque.bankName ||
                    treasury.institution ||
                    treasury.name,
                  remarks: data.cheque.remarks || null,
                }
              : null,
          lines: postingLines,
          auditSource: "STAFF_PAYROLL_DISBURSEMENT",
          auditMetadata: {
            payrollRunId: run.id,
            payrollMonth: run.payrollMonth,
            staffCount,
            totalNet: totalNetStr,
            totalPf: totalPfStr,
          },
          reqInfo,
          attemptOffset,
        });

        await tx.payrollRun.update({
          where: { id: run.id },
          data: {
            status: "PAID",
            totalPf: totalPfStr,
            voucherId: voucher.id,
          },
        });

        // Create Employee-Only PF contribution transactions atomically
        const pfContributions = run.items
          .map((item) => ({
            staffId: item.staffId,
            pfAmt: new Decimal(item.pfDeduction.toString()),
          }))
          .filter((entry) => entry.pfAmt.gt(0));

        if (pfContributions.length > 0) {
          const txDateNoon = toDhakaNoon(data.disbursementDate);
          await tx.providentFundTransaction.createMany({
            data: pfContributions.map((entry) => ({
              projectId: workspace.id,
              staffId: entry.staffId,
              payrollRunId: run.id,
              voucherId: voucher.id,
              txDate: txDateNoon,
              type: "CONTRIBUTION",
              amount: entry.pfAmt.toFixed(2),
              remarks: `Payroll PF deduction (${run.payrollMonth})`,
              createdById: auth.user.id,
            })),
          });
        }

        await logAuditEvent(
          {
            actorId: auth.user.id,
            projectId: workspace.id,
            action: "PAYROLL_RUN_PAID",
            entityType: "PayrollRun",
            entityId: run.id,
            metadata: {
              payrollMonth: run.payrollMonth,
              totalNet: totalNetStr,
              totalPf: totalPfStr,
              pfContributorsCount: pfContributions.length,
              voucherNo: voucher.voucherNo,
              channel: data.channel,
            },
            reqInfo,
          },
          tx
        );

        return { voucherNo: voucher.voucherNo, totalNetStr, totalPfStr } as const;
      })
    );

    if ("error" in txOutcome) {
      return { success: false, error: txOutcome.error };
    }

    const payrollUrl = getWorkspacePayrollPath(
      workspace.slug,
      workspace.isGeneral
    );
    await safeNotify(() =>
      createNotification({
        userId: existingRun.createdById,
        projectId: workspace.id,
        title: `Payroll ${existingRun.payrollMonth} Disbursed`,
        message: `${auth.user.name} disbursed ${existingRun.payrollMonth} payroll (৳${txOutcome.totalNetStr}) via voucher ${txOutcome.voucherNo}.`,
        category: "TREASURY",
        severity: "SUCCESS",
        actionUrl: payrollUrl,
      })
    );

    revalidatePayrollPaths(workspace.slug, workspace.isGeneral);

    return {
      success: true,
      message: `Payroll ${existingRun.payrollMonth} disbursed (৳${txOutcome.totalNetStr}) and posted via ${txOutcome.voucherNo}.`,
      data: { voucherNo: txOutcome.voucherNo },
    };
  } catch (error) {
    return handleActionError<{ voucherNo: string }>(error);
  }
}
