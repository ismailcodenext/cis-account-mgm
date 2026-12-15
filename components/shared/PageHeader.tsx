import * as React from "react";
import { Badge } from "@/components/ui/badge";

interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: string;
  badgeVariant?:
    | "default"
    | "emerald"
    | "amber"
    | "blue"
    | "secondary"
    | "indigo";
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  badge,
  badgeVariant = "secondary",
  actions,
}: PageHeaderProps) {
  return (
    <div className="mb-5 sm:mb-6 flex flex-col gap-3 @[900px]/main:flex-row @[900px]/main:items-center @[900px]/main:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-[#020617]">
            {title}
          </h1>
          {badge && (
            <Badge variant={badgeVariant} className="shrink-0">
              {badge}
            </Badge>
          )}
        </div>
        {description && (
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
