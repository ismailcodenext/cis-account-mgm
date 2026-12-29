import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ALL_PERMISSION_KEYS, PERMISSIONS } from "../config/permissions";
import { seedProjectAccountingDefaults } from "../lib/accounting-defaults";

const prisma = new PrismaClient();

const PROJECTS_SEED: Array<{
  code: string;
  slug: string;
  name: string;
  donorName: string | null;
  centersCount: number;
  description: string;
  isGeneral: boolean;
}> = [
  {
    code: "GENERAL",
    slug: "general",
    name: "GENERAL (Central)",
    donorName: "Community Initiative Society",
    centersCount: 0,
    description:
      "Consolidated multi-project financial overview, head office administrative expenses, advances, loans, and central liquidity control.",
    isGeneral: true,
  },
  {
    code: "NPF",
    slug: "npf",
    name: "NPF",
    donorName: "National Primary Health Fund",
    centersCount: 3,
    description:
      "National Primary Healthcare & Community Resilience Fund managed across regional health centers.",
    isGeneral: false,
  },
  {
    code: "DANISH_TV",
    slug: "danish-tv",
    name: "DANISH TV",
    donorName: "Danish TV Grant Program",
    centersCount: 2,
    description:
      "Danish Media & Community Awareness Health Initiative funded via foreign grant installments.",
    isGeneral: false,
  },
  {
    code: "DFAT",
    slug: "dfat",
    name: "DFAT",
    donorName: "DFAT Foreign Aid Program",
    centersCount: 3,
    description:
      "Department of Foreign Affairs & Trade (Australia) Maternal Health & Livelihood Support Program.",
    isGeneral: false,
  },
  {
    code: "CAMP_14_ROHINGYA",
    slug: "camp-14-rohingya",
    name: "Camp 14 Rohingya",
    donorName: "Rohingya Humanitarian Response — Camp 14",
    centersCount: 1,
    description:
      "Primary health, protection, and humanitarian response operations in Rohingya Camp 14, Cox's Bazar.",
    isGeneral: false,
  },
  {
    code: "CAMP_15_ROHINGYA",
    slug: "camp-15-rohingya",
    name: "Camp 15 Rohingya",
    donorName: "Rohingya Humanitarian Response — Camp 15",
    centersCount: 1,
    description:
      "Primary health, nutrition, and emergency community support operations in Rohingya Camp 15, Cox's Bazar.",
    isGeneral: false,
  },
];

const CENTERS_SEED = [
  {
    projectCode: "NPF",
    code: "CTR-01",
    name: "Center 01 - Dhaka Central Clinic",
    location: "Mirpur-10, Dhaka",
  },
  {
    projectCode: "NPF",
    code: "CTR-02",
    name: "Center 02 - Gazipur Field Hub",
    location: "Tongi, Gazipur",
  },
  {
    projectCode: "NPF",
    code: "CTR-03",
    name: "Center 03 - Narayanganj Outreach",
    location: "Siddhirganj, Narayanganj",
  },
  {
    projectCode: "DANISH_TV",
    code: "CTR-04",
    name: "Center 04 - Khulna Coastal Unit",
    location: "Sonadanga, Khulna",
  },
  {
    projectCode: "DANISH_TV",
    code: "CTR-05",
    name: "Center 05 - Satkhira Community Post",
    location: "Shyamnagar, Satkhira",
  },
  {
    projectCode: "DFAT",
    code: "CTR-06",
    name: "Center 06 - Sylhet Maternal Center",
    location: "Zindabazar, Sylhet",
  },
  {
    projectCode: "DFAT",
    code: "CTR-07",
    name: "Center 07 - Sunamganj Haor Clinic",
    location: "Tahirpur, Sunamganj",
  },
  {
    projectCode: "DFAT",
    code: "CTR-08",
    name: "Center 08 - Cox's Bazar Field Post",
    location: "Ukhiya, Cox's Bazar",
  },
  {
    projectCode: "CAMP_14_ROHINGYA",
    code: "CTR-09",
    name: "Center 09 - Camp 14 Health Post",
    location: "Hakimpara, Ukhiya, Cox's Bazar",
  },
  {
    projectCode: "CAMP_15_ROHINGYA",
    code: "CTR-10",
    name: "Center 10 - Camp 15 Health Post",
    location: "Jamtoli, Ukhiya, Cox's Bazar",
  },
];

