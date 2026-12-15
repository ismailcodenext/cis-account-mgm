import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  badge?: string;
  badgeVariant?:
    | "default"
    | "emerald"
    | "amber"
    | "red"
    | "blue"
    | "indigo"
    | "secondary";
  accent?: "blue" | "slate" | "emerald" | "amber" | "indigo" | "red";
  icon?: React.ReactNode;
  progressPercent?: number;
}

const ICON_SURFACE: Record<NonNullable<KpiCardProps["accent"]>, string> = {
  blue: "bg-[#1668E8]/10 text-[#1668E8] ring-1 ring-[#1668E8]/15",
  slate: "bg-slate-900/[0.06] text-slate-700 ring-1 ring-slate-300/60",
  emerald: "bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/20",
  amber: "bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/20",
  indigo: "bg-indigo-500/12 text-indigo-600 ring-1 ring-indigo-500/20",
  red: "bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/20",
};

const PROGRESS_FILL: Record<NonNullable<KpiCardProps["accent"]>, string> = {
  blue: "bg-gradient-to-r from-[#1668E8] to-[#06B6D4]",
  slate: "bg-gradient-to-r from-[#1668E8] to-[#06B6D4]",
  emerald: "bg-gradient-to-r from-emerald-500 to-teal-400",
  amber: "bg-gradient-to-r from-amber-500 to-orange-400",
  indigo: "bg-gradient-to-r from-indigo-500 to-sky-400",
  red: "bg-gradient-to-r from-rose-500 to-amber-500",
};

export function KpiCard({
  title,
  value,
  subtitle,
  badge,
  badgeVariant = "secondary",
  accent = "blue",
  icon,
  progressPercent,
}: KpiCardProps) {
  const clampedProgress =
    typeof progressPercent === "number" && Number.isFinite(progressPercent)
      ? Math.max(0, Math.min(100, Math.round(progressPercent)))
      : null;

  return (
    <GlassSpotlightCard className="p-4 sm:p-5 min-w-0">
      <div className="flex h-full flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 leading-snug">
            {title}
          </p>
          {icon && (
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                ICON_SURFACE[accent]
              )}
            >
              {icon}
            </div>
          )}
        </div>

        <p className="mt-1 font-heading text-xl sm:text-2xl @[1240px]/main:text-[26px] font-bold tracking-tight text-slate-950 font-tabular whitespace-nowrap leading-tight">
          {value}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          {subtitle && (
            <p className="text-xs text-slate-500 leading-snug min-w-0">
              {subtitle}
            </p>
          )}
          {badge && (
            <Badge variant={badgeVariant} className="shrink-0 whitespace-nowrap">
              {badge}
            </Badge>
          )}
        </div>

        {clampedProgress !== null && (
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/75">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                PROGRESS_FILL[accent]
              )}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        )}
      </div>
    </GlassSpotlightCard>
  );
}
