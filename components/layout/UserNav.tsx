"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, KeyRound, LogOut, ShieldCheck, User } from "lucide-react";
import { logoutAction } from "@/actions/auth.actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getInitials } from "@/lib/utils";

interface UserNavProps {
  name: string;
  email: string;
  roleName: string;
}

export function UserNav({ name, email, roleName }: UserNavProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
      router.replace("/login");
      router.refresh();
    });
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-gradient text-xs font-semibold text-white">
            {getInitials(name)}
          </div>
          <div className="hidden sm:block min-w-0">
            <p className="text-xs font-semibold text-slate-900 leading-none truncate max-w-[140px]">
              {name}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 leading-none truncate max-w-[140px]">
              {roleName}
            </p>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" collisionPadding={12} className="w-60">
        <DropdownMenuLabel className="normal-case tracking-normal font-normal">
          <p className="text-sm font-semibold text-slate-900">{name}</p>
          <p className="text-xs text-slate-500 truncate">{email}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#0062FF]">
            <ShieldCheck className="h-3 w-3" />
            {roleName}
          </p>
          <p className="mt-1.5 md:hidden inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 font-tabular">
            FY 2026–27 · BDT (৳)
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <User className="h-4 w-4 text-slate-500" />
            Profile &amp; Active Sessions
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <KeyRound className="h-4 w-4 text-slate-500" />
            Change Password
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleLogout}
          disabled={isPending}
          className="text-red-600 focus:bg-red-50 focus:text-red-700"
        >
          <LogOut className="h-4 w-4" />
          {isPending ? "Signing Out..." : "Sign Out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
