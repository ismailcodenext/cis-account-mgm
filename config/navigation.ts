import type { WorkspaceSummary } from "@/types";

export const LAST_WORKSPACE_COOKIE_NAME = "cis_last_workspace";

export type NavIconName =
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
  | "PiggyBank"
  | "Users"
  | "ShieldCheck"
  | "ScrollText"
  | "UserCog"
  | "FolderKanban"
  | "Layers"
  | "Building2"
  | "Briefcase"
  | "User"
  | "ListTree";

export interface NavChildItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconName;
  permission?: string;
  permissionsAny?: string[];
  badge?: string;
  /** Marks the currently active workspace inside a Projects group */
  isCurrentWorkspace?: boolean;
  /** True for workspace switch links that should not auto-drill on route load */
  skipAutoDrill?: boolean;
}

export interface NavNode {
  id: string;
  label: string;
  icon: NavIconName;
  href?: string;
  badge?: string;
  permission?: string;
  permissionsAny?: string[];
  children?: NavChildItem[];
}

export interface NavigationTreeResult {
  items: NavNode[];
  workspaceSubtitle: string;
  workspaceBadge: string;
  effectiveWorkspaceSlug: string | null;
}

function formatWorkspaceLabel(workspace: WorkspaceSummary): string {
  if (workspace.isGeneral) return "CIS Central";
  return workspace.name || workspace.code.replace(/_/g, " ");
}

function hasRequiredPerm(
  item: { permission?: string; permissionsAny?: string[] },
  permSet: Set<string>
): boolean {
  if (item.permissionsAny && item.permissionsAny.length > 0) {
    return item.permissionsAny.some((key) => permSet.has(key));
  }
  if (item.permission) {
    return permSet.has(item.permission);
  }
  return true;
}

/**
 * Returns RBAC-gated Administration links pinned in the sidebar footer dock
 * across all workspaces (Expanded upward popover & Collapsed right-side flyout).
 */
export function buildAdminNavigation(permissions: string[]): NavChildItem[] {
  const permSet = new Set(permissions);
  const candidates: NavChildItem[] = [
    {
      id: "admin-projects",
      label: "Projects",
      href: "/admin/projects",
      icon: "FolderKanban",
      permission: "admin.projects.manage",
    },
    {
      id: "admin-users",
      label: "User Management",
      href: "/admin/users",
      icon: "UserCog",
      permission: "admin.users.view",
    },
    {
      id: "admin-roles",
      label: "Roles & Permissions",
      href: "/admin/roles",
      icon: "ShieldCheck",
      permission: "admin.roles.view",
    },
    {
      id: "admin-audit",
      label: "Audit Logs",
      href: "/admin/audit-logs",
      icon: "ScrollText",
      permission: "admin.audit.view",
    },
  ];
  return candidates.filter((item) => hasRequiredPerm(item, permSet));
}

function buildProjectSwitchChildren(
  workspaces: WorkspaceSummary[],
  activeSlug: string | null
): NavChildItem[] {
  const projectWorkspaces = workspaces.filter((w) => !w.isGeneral);
  if (projectWorkspaces.length === 0) return [];

  return [
    {
      id: "ws-all-projects",
      label: "All Projects Overview",
      href: "/projects",
      icon: "Layers",
      skipAutoDrill: true,
    },
    ...projectWorkspaces.map((w) => {
      const isCurrent = activeSlug !== null && w.slug === activeSlug;
      return {
        id: `ws-${w.slug}`,
        label: formatWorkspaceLabel(w),
        href: `/projects/${w.slug}`,
        icon: "Briefcase" as NavIconName,
        badge: isCurrent ? "Active" : undefined,
        isCurrentWorkspace: isCurrent,
        skipAutoDrill: true,
      };
    }),
  ];
}

function filterNavNodes(nodes: NavNode[], permSet: Set<string>): NavNode[] {
  const filtered: NavNode[] = [];
  for (const node of nodes) {
    if (!hasRequiredPerm(node, permSet)) {
      continue;
    }
    if (node.children) {
      const allowedChildren = node.children.filter((child) =>
        hasRequiredPerm(child, permSet)
      );
      if (allowedChildren.length === 0) {
        continue;
      }
      filtered.push({ ...node, children: allowedChildren });
    } else {
      filtered.push(node);
    }
  }
  return filtered;
}

/**
 * Resolves the effective workspace for sidebar rendering:
 * - On /general/* -> GENERAL
 * - On /projects/[slug]/* -> that project
 * - On /admin/* or /profile -> last active authorized workspace (zero outer menu)
 */
export function resolveEffectiveWorkspace(
  pathname: string,
  workspaces: WorkspaceSummary[],
  lastWorkspaceSlug?: string | null
): WorkspaceSummary | null {
  if (pathname.startsWith("/general")) {
    const general = workspaces.find((w) => w.isGeneral);
    if (general) return general;
  }

  if (pathname.startsWith("/projects/")) {
    const slug = pathname.split("/")[2];
    const matched = workspaces.find((w) => w.slug === slug);
    if (matched) return matched;
  }

  if (lastWorkspaceSlug) {
    const remembered = workspaces.find((w) => w.slug === lastWorkspaceSlug);
    if (remembered) return remembered;
  }

  return workspaces.find((w) => w.isGeneral) ?? workspaces[0] ?? null;
}

/**
 * Builds the strictly flat 1-click sidebar navigation tree for the active workspace,
 * preserving the user's real workspace menu even when visiting /admin/* or /profile.
 * Administration lives exclusively in the pinned bottom footer dock.
 */