const ROLES_SEED: Array<{
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  hasAllProjectsAccess: boolean;
  permissionKeys: string[];
}> = [
  {
    name: "Admin",
    slug: "admin",
    description:
      "Full system administrator with unrestricted access across all workspaces, RBAC, and audit logs.",
    isSystem: true,
    hasAllProjectsAccess: true,
    permissionKeys: ALL_PERMISSION_KEYS,
  },
  {
    name: "Accounts Manager",
    slug: "accounts-manager",
    description:
      "Checker & approver role for vouchers, bank/MFS reconciliation, cheque books, payroll review, and reporting.",
    isSystem: true,
    hasAllProjectsAccess: false,
    permissionKeys: [
      "dashboard.view",
      "dashboard.export",
      "voucher.view",
      "voucher.approve",
      "voucher.void",
      "voucher.export",
      "cashbook.view",
      "cashbook.export",
      "ledger.view",
      "ledger.export",
      "trial_balance.view",
      "trial_balance.export",
      "advance.view",
      "advance.approve",
      "advance.export",
      "loan.view",
      "loan.approve",
      "loan.export",
      "bank_mfs.view",
      "bank_mfs.create",
      "bank_mfs.edit",
      "bank_mfs.approve",
      "cheque.void",
      "bank_mfs.export",
      "bank_mfs.manage",
      "period.view",
      "period.lock",
      "staff_payroll.view",
      "staff_payroll.approve",
      "staff_payroll.export",
      "reports.view",
      "reports.export",
      "accounts.coa.manage",
      "accounts.treasury.manage",
      "accounts.voucher.create",
      "accounts.voucher.approve",
      "accounts.advance.manage",
      "accounts.loan.manage",
      "payroll.manage",
    ],
  },
  {
    name: "Project Accountant",
    slug: "project-accountant",
    description:
      "Maker role restricted to assigned project workspaces for draft vouchers, cheque issue, and payroll drafts.",
    isSystem: true,
    hasAllProjectsAccess: false,
    permissionKeys: [
      "dashboard.view",
      "voucher.view",
      "voucher.create",
      "voucher.edit",
      "cashbook.view",
      "ledger.view",
      "trial_balance.view",
      "advance.view",
      "advance.create",
      "advance.edit",
      "loan.view",
      "loan.create",
      "loan.edit",
      "bank_mfs.view",
      "bank_mfs.create",
      "staff_payroll.view",
      "staff_payroll.create",
      "staff_payroll.edit",
      "reports.view",
      "accounts.voucher.create",
    ],
  },
  {
    name: "HR / Admin Officer",
    slug: "hr-admin-officer",
    description:
      "Manages staff records, attendance allowances, and monthly payroll draft preparation.",
    isSystem: true,
    hasAllProjectsAccess: false,
    permissionKeys: [
      "dashboard.view",
      "staff_payroll.view",
      "staff_payroll.create",
      "staff_payroll.edit",
      "staff_payroll.export",
      "payroll.manage",
      "advance.view",
      "advance.create",
      "reports.view",
    ],
  },
  {
    name: "External Auditor",
    slug: "external-auditor",
    description:
      "Strictly read-only compliance & audit role with view access across assigned workspaces and report export.",
    isSystem: true,
    hasAllProjectsAccess: false,
    permissionKeys: [
      "dashboard.view",
      "voucher.view",
      "cashbook.view",
      "ledger.view",
      "trial_balance.view",
      "advance.view",
      "loan.view",
      "bank_mfs.view",
      "period.view",
      "staff_payroll.view",
      "reports.view",
      "reports.export",
    ],
  },
];

