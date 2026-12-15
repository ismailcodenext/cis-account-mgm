import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck, Building2, LockKeyhole, Layers } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { getFirstAllowedWorkspacePath } from "@/lib/rbac";
import { LoginForm } from "@/components/auth/LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const auth = await getCurrentSession();
  if (auth) {
    redirect(getFirstAllowedWorkspacePath(auth));
  }

  const params = await searchParams;

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8FAFC]">
      {/* Left Executive Branding Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between bg-[#0F172A] p-10 text-slate-100 relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #059669 0%, transparent 45%), radial-gradient(circle at 80% 80%, #D97706 0%, transparent 40%)",
          }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 font-bold text-lg tracking-tight">
              CIS
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">
                CIS Accounts
              </p>
              <p className="text-xs text-slate-400">accounts.cis-bd.org</p>
            </div>
          </div>

          <div className="mt-14 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#1E293B]/80 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Phase 1 · Enterprise NGO Financial Platform
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white leading-tight">
              Community Initiative Society Fund Accounting &amp; Staff Management
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 max-w-md">
              Unified multi-project financial control spanning{" "}
              <span className="font-medium text-white">GENERAL</span>,{" "}
              <span className="font-medium text-white">NPF</span>,{" "}
              <span className="font-medium text-white">DANISH TV</span>, and{" "}
              <span className="font-medium text-white">DFAT</span> workspaces with
              strict server-side project isolation and immutable audit logs.
            </p>
          </div>

          <div className="mt-10 grid gap-4">
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#1E293B]/60 p-4">
              <LockKeyhole className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">
                  Instant Session Revocation
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Database-backed SHA-256 sessions in MySQL with brute-force
                  lockout and live device management.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#1E293B]/60 p-4">
              <Layers className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">
                  Strict Multi-Project Isolation
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Granular Module × Action RBAC enforced on every server route,
                  layout, and Server Action.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#1E293B]/60 p-4">
              <Building2 className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-white">
                  NGOAB &amp; Donor Audit Compliance
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every login, role change, password reset, and workspace
                  assignment is logged with IP &amp; User-Agent.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-800 pt-5 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Community Initiative Society (CIS)</span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            BDT (৳) Accounting Ready
          </span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center items-center px-5 py-8 sm:px-6 sm:py-10">
        <div className="w-full max-w-lg">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-emerald-400 font-bold text-base">
              CIS
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">CIS Accounts</p>
              <p className="text-xs text-slate-500">accounts.cis-bd.org</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            <div className="mb-5">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Sign in to CIS Accounts
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Use your CIS credentials or pick a demo role below for instant
                1-click access.
              </p>
            </div>

            <LoginForm nextPath={params.next} />
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Protected by CIS RBAC &amp; Audit Governance. Unauthorized access
            attempts are recorded.
          </p>
        </div>
      </div>
    </div>
  );
}
