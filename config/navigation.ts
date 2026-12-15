import { hasAdminPermission } from "@/config/permissions";
import type { WorkspaceSummary } from "@/types";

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
  | "Users"
  | "ShieldCheck"
  | "ScrollText"
  | "UserCog"
  | "FolderKanban"
  | "Layers"
  | "Building2"
  | "Briefcase"
  | "User";

export interface NavChildItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconName;
  permission?: string;
  badge?: string;
  /** Marks the currently active workspace inside a Projects/Workspaces group */
  isCurrentWorkspace?: boolean;
  /** True for hash links or workspace switch links that should not auto-drill on route load */
  skipAutoDrill?: boolean;
}

export interface NavNode {
  id: string;
  label: string;
  icon: NavIconName;
  href?: string;
  badge?: string;
  permission?: string;
  children?: NavChildItem[];
}

export interface NavigationTreeResult {
  items: NavNode[];
  workspaceSubtitle: string;
  workspaceBadge: string;
}

function formatWorkspaceLabel(workspace: WorkspaceSummary): string {
  if (workspace.isGeneral) return "GENERAL";
  return workspace.code.replace(/_/g, " ");
}

function buildAdminChildren(permSet: Set<string>): NavChildItem[] {
  const candidates: NavChildItem[] = [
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
  return candidates.filter(
    (item) => !item.permission || permSet.has(item.permission)
  );
}

function buildWorkspaceChildren(
  workspaces: WorkspaceSummary[],
  activeSlug: string | null,
  onlyProjects = false
): NavChildItem[] {
  return workspaces
    .filter((w) => (onlyProjects ? !w.isGeneral : true))
    .map((w) => {
      const href = w.isGeneral ? "/general" : `/projects/${w.slug}`;
      const isCurrent = activeSlug !== null && w.slug === activeSlug;
      return {
        id: `ws-${w.slug}`,
        label: formatWorkspaceLabel(w),
        href,
        icon: w.isGeneral ? "Building2" : "Briefcase",
        badge: isCurrent ? "Active" : undefined,
        isCurrentWorkspace: isCurrent,
        skipAutoDrill: true,
      };
    });
}

function filterNavNodes(nodes: NavNode[], permSet: Set<string>): NavNode[] {
  const filtered: NavNode[] = [];
  for (const node of nodes) {
    if (node.permission && !permSet.has(node.permission)) {
      continue;
    }
    if (node.children) {
      const allowedChildren = node.children.filter(
        (child) => !child.permission || permSet.has(child.permission)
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
 * Builds the 3-state hierarchical sidebar navigation tree strictly honoring
 * the authenticated user's RBAC permissions and authorized project workspaces.
 */
export function buildSidebarNavigation(
  pathname: string,
  workspaces: WorkspaceSummary[],
  permissions: string[]
): NavigationTreeResult {
  const permSet = new Set(permissions);
  const canAccessAdmin = hasAdminPermission(permissions);
  const adminChildren = canAccessAdmin ? buildAdminChildren(permSet) : [];

  const activeProjectSlug = pathname.startsWith("/projects/")
    ? pathname.split("/")[2] ?? null
    : null;
  const isInGeneral = pathname.startsWith("/general");
  const isInAdmin = pathname.startsWith("/admin");

  // Context 1: GENERAL Mother Workspace (/general/*)
  if (isInGeneral) {
    const projectChildren = buildWorkspaceChildren(workspaces, "general", true);
    const nodes: NavNode[] = [
      {
        id: "general-dashboard",
        label: "Dashboard",
        href: "/general",
        icon: "LayoutDashboard",
        permission: "dashboard.view",
      },
      {
        id: "general-expenses",
        label: "Admin Expenses",
        href: "/general/expenses",
        icon: "Receipt",
        badge: "ADMIN",
        permission: "dashboard.view",
      },
      {
        id: "general-projects",
        label: "Projects",
        icon: "FolderKanban",
        children: projectChildren,
      },
      {
        id: "general-treasury",
        label: "Treasury & Alerts",
        icon: "Landmark",
        permission: "dashboard.view",
        children: [
          {
            id: "general-pending-cheques",
            label: "Pending Cheques",
            href: "/general#pending-cheques",
            icon: "AlertTriangle",
            permission: "dashboard.view",
            skipAutoDrill: true,
          },
          {
            id: "general-bank-mfs",
            label: "Bank & MFS Summary",
            href: "/general#liquidity-summary",
            icon: "Landmark",
            permission: "dashboard.view",
            skipAutoDrill: true,
          },
        ],
      },
    ];

    if (adminChildren.length > 0) {
      nodes.push({
        id: "administration",
        label: "Administration",
        icon: "ShieldCheck",
        children: adminChildren,
      });
    }

    return {
      items: filterNavNodes(nodes, permSet),
      workspaceSubtitle: "GENERAL Workspace",
      workspaceBadge: "GENERAL",
    };
  }

  // Context 2: Project Workspace (/projects/[projectSlug]/*)
  if (activeProjectSlug) {
    const base = `/projects/${activeProjectSlug}`;
    const activeWorkspace = workspaces.find((w) => w.slug === activeProjectSlug);
    const projectCode = activeWorkspace
      ? formatWorkspaceLabel(activeWorkspace)
      : activeProjectSlug.toUpperCase();

    const workspaceChildren = buildWorkspaceChildren(
      workspaces,
      activeProjectSlug,
      false
    );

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
        permission: "voucher.view",
      },
      {
        id: "project-books",
        label: "Books & Reports",
        icon: "BookOpen",
        children: [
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
        ],
      },
      {
        id: "project-advance-loan",
        label: "Advance & Loan",
        icon: "Wallet",
        children: [
          {
            id: "project-advance",
            label: "Advance",
            href: `${base}/advance`,
            icon: "Wallet",
            permission: "advance.view",
          },
          {
            id: "project-loan",
            label: "Loan",
            href: `${base}/loan`,
            icon: "HandCoins",
            permission: "loan.view",
          },
        ],
      },
      {
        id: "project-staff-payroll",
        label: "Staff & Payroll",
        href: `${base}/staff-payroll`,
        icon: "Users",
        permission: "staff_payroll.view",
      },
      {
        id: "project-workspaces",
        label: "Workspaces",
        icon: "Layers",
        children: workspaceChildren,
      },
    ];

    if (adminChildren.length > 0) {
      nodes.push({
        id: "administration",
        label: "Administration",
        icon: "ShieldCheck",
        children: adminChildren,
      });
    }

    return {
      items: filterNavNodes(nodes, permSet),
      workspaceSubtitle: `${projectCode} Project`,
      workspaceBadge: projectCode,
    };
  }

  // Context 3: Admin Console (/admin/*) or Account Profile (/profile)
  const workspaceChildren = buildWorkspaceChildren(workspaces, null, false);
  const nodes: NavNode[] = [
    {
      id: "all-workspaces",
      label: "Workspaces",
      icon: "Layers",
      children: workspaceChildren,
    },
  ];

  if (adminChildren.length > 0) {
    nodes.push({
      id: "administration",
      label: "Administration",
      icon: "ShieldCheck",
      children: adminChildren,
    });
  }

  nodes.push({
    id: "account-profile",
    label: "Profile & Security",
    href: "/profile",
    icon: "User",
  });

  return {
    items: filterNavNodes(nodes, permSet),
    workspaceSubtitle: isInAdmin ? "Admin Console" : "Account Security",
    workspaceBadge: isInAdmin ? "ADMIN CONSOLE" : "ACCOUNT",
  };
}
