"use client";

import { usePathname } from "next/navigation";
import { Menu, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { UserNav } from "@/components/layout/UserNav";
import type { WorkspaceSummary } from "@/types";

interface TopbarProps {
  userName: string;
  userEmail: string;
  roleName: string;
  workspaces: WorkspaceSummary[];
  onOpenMobileMenu: () => void;
}

export function Topbar({
  userName,
  userEmail,
  roleName,
  workspaces,
  onOpenMobileMenu,
}: TopbarProps) {
  const pathname = usePathname();

  const contextLabel = (() => {
    if (pathname.startsWith("/general")) {
      return {
        scope: "GENERAL",
        detail: pathname.includes("/expenses")
          ? "General Administrative Expenses (Part B)"
          : "Consolidated Mother Dashboard",
        variant: "amber" as const,
      };
    }
    if (pathname.startsWith("/projects/")) {
      const slug = pathname.split("/")[2];
      const sub = pathname.split("/")[3];
      const ws = workspaces.find((w) => w.slug === slug);
      const subTitle = sub
        ? sub
            .split("-")
            .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
            .join(" ")
        : "Project Overview";
      return {
        scope: ws?.code ?? slug?.toUpperCase() ?? "PROJECT",
        detail: subTitle,
        variant: "emerald" as const,
      };
    }
    if (pathname.startsWith("/admin/")) {
      return {
        scope: "ADMIN CONSOLE",
        detail: "Live MySQL Governance",
        variant: "indigo" as const,
      };
    }
    return {
      scope: "ACCOUNT",
      detail: "Security & Active Sessions",
      variant: "secondary" as const,
    };
  })();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur-sm">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <Badge variant={contextLabel.variant} className="shrink-0 font-semibold">
            {contextLabel.scope}
          </Badge>
          <span className="text-sm font-medium text-slate-600 truncate">
            {contextLabel.detail}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
          <Shield className="h-3.5 w-3.5 text-emerald-600" />
          <span>FY 2026–27 · BDT (৳)</span>
        </div>
        <UserNav name={userName} email={userEmail} roleName={roleName} />
      </div>
    </header>
  );
}
