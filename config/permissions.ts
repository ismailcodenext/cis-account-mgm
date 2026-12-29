export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "approve",
  "void",
  "export",
  "lock_period",
  "manage",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export interface PermissionDefinition {
  key: string;
  module: string;
  action: PermissionAction;
  description: string;
}

export interface PermissionModuleGroup {
  module: string;
  label: string;
  description: string;
  category: "accounting" | "operations" | "administration";
}

export const PERMISSION_MODULES: PermissionModuleGroup[] = [
  {
    module: "dashboard",
    label: "Dashboards",
    description: "Consolidated central dashboard and project financial KPIs",
    category: "accounting",
  },
  {
    module: "voucher",
    label: "Vouchers",
    description: "Payment, receipt, journal, and contra vouchers",
    category: "accounting",
  },
  {
    module: "cashbook",
    label: "Cashbook",
    description: "Multi-channel cash, bank, and MFS daily book",
    category: "accounting",
  },
  {
    module: "ledger",
    label: "General Ledger",
    description: "Chart of accounts and head-wise ledger statements",
    category: "accounting",
  },
  {
    module: "trial_balance",
    label: "Trial Balance",
    description: "Balanced debit/credit trial balance statements",
    category: "accounting",
  },
  {
    module: "advance",
    label: "Advance",
    description: "Staff & vendor advances and settlement tracking",
    category: "accounting",
  },
  {
    module: "loan",
    label: "Loan (Liability)",
    description: "Bank & institutional loan liabilities and repayments",
    category: "accounting",
  },
  {
    module: "bank_mfs",
    label: "Bank, Cheque & MFS",
    description: "Bank reconciliation, cheque books, voiding, and MFS wallets",
    category: "accounting",
  },
  {
    module: "accounts_coa",
    label: "Chart of Accounts",
    description: "Create and configure workspace account heads and opening balances",
    category: "accounting",
  },
  {
    module: "accounts_treasury",
    label: "Treasury Accounts",
    description: "Manage Cash vaults, Bank accounts, and MFS wallets per workspace",
    category: "accounting",
  },
  {
    module: "accounts_voucher",
    label: "Accounting Vouchers",
    description: "Post and approve double-entry RV, PV, CV, and JV vouchers",
    category: "accounting",
  },
  {
    module: "period",
    label: "Accounting Periods",
    description: "Monthly and fiscal year closing & period lock controls",
    category: "accounting",
  },
  {
    module: "staff_payroll",
    label: "Staff & Payroll",
    description: "Employee profiles, allowances, and monthly payroll runs",
    category: "operations",
  },
  {
    module: "reports",
    label: "Financial Reports",
    description: "Donor reports, NGOAB packs, and variance exports",
    category: "operations",
  },
  {
    module: "admin_projects",
    label: "Admin: Projects",
    description: "Create, edit, and archive donor project workspaces",
    category: "administration",
  },
  {
    module: "admin_users",
    label: "Admin: Users",
    description: "User accounts, status toggles, and project workspace access",
    category: "administration",
  },
  {
    module: "admin_roles",
    label: "Admin: Roles",
    description: "RBAC role definitions and permission matrix governance",
    category: "administration",
  },
  {
    module: "admin_audit",
    label: "Admin: Audit Logs",
    description: "Immutable security and administrative audit trail viewer",
    category: "administration",
  },
];