const DEMO_USERS_SEED: Array<{
  name: string;
  email: string;
  username: string;
  password: string;
  phone: string;
  designation: string;
  roleSlug: string;
  projectCodes: string[];
}> = [
  {
    name: "Tariqul Islam",
    email: "admin@cis-bd.org",
    username: "admin",
    password: "CisAdmin@2026!",
    phone: "+880 1711-000101",
    designation: "Director of Finance & IT",
    roleSlug: "admin",
    projectCodes: [
      "GENERAL",
      "NPF",
      "DANISH_TV",
      "DFAT",
      "CAMP_14_ROHINGYA",
      "CAMP_15_ROHINGYA",
    ],
  },
  {
    name: "Farhana Rahman",
    email: "manager@cis-bd.org",
    username: "accounts.manager",
    password: "CisManager@2026!",
    phone: "+880 1711-000102",
    designation: "Senior Accounts Manager",
    roleSlug: "accounts-manager",
    projectCodes: [
      "GENERAL",
      "NPF",
      "DANISH_TV",
      "DFAT",
      "CAMP_14_ROHINGYA",
      "CAMP_15_ROHINGYA",
    ],
  },
  {
    name: "Kamrul Hasan",
    email: "npf.accountant@cis-bd.org",
    username: "npf.accountant",
    password: "CisNpf@2026!",
    phone: "+880 1711-000103",
    designation: "Project Accountant (NPF)",
    roleSlug: "project-accountant",
    projectCodes: ["NPF"],
  },
  {
    name: "Nusrat Jahan",
    email: "hr@cis-bd.org",
    username: "hr.officer",
    password: "CisHr@2026!",
    phone: "+880 1711-000104",
    designation: "HR & Administration Officer",
    roleSlug: "hr-admin-officer",
    projectCodes: ["GENERAL", "NPF"],
  },
  {
    name: "Mahmudul Karim FCA",
    email: "auditor@cis-bd.org",
    username: "ext.auditor",
    password: "CisAudit@2026!",
    phone: "+880 1711-000105",
    designation: "External Compliance Auditor",
    roleSlug: "external-auditor",
    projectCodes: [
      "GENERAL",
      "NPF",
      "DANISH_TV",
      "DFAT",
      "CAMP_14_ROHINGYA",
      "CAMP_15_ROHINGYA",
    ],
  },
];

