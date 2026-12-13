import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ALL_PERMISSION_KEYS, PERMISSIONS } from "../config/permissions";

const prisma = new PrismaClient();

const PROJECTS_SEED = [
  {
    code: "GENERAL",
    slug: "general",
    name: "GENERAL (Central Mother Workspace)",
    description:
      "Consolidated multi-project financial overview, head office administrative expenses, and central liquidity control.",
    isGeneral: true,
  },
  {
    code: "NPF",
    slug: "npf",
    name: "NPF Project",
    description:
      "National Primary Healthcare & Community Resilience Fund managed across regional health centers.",
    isGeneral: false,
  },
  {
    code: "DANISH_TV",
    slug: "danish-tv",
    name: "DANISH TV Project",
    description:
      "Danish Media & Community Awareness Health Initiative funded via foreign grant installments.",
    isGeneral: false,
  },
  {
    code: "DFAT",
    slug: "dfat",
    name: "DFAT Project",
    description:
      "Department of Foreign Affairs & Trade (Australia) Maternal Health & Livelihood Support Program.",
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
    ],
  },
  {
    name: "Project Accountant",
    slug: "project-accountant",
    description:
      "Maker role restricted to assigned project workspaces for draft vouchers, advances, loans, cheque issue, and payroll drafts.",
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
    projectCodes: ["GENERAL", "NPF", "DANISH_TV", "DFAT"],
  },
  {
    name: "Farhana Rahman",
    email: "manager@cis-bd.org",
    username: "accounts.manager",
    password: "CisManager@2026!",
    phone: "+880 1711-000102",
    designation: "Senior Accounts Manager",
    roleSlug: "accounts-manager",
    projectCodes: ["GENERAL", "NPF", "DANISH_TV", "DFAT"],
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
    projectCodes: ["GENERAL", "NPF", "DANISH_TV", "DFAT"],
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
        description: proj.description,
        isGeneral: proj.isGeneral,
        isActive: true,
      },
      create: {
        code: proj.code,
        slug: proj.slug,
        name: proj.name,
        description: proj.description,
        isGeneral: proj.isGeneral,
        isActive: true,
      },
    });
    projectMap.set(saved.code, saved.id);
  }
  console.log(`  ✔ Upserted ${projectMap.size} workspaces (GENERAL + 3 Projects).`);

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

    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: desiredPermissionIds.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })),
        skipDuplicates: true,
      }),
    ]);
  }
  console.log(`  ✔ Upserted ${roleMap.size} canonical system roles with permissions.`);

  // 5. Upsert Demo Users & Project Access
  for (const userDef of DEMO_USERS_SEED) {
    const roleId = roleMap.get(userDef.roleSlug);
    if (!roleId) continue;

    const passwordHash = await bcrypt.hash(userDef.password, 12);

    const user = await prisma.user.upsert({
      where: { email: userDef.email },
      update: {
        name: userDef.name,
        username: userDef.username,
        phone: userDef.phone,
        designation: userDef.designation,
        roleId,
        isActive: true,
      },
      create: {
        name: userDef.name,
        email: userDef.email,
        username: userDef.username,
        passwordHash,
        phone: userDef.phone,
        designation: userDef.designation,
        roleId,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const desiredProjectIds = userDef.projectCodes
      .map((code) => projectMap.get(code))
      .filter((id): id is string => Boolean(id));

    await prisma.$transaction([
      prisma.userProjectAccess.deleteMany({ where: { userId: user.id } }),
      prisma.userProjectAccess.createMany({
        data: desiredProjectIds.map((projectId) => ({
          userId: user.id,
          projectId,
        })),
        skipDuplicates: true,
      }),
    ]);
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