export function buildSidebarNavigation(
  pathname: string,
  workspaces: WorkspaceSummary[],
  permissions: string[],
  lastWorkspaceSlug?: string | null
): NavigationTreeResult {
  const permSet = new Set(permissions);
  const effectiveWorkspace = resolveEffectiveWorkspace(
    pathname,
    workspaces,
    lastWorkspaceSlug
  );

  // Context 1: GENERAL Central Workspace (10 direct flat items + dynamic Projects > drill-down)
  if (effectiveWorkspace?.isGeneral) {
    const projectChildren = buildProjectSwitchChildren(workspaces, "general");
    const nodes: NavNode[] = [
      {
        id: "general-dashboard",
        label: "Dashboard",
        href: "/general",
        icon: "LayoutDashboard",
        permission: "dashboard.view",
      },
      {
        id: "general-voucher",
        label: "Voucher",
        href: "/general/voucher",
        icon: "FileCheck2",
        badge: "ENTRY",
        permissionsAny: [
          "voucher.view",
          "accounts.voucher.create",
          "accounts.voucher.approve",
        ],
      },
      {
        id: "general-cashbook",
        label: "Cashbook",
        href: "/general/cashbook",
        icon: "BookOpen",
        permission: "cashbook.view",
      },
      {
        id: "general-ledger",
        label: "Ledger",
        href: "/general/ledger",
        icon: "FileSpreadsheet",
        permission: "ledger.view",
      },
      {
        id: "general-trial-balance",
        label: "Trial Balance",
        href: "/general/trial-balance",
        icon: "Scale",
        permission: "trial_balance.view",
      },
      {
        id: "general-advance",
        label: "Advance",
        href: "/general/advance",
        icon: "Wallet",
        permissionsAny: ["advance.view", "accounts.advance.manage"],
      },
      {
        id: "general-loan",
        label: "Loan",
        href: "/general/loan",
        icon: "HandCoins",
        permissionsAny: ["loan.view", "accounts.loan.manage"],
      },
      {
        id: "general-staff-payroll",
        label: "Staff & Payroll",
        href: "/general/staff-payroll",
        icon: "Users",
        permissionsAny: ["staff_payroll.view", "payroll.manage"],
      },
      {
        id: "general-pf",
        label: "PF (Provident Fund)",
        href: "/general/pf",
        icon: "PiggyBank",
        permissionsAny: ["staff_payroll.view", "payroll.manage"],
      },
      {
        id: "general-coa",
        label: "Chart of Accounts",
        href: "/general/chart-of-accounts",
        icon: "ListTree",
        permissionsAny: ["accounts.coa.manage", "ledger.view"],
      },
      {
        id: "general-treasury",
        label: "Treasury Accounts",
        href: "/general/treasury",
        icon: "Landmark",
        permissionsAny: ["accounts.treasury.manage", "bank_mfs.view"],
      },
    ];

    if (projectChildren.length > 0) {
      nodes.push({
        id: "general-projects",
        label: "Projects",
        icon: "FolderKanban",
        children: projectChildren,
      });
    }

    return {
      items: filterNavNodes(nodes, permSet),
      workspaceSubtitle: "CIS Central",
      workspaceBadge: "CIS Central",
      effectiveWorkspaceSlug: effectiveWorkspace.slug,
    };
  }

  // Context 2: Project Workspace (8 direct flat items — NO Advance, NO Loan, NO grouping)
  if (effectiveWorkspace) {
    const base = `/projects/${effectiveWorkspace.slug}`;
    const projectLabel = formatWorkspaceLabel(effectiveWorkspace);

    const nodes: NavNode[] = [
      {
        id: "project-dashboard",
        label: "Dashboard",
        href: base,
        icon: "LayoutDashboard",
        permission: "dashboard.view",
      },
      {
        id: "project-voucher",
        label: "Voucher",
        href: `${base}/voucher`,
        icon: "FileCheck2",
        badge: "ENTRY",
        permissionsAny: [
          "voucher.view",
          "accounts.voucher.create",
          "accounts.voucher.approve",
        ],
      },
      {
        id: "project-cashbook",
        label: "Cashbook",
        href: `${base}/cashbook`,
        icon: "BookOpen",
        permission: "cashbook.view",
      },
      {
        id: "project-ledger",
        label: "Ledger",
        href: `${base}/ledger`,
        icon: "FileSpreadsheet",
        permission: "ledger.view",
      },
      {
        id: "project-trial-balance",
        label: "Trial Balance",
        href: `${base}/trial-balance`,
        icon: "Scale",
        permission: "trial_balance.view",
      },
      {
        id: "project-staff-payroll",
        label: "Staff & Payroll",
        href: `${base}/staff-payroll`,
        icon: "Users",
        permissionsAny: ["staff_payroll.view", "payroll.manage"],
      },
      {
        id: "project-coa",
        label: "Chart of Accounts",
        href: `${base}/chart-of-accounts`,
        icon: "ListTree",
        permissionsAny: ["accounts.coa.manage", "ledger.view"],
      },
      {
        id: "project-treasury",
        label: "Treasury Accounts",
        href: `${base}/treasury`,
        icon: "Landmark",
        permissionsAny: ["accounts.treasury.manage", "bank_mfs.view"],
      },
    ];

    return {
      items: filterNavNodes(nodes, permSet),
      workspaceSubtitle: projectLabel,
      workspaceBadge: projectLabel,
      effectiveWorkspaceSlug: effectiveWorkspace.slug,
    };
  }

  // Edge fallback only when a user has zero assigned workspaces
  return {
    items: [],
    workspaceSubtitle: "CIS Accounts",
    workspaceBadge: "ACCOUNT",
    effectiveWorkspaceSlug: null,
  };
}
