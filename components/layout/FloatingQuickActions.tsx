"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  FileSpreadsheet,
  FolderKanban,
  Landmark,
  Layers,
  LayoutDashboard,
  ListTree,
  PiggyBank,
  Plus,
  Receipt,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkspaceSummary } from "@/types";

interface FloatingQuickActionsProps {
  workspaces: WorkspaceSummary[];
  permissions: string[];
}

interface QuickActionItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  iconTone: string;
}

export function FloatingQuickActions({
  workspaces,
  permissions,
}: FloatingQuickActionsProps) {
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // Close menu automatically when navigating to a new route
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const actions = useMemo<QuickActionItem[]>(() => {
    const permSet = new Set(permissions);
    const hasGeneral = workspaces.some((w) => w.isGeneral);
    const firstProject = workspaces.find((w) => !w.isGeneral) ?? null;
    const list: QuickActionItem[] = [];

    if (pathname.startsWith("/general")) {
      const canCreateVoucher =
        permSet.has("accounts.voucher.create") ||
        permSet.has("voucher.create");
      if (canCreateVoucher) {
        list.push({
          id: "general-new-voucher",
          label: "New Voucher",
          href: "/general/voucher/new",
          icon: FileSpreadsheet,
          iconTone: "bg-[#1055D6]",
        });
      } else if (permSet.has("voucher.view")) {
        list.push({
          id: "general-voucher",
          label: "Vouchers",
          href: "/general/voucher",
          icon: FileSpreadsheet,
          iconTone: "bg-[#1055D6]",
        });
      }
      if (
        permSet.has("accounts.treasury.manage") ||
        permSet.has("bank_mfs.view")
      ) {
        list.push({
          id: "general-treasury",
          label: "Treasury Accounts",
          href: "/general/treasury",
          icon: Landmark,
          iconTone: "bg-[#0284C7]",
        });
      }
      if (
        permSet.has("staff_payroll.view") ||
        permSet.has("payroll.manage")
      ) {
        list.push({
          id: "general-pf",
          label: "Provident Fund (PF)",
          href: "/general/pf",
          icon: PiggyBank,
          iconTone: "bg-[#4F46E5]",
        });
      }
      list.push({
        id: "general-expenses",
        label: "Admin Expenses",
        href: "/general/expenses",
        icon: Receipt,
        iconTone: "bg-[#0284C7]",
      });
      if (firstProject) {
        list.push({
          id: "projects-directory",
          label: "Projects Directory",
          href: "/projects",
          icon: Layers,
          iconTone: "bg-[#059669]",
        });
      } else {
        list.push({
          id: "pending-cheques",
          label: "Pending Cheques",
          href: "/general#pending-cheques",
          icon: AlertTriangle,
          iconTone: "bg-[#D97706]",
        });
      }
      return list.slice(0, 5);
    }

    if (pathname === "/projects") {
      if (hasGeneral) {
        list.push({
          id: "cis-central",
          label: "CIS Central",
          href: "/general",
          icon: LayoutDashboard,
          iconTone: "bg-[#1055D6]",
        });
      }
      if (
        hasGeneral &&
        (permSet.has("staff_payroll.view") || permSet.has("payroll.manage"))
      ) {
        list.push({
          id: "general-pf",
          label: "Provident Fund (PF)",
          href: "/general/pf",
          icon: PiggyBank,
          iconTone: "bg-[#4F46E5]",
        });
      }
      if (permSet.has("admin.projects.manage")) {
        list.push({
          id: "manage-projects",
          label: "Manage Projects",
          href: "/admin/projects",
          icon: FolderKanban,
          iconTone: "bg-[#0284C7]",
        });
      }
      list.push({
        id: "account-security",
        label: "Account Security",
        href: "/profile",
        icon: UserCheck,
        iconTone: "bg-[#059669]",
      });
      return list.slice(0, 5);
    }

    if (pathname.startsWith("/projects/")) {
      const activeSlug = pathname.split("/")[2] ?? "";
      const activeProject = workspaces.find(
        (w) => !w.isGeneral && w.slug === activeSlug
      );

      if (activeProject) {
        const canCreateVoucher =
          permSet.has("accounts.voucher.create") ||
          permSet.has("voucher.create");
        if (canCreateVoucher) {
          list.push({
            id: "project-new-voucher",
            label: "New Voucher",
            href: `/projects/${activeProject.slug}/voucher/new`,
            icon: FileSpreadsheet,
            iconTone: "bg-[#1055D6]",
          });
        } else if (permSet.has("voucher.view")) {
          list.push({
            id: "project-voucher",
            label: "Vouchers",
            href: `/projects/${activeProject.slug}/voucher`,
            icon: FileSpreadsheet,
            iconTone: "bg-[#1055D6]",
          });
        }
        if (permSet.has("cashbook.view")) {
          list.push({
            id: "project-cashbook",
            label: "Cashbook",
            href: `/projects/${activeProject.slug}/cashbook`,
            icon: BookOpen,
            iconTone: "bg-[#0284C7]",
          });
        }
        if (
          permSet.has("accounts.coa.manage") ||
          permSet.has("ledger.view")
        ) {
          list.push({
            id: "project-coa",
            label: "Chart of Accounts",
            href: `/projects/${activeProject.slug}/chart-of-accounts`,
            icon: ListTree,
            iconTone: "bg-[#4F46E5]",
          });
        }
        if (
          permSet.has("accounts.treasury.manage") ||
          permSet.has("bank_mfs.view")
        ) {
          list.push({
            id: "project-treasury",
            label: "Treasury Accounts",
            href: `/projects/${activeProject.slug}/treasury`,
            icon: Landmark,
            iconTone: "bg-[#059669]",
          });
        } else if (permSet.has("staff_payroll.view")) {
          list.push({
            id: "project-payroll",
            label: "Staff & Payroll",
            href: `/projects/${activeProject.slug}/staff-payroll`,
            icon: UsersRound,
            iconTone: "bg-[#059669]",
          });
        }
      }

      if (hasGeneral) {
        list.push({
          id: "general-overview",
          label: "CIS Central",
          href: "/general",
          icon: LayoutDashboard,
          iconTone: "bg-[#0A2252]",
        });
      }

      if (list.length > 0) {
        return list.slice(0, 5);
      }
    }

    // Admin, Profile, or fallback context
    if (hasGeneral) {
      list.push({
        id: "primary-general",
        label: "CIS Central",
        href: "/general",
        icon: LayoutDashboard,
        iconTone: "bg-[#1055D6]",
      });
    } else if (firstProject) {
      list.push({
        id: `primary-${firstProject.slug}`,
        label: `${firstProject.name} Workspace`,
        href: `/projects/${firstProject.slug}`,
        icon: FolderKanban,
        iconTone: "bg-[#1055D6]",
      });
    }

    if (permSet.has("admin.projects.manage")) {
      list.push({
        id: "manage-projects",
        label: "Projects",
        href: "/admin/projects",
        icon: FolderKanban,
        iconTone: "bg-[#0284C7]",
      });
    }
    if (permSet.has("admin.users.view")) {
      list.push({
        id: "manage-users",
        label: "User Management",
        href: "/admin/users",
        icon: Users,
        iconTone: "bg-[#4F46E5]",
      });
    }
    if (permSet.has("admin.roles.view")) {
      list.push({
        id: "manage-roles",
        label: "Roles & Permissions",
        href: "/admin/roles",
        icon: Shield,
        iconTone: "bg-[#D97706]",
      });
    }
    if (permSet.has("admin.audit.view")) {
      list.push({
        id: "manage-audit",
        label: "Audit Logs",
        href: "/admin/audit-logs",
        icon: ShieldCheck,
        iconTone: "bg-[#059669]",
      });
    } else {
      list.push({
        id: "account-security",
        label: "Account Security",
        href: "/profile",
        icon: UserCheck,
        iconTone: "bg-[#059669]",
      });
    }

    return list.slice(0, 5);
  }, [pathname, permissions, workspaces]);

  const isVoucherEntryRoute =
    /^\/(?:general|projects\/[^/]+)\/voucher\/(?:new|[^/]+\/edit)$/.test(
      pathname
    );

  if (isVoucherEntryRoute) {
    return null;
  }

  return (
    <>
      {/* Full-Screen Focus Backdrop Scrim on All Viewports (Desktop + Mobile) */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-30 bg-slate-950/28 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />

      <div
        ref={containerRef}
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-end sm:bottom-7 sm:right-7"
      >
        {/* Staggered Speed-Dial Action Items */}
        <div
          role="menu"
          aria-label="Workspace quick actions"
          aria-hidden={!open}
          className={cn(
            "mb-3.5 flex flex-col-reverse items-end gap-3",
            !open && "pointer-events-none"
          )}
        >
          {actions.map((item, index) => {
            const Icon = item.icon;
            const delayMs = open
              ? index * 35
              : (actions.length - 1 - index) * 20;

            return (
              <Link
                key={item.id}
                href={item.href}
                role="menuitem"
                tabIndex={open ? 0 : -1}
                onClick={() => setOpen(false)}
                style={{ transitionDelay: `${delayMs}ms` }}
                className={cn(
                  "group flex items-center gap-3 transition-all duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none",
                  open
                    ? "translate-y-0 scale-100 opacity-100"
                    : "translate-y-3 scale-90 opacity-0"
                )}
              >
                <span className="rounded-xl border border-white/20 bg-[#0A2252]/95 px-4 py-2.5 text-xs sm:text-[13px] font-semibold tracking-wide text-white shadow-[0_12px_28px_-6px_rgba(4,16,48,0.48)] backdrop-blur-md whitespace-nowrap transition-all duration-150 group-hover:-translate-x-1 group-hover:bg-[#0D2E6E] group-focus-visible:ring-2 group-focus-visible:ring-white/70">
                  {item.label}
                </span>
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ring-2 ring-white/90 shadow-[0_10px_24px_-4px_rgba(4,16,48,0.4)] transition-transform duration-150 group-hover:scale-105",
                    item.iconTone
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
              </Link>
            );
          })}
        </div>

        {/* Main CodeNext Blue Gradient FAB Trigger (High-Contrast Close State) */}
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={open ? "Close Quick Actions" : "Quick Actions"}
          className={cn(
            "flex h-[52px] w-[52px] sm:h-14 sm:w-14 items-center justify-center rounded-full active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1668E8]/40 focus-visible:ring-offset-2 cursor-pointer",
            open
              ? "bg-[#0A2252] text-white ring-2 ring-white/60 shadow-[0_14px_34px_-6px_rgba(4,16,48,0.6)] hover:bg-[#0D2E6E]"
              : "btn-brand-gradient border border-white/35 shadow-[0_14px_34px_-6px_rgba(11,70,184,0.55)]"
          )}
        >
          <Plus
            className={cn(
              "h-6 w-6 text-white transition-transform duration-200 ease-out motion-reduce:transition-none",
              open && "rotate-45"
            )}
          />
        </button>
      </div>
    </>
  );
}
