"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  FileCheck2,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  LayoutDashboard,
  Receipt,
  Scale,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  getAdminNavigation,
  getGeneralNavigation,
  getProjectNavigation,
  type NavItem,
  type NavSection,
} from "@/config/navigation";
import { hasAdminPermission } from "@/config/permissions";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { cn } from "@/lib/utils";
import type { WorkspaceSummary } from "@/types";

const ICON_MAP: Record<NavItem["icon"], React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Receipt,
  AlertTriangle,
  Landmark,
  BookOpen,
  Scale,
  FileSpreadsheet,
  FileCheck2,
  Wallet,
  HandCoins,
  Users,
  ShieldCheck,
  ScrollText,
  UserCog,
};

interface AppSidebarProps {
  workspaces: WorkspaceSummary[];
  permissions: string[];
  roleName: string;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function AppSidebar({
  workspaces,
  permissions,
  roleName,
  mobileOpen = false,
  onCloseMobile,
}: AppSidebarProps) {
  const pathname = usePathname();
  const permSet = new Set(permissions);
  const showAdminSection = hasAdminPermission(permissions);

  // Determine workspace context for dynamic sidebar navigation
  const activeProjectSlug = pathname.startsWith("/projects/")
    ? pathname.split("/")[2]
    : null;
  const isInGeneral = pathname.startsWith("/general");

  let workspaceSections: NavSection[] = [];
  if (activeProjectSlug) {
    workspaceSections = getProjectNavigation(activeProjectSlug);
  } else if (isInGeneral) {
    workspaceSections = getGeneralNavigation();
  } else {
    // When on /admin/* or /profile, show navigation for the user's primary workspace
    const primary = workspaces.find((w) => w.isGeneral) ?? workspaces[0];
    if (primary) {
      workspaceSections = primary.isGeneral
        ? getGeneralNavigation()
        : getProjectNavigation(primary.slug);
    }
  }

  const filterSection = (section: NavSection): NavSection => ({
    ...section,
    items: section.items.filter(
      (item) => !item.permission || permSet.has(item.permission)
    ),
  });

  const visibleWorkspaceSections = workspaceSections
    .map(filterSection)
    .filter((s) => s.items.length > 0);

  const adminSection = showAdminSection
    ? filterSection(getAdminNavigation())
    : null;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-200 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <Link
          href="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 font-bold text-sm tracking-tight">
            CIS
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white leading-none">
              CIS Accounts
            </p>
            <p className="mt-1 text-[11px] text-slate-400 leading-none">
              accounts.cis-bd.org
            </p>
          </div>
        </Link>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 1-Click Workspace Switcher */}
      <div className="px-3 pb-4">
        <WorkspaceSwitcher workspaces={workspaces} onSwitch={onCloseMobile} />
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
        {visibleWorkspaceSections.map((section) => (
          <div key={section.title}>
            <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              {section.title}
            </p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const cleanHref = item.href.split("#")[0];
                const isExact =
                  pathname === cleanHref && !item.href.includes("#");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        isExact
                          ? "bg-[#1E293B] text-white shadow-xs ring-1 ring-white/10"
                          : "text-slate-300 hover:bg-[#1E293B]/60 hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isExact ? "text-emerald-400" : "text-slate-400"
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {/* Administration Section — Visible ONLY if user has admin.* permissions */}
        {adminSection && adminSection.items.length > 0 && (
          <div className="border-t border-slate-800 pt-4">
            <p className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-amber-400/90">
              {adminSection.title}
            </p>
            <ul className="space-y-0.5">
              {adminSection.items.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const isActive = pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-[#1E293B] text-white ring-1 ring-amber-400/25"
                          : "text-slate-300 hover:bg-[#1E293B]/60 hover:text-white"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "text-amber-400" : "text-slate-400"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      {/* Sidebar Footer */}
      <div className="border-t border-slate-800 px-4 py-3 bg-[#0B1222]">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Role Scope</span>
          <span className="font-semibold text-emerald-400 truncate max-w-[140px]">
            {roleName}
          </span>
        </div>
        <p className="mt-1 text-[10px] text-slate-500">
          BDT (৳) · NGOAB Phase 1 Control
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 border-r border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