async function main() {
  console.log("Seeding CIS NGO Fund Accounting & Staff Management System (Phase 1)...");

  // 1. Upsert Permissions
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const saved = await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
      create: {
        key: perm.key,
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
    });
    permissionMap.set(saved.key, saved.id);
  }
  console.log(`  ✔ Upserted ${permissionMap.size} canonical permissions.`);

  // 2. Upsert Projects (Workspaces)
  const projectMap = new Map<string, string>();
  for (const proj of PROJECTS_SEED) {
    const saved = await prisma.project.upsert({
      where: { code: proj.code },
      update: {
        slug: proj.slug,
        name: proj.name,
        donorName: proj.donorName,
        centersCount: proj.centersCount,
        description: proj.description,
        isGeneral: proj.isGeneral,
      },
      create: {
        code: proj.code,
        slug: proj.slug,
        name: proj.name,
        donorName: proj.donorName,
        centersCount: proj.centersCount,
        description: proj.description,
        isGeneral: proj.isGeneral,
        isActive: true,
      },
    });
    projectMap.set(saved.code, saved.id);
  }
  console.log(
    `  ✔ Upserted ${projectMap.size} workspaces (GENERAL + ${projectMap.size - 1} Projects).`
  );

  // 2b. Idempotently seed starter Chart of Accounts & Treasury Accounts for all 6 workspaces
  let totalHeads = 0;
  let totalTreasury = 0;
  for (const proj of PROJECTS_SEED) {
    const projectId = projectMap.get(proj.code);
    if (!projectId) continue;
    const seeded = await seedProjectAccountingDefaults(prisma, {
      projectId,
      projectCode: proj.code,
      projectName: proj.name,
      isGeneral: proj.isGeneral,
    });
    totalHeads += seeded.headsCreatedOrVerified;
    totalTreasury += seeded.treasuryCreatedOrVerified;
  }
  console.log(
    `  ✔ Ensured ${totalHeads} starter Account Heads & ${totalTreasury} Treasury Accounts across ${projectMap.size} workspaces.`
  );

  // 3. Upsert Centers
  let centerCount = 0;
  for (const center of CENTERS_SEED) {
    const projectId = projectMap.get(center.projectCode);
    if (!projectId) continue;
    await prisma.center.upsert({
      where: {
        projectId_code: {
          projectId,
          code: center.code,
        },
      },
      update: {
        name: center.name,
        location: center.location,
        isActive: true,
      },
      create: {
        projectId,
        code: center.code,
        name: center.name,
        location: center.location,
        isActive: true,
      },
    });
    centerCount++;
  }
  console.log(`  ✔ Upserted ${centerCount} health & field centers.`);

  // 4. Upsert Roles & Sync RolePermissions
  const roleMap = new Map<string, string>();
  for (const roleDef of ROLES_SEED) {
    const role = await prisma.role.upsert({
      where: { slug: roleDef.slug },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        hasAllProjectsAccess: roleDef.hasAllProjectsAccess,
      },
      create: {
        name: roleDef.name,
        slug: roleDef.slug,
        description: roleDef.description,
        isSystem: roleDef.isSystem,
        hasAllProjectsAccess: roleDef.hasAllProjectsAccess,
      },
    });
    roleMap.set(role.slug, role.id);

    const desiredPermissionIds = roleDef.permissionKeys
      .map((k) => permissionMap.get(k))
      .filter((id): id is string => Boolean(id));

    // Additive sync so re-seeding never wipes live admin permission customizations
    if (desiredPermissionIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: desiredPermissionIds.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
  }
  console.log(`  ✔ Upserted ${roleMap.size} canonical system roles with additive permissions.`);

  // 5. Upsert Demo Users & Additive Project Access
  const userMap = new Map<string, string>();
  for (const userDef of DEMO_USERS_SEED) {
    const roleId = roleMap.get(userDef.roleSlug);
    if (!roleId) continue;

    const existingUser = await prisma.user.findUnique({
      where: { email: userDef.email },
      select: { id: true, email: true },
    });

    const user = existingUser
      ? await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            name: userDef.name,
            phone: userDef.phone,
            designation: userDef.designation,
          },
          select: { id: true, email: true },
        })
      : await prisma.user.create({
          data: {
            name: userDef.name,
            email: userDef.email,
            username: userDef.username,
            passwordHash: await bcrypt.hash(userDef.password, 12),
            phone: userDef.phone,
            designation: userDef.designation,
            roleId,
            isActive: true,
            mustChangePassword: false,
          },
          select: { id: true, email: true },
        });
    userMap.set(user.email, user.id);

    const desiredProjectIds = userDef.projectCodes
      .map((code) => projectMap.get(code))
      .filter((id): id is string => Boolean(id));

    if (desiredProjectIds.length > 0) {
      await prisma.userProjectAccess.createMany({
        data: desiredProjectIds.map((projectId) => ({
          userId: user.id,
          projectId,
        })),
        skipDuplicates: true,
      });
    }
  }

  // 6. Ensure initial seed audit entry exists (idempotent)
  const existingSeedLog = await prisma.auditLog.findFirst({
    where: { action: "SYSTEM_SEEDED" },
  });
  if (!existingSeedLog) {
    const adminUser = await prisma.user.findUnique({
      where: { email: "admin@cis-bd.org" },
      select: { id: true },
    });
    await prisma.auditLog.create({
      data: {
        userId: adminUser?.id ?? null,
        action: "SYSTEM_SEEDED",
        entityType: "System",
        entityId: "phase-1-init",
        metadata: {
          workspaces: PROJECTS_SEED.map((p) => p.code),
          roles: ROLES_SEED.map((r) => r.slug),
          usersCount: DEMO_USERS_SEED.length,
        },
        ipAddress: "127.0.0.1",
        userAgent: "prisma/seed.ts",
      },
    });
  }

  // 7. Seed initial workspace-scoped notifications (100% idempotent per user)
  const generalProjectId = projectMap.get("GENERAL") ?? null;
  const npfProjectId = projectMap.get("NPF") ?? null;
  const dfatProjectId = projectMap.get("DFAT") ?? null;
  const nowMs = Date.now();
  const minutesAgo = (mins: number) => new Date(nowMs - mins * 60 * 1000);

  const starterNotificationsByEmail: Record<
    string,
    Array<{
      projectId: string | null;
      title: string;
      message: string;
      category: string;
      severity: string;
      actionUrl: string | null;
      isRead?: boolean;
      readAt?: Date | null;
      createdAt: Date;
    }>
  > = {
    "admin@cis-bd.org": [
      {
        projectId: generalProjectId,
        title: "Overdue Cheque Clearance (>3 Days)",
        message:
          "Issued cheques in the consolidated treasury queue have exceeded the 3-day bank clearing window and require review.",
        category: "TREASURY",
        severity: "CRITICAL",
        actionUrl: "/general#pending-cheques",
        createdAt: minutesAgo(14),
      },
      {
        projectId: generalProjectId,
        title: "Treasury & MFS Liquidity Check",
        message:
          "Verify daily bKash, Nagad, Rocket, and bank liquidity balances across Head Office and field center channels.",
        category: "TREASURY",
        severity: "WARNING",
        actionUrl: "/general#liquidity-summary",
        createdAt: minutesAgo(58),
      },
      {
        projectId: null,
        title: "Security & Audit Governance Active",
        message:
          "All user role updates, session revocations, and failed authentication lockouts are being recorded in the audit log.",
        category: "SECURITY",
        severity: "INFO",
        actionUrl: "/admin/audit-logs",
        createdAt: minutesAgo(185),
      },
      {
        projectId: npfProjectId,
        title: "NPF Voucher Queue Ready for Review",
        message:
          "NPF project draft vouchers have been prepared for supervisory check across Mirpur, Gazipur, and Narayanganj centers.",
        category: "APPROVAL",
        severity: "SUCCESS",
        actionUrl: "/projects/npf/voucher",
        isRead: true,
        readAt: minutesAgo(120),
        createdAt: minutesAgo(360),
      },
    ],
    "manager@cis-bd.org": [
      {
        projectId: generalProjectId,
        title: "Overdue Cheque Clearance Alert",
        message:
          "Pending cheques exceeding 3 banking days are flagged under GENERAL Treasury for immediate follow-up.",
        category: "TREASURY",
        severity: "CRITICAL",
        actionUrl: "/general#pending-cheques",
        createdAt: minutesAgo(18),
      },
      {
        projectId: generalProjectId,
        title: "Multi-Channel Reconciliation Reminder",
        message:
          "Review cash-in-transit and MFS settlement batches against consolidated bank balances.",
        category: "TREASURY",
        severity: "WARNING",
        actionUrl: "/general#liquidity-summary",
        createdAt: minutesAgo(75),
      },
      {
        projectId: dfatProjectId,
        title: "DFAT Project Vouchers Awaiting Approval",
        message:
          "Program disbursement vouchers under DFAT centers are queued for Accounts Manager verification.",
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: "/projects/dfat/voucher",
        createdAt: minutesAgo(210),
      },
    ],
    "npf.accountant@cis-bd.org": [
      {
        projectId: npfProjectId,
        title: "NPF Draft Vouchers Pending Review",
        message:
          "Double-check supporting invoices and center codes on open NPF vouchers before checker submission.",
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: "/projects/npf/voucher",
        createdAt: minutesAgo(22),
      },
      {
        projectId: npfProjectId,
        title: "NPF Field Advance Adjustment Due",
        message:
          "Outstanding field imprest advances for NPF centers require supporting bills and settlement entries.",
        category: "TREASURY",
        severity: "WARNING",
        actionUrl: "/projects/npf/advance",
        createdAt: minutesAgo(110),
      },
      {
        projectId: npfProjectId,
        title: "NPF Cashbook Closing Synchronized",
        message:
          "Daily NPF cashbook opening and closing balances are aligned with center petty cash records.",
        category: "SYSTEM",
        severity: "SUCCESS",
        actionUrl: "/projects/npf/cashbook",
        isRead: true,
        readAt: minutesAgo(240),
        createdAt: minutesAgo(420),
      },
    ],
    "hr@cis-bd.org": [
      {
        projectId: npfProjectId,
        title: "NPF Staff Payroll Preparation Open",
        message:
          "Monthly staff roster, allowances, and payroll schedules for NPF centers are ready for HR verification.",
        category: "APPROVAL",
        severity: "INFO",
        actionUrl: "/projects/npf/staff-payroll",
        createdAt: minutesAgo(35),
      },
      {
        projectId: null,
        title: "Review Account Security & Sessions",
        message:
          "Keep your password rotated and inspect active browser sessions regularly from Account Security.",
        category: "SECURITY",
        severity: "INFO",
        actionUrl: "/profile",
        createdAt: minutesAgo(290),
      },
    ],
    "auditor@cis-bd.org": [
      {
        projectId: generalProjectId,
        title: "Consolidated Financial Overview Available",
        message:
          "Read-only access is enabled for FY 2026–27 consolidated income, expenditure, and variance reviews.",
        category: "SYSTEM",
        severity: "INFO",
        actionUrl: "/general",
        createdAt: minutesAgo(40),
      },
      {
        projectId: npfProjectId,
        title: "NPF Trial Balance Ready for Inspection",
        message:
          "Verify debit and credit ledger equilibrium across NPF accounts in the Trial Balance module.",
        category: "SYSTEM",
        severity: "SUCCESS",
        actionUrl: "/projects/npf/trial-balance",
        createdAt: minutesAgo(195),
      },
    ],
  };

  let seededNotificationCount = 0;
  for (const [email, items] of Object.entries(starterNotificationsByEmail)) {
    const userId = userMap.get(email);
    if (!userId || items.length === 0) continue;

    const existingCount = await prisma.notification.count({
      where: { userId },
    });
    if (existingCount === 0) {
      await prisma.notification.createMany({
        data: items.map((item) => ({
          userId,
          projectId: item.projectId,
          title: item.title,
          message: item.message,
          category: item.category,
          severity: item.severity,
          actionUrl: item.actionUrl,
          isRead: item.isRead ?? false,
          readAt: item.readAt ?? null,
          createdAt: item.createdAt,
        })),
      });
      seededNotificationCount += items.length;
    }
  }
  console.log(
    `  ✔ Seeded ${seededNotificationCount} starter workspace-scoped notification(s).`
  );

  console.log("\n==============================================================");
  console.log("  CIS Accounts Phase 1 Seed Completed Successfully");
  console.log("==============================================================");
  console.log("  Demo Accounts (Email / Username | Password | Role | Scope):");
  for (const u of DEMO_USERS_SEED) {
    console.log(
      `  • ${u.email} (${u.username}) | ${u.password} | ${u.roleSlug} | [${u.projectCodes.join(", ")}]`
    );
  }
  console.log("==============================================================\n");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
