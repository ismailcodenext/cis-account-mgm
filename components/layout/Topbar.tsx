"use client";

import { usePathname } from "next/navigation";
import { Menu, Shield } from "lucide-react";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { TopbarClock } from "@/components/layout/TopbarClock";
import { UserNav } from "@/components/layout/UserNav";
import type { SerializedNotificationRow, WorkspaceSummary } from "@/types";

interface TopbarProps {
  userName: string;
  userEmail: string;
  roleName: string;
  workspaces: WorkspaceSummary[];
  initialNotifications: SerializedNotificationRow[];
  initialUnreadCount: number;
  canViewAuditLogs: boolean;
  isCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
  onOpenMobileMenu: () => void;
}

export function Topbar({
  userName,
  userEmail,
  roleName,
  workspaces,
  initialNotifications,
  initialUnreadCount,
  canViewAuditLogs,
  isCollapsed,
  onToggleDesktopCollapse,
  onOpenMobileMenu,
}: TopbarProps) {
  const pathname = usePathname();

  const workspaceBadge = (() => {
    if (pathname.startsWith("/general")) {
      return "CIS CENTRAL";
    }
    if (pathname === "/projects") {
      return "PROJECTS";
    }
    if (pathname.startsWith("/projects/")) {
      const slug = pathname.split("/")[2];
      const ws = workspaces.find((w) => w.slug === slug);
      return (ws?.code ?? slug?.toUpperCase() ?? "PROJECT").replace(/_/g, " ");
    }
    if (pathname.startsWith("/admin")) {
      return "ADMIN";
    }
    return "ACCOUNT";
  })();

  const routeDetail = (() => {
    if (pathname.startsWith("/general")) {
      const segments = pathname.split("/");
      const sub = segments[2];
      if (!sub) return "CIS Central Overview";
      if (sub === "voucher") {
        if (segments[3] === "new") return "New Voucher";
        if (segments[4] === "edit") return "Edit Voucher";
        return "Voucher";
      }
      if (sub === "expenses") return "Admin Expenses";
      if (sub === "chart-of-accounts") return "Chart of Accounts";
      if (sub === "treasury") return "Treasury Accounts";
      if (sub === "staff-payroll") return "Staff & Payroll";
      if (sub === "pf") return "Provident Fund (PF)";
      if (sub === "trial-balance") return "Trial Balance";
      return sub
        .split("-")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(" ");
    }
    if (pathname === "/projects") {
      return "Projects Directory";
    }
    if (pathname.startsWith("/projects/")) {
      const segments = pathname.split("/");
      const sub = segments[3];
      if (!sub) return "Project Overview";
      if (sub === "voucher") {
        if (segments[4] === "new") return "New Voucher";
        if (segments[5] === "edit") return "Edit Voucher";
        return "Voucher";
      }
      if (sub === "chart-of-accounts") return "Chart of Accounts";
      if (sub === "treasury") return "Treasury Accounts";
      if (sub === "staff-payroll") return "Staff & Payroll";
      if (sub === "trial-balance") return "Trial Balance";
      return sub
        .split("-")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(" ");
    }
    if (pathname.startsWith("/admin/projects")) return "Projects";
    if (pathname.startsWith("/admin/users")) return "User Management";
    if (pathname.startsWith("/admin/roles")) return "Roles & Permissions";
    if (pathname.startsWith("/admin/audit-logs")) return "Audit Logs";
    return "Security & Sessions";
  })();

  return (
    <header className="sticky top-0 z-30 flex h-14 sm:h-16 w-full items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/75 bg-white/78 px-3.5 sm:px-5 lg:px-7 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,43,110,0.04)]">
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        {/* Desktop Sidebar Collapse/Expand Toggle */}
        <button
          type="button"
          onClick={onToggleDesktopCollapse}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1668E8]/55 bg-white/70 text-[#0B46B8] transition-all duration-150 hover:border-[#1668E8] hover:bg-[#1668E8]/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1668E8]/30 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile/Tablet Drawer Open Toggle */}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex lg:hidden h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-[#1668E8]/55 bg-white/70 text-[#0B46B8] transition-all duration-150 hover:border-[#1668E8] hover:bg-[#1668E8]/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1668E8]/30 cursor-pointer"
        >
          <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        {/* Adaptive Workspace Breadcrumb + Crisp Glass Workspace Pill */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <span className="font-heading text-sm sm:text-[17px] font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            CIS ACCOUNTS
          </span>
          <span className="inline-flex shrink-0 items-center rounded-lg border border-[#1668E8]/20 bg-[#1668E8]/[0.09] px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-wide text-[#0B46B8] whitespace-nowrap">
            {workspaceBadge}
          </span>
          <span
            className="hidden md:inline-block text-slate-300"
            aria-hidden="true"
          >
            /
          </span>
          <span className="hidden md:inline-block text-sm font-medium text-slate-600 truncate">
            {routeDetail}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <TopbarClock />
        <div className="hidden md:flex h-9 items-center gap-1.5 rounded-xl border border-white/80 bg-white/75 px-3 text-xs font-medium text-slate-700 ring-1 ring-slate-200/75 shadow-xs backdrop-blur-md whitespace-nowrap">
          <Shield className="h-3.5 w-3.5 text-[#1668E8]" />
          <span className="font-tabular">FY 2026–27 · BDT (৳)</span>
        </div>
        <NotificationBell
          initialItems={initialNotifications}
          initialUnreadCount={initialUnreadCount}
          canViewAuditLogs={canViewAuditLogs}
        />
        <UserNav name={userName} email={userEmail} roleName={roleName} />
      </div>
    </header>
  );
}
