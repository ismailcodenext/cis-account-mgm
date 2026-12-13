"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[AppErrorBoundary]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Service Temporarily Unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          A server error occurred while loading this page. In cloud deployments,
          please verify that <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">DATABASE_URL</code>{" "}
          is configured and MySQL migrations have been applied.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-slate-400">
            Error Digest: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Button onClick={() => reset()}>
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
          <Button variant="outline" asChild>
            <Link href="/login">
              <LogIn className="h-4 w-4" />
              Back to Login
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
