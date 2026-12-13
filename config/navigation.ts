export interface NavItem {
  label: string;
  href: string;
  icon:
    | "LayoutDashboard"
    | "Receipt"
    | "AlertTriangle"
    | "Landmark"
    | "BookOpen"
    | "Scale"
    | "FileSpreadsheet"
    | "FileCheck2"
    | "Wallet"
    | "HandCoins"
    | "Users"
    | "ShieldCheck"
    | "ScrollText"
    | "UserCog";
  permission?: string;
  badge?: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export function getGeneralNavigation(): NavSection[] {
  return [
    {
      title: "GENERAL Mother Workspace",
      items: [
        {
          label: "Consolidated Overview",
          href: "/general",
          icon: "LayoutDashboard",
          permission: "dashboard.view",
        },
        {
          label: "General Admin Expenses",
          href: "/general/expenses",
          icon: "Receipt",
          permission: "dashboard.view",
          badge: "Part B",
        },
        {
          label: "Pending Cheque Alerts",
          href: "/general#pending-cheques",
          icon: "AlertTriangle",
          permission: "dashboard.view",
        },
        {
          label: "Bank & MFS Summary",
          href: "/general#liquidity-summary",
          icon: "Landmark",
          permission: "dashboard.view",
        },
      ],
    },
  ];
}

export function getProjectNavigation(projectSlug: string): NavSection[] {
  const base = `/projects/${projectSlug}`;
  return [
    {
      title: "Project Overview",
      items: [
        {
          label: "Project Dashboard",
          href: base,
          icon: "LayoutDashboard",
          permission: "dashboard.view",
        },
      ],
    },
    {
      title: "Core Accounting (6 Modules)",
      items: [
        {
          label: "Cashbook",
          href: `${base}/cashbook`,
          icon: "BookOpen",
          permission: "cashbook.view",
        },
        {
          label: "Trial Balance",
          href: `${base}/trial-balance`,
          icon: "Scale",
          permission: "trial_balance.view",
        },
        {
          label: "Ledger",
          href: `${base}/ledger`,
          icon: "FileSpreadsheet",
          permission: "ledger.view",
        },
        {
          label: "Voucher",
          href: `${base}/voucher`,
          icon: "FileCheck2",
          permission: "voucher.view",
        },
        {
          label: "Advance",
          href: `${base}/advance`,
          icon: "Wallet",
          permission: "advance.view",
        },
        {
          label: "Loan (Liability)",
          href: `${base}/loan`,
          icon: "HandCoins",
          permission: "loan.view",
        },
      ],
    },
    {
      title: "Human Resources",
      items: [
        {
          label: "Staff & Payroll",
          href: `${base}/staff-payroll`,
          icon: "Users",
          permission: "staff_payroll.view",
        },
      ],
    },
  ];
}

export function getAdminNavigation(): NavSection {
  return {
    title: "Administration (Live DB)",
    items: [
      {
        label: "User Management",
        href: "/admin/users",
        icon: "UserCog",
        permission: "admin.users.view",
      },
      {
        label: "Role & Permissions",
        href: "/admin/roles",
        icon: "ShieldCheck",
        permission: "admin.roles.view",
      },
      {
        label: "Audit Logs",
        href: "/admin/audit-logs",
        icon: "ScrollText",
        permission: "admin.audit.view",
      },
    ],
  };
}
