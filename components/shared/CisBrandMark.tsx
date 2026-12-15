import { cn } from "@/lib/utils";

interface CisBrandMarkProps {
  className?: string;
}

/**
 * Custom geometric fintech emblem inspired by balanced double-entry accounting
 * pillars framed within a precision trust shield arc.
 */
export function CisBrandMark({ className }: CisBrandMarkProps) {
  return (
    <div
      className={cn(
        "relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/30 bg-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_6px_16px_rgba(3,20,66,0.22)] transition-transform duration-200 group-hover:scale-[1.03]",
        className
      )}
    >
      {/* Subtle Top-Left Glass Specular Sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/25 via-transparent to-transparent"
      />

      <svg
        viewBox="0 0 32 32"
        className="relative h-6 w-6"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Outer Precision Interlocking Shield-Arc Frame */}
        <path
          d="M23.5 9.25C21.6 7.2 18.95 6 16 6C10.48 6 6 10.48 6 16C6 21.52 10.48 26 16 26C19.02 26 21.74 24.66 23.58 22.54"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Balanced Double-Entry Ledger Pillars (Left Debit / Right Credit) */}
        <rect
          x="11.5"
          y="12.25"
          width="3.2"
          height="8.5"
          rx="1.2"
          fill="#FFFFFF"
        />
        <rect
          x="17.3"
          y="10.25"
          width="3.2"
          height="10.5"
          rx="1.2"
          fill="#BAE6FD"
        />

        {/* Equilibrium Horizon Accent Bar */}
        <path
          d="M11 22.4H21"
          stroke="#7DD3FC"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Luminous Precision Node */}
        <circle cx="24.2" cy="15.8" r="2.1" fill="#7DD3FC" />
      </svg>
    </div>
  );
}
