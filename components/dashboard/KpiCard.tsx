import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  badge?: string;
  badgeVariant?: "default" | "emerald" | "amber" | "red" | "blue" | "indigo" | "secondary";
  accent?: "slate" | "emerald" | "amber" | "indigo" | "red";
  icon?: React.ReactNode;
}

const ACCENT_BAR: Record<NonNullable<KpiCardProps["accent"]>, string> = {
  slate: "bg-slate-800",
  emerald: "bg-[#059669]",
  amber: "bg-[#D97706]",
  indigo: "bg-indigo-600",
  red: "bg-red-600",
};

export function KpiCard({
  title,
  value,
  subtitle,
  badge,
  badgeVariant = "secondary",
  accent = "slate",
  icon,
}: KpiCardProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className={cn("absolute inset-x-0 top-0 h-1", ACCENT_BAR[accent])} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </p>
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            {icon}
          </div>
        )}
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 font-tabular">
        {value}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        {badge && <Badge variant={badgeVariant}>{badge}</Badge>}
      </div>
    </div>
  );
}
