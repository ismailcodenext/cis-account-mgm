"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderLock,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { loginAction } from "@/actions/auth.actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const loginFormSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(2, "Please enter your email or username."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

interface DemoAccountShortcut {
  roleLabel: string;
  name: string;
  email: string;
  password: string;
  scopeBadge: string;
  badgeVariant: "emerald" | "blue" | "amber" | "secondary" | "indigo";
  accentClasses: string;
  icon: "admin" | "manager" | "accountant" | "hr" | "auditor";
}

const DEMO_ACCOUNTS: DemoAccountShortcut[] = [
  {
    roleLabel: "Admin",
    name: "Tariqul Islam",
    email: "admin@cis-bd.org",
    password: "CisAdmin@2026!",
    scopeBadge: "All Workspaces + Admin",
    badgeVariant: "emerald",
    accentClasses: "bg-[#0F172A] text-emerald-400 border-slate-800",
    icon: "admin",
  },
  {
    roleLabel: "Accounts Manager",
    name: "Farhana Rahman",
    email: "manager@cis-bd.org",
    password: "CisManager@2026!",
    scopeBadge: "Checker · 4 Scopes",
    badgeVariant: "blue",
    accentClasses: "bg-blue-50 text-blue-700 border-blue-200",
    icon: "manager",
  },
  {
    roleLabel: "Project Accountant",
    name: "Kamrul Hasan",
    email: "npf.accountant@cis-bd.org",
    password: "CisNpf@2026!",
    scopeBadge: "NPF Only (Isolated)",
    badgeVariant: "amber",
    accentClasses: "bg-amber-50 text-amber-700 border-amber-200",
    icon: "accountant",
  },
  {
    roleLabel: "HR / Admin Officer",
    name: "Nusrat Jahan",
    email: "hr@cis-bd.org",
    password: "CisHr@2026!",
    scopeBadge: "GENERAL + NPF",
    badgeVariant: "secondary",
    accentClasses: "bg-slate-100 text-slate-700 border-slate-200",
    icon: "hr",
  },
  {
    roleLabel: "External Auditor",
    name: "Mahmudul Karim FCA",
    email: "auditor@cis-bd.org",
    password: "CisAudit@2026!",
    scopeBadge: "Read-Only · 4 Scopes",
    badgeVariant: "indigo",
    accentClasses: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: "auditor",
  },
];

function ShortcutIcon({ type }: { type: DemoAccountShortcut["icon"] }) {
  switch (type) {
    case "admin":
      return <ShieldCheck className="h-4 w-4" />;
    case "manager":
      return <CheckCircle2 className="h-4 w-4" />;
    case "accountant":
      return <FolderLock className="h-4 w-4" />;
    case "hr":
      return <Users className="h-4 w-4" />;
    case "auditor":
      return <Eye className="h-4 w-4" />;
  }
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeShortcutEmail, setActiveShortcutEmail] = useState<string | null>(
    null
  );
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const showDemoShortcuts =
    process.env.NEXT_PUBLIC_HIDE_DEMO_SHORTCUTS !== "true";

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  const performLogin = (identifier: string, password: string) => {
    setServerError(null);
    startTransition(async () => {
      const result = await loginAction({
        identifier,
        password,
        next: nextPath,
      });

      if (!result.success) {
        setActiveShortcutEmail(null);
        setServerError(result.error ?? "Authentication failed.");
        return;
      }

      router.replace(result.data?.redirectTo ?? "/");
      router.refresh();
    });
  };

  const onSubmit = (values: LoginFormValues) => {
    setActiveShortcutEmail(null);
    performLogin(values.identifier, values.password);
  };

  const handleOneClickLogin = (account: DemoAccountShortcut) => {
    if (isPending) return;
    setValue("identifier", account.email, { shouldValidate: false });
    setValue("password", account.password, { shouldValidate: false });
    setActiveShortcutEmail(account.email);
    performLogin(account.email, account.password);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or Username</Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            placeholder="admin@cis-bd.org or admin"
            disabled={isPending}
            {...register("identifier")}
          />
          {errors.identifier && (
            <p className="text-xs text-red-600">{errors.identifier.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={isPending}
              className="pr-10"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full h-10" disabled={isPending}>
          {isPending && !activeShortcutEmail ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying Credentials...
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              Sign In to Workspace
            </>
          )}
        </Button>
      </form>

      {/* 1-Click Demo Role Shortcuts */}
      {showDemoShortcuts && (
        <div className="space-y-3 pt-1">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <span className="relative inline-flex items-center gap-1.5 bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              One-Click Demo Access
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {DEMO_ACCOUNTS.map((account) => {
              const isLoadingThis =
                isPending && activeShortcutEmail === account.email;
              return (
                <button
                  key={account.email}
                  type="button"
                  disabled={isPending}
                  onClick={() => handleOneClickLogin(account)}
                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/60 px-3.5 py-2.5 text-left transition-all hover:border-[#0F172A] hover:bg-white hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${account.accentClasses}`}
                    >
                      <ShortcutIcon type={account.icon} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900 leading-none">
                          {account.roleLabel}
                        </span>
                        <Badge
                          variant={account.badgeVariant}
                          className="text-[10px] py-0 px-1.5 font-medium"
                        >
                          {account.scopeBadge}
                        </Badge>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                        {account.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white border border-slate-200 text-slate-400 transition-colors group-hover:border-[#0F172A] group-hover:bg-[#0F172A] group-hover:text-white">
                    {isLoadingThis ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-700 group-hover:text-white" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-600">
        <p className="font-semibold text-slate-700 mb-0.5">
          Security Policy Notice
        </p>
        <p className="leading-relaxed">
          Accounts lock automatically for 15 minutes after 5 consecutive failed
          sign-in attempts. Every sign-in creates a live MySQL session and audit
          entry.
        </p>
      </div>
    </div>
  );
}