export const PERMISSIONS: PermissionDefinition[] = [
  // Dashboard
  {
    key: "dashboard.view",
    module: "dashboard",
    action: "view",
    description: "View GENERAL and assigned project dashboards",
  },
  {
    key: "dashboard.export",
    module: "dashboard",
    action: "export",
    description: "Export dashboard KPI summaries",
  },

  // Voucher
  {
    key: "voucher.view",
    module: "voucher",
    action: "view",
    description: "View vouchers and supporting metadata",
  },
  {
    key: "voucher.create",
    module: "voucher",
    action: "create",
    description: "Create draft vouchers",
  },
  {
    key: "voucher.edit",
    module: "voucher",
    action: "edit",
    description: "Edit draft or returned vouchers",
  },
  {
    key: "voucher.approve",
    module: "voucher",
    action: "approve",
    description: "Verify and approve submitted vouchers",
  },
  {
    key: "voucher.void",
    module: "voucher",
    action: "void",
    description: "Void or reverse posted vouchers",
  },
  {
    key: "voucher.export",
    module: "voucher",
    action: "export",
    description: "Export voucher registers",
  },

  // Cashbook
  {
    key: "cashbook.view",
    module: "cashbook",
    action: "view",
    description: "View Cash, Bank, and MFS cashbook entries",
  },
  {
    key: "cashbook.export",
    module: "cashbook",
    action: "export",
    description: "Export cashbook statements",
  },

  // Ledger
  {
    key: "ledger.view",
    module: "ledger",
    action: "view",
    description: "View account ledgers",
  },
  {
    key: "ledger.export",
    module: "ledger",
    action: "export",
    description: "Export ledger statements",
  },

  // Trial Balance
  {
    key: "trial_balance.view",
    module: "trial_balance",
    action: "view",
    description: "View trial balance schedules",
  },
  {
    key: "trial_balance.export",
    module: "trial_balance",
    action: "export",
    description: "Export trial balance schedules",
  },

  // Advance
  {
    key: "advance.view",
    module: "advance",
    action: "view",
    description: "View staff and supplier advances",
  },
  {
    key: "advance.create",
    module: "advance",
    action: "create",
    description: "Record new advance requests",
  },
  {
    key: "advance.edit",
    module: "advance",
    action: "edit",
    description: "Update draft advance and settlement records",
  },
  {
    key: "advance.approve",
    module: "advance",
    action: "approve",
    description: "Approve advance disbursements and adjustments",
  },
  {
    key: "advance.export",
    module: "advance",
    action: "export",
    description: "Export advance aging reports",
  },
  {
    key: "accounts.advance.manage",
    module: "advance",
    action: "manage",
    description: "Manage GENERAL advances and settlement adjustments",
  },

  // Loan
  {
    key: "loan.view",
    module: "loan",
    action: "view",
    description: "View bank and institutional loan liabilities",
  },
  {
    key: "loan.create",
    module: "loan",
    action: "create",
    description: "Record loan drawdowns and repayment drafts",
  },
  {
    key: "loan.edit",
    module: "loan",
    action: "edit",
    description: "Edit draft loan entries",
  },
  {
    key: "loan.approve",
    module: "loan",
    action: "approve",
    description: "Approve loan schedules and repayments",
  },
  {
    key: "loan.export",
    module: "loan",
    action: "export",
    description: "Export loan liability schedules",
  },
  {
    key: "accounts.loan.manage",
    module: "loan",
    action: "manage",
    description: "Manage GENERAL institutional loan liabilities and repayments",
  },

  // Chart of Accounts, Treasury & Core Accounting
  {
    key: "accounts.coa.manage",
    module: "accounts_coa",
    action: "manage",
    description: "Create, edit, and archive Chart of Accounts heads",
  },
  {
    key: "accounts.treasury.manage",
    module: "accounts_treasury",
    action: "manage",
    description: "Create, edit, and toggle Cash, Bank, and MFS treasury accounts",
  },
  {
    key: "accounts.voucher.create",
    module: "accounts_voucher",
    action: "create",
    description: "Create and submit double-entry accounting vouchers",
  },
  {
    key: "accounts.voucher.approve",
    module: "accounts_voucher",
    action: "approve",
    description: "Approve, reject, or void posted accounting vouchers",
  },

  // Bank, Cheque & MFS
  {
    key: "bank_mfs.view",
    module: "bank_mfs",
    action: "view",
    description: "View bank accounts, cheque registers, and MFS wallets",
  },
  {
    key: "bank_mfs.create",
    module: "bank_mfs",
    action: "create",
    description: "Issue cheques and log MFS disbursement references",
  },
  {
    key: "bank_mfs.edit",
    module: "bank_mfs",
    action: "edit",
    description: "Update pending encashment dates and reconciliation notes",
  },
  {
    key: "bank_mfs.approve",
    module: "bank_mfs",
    action: "approve",
    description: "Approve bank and MFS reconciliations",
  },
  {
    key: "cheque.void",
    module: "bank_mfs",
    action: "void",
    description: "Void damaged, cancelled, or stale cheque leaves",
  },
  {
    key: "bank_mfs.export",
    module: "bank_mfs",
    action: "export",
    description: "Export bank and MFS reconciliation statements",
  },
  {
    key: "bank_mfs.manage",
    module: "bank_mfs",
    action: "manage",
    description: "Register cheque books and configure bank/MFS accounts",
  },

  // Period Closing
  {
    key: "period.view",
    module: "period",
    action: "view",
    description: "View accounting period lock status",
  },
  {
    key: "period.lock",
    module: "period",
    action: "lock_period",
    description: "Lock or reopen monthly and fiscal accounting periods",
  },

  // Staff & Payroll
  {
    key: "staff_payroll.view",
    module: "staff_payroll",
    action: "view",
    description: "View staff roster and payroll sheets",
  },
  {
    key: "staff_payroll.create",
    module: "staff_payroll",
    action: "create",
    description: "Add staff profiles and prepare draft payroll sheets",
  },
  {
    key: "staff_payroll.edit",
    module: "staff_payroll",
    action: "edit",
    description: "Edit staff records and draft payroll runs",
  },
  {
    key: "staff_payroll.approve",
    module: "staff_payroll",
    action: "approve",
    description: "Review and approve monthly payroll disbursements",
  },
  {
    key: "staff_payroll.export",
    module: "staff_payroll",
    action: "export",
    description: "Export payroll registers and bank advice sheets",
  },
  {
    key: "payroll.manage",
    module: "staff_payroll",
    action: "manage",
    description: "Manage staff records, payroll runs, and disbursement postings",
  },

  // Reports
  {
    key: "reports.view",
    module: "reports",
    action: "view",
    description: "View financial and donor compliance reports",
  },
  {
    key: "reports.export",
    module: "reports",
    action: "export",
    description: "Export PDF/Excel donor and audit reports",
  },

  // Admin: Projects
  {
    key: "admin.projects.manage",
    module: "admin_projects",
    action: "manage",
    description: "Create, configure, and archive CIS project workspaces",
  },

  // Admin: Users
  {
    key: "admin.users.view",
    module: "admin_users",
    action: "view",
    description: "View users and workspace assignments",
  },
  {
    key: "admin.users.create",
    module: "admin_users",
    action: "create",
    description: "Create new user accounts",
  },
  {
    key: "admin.users.edit",
    module: "admin_users",
    action: "edit",
    description: "Edit user profile, role, and password reset",
  },
  {
    key: "admin.users.manage",
    module: "admin_users",
    action: "manage",
    description: "Activate/deactivate users, force logout, and assign projects",
  },

  // Admin: Roles
  {
    key: "admin.roles.view",
    module: "admin_roles",
    action: "view",
    description: "View roles and permission matrices",
  },
  {
    key: "admin.roles.create",
    module: "admin_roles",
    action: "create",
    description: "Create custom RBAC roles",
  },
  {
    key: "admin.roles.edit",
    module: "admin_roles",
    action: "edit",
    description: "Edit role metadata and permission assignments",
  },
  {
    key: "admin.roles.manage",
    module: "admin_roles",
    action: "manage",
    description: "Delete non-system roles and toggle all-project access",
  },

  // Admin: Audit Logs
  {
    key: "admin.audit.view",
    module: "admin_audit",
    action: "view",
    description: "View immutable system audit logs",
  },
  {
    key: "admin.audit.export",
    module: "admin_audit",
    action: "export",
    description: "Export audit logs for compliance",
  },
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export const ADMIN_PERMISSION_KEYS = PERMISSIONS.filter((p) =>
  p.key.startsWith("admin.")
).map((p) => p.key);

export const ACTION_LABELS: Record<PermissionAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  approve: "Approve",
  void: "Void",
  export: "Export",
  lock_period: "Lock Period",
  manage: "Manage",
};

export function hasAdminPermission(permissionKeys: Iterable<string>): boolean {
  for (const key of permissionKeys) {
    if (key.startsWith("admin.")) return true;
  }
  return false;
}
