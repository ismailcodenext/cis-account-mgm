"use client";

import { useState } from "react";
import { Info, X } from "lucide-react";

interface DemoBannerProps {
  message?: string;
}

export function DemoBanner({
  message = "Phase 1 Preview: Financial figures shown below use demo data. User, Role & Audit modules are live on MySQL.",
}: DemoBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
      <div className="flex items-center gap-2.5">
        <Info className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="font-medium">{message}</span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded-md p-1 text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
        aria-label="Dismiss preview notice"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
