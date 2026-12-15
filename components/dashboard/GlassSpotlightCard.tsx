"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface GlassSpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  hoverLift?: boolean;
}

export function GlassSpotlightCard({
  children,
  className,
  id,
  hoverLift = true,
}: GlassSpotlightCardProps) {
  const cardRef = React.useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    el.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      id={id}
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={cn(
        "group/card relative overflow-hidden rounded-2xl border border-white/90 bg-white/82 ring-1 ring-slate-200/70 shadow-[0_10px_30px_-12px_rgba(15,43,110,0.08)] backdrop-blur-xl transition-all duration-300",
        hoverLift &&
          "hover:-translate-y-[1px] hover:shadow-[0_18px_40px_-14px_rgba(22,104,232,0.16)]",
        className
      )}
    >
      {/* Subtle Top Glass Specular Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent"
      />

      {/* Cursor-Reactive Light-Mode Specular Sheen (Zero React Re-Renders) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
        style={{
          background:
            "radial-gradient(280px circle at var(--mx, 50%) var(--my, 0%), rgba(22, 104, 232, 0.06), transparent 70%)",
        }}
      />

      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
