import { Equal, Minus, ShieldCheck, TrendingDown } from "lucide-react";
import { formatBDT, toDecimal } from "@/lib/money";

interface GeneralVarianceCardProps {
  totalIncome: number;
  totalProjectExpenditure: number;
  generalAdminExpenses: number;
  combinedOutflow: number;
  generalVariance: number;
  activeProjectsCount?: number;
}

const ORBITAL_TICKS = Array.from({ length: 36 }, (_, idx) => {
  const angleRad = (idx * 10 * Math.PI) / 180;
  const isMajor = idx % 3 === 0;
  const rOuter = 166;
  const rInner = isMajor ? 158 : 162;
  return {
    key: idx,
    isMajor,
    x1: Number((180 + rInner * Math.cos(angleRad)).toFixed(1)),
    y1: Number((180 + rInner * Math.sin(angleRad)).toFixed(1)),
    x2: Number((180 + rOuter * Math.cos(angleRad)).toFixed(1)),
    y2: Number((180 + rOuter * Math.sin(angleRad)).toFixed(1)),
  };
});

export function GeneralVarianceCard({
  totalIncome,
  totalProjectExpenditure,
  generalAdminExpenses,
  combinedOutflow,
  generalVariance,
  activeProjectsCount = 0,
}: GeneralVarianceCardProps) {
  const isPositive = generalVariance >= 0;
  const projectSummaryLabel =
    activeProjectsCount > 0
      ? `Across ${activeProjectsCount} Active Project${activeProjectsCount === 1 ? "" : "s"} + CIS Central`
      : "Across All Active CIS Projects + CIS Central";

  // Exact zero-division-safe allocation percentages using Decimal.js
  const hasIncome = totalIncome > 0;
  const projectSpendPct = hasIncome
    ? Math.max(
        0,
        Math.min(
          100,
          Number(
            toDecimal(totalProjectExpenditure)
              .div(totalIncome)
              .mul(100)
              .toFixed(1)
          )
        )
      )
    : 0;
  const adminSpendPct = hasIncome
    ? Math.max(
        0,
        Math.min(
          100 - projectSpendPct,
          Number(
            toDecimal(generalAdminExpenses).div(totalIncome).mul(100).toFixed(1)
          )
        )
      )
    : 0;
  const surplusPct = hasIncome
    ? Math.max(
        0,
        Number(
          toDecimal(generalVariance).div(totalIncome).mul(100).toFixed(1)
        )
      )
    : 0;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/25 bg-gradient-to-br from-[#1668E8] via-[#0F52CC] to-[#083696] p-5 sm:p-6 lg:p-7 text-white shadow-[0_24px_60px_-16px_rgba(11,70,184,0.45)]">
      {/* Subtle Top-Left Specular Glass Sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.12]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
      />

      {/* Signature Login-DNA Precision Orbital Ledger Ring Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-[320px] w-[320px] sm:h-[360px] sm:w-[360px] opacity-[0.14]"
      >
        <svg
          viewBox="0 0 360 360"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g
            className="animate-orbit-slow"
            style={{ transformOrigin: "180px 180px" }}
          >
            <circle
              cx="180"
              cy="180"
              r="166"
              stroke="#FFFFFF"
              strokeWidth="1"
            />
            {ORBITAL_TICKS.map((tick) => (
              <line
                key={tick.key}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke="#FFFFFF"
                strokeWidth={tick.isMajor ? "1.3" : "0.8"}
              />
            ))}
            <circle cx="297.4" cy="297.4" r="3.5" fill="#E0F2FE" />
            <circle cx="62.6" cy="62.6" r="3.5" fill="#7DD3FC" />
          </g>
          <g
            className="animate-orbit-reverse"
            style={{ transformOrigin: "180px 180px" }}
          >
            <circle
              cx="180"
              cy="180"
              r="128"
              stroke="#BAE6FD"
              strokeWidth="1"
              strokeDasharray="4 7"
            />
          </g>
        </svg>
      </div>

      {/* Top Row: Consolidated Net Position Header + Status Pill */}
      <div className="relative z-10 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-200">
            Consolidated Net Position
          </p>
          <h2 className="mt-1 font-heading text-xl sm:text-2xl font-bold tracking-tight text-white">
            General Variance
          </h2>
        </div>

        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold backdrop-blur-md whitespace-nowrap ${
            isPositive
              ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-100"
              : "border-rose-300/40 bg-rose-400/20 text-rose-100"
          }`}
        >
          {isPositive ? (
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-200" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-rose-200" />
          )}
          {isPositive ? "Surplus Position" : "Deficit Position"}
        </span>
      </div>

      {/* Container-Aware 3-Tile Glass Equation Strip */}
      <div className="relative z-10 mt-5 grid grid-cols-1 items-center gap-2.5 @[880px]/main:grid-cols-[1fr_auto_1fr_auto_1fr] @[880px]/main:gap-3">
        {/* Tile 1: Total Project Income */}
        <div className="min-w-0 rounded-2xl border border-white/20 bg-white/[0.10] p-4 sm:p-5 backdrop-blur-md">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-100/80">
            Total Project Income
          </p>
          <p className="mt-1.5 font-heading text-xl sm:text-2xl font-bold tracking-tight text-white font-tabular whitespace-nowrap">
            {formatBDT(totalIncome)}
          </p>
          <p className="mt-1 text-xs text-sky-100/75 truncate">
            {projectSummaryLabel}
          </p>
        </div>

        {/* Minus Operator Orb */}
        <div className="flex justify-center">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md shadow-xs">
            <Minus className="h-4 w-4" />
          </div>
        </div>

        {/* Tile 2: Combined Outflow (Projects + Admin) */}
        <div className="min-w-0 rounded-2xl border border-white/20 bg-white/[0.10] p-4 sm:p-5 backdrop-blur-md">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-100/80">
            Combined Outflow (Projects + Admin)
          </p>
          <p className="mt-1.5 font-heading text-xl sm:text-2xl font-bold tracking-tight text-amber-200 font-tabular whitespace-nowrap">
            {formatBDT(combinedOutflow)}
          </p>
          <p className="mt-1 text-[11px] text-sky-100/80 font-tabular leading-relaxed">
            Projects {formatBDT(totalProjectExpenditure)} + Admin{" "}
            {formatBDT(generalAdminExpenses)}
          </p>
        </div>

        {/* Equal Operator Orb */}
        <div className="flex justify-center">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white backdrop-blur-md shadow-xs">
            <Equal className="h-4 w-4" />
          </div>
        </div>

        {/* Tile 3: Highlighted Final General Variance */}
        <div className="min-w-0 rounded-2xl border border-white/40 bg-white/[0.18] p-4 sm:p-5 ring-1 ring-inset ring-white/25 backdrop-blur-md shadow-lg">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-100">
            Final General Variance
          </p>
          <p className="mt-1.5 font-heading text-2xl sm:text-[28px] font-extrabold tracking-tight text-white font-tabular whitespace-nowrap leading-tight">
            {formatBDT(generalVariance)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-sky-100/90">
            Bank loans excluded from Income
          </p>
        </div>
      </div>

      {/* Bottom Visual Segmented Allocation Bar */}
      <div className="relative z-10 mt-5 border-t border-white/15 pt-4">
        <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-white/15 p-0.5">
          {projectSpendPct > 0 && (
            <div
              className="h-full rounded-l-full bg-sky-300 transition-all duration-500"
              style={{ width: `${projectSpendPct}%` }}
              title={`Project Spend: ${projectSpendPct}%`}
            />
          )}
          {adminSpendPct > 0 && (
            <div
              className="h-full bg-amber-300 transition-all duration-500"
              style={{ width: `${adminSpendPct}%` }}
              title={`Head Office Admin: ${adminSpendPct}%`}
            />
          )}
          {surplusPct > 0 && (
            <div
              className="h-full rounded-r-full bg-emerald-300 transition-all duration-500"
              style={{ width: `${surplusPct}%` }}
              title={`Net Surplus: ${surplusPct}%`}
            />
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-sky-100/90 font-tabular">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-sky-300" />
              Project Spend:{" "}
              <strong className="font-semibold text-white">
                {projectSpendPct}%
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-amber-300" />
              Head Office Admin:{" "}
              <strong className="font-semibold text-white">
                {adminSpendPct}%
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Net Surplus:{" "}
              <strong className="font-semibold text-white">
                {surplusPct}%
              </strong>
            </span>
          </div>
          <span className="text-[11px] text-sky-100/75 whitespace-nowrap">
            FY 2026–27 · BDT (৳)
          </span>
        </div>
      </div>
    </section>
  );
}
