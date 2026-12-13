"use client";

import { useState } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { Topbar } from "@/components/layout/Topbar";
import type { WorkspaceSummary } from "@/types";

interface WorkspaceShellProps {
  userName: string;
  userEmail: string;
  roleName: string;
  permissions: string[];
  workspaces: WorkspaceSummary[];
  children: React.ReactNode;
}

export function WorkspaceShell({
  userName,
  userEmail,
  roleName,
  permissions,
  workspaces,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <AppSidebar
        workspaces={workspaces}
        permissions={permissions}
        roleName={roleName}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="lg:pl-64 flex min-h-screen flex-col">
        <Topbar
          userName={userName}
          userEmail={userEmail}
          roleName={roleName}
          workspaces={workspaces}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
