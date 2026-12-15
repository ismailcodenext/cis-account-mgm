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
  shortLabel: string;
  email: string;
  password: string;
  scopeBadge: string;
  accentClasses: string;
  icon: "admin" | "manager" | "accountant" | "hr" | "auditor";
}

const DEMO_ACCOUNTS: DemoAccountShortcut[] = [
  {
    roleLabel: "Admin",
    shortLabel: "Admin",
    email: "admin@cis-bd.org",
    password: "CisAdmin@2026!",
    scopeBadge: "All + Admin",
    accentClasses: "bg-[#0F172A] text-emerald-400 border-slate-800",
    icon: "admin",
  },
  {
    roleLabel: "Accounts Manager",
    shortLabel: "Accounts Mgr",
    email: "manager@cis-bd.org",
    password: "CisManager@2026!",
    scopeBadge: "Checker · 4",
    accentClasses: "bg-blue-50 text-blue-700 border-blue-200",
    icon: "manager",
  },
  {
    roleLabel: "Project Accountant",
    shortLabel: "NPF Accountant",
    email: "npf.accountant@cis-bd.org",
    password: "CisNpf@2026!",
    scopeBadge: "NPF Only",
    accentClasses: "bg-amber-50 text-amber-700 border-amber-200",
    icon: "accountant",
  },
  {
    roleLabel: "HR / Admin Officer",
    shortLabel: "HR / Admin",
    email: "hr@cis-bd.org",
    password: "CisHr@2026!",
    scopeBadge: "GEN + NPF",
    accentClasses: "bg-slate-100 text-slate-700 border-slate-200",
    icon: "hr",
  },
  {
    roleLabel: "External Auditor",
    shortLabel: "Ext. Auditor",
    email: "auditor@cis-bd.org",
    password: "CisAudit@2026!",
    scopeBadge: "Read-Only",
    accentClasses: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: "auditor",
  },
];

function ShortcutIcon({ type }: { type: DemoAccountShortcut["icon"] }) {
  switch (type) {
    case "admin":
      return <ShieldCheck className="h-3.5 w-3.5" />;
    case "manager":
      return <CheckCircle2 className="h-3.5 w-3.5" />;
    case "accountant":
      return <FolderLock className="h-3.5 w-3.5" />;
    case "hr":
      return <Users className="h-3.5 w-3.5" />;
    case "auditor":
      return <Eye className="h-3.5 w-3.5" />;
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
    <div className="space-y-4">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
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

      {/* Compact 1-Click Demo Role Shortcuts */}
      {showDemoShortcuts && (
        <div className="space-y-2.5 pt-0.5">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <span className="relative inline-flex items-center gap-1.5 bg-white px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3 w-3 text-amber-500" />
              One-Click Demo Access
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((account) => {
              const isLoadingThis =
                isPending && activeShortcutEmail === account.email;
              return (
                <button
                  key={account.email}
                  type="button"
                  disabled={isPending}
                  title={`Sign in as ${account.roleLabel} (${account.email})`}
                  onClick={() => handleOneClickLogin(account)}
                  className="group flex flex-col justify-between rounded-lg border border-slate-200/90 bg-slate-50/70 p-2.5 text-left transition-all hover:border-[#0F172A] hover:bg-white hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${account.accentClasses}`}
                    >
                      <ShortcutIcon type={account.icon} />
                    </div>
                    {isLoadingThis ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-700" />
                    ) : (
                      <ArrowRight className="h-3 w-3 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-900" />
                    )}
                  </div>
                  <div className="mt-2 min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 leading-tight">
                      {account.shortLabel}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-medium text-slate-500">
                      {account.scopeBadge}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
        <span className="font-semibold text-slate-700">Security:</span> Accounts
        lock for 15 min after 5 failed attempts. All logins create live MySQL
        sessions &amp; audit logs.
      </p>
    </div>
  );
}
