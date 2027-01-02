"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  FileCheck2,
  FileSpreadsheet,
  FolderKanban,
  HandCoins,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  ListTree,
  Loader2,
  Lock,
  LogOut,
  PiggyBank,
  Receipt,
  Scale,
  ScrollText,
  ShieldCheck,
  User,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { logoutAction } from "@/actions/auth.actions";
import { CisBrandMark } from "@/components/shared/CisBrandMark";
import {
  LAST_WORKSPACE_COOKIE_NAME,
  buildAdminNavigation,
  buildSidebarNavigation,
  resolveEffectiveWorkspace,
  type NavChildItem,
  type NavIconName,
  type NavNode,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import type { WorkspaceSummary } from "@/types";

const WORKSPACE_FLYOUT_ID = "__workspace_switcher__";
const ADMIN_FLYOUT_ID = "__administration_menu__";

const ICON_MAP: Record<
  NavIconName,
  React.ComponentType<{ className?: string }>
> = {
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
  PiggyBank,
  Users,
  ShieldCheck,
  ScrollText,
  UserCog,
  FolderKanban,
  Layers,
  Building2,
  Briefcase,
  User,
  ListTree,
};

interface FlyoutState {
  nodeId: string;
  top: number;
  caretTop: number;
  pinned: boolean;
}

interface TooltipState {
  label: string;
  badge?: string;
  top: number;
}

interface AppSidebarProps {
  workspaces: WorkspaceSummary[];
  permissions: string[];
  roleName: string;
  initialActiveWorkspaceSlug: string | null;
  isCollapsed: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function getWorkspaceShortCode(ws: WorkspaceSummary): string {
  const upper = ws.code.toUpperCase();
  if (ws.isGeneral || upper === "GENERAL") return "CIS";
  if (upper === "NPF") return "NPF";
  if (upper === "DANISH_TV") return "DTV";
  if (upper === "DFAT") return "DFT";

  // Match letter + number codes like CAMP_14_ROHINGYA -> C14, CAMP_15_ROHINGYA -> C15
  const letterNumberMatch = upper.match(/^([A-Z])[A-Z]*[_-]?(\d{1,2})/);
  if (letterNumberMatch) {
    return `${letterNumberMatch[1]}${letterNumberMatch[2]}`;
  }

  // Multi-word tokens -> clean initials (up to 3 chars)
  const parts = upper.split(/[_\s-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return parts
      .slice(0, 3)
      .map((part) => part.charAt(0))
      .join("");
  }

  return upper.replace(/[^A-Z0-9]/g, "").slice(0, 3) || "PRJ";
}

function getWorkspaceHref(ws: WorkspaceSummary): string {
  return ws.isGeneral ? "/general" : `/projects/${ws.slug}`;
}

function getWorkspaceLabel(ws: WorkspaceSummary): string {
  return ws.isGeneral ? "CIS Central" : ws.name;
}

function persistLastWorkspaceCookie(slug: string) {
  try {
    document.cookie = `${LAST_WORKSPACE_COOKIE_NAME}=${encodeURIComponent(slug)}; path=/; max-age=2592000; samesite=lax`;
  } catch {
    // Ignore restricted cookie contexts
  }
}

function isDirectLinkActive(href: string, pathname: string): boolean {
  if (href.includes("#")) return false;
  if (href.endsWith("/voucher") && pathname.startsWith(`${href}/`)) return true;
  return pathname === href;
}

function isChildRouteActive(
  child: NavChildItem,
  pathname: string,
  currentHash: string
): boolean {
  if (child.href.includes("#")) {
    const [basePath, fragment] = child.href.split("#");
    return pathname === basePath && currentHash === `#${fragment}`;
  }
  if (child.skipAutoDrill) {
    return Boolean(child.isCurrentWorkspace) || pathname === child.href;
  }
  return pathname === child.href || pathname.startsWith(`${child.href}/`);
}

function groupContainsActiveChild(
  node: NavNode,
  pathname: string,
  currentHash: string
): boolean {
  if (node.id === "general-projects" && pathname === "/projects") {
    return true;
  }
  if (!node.children) return false;
  return node.children.some((child) => {
    if (child.skipAutoDrill && !child.href.includes("#")) {
      return false;
    }
    return isChildRouteActive(child, pathname, currentHash);
  });
}

function findAutoDrillGroupId(items: NavNode[], pathname: string): string | null {
  for (const node of items) {
    if (!node.children) continue;
    const matched = node.children.some(
      (child) =>
        !child.skipAutoDrill &&
        (pathname === child.href || pathname.startsWith(`${child.href}/`))
    );
    if (matched) return node.id;
  }
  return null;
}

export function AppSidebar({
  workspaces,
  permissions,
  initialActiveWorkspaceSlug,
  isCollapsed,
  mobileOpen = false,
  onCloseMobile,
}: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, startLogoutTransition] = useTransition();

  // Hydration-safe last workspace tracking (initialized synchronously from server-validated cookie)
  const [lastWorkspaceSlug, setLastWorkspaceSlug] = useState<string | null>(
    initialActiveWorkspaceSlug
  );

  useEffect(() => {
    if (pathname.startsWith("/general")) {
      const gen = workspaces.find((w) => w.isGeneral);
      if (gen) {
        setLastWorkspaceSlug(gen.slug);
        persistLastWorkspaceCookie(gen.slug);
      }
      return;
    }
    if (pathname.startsWith("/projects/")) {
      const slug = pathname.split("/")[2];
      const match = workspaces.find((w) => !w.isGeneral && w.slug === slug);
      if (match) {
        setLastWorkspaceSlug(match.slug);
        persistLastWorkspaceCookie(match.slug);
      }
    }
  }, [pathname, workspaces]);

  const { items } = useMemo(
    () =>
      buildSidebarNavigation(
        pathname,
        workspaces,
        permissions,
        lastWorkspaceSlug
      ),
    [pathname, workspaces, permissions, lastWorkspaceSlug]
  );

  const adminItems = useMemo(
    () => buildAdminNavigation(permissions),
    [permissions]
  );
  const canAccessAdmin = adminItems.length > 0;
  const isAdminRouteActive = pathname.startsWith("/admin");

  const primaryWorkspace = useMemo(
    () => workspaces.find((w) => w.isGeneral) ?? workspaces[0] ?? null,
    [workspaces]
  );
  const primaryHomeHref = primaryWorkspace
    ? getWorkspaceHref(primaryWorkspace)
    : "/";

  const activeWorkspace = useMemo(
    () => resolveEffectiveWorkspace(pathname, workspaces, lastWorkspaceSlug),
    [pathname, workspaces, lastWorkspaceSlug]
  );

  const canSwitchWorkspaces = workspaces.length > 1;

  // State 2: Active drill-down group id (e.g., Projects > in GENERAL)
  const [drillGroupId, setDrillGroupId] = useState<string | null>(() =>
    findAutoDrillGroupId(items, pathname)
  );
  const [currentHash, setCurrentHash] = useState<string>("");
  const [mounted, setMounted] = useState(false);

  // Expanded footer upward popovers (mutually exclusive)
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);

  // State 3: Collapsed icon rail floating flyout popover & direct-link tooltip
  const [flyout, setFlyout] = useState<FlyoutState | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLElement | null>(null);
  const desktopFooterRef = useRef<HTMLDivElement | null>(null);
  const mobileFooterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    setCurrentHash(window.location.hash || "");
    const handleHashChange = () => setCurrentHash(window.location.hash || "");
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  // Re-sync drill-down view & close overlays whenever route changes
  useEffect(() => {
    setDrillGroupId(findAutoDrillGroupId(items, pathname));
    setFlyout(null);
    setTooltip(null);
    setSwitcherOpen(false);
    setAdminMenuOpen(false);
    setCurrentHash(
      typeof window !== "undefined" ? window.location.hash || "" : ""
    );
  }, [pathname, items]);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSwitcherOpen(false);
        setAdminMenuOpen(false);
        onCloseMobile?.();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  // Close flyout/tooltip when expanding sidebar; close upward popovers when collapsing
  useEffect(() => {
    if (!isCollapsed) {
      setFlyout(null);
      setTooltip(null);
    } else {
      setSwitcherOpen(false);
      setAdminMenuOpen(false);
    }
  }, [isCollapsed]);

  // Close expanded upward popovers (Workspace Switcher / Administration) on outside click or Escape
  useEffect(() => {
    if (!switcherOpen && !adminMenuOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const inDesktop = desktopFooterRef.current?.contains(target) ?? false;
      const inMobile = mobileFooterRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
        setSwitcherOpen(false);
        setAdminMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSwitcherOpen(false);
        setAdminMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [switcherOpen, adminMenuOpen]);

  const clearHoverTimeout = useCallback(() => {
    if (hoverTimeoutRef.current !== null) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  }, []);

  const scheduleFlyoutClose = useCallback(() => {
    clearHoverTimeout();
    hoverTimeoutRef.current = setTimeout(() => {
      setFlyout((prev) => (prev && !prev.pinned ? null : prev));
    }, 150);
  }, [clearHoverTimeout]);

  useEffect(() => {
    return () => clearHoverTimeout();
  }, [clearHoverTimeout]);

  // Outside click, Escape key, and resize dismiss for floating flyout popover
  useEffect(() => {
    if (!flyout) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFlyout(null);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const inFlyout = flyoutRef.current?.contains(target) ?? false;
      const inRail = railRef.current?.contains(target) ?? false;
      if (!inFlyout && !inRail) {
        setFlyout(null);
      }
    };

    const handleResize = () => setFlyout(null);

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [flyout]);

  const computeFlyoutPosition = (
    triggerEl: HTMLElement,
    childCount: number
  ): { top: number; caretTop: number } => {
    const rect = triggerEl.getBoundingClientRect();
    const estimatedHeight = Math.min(76 + childCount * 44, window.innerHeight * 0.78);
    const viewportHeight = window.innerHeight;
    const idealTop = rect.top - 12;
    const clampedTop = Math.max(
      12,
      Math.min(idealTop, viewportHeight - estimatedHeight - 16)
    );
    const triggerCenterY = rect.top + rect.height / 2;
    const caretTop = Math.max(
      18,
      Math.min(triggerCenterY - clampedTop - 6, estimatedHeight - 28)
    );
    return { top: clampedTop, caretTop };
  };

  const openFlyoutForId = (
    nodeId: string,
    childCount: number,
    triggerEl: HTMLElement,
    pinned: boolean
  ) => {
    clearHoverTimeout();
    setTooltip(null);
    const { top, caretTop } = computeFlyoutPosition(triggerEl, childCount);
    setFlyout({ nodeId, top, caretTop, pinned });
  };

  const handleLogout = () => {
    if (isLoggingOut) return;
    setFlyout(null);
    setSwitcherOpen(false);
    setAdminMenuOpen(false);
    startLogoutTransition(async () => {
      await logoutAction();
      onCloseMobile?.();
      router.replace("/login");
      router.refresh();
    });
  };

  const activeDrillGroup = useMemo(
    () => items.find((item) => item.id === drillGroupId && item.children) ?? null,
    [items, drillGroupId]
  );

  const activeFlyoutNode = useMemo(
    () =>
      flyout &&
      flyout.nodeId !== WORKSPACE_FLYOUT_ID &&
      flyout.nodeId !== ADMIN_FLYOUT_ID
        ? items.find((item) => item.id === flyout.nodeId && item.children) ??
          null
        : null,
    [items, flyout]
  );

  const isWorkspaceFlyoutOpen = flyout?.nodeId === WORKSPACE_FLYOUT_ID;
  const isAdminFlyoutOpen = flyout?.nodeId === ADMIN_FLYOUT_ID;
  const isProfileActive = pathname.startsWith("/profile");

  // Expanded Sidebar Renderer (used by Desktop Expanded + Mobile Slide-Over Drawer)
  const renderExpandedSidebar = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-sidebar-brand text-white select-none">
      {/* Bespoke Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2.5 border-b border-white/15 px-4">
        <Link
          href={primaryHomeHref}
          onClick={isMobileDrawer ? onCloseMobile : undefined}
          className="group flex items-center gap-3 min-w-0"
        >
          <CisBrandMark />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="font-heading text-[17px] font-bold tracking-tight text-white leading-tight truncate">
                CIS Accounts
              </p>
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.9)]"
              />
            </div>
            <p className="mt-0.5 text-[11px] font-medium tracking-wide text-sky-100/80 leading-none truncate">
              Community Initiative Society
            </p>
          </div>
        </Link>

        {isMobileDrawer && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-xl p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Body: Strictly Flat Accounting Items (+ Projects > Drill-Down in GENERAL) */}
      <nav
        aria-label="Workspace navigation"
        className="flex-1 overflow-y-auto px-3.5 py-3.5 scrollbar-on-blue"
      >
        {activeDrillGroup ? (
          /* STATE 2: Drill-Down Sub-Menu (Dynamic Projects list inside GENERAL) */
          <div
            key={`drill-${activeDrillGroup.id}`}
            className="animate-sidebar-drill-in"
          >
            <button
              type="button"
              onClick={() => setDrillGroupId(null)}
              className="mb-3 flex w-full items-center gap-2.5 rounded-2xl border border-white/25 bg-white/18 px-4 py-3 text-left text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/26 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">{activeDrillGroup.label}</span>
            </button>

            <ul className="space-y-1">
              {activeDrillGroup.children?.map((child) => {
                const ChildIcon = ICON_MAP[child.icon];
                const isActive = isChildRouteActive(
                  child,
                  pathname,
                  currentHash
                );
                const isCurrentWs = Boolean(child.isCurrentWorkspace);

                return (
                  <li key={child.id}>
                    <Link
                      href={child.href}
                      onClick={() => {
                        if (child.href.includes("#")) {
                          setCurrentHash(`#${child.href.split("#")[1]}`);
                        }
                        if (isMobileDrawer) {
                          onCloseMobile?.();
                        }
                      }}
                      className={cn(
                        "flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition-colors duration-150",
                        isActive && !isCurrentWs
                          ? "bg-white font-semibold text-[#0B46B8] shadow-sm"
                          : isCurrentWs
                            ? "bg-white/20 font-semibold text-white ring-1 ring-white/30"
                            : "font-medium text-white/90 hover:bg-white/12 hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ChildIcon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive && !isCurrentWs
                              ? "text-[#1668E8]"
                              : "text-white/90"
                          )}
                        />
                        <span className="truncate">{child.label}</span>
                      </span>

                      {child.badge && (
                        <span
                          className={cn(
                            "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide",
                            isActive && !isCurrentWs
                              ? "bg-[#1668E8]/12 text-[#0B46B8]"
                              : "bg-white text-[#0B46B8]"
                          )}
                        >
                          {child.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          /* STATE 1: Flat 1-Click Root Menu */
          <ul key="root-menu" className="animate-sidebar-root-in space-y-1">
            {items.map((node) => {
              const Icon = ICON_MAP[node.icon];

              if (node.children && node.children.length > 0) {
                const hasActiveChild = groupContainsActiveChild(
                  node,
                  pathname,
                  currentHash
                );
                return (
                  <li key={node.id}>
                    <button
                      type="button"
                      onClick={() => setDrillGroupId(node.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5 text-left text-sm transition-colors duration-150 cursor-pointer",
                        hasActiveChild
                          ? "bg-white/20 font-semibold text-white ring-1 ring-white/30"
                          : "font-medium text-white/95 hover:bg-white/12 hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="h-[18px] w-[18px] shrink-0 text-white" />
                        <span className="truncate">{node.label}</span>
                      </span>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/18">
                        <ChevronRight className="h-3.5 w-3.5 text-white" />
                      </span>
                    </button>
                  </li>
                );
              }

              const href = node.href ?? "/";
              const isActive = isDirectLinkActive(href, pathname);

              return (
                <li key={node.id}>
                  <Link
                    href={href}
                    onClick={isMobileDrawer ? onCloseMobile : undefined}
                    className={cn(
                      "flex items-center justify-between gap-2.5 rounded-2xl text-sm transition-colors duration-150",
                      isActive
                        ? "bg-white px-4 py-2.5 font-semibold text-[#0B46B8] shadow-sm"
                        : "px-4 py-2.5 font-medium text-white/95 hover:bg-white/12 hover:text-white"
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          isActive ? "text-[#1668E8]" : "text-white"
                        )}
                      />
                      <span className="truncate">{node.label}</span>
                    </span>

                    {node.badge && (
                      <span
                        className={cn(
                          "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide",
                          isActive
                            ? "bg-[#1668E8]/12 text-[#0B46B8]"
                            : "bg-white text-[#0B46B8] shadow-xs"
                        )}
                      >
                        {node.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* Functional Docked Footer: 1-Click Workspace Switcher + Pinned Administration / Sign Out */}
      <div
        ref={isMobileDrawer ? mobileFooterRef : desktopFooterRef}
        className="mt-auto shrink-0 border-t border-white/15 p-3 space-y-2"
      >
        {activeWorkspace && (
          <div className="relative">
            {canSwitchWorkspaces ? (
              <>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={switcherOpen}
                  onClick={() => {
                    setAdminMenuOpen(false);
                    setSwitcherOpen((prev) => !prev);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-white/[0.12] px-3 py-2.5 text-left transition-all duration-150 hover:bg-white/[0.18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white font-heading text-[11px] font-bold tracking-tight text-[#0B46B8] shadow-xs">
                      {getWorkspaceShortCode(activeWorkspace)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-sky-100/75 leading-none">
                        Active Workspace
                      </span>
                      <span className="mt-1 block truncate text-xs font-semibold text-white leading-tight">
                        {getWorkspaceLabel(activeWorkspace)}
                      </span>
                    </span>
                  </span>
                  <ChevronsUpDown className="h-4 w-4 shrink-0 text-white/75" />
                </button>

                {/* RBAC-Strict Upward Frosted Workspace Popover */}
                {switcherOpen && (
                  <div
                    role="menu"
                    aria-label="Switch workspace"
                    className="animate-dropdown-in absolute bottom-full left-0 right-0 z-50 mb-2 rounded-2xl border border-white/25 bg-gradient-to-b from-[#0E4CC4] to-[#08338A] p-2 shadow-[0_20px_50px_rgba(3,15,50,0.45)] ring-1 ring-inset ring-white/15 backdrop-blur-xl"
                  >
                    <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-sky-100/75">
                      Authorized Workspaces ({workspaces.length})
                    </p>
                    <ul className="max-h-60 overflow-y-auto space-y-1 scrollbar-on-blue">
                      {workspaces.map((ws) => {
                        const isCurrent = ws.id === activeWorkspace.id;
                        return (
                          <li key={ws.id} role="none">
                            <Link
                              href={getWorkspaceHref(ws)}
                              role="menuitem"
                              onClick={() => {
                                setLastWorkspaceSlug(ws.slug);
                                persistLastWorkspaceCookie(ws.slug);
                                setSwitcherOpen(false);
                                if (isMobileDrawer) {
                                  onCloseMobile?.();
                                }
                              }}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors duration-150",
                                isCurrent
                                  ? "bg-white font-semibold text-[#0B46B8] shadow-xs"
                                  : "font-medium text-white/90 hover:bg-white/14 hover:text-white"
                              )}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={cn(
                                    "flex h-6 w-8 shrink-0 items-center justify-center rounded-lg font-heading text-[10px] font-bold tracking-tight",
                                    isCurrent
                                      ? "bg-[#1668E8]/12 text-[#0B46B8]"
                                      : "bg-white/15 text-white"
                                  )}
                                >
                                  {getWorkspaceShortCode(ws)}
                                </span>
                                <span className="truncate">
                                  {getWorkspaceLabel(ws)}
                                </span>
                              </span>
                              {isCurrent && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#1668E8]" />
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              /* Single-Workspace User Locked Status Tile */
              <div
                title={`Assigned exclusively to ${getWorkspaceLabel(activeWorkspace)}`}
                className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-white/[0.10] px-3 py-2.5"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white font-heading text-[11px] font-bold tracking-tight text-[#0B46B8] shadow-xs">
                    {getWorkspaceShortCode(activeWorkspace)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-sky-100/75 leading-none">
                      Active Workspace
                    </span>
                    <span className="mt-1 block truncate text-xs font-semibold text-white leading-tight">
                      {getWorkspaceLabel(activeWorkspace)}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_6px_rgba(110,231,183,0.85)]" />
                  <Lock className="h-3.5 w-3.5 text-sky-100/80" />
                </span>
              </div>
            )}
          </div>
        )}

        {/* Bottom Dock Utility Row: Pinned Administration (RBAC-Gated) + Sign Out */}
        {canAccessAdmin ? (
          <div className="relative">
            {adminMenuOpen && (
              <div
                role="menu"
                aria-label="Administration menu"
                className="animate-dropdown-in absolute bottom-full left-0 right-0 z-50 mb-2 rounded-2xl border border-white/25 bg-gradient-to-b from-[#0E4CC4] to-[#08338A] p-2 shadow-[0_20px_50px_rgba(3,15,50,0.45)] ring-1 ring-inset ring-white/15 backdrop-blur-xl"
              >
                <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-sky-100/75">
                  Administration
                </p>
                <ul className="space-y-1">
                  {adminItems.map((item) => {
                    const ItemIcon = ICON_MAP[item.icon];
                    const isItemActive =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.id} role="none">
                        <Link
                          href={item.href}
                          role="menuitem"
                          onClick={() => {
                            setAdminMenuOpen(false);
                            if (isMobileDrawer) {
                              onCloseMobile?.();
                            }
                          }}
                          className={cn(
                            "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs transition-colors duration-150",
                            isItemActive
                              ? "bg-white font-semibold text-[#0B46B8] shadow-xs"
                              : "font-medium text-white/90 hover:bg-white/14 hover:text-white"
                          )}
                        >
                          <ItemIcon
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              isItemActive ? "text-[#1668E8]" : "text-sky-100"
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

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={adminMenuOpen}
                onClick={() => {
                  setSwitcherOpen(false);
                  setAdminMenuOpen((prev) => !prev);
                }}
                className={cn(
                  "flex flex-1 min-w-0 items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer",
                  isAdminRouteActive || adminMenuOpen
                    ? "bg-white font-semibold text-[#0B46B8] shadow-xs"
                    : "bg-white/[0.08] font-medium text-white/90 hover:bg-white/[0.16] hover:text-white"
                )}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <ShieldCheck
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isAdminRouteActive || adminMenuOpen
                        ? "text-[#1668E8]"
                        : "text-sky-100"
                    )}
                  />
                  <span className="whitespace-nowrap">Administration</span>
                </span>
                <ChevronUp
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                    isAdminRouteActive || adminMenuOpen
                      ? "text-[#1668E8]"
                      : "text-white/70",
                    adminMenuOpen && "rotate-180"
                  )}
                />
              </button>

              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-2.5 py-2 text-xs font-medium text-white/90 transition-colors duration-150 hover:bg-rose-500/25 hover:text-white disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {isLoggingOut ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{isLoggingOut ? "..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Non-Admin Utility Row: Security + Sign Out */
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href="/profile"
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors duration-150",
                isProfileActive
                  ? "bg-white font-semibold text-[#0B46B8] shadow-xs"
                  : "bg-white/[0.08] text-white/90 hover:bg-white/[0.16] hover:text-white"
              )}
            >
              <KeyRound
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  isProfileActive ? "text-[#1668E8]" : "text-sky-100"
                )}
              />
              <span>Security</span>
            </Link>

            <button
              type="button"
              disabled={isLoggingOut}
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-2.5 py-2 text-xs font-medium text-white/90 transition-colors duration-150 hover:bg-rose-500/25 hover:text-white disabled:opacity-60 cursor-pointer"
            >
              {isLoggingOut ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{isLoggingOut ? "Signing..." : "Sign Out"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // STATE 3: Collapsed Desktop Icon Rail (w-[76px])
  const renderCollapsedRail = () => (
    <div className="flex h-full flex-col items-center bg-sidebar-brand text-white select-none">
      {/* Collapsed Centered Custom Brand Mark */}
      <div className="flex h-16 w-full shrink-0 items-center justify-center border-b border-white/15">
        <Link
          href={primaryHomeHref}
          aria-label="CIS Accounts Management"
          onMouseEnter={(e) => {
            clearHoverTimeout();
            const rect = e.currentTarget.getBoundingClientRect();
            setTooltip({
              label: "CIS Accounts Management",
              top: rect.top + rect.height / 2,
            });
          }}
          onMouseLeave={() => setTooltip(null)}
          onClick={() => {
            setFlyout(null);
            setTooltip(null);
          }}
          className="group"
        >
          <CisBrandMark />
        </Link>
      </div>

      {/* Collapsed Icon Stack */}
      <nav
        aria-label="Workspace icon navigation"
        className="flex-1 w-full overflow-y-auto py-3.5 scrollbar-on-blue"
      >
        <ul className="flex flex-col items-center gap-1.5">
          {items.map((node) => {
            const Icon = ICON_MAP[node.icon];

            if (node.children && node.children.length > 0) {
              const isGroupActive = groupContainsActiveChild(
                node,
                pathname,
                currentHash
              );
              const isFlyoutOpen = flyout?.nodeId === node.id;

              return (
                <li key={node.id}>
                  <button
                    type="button"
                    aria-label={node.label}
                    aria-expanded={isFlyoutOpen}
                    onMouseEnter={(e) =>
                      openFlyoutForId(
                        node.id,
                        node.children?.length ?? 2,
                        e.currentTarget,
                        false
                      )
                    }
                    onMouseLeave={scheduleFlyoutClose}
                    onClick={(e) => {
                      if (flyout?.nodeId === node.id && flyout.pinned) {
                        setFlyout(null);
                      } else {
                        openFlyoutForId(
                          node.id,
                          node.children?.length ?? 2,
                          e.currentTarget,
                          true
                        );
                      }
                    }}
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150 cursor-pointer",
                      isGroupActive
                        ? "bg-white text-[#0B46B8] shadow-md"
                        : isFlyoutOpen
                          ? "bg-white/24 text-white ring-1 ring-white/35"
                          : "text-white/90 hover:bg-white/18 hover:text-white"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </button>
                </li>
              );
            }

            const href = node.href ?? "/";
            const isActive = isDirectLinkActive(href, pathname);

            return (
              <li key={node.id}>
                <Link
                  href={href}
                  aria-label={node.label}
                  onMouseEnter={(e) => {
                    clearHoverTimeout();
                    setFlyout((prev) => (prev?.pinned ? prev : null));
                    const rect = e.currentTarget.getBoundingClientRect();
                    setTooltip({
                      label: node.label,
                      badge: node.badge,
                      top: rect.top + rect.height / 2,
                    });
                  }}
                  onMouseLeave={() => setTooltip(null)}
                  onClick={() => {
                    setFlyout(null);
                    setTooltip(null);
                  }}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-150",
                    isActive
                      ? "bg-white text-[#0B46B8] shadow-md"
                      : "text-white/90 hover:bg-white/18 hover:text-white"
                  )}
                >
                  <Icon className="h-5 w-5" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Collapsed Footer Utility Dock: Workspace Switcher + Administration Flyout + Sign Out */}
      <div className="mt-auto flex w-full shrink-0 flex-col items-center gap-2 border-t border-white/15 py-3">
        {activeWorkspace &&
          (canSwitchWorkspaces ? (
            <button
              type="button"
              aria-label="Switch workspace"
              aria-expanded={isWorkspaceFlyoutOpen}
              onMouseEnter={(e) =>
                openFlyoutForId(
                  WORKSPACE_FLYOUT_ID,
                  workspaces.length,
                  e.currentTarget,
                  false
                )
              }
              onMouseLeave={scheduleFlyoutClose}
              onClick={(e) => {
                if (isWorkspaceFlyoutOpen && flyout?.pinned) {
                  setFlyout(null);
                } else {
                  openFlyoutForId(
                    WORKSPACE_FLYOUT_ID,
                    workspaces.length,
                    e.currentTarget,
                    true
                  );
                }
              }}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 font-heading text-[11px] font-bold tracking-tight text-white transition-all duration-150 cursor-pointer",
                isWorkspaceFlyoutOpen
                  ? "bg-white text-[#0B46B8] shadow-md"
                  : "bg-white/15 hover:bg-white/25"
              )}
            >
              {getWorkspaceShortCode(activeWorkspace)}
            </button>
          ) : (
            <div
              onMouseEnter={(e) => {
                clearHoverTimeout();
                const rect = e.currentTarget.getBoundingClientRect();
                setTooltip({
                  label: getWorkspaceLabel(activeWorkspace),
                  badge: "LOCKED",
                  top: rect.top + rect.height / 2,
                });
              }}
              onMouseLeave={() => setTooltip(null)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/15 font-heading text-[11px] font-bold tracking-tight text-white"
            >
              {getWorkspaceShortCode(activeWorkspace)}
            </div>
          ))}

        {canAccessAdmin && (
          <button
            type="button"
            aria-label="Administration"
            aria-expanded={isAdminFlyoutOpen}
            onMouseEnter={(e) =>
              openFlyoutForId(
                ADMIN_FLYOUT_ID,
                adminItems.length,
                e.currentTarget,
                false
              )
            }
            onMouseLeave={scheduleFlyoutClose}
            onClick={(e) => {
              if (isAdminFlyoutOpen && flyout?.pinned) {
                setFlyout(null);
              } else {
                openFlyoutForId(
                  ADMIN_FLYOUT_ID,
                  adminItems.length,
                  e.currentTarget,
                  true
                );
              }
            }}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150 cursor-pointer",
              isAdminRouteActive || isAdminFlyoutOpen
                ? "bg-white text-[#0B46B8] shadow-md"
                : "bg-white/[0.10] text-white/90 hover:bg-white/20 hover:text-white"
            )}
          >
            <ShieldCheck className="h-[18px] w-[18px]" />
          </button>
        )}

        <button
          type="button"
          disabled={isLoggingOut}
          aria-label="Sign out"
          onMouseEnter={(e) => {
            clearHoverTimeout();
            setFlyout((prev) => (prev?.pinned ? prev : null));
            const rect = e.currentTarget.getBoundingClientRect();
            setTooltip({
              label: "Sign Out",
              top: rect.top + rect.height / 2,
            });
          }}
          onMouseLeave={() => setTooltip(null)}
          onClick={handleLogout}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-white/80 transition-colors duration-150 hover:bg-rose-500/25 hover:text-white disabled:opacity-60 cursor-pointer"
        >
          {isLoggingOut ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar (Smoothly Transitions 264px <-> 76px) */}
      <aside
        ref={railRef}
        className={cn(
          "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-[width] duration-300 ease-in-out shadow-[6px_0_28px_rgba(11,70,184,0.18)]",
          isCollapsed ? "lg:w-[76px]" : "lg:w-[264px]"
        )}
      >
        {isCollapsed ? renderCollapsedRail() : renderExpandedSidebar(false)}
      </aside>

      {/* Mobile & Tablet Touch-First Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] shadow-2xl">
            {renderExpandedSidebar(true)}
          </aside>
        </div>
      )}

      {/* State 3 Floating Flyout Popover for Nav Groups (e.g., Projects in GENERAL) */}
      {mounted &&
        isCollapsed &&
        flyout &&
        activeFlyoutNode &&
        createPortal(
          <div
            ref={flyoutRef}
            role="menu"
            aria-label={activeFlyoutNode.label}
            onMouseEnter={clearHoverTimeout}
            onMouseLeave={scheduleFlyoutClose}
            style={{ top: flyout.top }}
            className="animate-flyout-in fixed left-[84px] z-50 min-w-[235px] rounded-2xl border border-white/20 bg-flyout-brand p-4 text-white ring-1 ring-inset ring-white/15 shadow-[0_22px_54px_-10px_rgba(9,54,148,0.48)]"
          >
            <span
              aria-hidden="true"
              style={{ top: flyout.caretTop }}
              className="pointer-events-none absolute -left-[6px] h-3 w-3 rotate-45 border-b border-l border-white/20 bg-[#1153D1]"
            />

            <div className="mb-2.5 flex items-center justify-between gap-4 border-b border-white/18 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 shrink-0 rounded-full bg-sky-200 shadow-[0_0_8px_rgba(186,230,253,0.9)]" />
                <span className="truncate text-xs font-bold uppercase tracking-wider text-white">
                  {activeFlyoutNode.label}
                </span>
              </div>
              <span className="shrink-0 rounded-lg border border-white/25 bg-white/14 px-2.5 py-0.5 text-[11px] font-medium text-white">
                Menu
              </span>
            </div>

            <ul className="max-h-[70vh] overflow-y-auto space-y-1 scrollbar-on-blue">
              {activeFlyoutNode.children?.map((child) => {
                const ChildIcon = ICON_MAP[child.icon];
                const isActive = isChildRouteActive(
                  child,
                  pathname,
                  currentHash
                );
                const isCurrentWs = Boolean(child.isCurrentWorkspace);

                return (
                  <li key={child.id}>
                    <Link
                      href={child.href}
                      role="menuitem"
                      onClick={() => {
                        if (child.href.includes("#")) {
                          setCurrentHash(`#${child.href.split("#")[1]}`);
                        }
                        setFlyout(null);
                      }}
                      className={cn(
                        "flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors duration-150",
                        isActive && !isCurrentWs
                          ? "bg-white font-semibold text-[#0B46B8] shadow-sm"
                          : isCurrentWs
                            ? "bg-white/20 font-semibold text-white ring-1 ring-white/30"
                            : "font-medium text-white/90 hover:bg-white/14 hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ChildIcon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive && !isCurrentWs
                              ? "text-[#1668E8]"
                              : "text-sky-100"
                          )}
                        />
                        <span className="truncate">{child.label}</span>
                      </span>

                      {child.badge && (
                        <span
                          className={cn(
                            "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide",
                            isActive && !isCurrentWs
                              ? "bg-[#1668E8]/12 text-[#0B46B8]"
                              : "bg-white text-[#0B46B8]"
                          )}
                        >
                          {child.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body
        )}

      {/* State 3 Floating Flyout Popover for Collapsed Footer Workspace Switcher */}
      {mounted &&
        isCollapsed &&
        flyout &&
        isWorkspaceFlyoutOpen &&
        canSwitchWorkspaces &&
        createPortal(
          <div
            ref={flyoutRef}
            role="menu"
            aria-label="Switch workspace"
            onMouseEnter={clearHoverTimeout}
            onMouseLeave={scheduleFlyoutClose}
            style={{ top: flyout.top }}
            className="animate-flyout-in fixed left-[84px] z-50 min-w-[240px] rounded-2xl border border-white/20 bg-flyout-brand p-4 text-white ring-1 ring-inset ring-white/15 shadow-[0_22px_54px_-10px_rgba(9,54,148,0.48)]"
          >
            <span
              aria-hidden="true"
              style={{ top: flyout.caretTop }}
              className="pointer-events-none absolute -left-[6px] h-3 w-3 rotate-45 border-b border-l border-white/20 bg-[#0D47BC]"
            />

            <div className="mb-2.5 flex items-center justify-between gap-4 border-b border-white/18 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 shrink-0 rounded-full bg-sky-200 shadow-[0_0_8px_rgba(186,230,253,0.9)]" />
                <span className="truncate text-xs font-bold uppercase tracking-wider text-white">
                  Workspaces
                </span>
              </div>
              <span className="shrink-0 rounded-lg border border-white/25 bg-white/14 px-2.5 py-0.5 text-[11px] font-medium text-white">
                Switch
              </span>
            </div>

            <ul className="max-h-[70vh] overflow-y-auto space-y-1 scrollbar-on-blue">
              {workspaces.map((ws) => {
                const isCurrent = ws.id === activeWorkspace?.id;
                return (
                  <li key={ws.id} role="none">
                    <Link
                      href={getWorkspaceHref(ws)}
                      role="menuitem"
                      onClick={() => {
                        setLastWorkspaceSlug(ws.slug);
                        persistLastWorkspaceCookie(ws.slug);
                        setFlyout(null);
                      }}
                      className={cn(
                        "flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors duration-150",
                        isCurrent
                          ? "bg-white font-semibold text-[#0B46B8] shadow-sm"
                          : "font-medium text-white/90 hover:bg-white/14 hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "flex h-6 w-8 shrink-0 items-center justify-center rounded-lg font-heading text-[10px] font-bold tracking-tight",
                            isCurrent
                              ? "bg-[#1668E8]/12 text-[#0B46B8]"
                              : "bg-white/16 text-white"
                          )}
                        >
                          {getWorkspaceShortCode(ws)}
                        </span>
                        <span className="truncate">
                          {getWorkspaceLabel(ws)}
                        </span>
                      </span>
                      {isCurrent && (
                        <Check className="h-4 w-4 shrink-0 text-[#1668E8]" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body
        )}

      {/* State 3 Floating Flyout Popover for Collapsed Footer Pinned Administration */}
      {mounted &&
        isCollapsed &&
        flyout &&
        isAdminFlyoutOpen &&
        canAccessAdmin &&
        createPortal(
          <div
            ref={flyoutRef}
            role="menu"
            aria-label="Administration"
            onMouseEnter={clearHoverTimeout}
            onMouseLeave={scheduleFlyoutClose}
            style={{ top: flyout.top }}
            className="animate-flyout-in fixed left-[84px] z-50 min-w-[235px] rounded-2xl border border-white/20 bg-flyout-brand p-4 text-white ring-1 ring-inset ring-white/15 shadow-[0_22px_54px_-10px_rgba(9,54,148,0.48)]"
          >
            <span
              aria-hidden="true"
              style={{ top: flyout.caretTop }}
              className="pointer-events-none absolute -left-[6px] h-3 w-3 rotate-45 border-b border-l border-white/20 bg-[#0D47BC]"
            />

            <div className="mb-2.5 flex items-center justify-between gap-4 border-b border-white/18 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 shrink-0 rounded-full bg-sky-200 shadow-[0_0_8px_rgba(186,230,253,0.9)]" />
                <span className="truncate text-xs font-bold uppercase tracking-wider text-white">
                  Administration
                </span>
              </div>
              <span className="shrink-0 rounded-lg border border-white/25 bg-white/14 px-2.5 py-0.5 text-[11px] font-medium text-white">
                Menu
              </span>
            </div>

            <ul className="space-y-1">
              {adminItems.map((item) => {
                const ItemIcon = ICON_MAP[item.icon];
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <li key={item.id} role="none">
                    <Link
                      href={item.href}
                      role="menuitem"
                      onClick={() => setFlyout(null)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors duration-150",
                        isActive
                          ? "bg-white font-semibold text-[#0B46B8] shadow-sm"
                          : "font-medium text-white/90 hover:bg-white/14 hover:text-white"
                      )}
                    >
                      <ItemIcon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "text-[#1668E8]" : "text-sky-100"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>,
          document.body
        )}

      {/* State 3 Direct Single-Link Sleek Tooltip Pill (Portal) */}
      {mounted &&
        isCollapsed &&
        tooltip &&
        !flyout &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: tooltip.top }}
            className="animate-flyout-in pointer-events-none fixed left-[84px] z-50 -translate-y-1/2 flex items-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-[#0B46B8] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_12px_28px_rgba(9,54,148,0.42)]"
          >
            <span
              aria-hidden="true"
              className="absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-white/20 bg-[#0B46B8]"
            />
            <span>{tooltip.label}</span>
            {tooltip.badge && (
              <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#0B46B8]">
                {tooltip.badge}
              </span>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
