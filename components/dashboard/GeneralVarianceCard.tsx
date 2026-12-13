import { Calculator, Equal, Minus, Plus } from "lucide-react";
import { formatBDT } from "@/lib/money";
import { Badge } from "@/components/ui/badge";

interface GeneralVarianceCardProps {
  totalIncome: number;
  totalProjectExpenditure: number;
  generalAdminExpenses: number;
  combinedOutflow: number;
  generalVariance: number;
}

export function GeneralVarianceCard({
  totalIncome,
  totalProjectExpenditure,
  generalAdminExpenses,
  combinedOutflow,
  generalVariance,
}: GeneralVarianceCardProps) {
  const isPositive = generalVariance >= 0;

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6 text-white shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Final Calculation · Consolidated Net Position
            </p>
            <h2 className="text-lg font-bold tracking-tight text-white">
              General Variance Formula Breakdown
            </h2>
          </div>
        </div>
        <Badge
          variant={isPositive ? "emerald" : "red"}
          className="w-fit text-xs font-semibold"
        >
          {isPositive ? "Surplus Position" : "Deficit Position"}
        </Badge>
      </div>

      {/* Formula Equation Bar */}
      <p className="mt-4 rounded-lg border border-slate-800 bg-[#1E293B]/70 px-3.5 py-2 font-mono text-xs text-slate-300">
        General Variance = Total Income − (Total Project Expenditure + General
        Administrative Expenses)
      </p>

      {/* Arithmetic Visual Breakdown */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-11 gap-3 items-center">
        <div className="lg:col-span-3 rounded-xl border border-slate-700/80 bg-[#1E293B] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Part A · Total Income
          </p>
          <p className="mt-1.5 text-xl font-bold text-emerald-400 font-tabular">
            {formatBDT(totalIncome)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            NPF + DANISH TV + DFAT
          </p>
        </div>

        <div className="flex justify-center text-slate-400 lg:col-span-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 border border-slate-700">
            <Minus className="h-4 w-4" />
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-slate-700/80 bg-[#1E293B] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Combined Outflow (A + B)
          </p>
          <p className="mt-1.5 text-xl font-bold text-amber-400 font-tabular">
            {formatBDT(combinedOutflow)}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-300 font-tabular">
            <span>{formatBDT(totalProjectExpenditure)}</span>
            <Plus className="h-3 w-3 text-slate-500" />
            <span>{formatBDT(generalAdminExpenses)}</span>
          </div>
        </div>

        <div className="flex justify-center text-slate-400 lg:col-span-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
            <Equal className="h-4 w-4" />
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            Final General Variance
          </p>
          <p className="mt-1.5 text-2xl font-bold text-white font-tabular">
            {formatBDT(generalVariance)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-200/80">
            Bank loans excluded from Income
          </p>
        </div>
      </div>
    </div>
  );
}
