"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
} from "lucide-react";
import { loginAction } from "@/actions/auth.actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const loginFormSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(2, "Please enter your email or username."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

interface DemoRoleOption {
  label: string;
  email: string;
  password: string;
  scope: string;
  dotClass: string;
}

const DEMO_ROLES: DemoRoleOption[] = [
  {
    label: "Admin",
    email: "admin@cis-bd.org",
    password: "CisAdmin@2026!",
    scope: "All Workspaces",
    dotClass: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]",
  },
  {
    label: "Accounts Manager",
    email: "manager@cis-bd.org",
    password: "CisManager@2026!",
    scope: "Checker & Treasury",
    dotClass: "bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.75)]",
  },
  {
    label: "NPF Accountant",
    email: "npf.accountant@cis-bd.org",
    password: "CisNpf@2026!",
    scope: "NPF Project Only",
    dotClass: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]",
  },
  {
    label: "HR / Admin",
    email: "hr@cis-bd.org",
    password: "CisHr@2026!",
    scope: "Staff & Payroll",
    dotClass: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]",
  },
  {
    label: "External Auditor",
    email: "auditor@cis-bd.org",
    password: "CisAudit@2026!",
    scope: "Read-Only Access",
    dotClass: "bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.75)]",
  },
];

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeDemoRole, setActiveDemoRole] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const dropdownContainerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const showQuickLogin =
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

  // Close quick-login dropdown on outside click, Escape, or viewport resize
  useEffect(() => {
    if (!dropdownOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && !dropdownContainerRef.current?.contains(target)) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
      }
    };

    const handleResize = () => setDropdownOpen(false);

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [dropdownOpen]);

  const executeLogin = (identifier: string, password: string) => {
    setServerError(null);
    startTransition(async () => {
      const result = await loginAction({
        identifier,
        password,
        next: nextPath,
      });

      if (!result.success) {
        setActiveDemoRole(null);
        setServerError(result.error ?? "Authentication failed.");
        return;
      }

      router.replace(result.data?.redirectTo ?? "/");
      router.refresh();
    });
  };

  const onSubmit = (values: LoginFormValues) => {
    setActiveDemoRole(null);
    setDropdownOpen(false);
    executeLogin(values.identifier, values.password);
  };

  const handleToggleDropdown = () => {
    if (isPending) return;
    if (!dropdownOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 260);
    }
    setDropdownOpen((prev) => !prev);
  };

  const handleSelectDemoRole = (role: DemoRoleOption) => {
    if (isPending) return;
    setDropdownOpen(false);
    setValue("identifier", role.email, { shouldValidate: false });
    setValue("password", role.password, { shouldValidate: false });
    setActiveDemoRole(role.label);
    executeLogin(role.email, role.password);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        {serverError && (
          <div
            role="alert"
            className="animate-fade-up flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-950/55 px-3.5 py-2.5 text-xs font-medium text-rose-100 backdrop-blur-md"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
            <span>{serverError}</span>
          </div>
        )}

        {/* Dark-Frosted Glass Email / Username Input */}
        <div className="space-y-1.5">
          <Label
            htmlFor="identifier"
            className="text-xs font-medium text-white/85"
          >
            Email or Username
          </Label>
          <div className="group relative flex items-center rounded-xl border border-white/25 bg-white/[0.12] backdrop-blur-md transition-all duration-200 hover:bg-white/[0.16] focus-within:border-sky-300/80 focus-within:bg-white/[0.20] focus-within:ring-4 focus-within:ring-sky-400/20">
            <Mail className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-white/70 transition-colors duration-200 group-focus-within:text-sky-300" />
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="name@cis-bd.org"
              disabled={isPending}
              className="glass-input h-11 w-full bg-transparent px-3 text-sm text-white placeholder:text-white/55 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              {...register("identifier")}
            />
          </div>
          {errors.identifier && (
            <p className="text-xs text-rose-300">{errors.identifier.message}</p>
          )}
        </div>

        {/* Dark-Frosted Glass Password Input */}
        <div className="space-y-1.5">
          <Label
            htmlFor="password"
            className="text-xs font-medium text-white/85"
          >
            Password
          </Label>
          <div className="group relative flex items-center rounded-xl border border-white/25 bg-white/[0.12] backdrop-blur-md transition-all duration-200 hover:bg-white/[0.16] focus-within:border-sky-300/80 focus-within:bg-white/[0.20] focus-within:ring-4 focus-within:ring-sky-400/20">
            <Lock className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-white/70 transition-colors duration-200 group-focus-within:text-sky-300" />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={isPending}
              className="glass-input h-11 w-full bg-transparent px-3 pr-10 text-sm text-white placeholder:text-white/55 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/70 transition-colors duration-150 hover:bg-white/15 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/40 cursor-pointer"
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
            <p className="text-xs text-rose-300">{errors.password.message}</p>
          )}
        </div>

        {/* Liquid-Glass Vivid CodeNext Blue Gradient Sign In Button */}
        <Button
          type="submit"
          disabled={isPending}
          className="group relative mt-1 h-11 w-full rounded-xl btn-brand-gradient border-white/35 text-sm font-semibold text-white shadow-[0_12px_32px_-6px_rgba(14,116,244,0.6)]"
        >
          {/* Hover Diagonal Glass Shimmer Sweep */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]"
          />
          <span className="relative z-10 inline-flex items-center gap-2">
            {isPending && !activeDemoRole ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </>
            )}
          </span>
        </Button>
      </form>

      {/* Compact Quick Login Glassmorphic Dropdown */}
      {showQuickLogin && (
        <div className="space-y-3 pt-0.5">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-white/15" />
            <span className="text-[11px] font-medium tracking-wide text-white/60">
              Quick Access
            </span>
            <span className="h-px flex-1 bg-white/15" />
          </div>

          <div ref={dropdownContainerRef} className="relative">
            <button
              ref={triggerRef}
              type="button"
              disabled={isPending}
              aria-haspopup="menu"
              aria-expanded={dropdownOpen}
              onClick={handleToggleDropdown}
              className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-white/22 bg-white/[0.10] px-3.5 text-xs font-medium text-white/90 backdrop-blur-md transition-all duration-150 hover:border-white/35 hover:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/40 disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 truncate">
                {isPending && activeDemoRole ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-300" />
                    <span className="truncate">
                      Signing in as {activeDemoRole}...
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    <span className="truncate">Quick Sign-In</span>
                  </>
                )}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-white/70 transition-transform duration-200 ${
                  dropdownOpen ? "rotate-180 text-sky-300" : ""
                }`}
              />
            </button>

            {dropdownOpen && (
              <div
                role="menu"
                aria-label="Quick Sign-In Accounts"
                className={`animate-dropdown-in absolute inset-x-0 z-50 max-h-[260px] overflow-y-auto rounded-2xl border border-white/25 bg-[#06183D]/90 p-1.5 shadow-[0_24px_60px_-10px_rgba(2,8,23,0.78)] ring-1 ring-inset ring-white/12 backdrop-blur-2xl ${
                  openUpward ? "bottom-full mb-2" : "top-full mt-2"
                }`}
              >
                <ul className="space-y-0.5">
                  {DEMO_ROLES.map((role) => (
                    <li key={role.email} role="none">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isPending}
                        onClick={() => handleSelectDemoRole(role)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-white/[0.14] focus-visible:bg-white/[0.16] focus-visible:outline-none disabled:opacity-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${role.dotClass}`}
                          />
                          <span className="truncate text-xs font-semibold text-white">
                            {role.label}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-md border border-white/12 bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-white/75">
                          {role.scope}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
