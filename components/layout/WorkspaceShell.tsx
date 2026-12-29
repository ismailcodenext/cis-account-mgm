"use client";

import { useEffect, useState } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { FloatingQuickActions } from "@/components/layout/FloatingQuickActions";
import { Topbar } from "@/components/layout/Topbar";
import { WorkspaceFooter } from "@/components/layout/WorkspaceFooter";
import { cn } from "@/lib/utils";
import type { SerializedNotificationRow, WorkspaceSummary } from "@/types";

const SIDEBAR_STORAGE_KEY = "cis_sidebar_collapsed";

interface WorkspaceShellProps {
  userName: string;
  userEmail: string;
  roleName: string;
  permissions: string[];
  workspaces: WorkspaceSummary[];
  initialActiveWorkspaceSlug: string | null;
  initialNotifications: SerializedNotificationRow[];
  initialUnreadCount: number;
  children: React.ReactNode;
}

export function WorkspaceShell({
  userName,
  userEmail,
  roleName,
  permissions,
  workspaces,
  initialActiveWorkspaceSlug,
  initialNotifications,
  initialUnreadCount,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Hydration-safe persistence of desktop sidebar collapsed state
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") {
        setIsCollapsed(true);
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const handleToggleDesktopCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access restrictions
      }
      return next;
    });
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F3F7FC]">
      {/* Subtle Ambient CodeNext Blue Wash & Architectural Dot Canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 50% at 88% 4%, rgba(22, 104, 232, 0.055), transparent 72%), radial-gradient(ellipse 45% 40% at 15% 88%, rgba(6, 182, 212, 0.035), transparent 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.35]"
        style={{
          backgroundImage: "radial-gradient(#94A3B8 0.85px, transparent 0.85px)",
          backgroundSize: "24px 24px",
        }}
      />

      <AppSidebar
        workspaces={workspaces}
        permissions={permissions}
        roleName={roleName}
        initialActiveWorkspaceSlug={initialActiveWorkspaceSlug}
        isCollapsed={isCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          "relative z-10 flex min-h-screen min-w-0 flex-1 flex-col transition-[padding-left] duration-300 ease-in-out",
          isCollapsed ? "lg:pl-[76px]" : "lg:pl-[264px]"
        )}
      >
        <Topbar
          userName={userName}
          userEmail={userEmail}
          roleName={roleName}
          workspaces={workspaces}
          initialNotifications={initialNotifications}
          initialUnreadCount={initialUnreadCount}
          canViewAuditLogs={permissions.includes("admin.audit.view")}
          isCollapsed={isCollapsed}
          onToggleDesktopCollapse={handleToggleDesktopCollapse}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="@container/main flex min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] w-full min-w-0 flex-1 flex-col justify-between overflow-x-hidden px-3.5 pt-4 sm:px-5 sm:pt-5 lg:px-7 lg:pt-6">
          <div className="min-w-0">{children}</div>
          <WorkspaceFooter />
        </main>
      </div>

      <FloatingQuickActions
        workspaces={workspaces}
        permissions={permissions}
      />
    </div>
  );
}
