import Link from "next/link";
import { ShieldAlert, ArrowLeft, LogIn } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { getFirstAllowedWorkspacePath } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ForbiddenPage() {
  const auth = await getCurrentSession();
  const returnHref = auth ? getFirstAllowedWorkspacePath(auth) : "/login";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600 ring-8 ring-red-50/50">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-red-600">
          HTTP 403 · Access Denied
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Restricted Workspace or Module
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Your current account{" "}
          {auth ? (
            <>
              (<span className="font-medium text-slate-900">{auth.user.email}</span>{" "}
              · <span className="font-medium text-slate-900">{auth.user.role.name}</span>)
            </>
          ) : null}{" "}
          does not have server-side authorization to access this workspace or administrative section.
        </p>

        {auth && auth.allowedWorkspaces.length > 0 && (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Your Assigned Workspaces
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {auth.allowedWorkspaces.map((ws) => (
                <Link
                  key={ws.id}
                  href={ws.isGeneral ? "/general" : `/projects/${ws.slug}`}
                  className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-900 hover:text-slate-900 transition-colors"
                >
                  {ws.code}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href={returnHref}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E293B] transition-colors"
          >
            {auth ? (
              <>
                <ArrowLeft className="h-4 w-4" />
                Return to Authorized Workspace
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Sign In
              </>
            )}
          </Link>
        </div>
      </div>
    </div>
  );
}
