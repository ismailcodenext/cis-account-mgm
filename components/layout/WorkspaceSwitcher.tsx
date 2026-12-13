"use client";

import { usePathname, useRouter } from "next/navigation";
import { Building2, Check, ChevronsUpDown, FolderKanban } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { WorkspaceSummary } from "@/types";

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceSummary[];
  onSwitch?: () => void;
}

export function WorkspaceSwitcher({
  workspaces,
  onSwitch,
}: WorkspaceSwitcherProps) {
  const pathname = usePathname();
  const router = useRouter();

  const activeWorkspace = (() => {
    if (pathname.startsWith("/general")) {
      return workspaces.find((w) => w.isGeneral) ?? workspaces[0];
    }
    if (pathname.startsWith("/projects/")) {
      const slug = pathname.split("/")[2];
      return (
        workspaces.find((w) => w.slug === slug) ??
        workspaces[0]
      );
    }
    return workspaces.find((w) => w.isGeneral) ?? workspaces[0];
  })();

  const handleSelect = (ws: WorkspaceSummary) => {
    const target = ws.isGeneral ? "/general" : `/projects/${ws.slug}`;
    router.push(target);
    onSwitch?.();
  };

  if (workspaces.length === 0) {
    return (
      <div className="rounded-lg border border-slate-700/80 bg-[#1E293B] px-3 py-2 text-xs text-slate-400">
        No workspaces assigned
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-[#1E293B] px-3 py-2.5 text-left transition-colors hover:border-slate-500 hover:bg-slate-800 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                activeWorkspace?.isGeneral
                  ? "bg-amber-500/15 text-amber-400 border border-amber-400/30"
                  : "bg-emerald-500/15 text-emerald-400 border border-emerald-400/30"
              }`}
            >
              {activeWorkspace?.isGeneral ? (
                <Building2 className="h-4 w-4" />
              ) : (
                <FolderKanban className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Active Workspace
              </p>
              <p className="truncate text-sm font-semibold text-white">
                {activeWorkspace?.code ?? "Select Workspace"}
              </p>
            </div>
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        className="w-[248px] bg-white border-slate-200"
      >
        <DropdownMenuLabel>
          Authorized Workspaces ({workspaces.length})
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((ws) => {
          const isCurrent = activeWorkspace?.id === ws.id;
          return (
            <DropdownMenuItem
              key={ws.id}
              onClick={() => handleSelect(ws)}
              className="flex items-center justify-between py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                    ws.isGeneral
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {ws.isGeneral ? (
                    <Building2 className="h-3.5 w-3.5" />
                  ) : (
                    <FolderKanban className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 leading-none">
                    {ws.code}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {ws.name}
                  </p>
                </div>
              </div>
              {isCurrent && (
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
