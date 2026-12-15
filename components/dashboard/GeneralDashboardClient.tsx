"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Clock,
  Landmark,
  Receipt,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { GeneralVarianceCard } from "@/components/dashboard/GeneralVarianceCard";
import { ProjectComparisonChart } from "@/components/dashboard/ProjectComparisonChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBDT, toDecimal } from "@/lib/money";
import type {
  GeneralAdminExpenseRow,
  LiquidityChannel,
  PendingChequeAlert,
  ProjectFinancialSummary,
} from "@/lib/dummy-data";

interface GeneralDashboardClientProps {
  metrics: {
    totalIncome: number;
    totalProjectExpenditure: number;
    projectVariance: number;
    generalAdminExpenses: number;
    combinedOutflow: number;
    generalVariance: number;
    liquidityTotals: {
      cashInHand: number;
      bankAccounts: number;
      mobileWallets: number;
      cashInTransit: number;
      grandTotalLiquidity: number;
    };
  };
  projects: ProjectFinancialSummary[];
  recentAdminExpenses: GeneralAdminExpenseRow[];
  liquidityChannels: LiquidityChannel[];
  pendingCheques: PendingChequeAlert[];
  allowedProjectSlugs: string[];
}

const PROJECT_EMBLEM_TONE: Record<string, string> = {
  npf: "bg-[#1668E8]/12 text-[#0B46B8] ring-1 ring-[#1668E8]/20",
  "danish-tv": "bg-cyan-500/12 text-cyan-700 ring-1 ring-cyan-500/20",
  dfat: "bg-indigo-500/12 text-indigo-700 ring-1 ring-indigo-500/20",
};

function safePercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(toDecimal(numerator).div(denominator).mul(100).toNumber())
    )
  );
}

export function GeneralDashboardClient({
  metrics,
  projects,
  recentAdminExpenses,
  liquidityChannels,
  pendingCheques,
  allowedProjectSlugs,
}: GeneralDashboardClientProps) {
  const router = useRouter();
  const allowedSet = new Set(allowedProjectSlugs);

  const chartData = projects.map((p) => ({
    name: p.code.replace(/_/g, " "),
    income: p.totalIncome,
    expenditure: p.totalExpenditure,
    variance: p.projectBalance,
  }));

  const overdueChequesCount = pendingCheques.filter(
    (c) => c.daysPending > 3
  ).length;

  const overallUtilizationPct = safePercent(
    metrics.totalProjectExpenditure,
    metrics.totalIncome
  );
  const totalLoanLiability = projects.reduce(
    (acc, p) => toDecimal(acc).plus(p.bankLoanLiability).toNumber(),
    0
  );

  const authorizedProjects = projects.filter((p) => allowedSet.has(p.slug));
  const poolTotal = metrics.liquidityTotals.grandTotalLiquidity;

  const walletChannels = [
    {
      label: "Cash in Hand",
      subtitle: "Head Office & 8 Center Vaults",
      amount: metrics.liquidityTotals.cashInHand,
      sharePct: safePercent(metrics.liquidityTotals.cashInHand, poolTotal),
      icon: Banknote,
      iconTone: "bg-slate-900/[0.06] text-slate-700 ring-1 ring-slate-300/60",
      barTone: "bg-slate-600",
    },
    {
      label: "Bank Accounts",
      subtitle: "Sonali · DBBL · BRAC · Islami",
      amount: metrics.liquidityTotals.bankAccounts,
      sharePct: safePercent(metrics.liquidityTotals.bankAccounts, poolTotal),
      icon: Landmark,
      iconTone: "bg-[#1668E8]/10 text-[#1668E8] ring-1 ring-[#1668E8]/20",
      barTone: "bg-gradient-to-r from-[#1668E8] to-[#38BDF8]",
    },
    {
      label: "Mobile Wallets (MFS)",
      subtitle: "bKash · Nagad · DBBL Rocket",
      amount: metrics.liquidityTotals.mobileWallets,
      sharePct: safePercent(metrics.liquidityTotals.mobileWallets, poolTotal),
      icon: Smartphone,
      iconTone: "bg-indigo-500/12 text-indigo-600 ring-1 ring-indigo-500/20",
      barTone: "bg-indigo-500",
    },
    {
      label: "Cash-in-Transit",
      subtitle: "Pending clearing & MFS batches",
      amount: metrics.liquidityTotals.cashInTransit,
      sharePct: safePercent(metrics.liquidityTotals.cashInTransit, poolTotal),
      icon: Clock,
      iconTone: "bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/20",
      barTone: "bg-amber-500",
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Container-Aware Executive Header Strip */}
      <div className="flex flex-col gap-3 @[960px]/main:flex-row @[960px]/main:items-center @[960px]/main:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-slate-950">
              GENERAL Consolidated Overview
            </h1>
            <Badge variant="blue" className="font-semibold shrink-0">
              Central Workspace
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Unified financial position across NPF, DANISH TV &amp; DFAT
            including Head Office administration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {authorizedProjects.map((proj) => (
            <Link
              key={proj.slug}
              href={`/projects/${proj.slug}`}
              className="group inline-flex items-center gap-1.5 rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/75 shadow-xs backdrop-blur-md transition-all duration-150 hover:border-[#1668E8]/40 hover:bg-[#1668E8]/[0.06] hover:text-[#0B46B8] whitespace-nowrap"
            >
              <span>{proj.code.replace(/_/g, " ")}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#1668E8]" />
            </Link>
          ))}
          <Button asChild className="rounded-xl whitespace-nowrap">
            <Link href="/general/expenses">
              <Receipt className="h-4 w-4" />
              Admin Expenses
            </Link>
          </Button>
        </div>
      </div>

      {/* Signature Hero Bento — Consolidated Net Position & Variance */}
      <GeneralVarianceCard
        totalIncome={metrics.totalIncome}
        totalProjectExpenditure={metrics.totalProjectExpenditure}
        generalAdminExpenses={metrics.generalAdminExpenses}
        combinedOutflow={metrics.combinedOutflow}
        generalVariance={metrics.generalVariance}
      />

      {/* Container-Aware KPI Bento Row (1 -> 2x2 -> 4x1 cleanly when sidebar toggles) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            Consolidated Project Performance
          </h2>
          <span className="rounded-lg border border-white/80 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70 backdrop-blur-sm whitespace-nowrap">
            FY 2026–27 YTD
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1120px]/main:grid-cols-4">
          <KpiCard
            title="Total Project Income"
            value={formatBDT(metrics.totalIncome)}
            subtitle="Grants & Donors (Loans excluded)"
            badge={`${projects.length} Active Projects`}
            badgeVariant="emerald"
            accent="emerald"
            icon={<TrendingUp className="h-4 w-4" />}
          />
          <KpiCard
            title="Total Project Expenditure"
            value={formatBDT(metrics.totalProjectExpenditure)}
            subtitle="Direct program & center costs"
            badge={`${overallUtilizationPct}% Utilized`}
            badgeVariant="blue"
            accent="blue"
            progressPercent={overallUtilizationPct}
            icon={<TrendingDown className="h-4 w-4" />}
          />
          <KpiCard
            title="General Admin Expenses"
            value={formatBDT(metrics.generalAdminExpenses)}
            subtitle="Head Office central overheads"
            badge="Head Office"
            badgeVariant="amber"
            accent="amber"
            icon={<Building2 className="h-4 w-4" />}
          />
          <KpiCard
            title="Project Variance"
            value={formatBDT(metrics.projectVariance)}
            subtitle="Before Head Office Admin Costs"
            badge={
              metrics.projectVariance >= 0
                ? "Positive Variance"
                : "Deficit Alert"
            }
            badgeVariant={metrics.projectVariance >= 0 ? "emerald" : "red"}
            accent={metrics.projectVariance >= 0 ? "emerald" : "red"}
            icon={<Wallet className="h-4 w-4" />}
          />
        </div>
      </section>

      {/* Container-Aware Analytics + Interactive Project Breakdown Matrix */}
      <div className="grid grid-cols-1 gap-5 @[1220px]/main:grid-cols-12">
        {/* Chart Card */}
        <GlassSpotlightCard
          className="@[1220px]/main:col-span-5 p-5 sm:p-6 min-w-0"
          hoverLift={false}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                Project-Wise Income vs Expenditure
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Comparative BDT performance across CIS donor programs
              </p>
            </div>
            <Badge variant="blue" className="shrink-0 whitespace-nowrap">
              BDT (৳)
            </Badge>
          </div>
          <ProjectComparisonChart data={chartData} />
        </GlassSpotlightCard>

        {/* Project Breakdown Matrix (Self-Container-Aware: Cards < 640px, Zero-Clip Table >= 640px) */}
        <GlassSpotlightCard
          className="@container/matrix @[1220px]/main:col-span-7 flex flex-col min-w-0"
          hoverLift={false}
        >
          <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-200/70 px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                Project Breakdown Matrix
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select any authorized workspace to open its isolated accounts
              </p>
            </div>
            <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
              Active Workspaces
            </Badge>
          </div>

          {/* Mobile & Narrow-Container Clickable Fintech Project Cards (< 640px card width) */}
          <div className="block @[640px]/matrix:hidden space-y-3 p-4">
            {projects.map((proj) => {
              const canOpen = allowedSet.has(proj.slug);
              const utilPct = safePercent(
                proj.totalExpenditure,
                proj.totalIncome
              );
              const shortCode = proj.code.replace(/_/g, " ");
              const emblemTone =
                PROJECT_EMBLEM_TONE[proj.slug] ??
                "bg-slate-100 text-slate-700 ring-1 ring-slate-200";

              return (
                <div
                  key={proj.slug}
                  onClick={() => {
                    if (canOpen) router.push(`/projects/${proj.slug}`);
                  }}
                  className={`rounded-2xl border border-slate-200/80 bg-white/85 p-4 transition-all ${
                    canOpen
                      ? "cursor-pointer hover:border-[#1668E8]/45 hover:bg-blue-50/40 active:scale-[0.995]"
                      : "opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-heading text-[11px] font-bold ${emblemTone}`}
                      >
                        {proj.code.slice(0, 3)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-950 whitespace-nowrap">
                            {shortCode}
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 whitespace-nowrap">
                            {proj.activeCenters} Centers
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {proj.donor}
                        </p>
                      </div>
                    </div>
                    {canOpen && (
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#1668E8]" />
                    )}
                  </div>

                  {/* Utilization Bar */}
                  <div className="mt-3 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#1668E8] to-[#06B6D4]"
                        style={{ width: `${utilPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 font-tabular whitespace-nowrap">
                      {utilPct}% Utilized
                    </span>
                  </div>

                  {/* 2x2 Metric Grid */}
                  <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Income
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-emerald-700 font-tabular whitespace-nowrap">
                        {formatBDT(proj.totalIncome)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Expenditure
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 font-tabular whitespace-nowrap">
                        {formatBDT(proj.totalExpenditure)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Variance
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(proj.projectBalance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600">
                        Bank Loan · Liability
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-indigo-700 font-tabular whitespace-nowrap">
                        {formatBDT(proj.bankLoanLiability)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Consolidated Total Summary Card */}
            <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0B46B8]">
                Consolidated Project Total
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Income</p>
                  <p className="text-sm font-bold text-emerald-700 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.totalIncome)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">
                    Expenditure
                  </p>
                  <p className="text-sm font-bold text-slate-900 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.totalProjectExpenditure)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">
                    Variance
                  </p>
                  <p className="text-sm font-bold text-slate-950 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.projectVariance)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-indigo-600">
                    Total Loans
                  </p>
                  <p className="text-sm font-bold text-indigo-700 font-tabular whitespace-nowrap">
                    {formatBDT(totalLoanLiability)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Wide Table View (>= 640px card width) — Crisp Single-Line Figures, Zero Clipping */}
          <div className="hidden @[640px]/matrix:block flex-1">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200/70 bg-slate-50/70 hover:bg-slate-50/70">
                  <TableHead className="px-4">Project</TableHead>
                  <TableHead className="px-3 text-right whitespace-nowrap">
                    Income
                  </TableHead>
                  <TableHead className="px-3 text-right whitespace-nowrap">
                    Expenditure
                  </TableHead>
                  <TableHead className="px-3 text-right whitespace-nowrap">
                    Variance
                  </TableHead>
                  <TableHead className="px-3 text-right whitespace-nowrap">
                    Bank Loan
                  </TableHead>
                  <TableHead className="w-8 px-2" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((proj) => {
                  const canOpen = allowedSet.has(proj.slug);
                  const utilPct = safePercent(
                    proj.totalExpenditure,
                    proj.totalIncome
                  );
                  const shortCode = proj.code.replace(/_/g, " ");
                  const emblemTone =
                    PROJECT_EMBLEM_TONE[proj.slug] ??
                    "bg-slate-100 text-slate-700 ring-1 ring-slate-200";

                  return (
                    <TableRow
                      key={proj.slug}
                      onClick={() => {
                        if (canOpen) router.push(`/projects/${proj.slug}`);
                      }}
                      className={
                        canOpen
                          ? "group/row cursor-pointer border-slate-200/60 transition-colors hover:bg-blue-50/60"
                          : "border-slate-200/60 opacity-75"
                      }
                    >
                      <TableCell className="px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-heading text-[10px] font-bold ${emblemTone}`}
                          >
                            {proj.code.slice(0, 3)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <span className="font-semibold text-slate-900 whitespace-nowrap">
                                {shortCode}
                              </span>
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 whitespace-nowrap">
                                {proj.activeCenters} Centers
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200/80">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#1668E8] to-[#06B6D4]"
                                  style={{ width: `${utilPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-medium text-slate-500 font-tabular whitespace-nowrap">
                                {utilPct}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 text-right font-semibold text-emerald-700 font-tabular whitespace-nowrap">
                        {formatBDT(proj.totalIncome)}
                      </TableCell>
                      <TableCell className="px-3 text-right font-medium text-slate-800 font-tabular whitespace-nowrap">
                        {formatBDT(proj.totalExpenditure)}
                      </TableCell>
                      <TableCell className="px-3 text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(proj.projectBalance)}
                      </TableCell>
                      <TableCell className="px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end">
                          <span className="text-xs font-semibold text-indigo-700 font-tabular">
                            {formatBDT(proj.bankLoanLiability)}
                          </span>
                          <span className="text-[10px] font-medium text-indigo-500">
                            Liability
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 text-right">
                        {canOpen && (
                          <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover/row:-translate-y-0.5 group-hover/row:translate-x-0.5 group-hover/row:text-[#1668E8]" />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter className="border-t border-slate-200/80 bg-slate-50/90">
                <TableRow className="hover:bg-slate-50/90">
                  <TableCell className="px-4 font-semibold text-slate-900 whitespace-nowrap">
                    Consolidated Project Total
                  </TableCell>
                  <TableCell className="px-3 text-right font-bold text-emerald-700 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.totalIncome)}
                  </TableCell>
                  <TableCell className="px-3 text-right font-bold text-slate-900 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.totalProjectExpenditure)}
                  </TableCell>
                  <TableCell className="px-3 text-right font-bold text-slate-950 font-tabular whitespace-nowrap">
                    {formatBDT(metrics.projectVariance)}
                  </TableCell>
                  <TableCell className="px-3 text-right text-xs font-bold text-indigo-700 font-tabular whitespace-nowrap">
                    {formatBDT(totalLoanLiability)}
                  </TableCell>
                  <TableCell className="px-2" />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </GlassSpotlightCard>
      </div>

      {/* Container-Aware Multi-Channel Treasury (7) + Pending Cheque Alerts (5) */}
      <div className="grid grid-cols-1 gap-5 @[1080px]/main:grid-cols-12">
        {/* Treasury Liquidity Channels */}
        <GlassSpotlightCard
          id="liquidity-summary"
          className="@[1080px]/main:col-span-7 p-5 sm:p-6 scroll-mt-20 min-w-0"
          hoverLift={false}
        >
          <div className="mb-4 sm:mb-5 flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                Multi-Channel Treasury &amp; Liquidity
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Real-time split across Cash in Hand, Banks, Mobile Wallets
                (bKash / Nagad / Rocket), and Cash-in-Transit
              </p>
            </div>
            <div className="rounded-xl border border-[#1668E8]/20 bg-[#1668E8]/[0.08] px-3 py-1.5 text-xs font-bold text-[#0B46B8] font-tabular whitespace-nowrap">
              Pool: {formatBDT(poolTotal)}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {walletChannels.map((ch) => {
              const Icon = ch.icon;
              return (
                <div
                  key={ch.label}
                  className="min-w-0 rounded-2xl border border-slate-200/75 bg-white/75 p-4 shadow-xs transition-all duration-200 hover:border-[#1668E8]/35 hover:bg-white hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ch.iconTone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 font-tabular whitespace-nowrap">
                      {ch.sharePct}% of pool
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-semibold text-slate-600">
                    {ch.label}
                  </p>
                  <p className="mt-1 font-heading text-xl font-bold tracking-tight text-slate-950 font-tabular whitespace-nowrap">
                    {formatBDT(ch.amount)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {ch.subtitle}
                  </p>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/75">
                    <div
                      className={`h-full rounded-full ${ch.barTone}`}
                      style={{ width: `${Math.max(4, ch.sharePct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassSpotlightCard>

        {/* Pending Cheque Clearance / In-Transit Alert Card */}
        <div
          id="pending-cheques"
          className="@[1080px]/main:col-span-5 scroll-mt-20 min-w-0 overflow-hidden rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white/90 to-orange-50/70 shadow-[0_10px_30px_-12px_rgba(217,119,6,0.14)] backdrop-blur-xl"
        >
          <div className="border-b border-amber-200/70 px-5 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/20">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                    Pending Cheque Alerts
                  </h3>
                  <p className="text-xs text-slate-600">
                    Issued cheques awaiting bank encashment (&gt; 3 days)
                  </p>
                </div>
              </div>
              <Badge variant="red" className="shrink-0 whitespace-nowrap">
                {overdueChequesCount} Overdue &gt;3d
              </Badge>
            </div>
          </div>

          <div className="space-y-3 p-4 sm:p-5">
            {pendingCheques.map((chq) => {
              const isOverdue = chq.daysPending > 3;
              return (
                <div
                  key={chq.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isOverdue
                      ? "border-rose-200/90 bg-white/85"
                      : "border-amber-200/80 bg-white/75"
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                          {chq.chequeNo}
                        </span>
                        <Badge
                          variant="outline"
                          className="py-0 text-[10px] whitespace-nowrap"
                        >
                          {chq.projectCode}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {chq.payee}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {chq.bankName} · Issued {chq.issueDate}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:block sm:text-right shrink-0 gap-2">
                      <p className="font-heading text-sm font-bold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(chq.amount)}
                      </p>
                      <div className="sm:mt-1">
                        <StatusBadge status={chq.status} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px]">
                    <span className="font-mono text-slate-500 whitespace-nowrap">
                      {chq.voucherNo}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                        isOverdue ? "text-rose-700" : "text-amber-700"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {chq.daysPending} days pending
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Stack until @[1380px]/main so AMOUNT & BALANCE NEVER clip on 1280px–1440px */}
      <div className="grid grid-cols-1 gap-5 @[1380px]/main:grid-cols-2">
        {/* General Administrative Expenses */}
        <GlassSpotlightCard className="min-w-0" hoverLift={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                  General Administrative Expenses
                </h3>
                <Badge
                  variant="amber"
                  className="font-tabular whitespace-nowrap"
                >
                  {formatBDT(metrics.generalAdminExpenses)}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Head Office overheads, utilities, stationery &amp; central admin
                payroll
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              asChild
              className="rounded-xl whitespace-nowrap shrink-0"
            >
              <Link href="/general/expenses">
                Full Register
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>

          {/* Mobile Card View (< 768px) — Zero Side Scroll */}
          <div className="block md:hidden space-y-2.5 p-4">
            {recentAdminExpenses.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-3.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {item.category}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                      {item.particulars}
                    </p>
                  </div>
                  <p className="font-heading text-sm font-bold text-slate-950 font-tabular whitespace-nowrap shrink-0">
                    {formatBDT(item.amount)}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {item.paymentMode}
                    </Badge>
                    <StatusBadge status={item.status} />
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {item.date} · {item.voucherNo}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop/Tablet Table View (>= 768px) — Zero Clipping */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200/70 bg-slate-50/70 hover:bg-slate-50/70">
                  <TableHead className="px-4">Category &amp; Particulars</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">Mode</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">Status</TableHead>
                  <TableHead className="px-4 text-right whitespace-nowrap">
                    Amount
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentAdminExpenses.slice(0, 6).map((item) => (
                  <TableRow key={item.id} className="border-slate-200/60">
                    <TableCell className="px-4 max-w-0 w-full">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.category}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.particulars}
                      </p>
                    </TableCell>
                    <TableCell className="px-3 whitespace-nowrap">
                      <Badge variant="outline" className="text-[11px]">
                        {item.paymentMode}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="px-4 text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
                      {formatBDT(item.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </GlassSpotlightCard>

        {/* Treasury Channel Register */}
        <GlassSpotlightCard className="min-w-0" hoverLift={false}>
          <div className="border-b border-slate-200/70 px-5 py-4 sm:px-6 sm:py-5">
            <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
              Treasury Channel Register
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Bank accounts and MFS wallets reconciled under CIS financial
              control
            </p>
          </div>

          {/* Mobile Card View (< 768px) — Zero Side Scroll */}
          <div className="block md:hidden space-y-2.5 p-4">
            {liquidityChannels.map((ch) => (
              <div
                key={ch.id}
                className="rounded-xl border border-slate-200/80 bg-white/85 p-3.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {ch.accountName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 break-all">
                      {ch.accountNo}
                    </p>
                  </div>
                  <p className="font-heading text-sm font-bold text-slate-950 font-tabular whitespace-nowrap shrink-0">
                    {formatBDT(ch.balance)}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        ch.group === "Bank Accounts"
                          ? "emerald"
                          : ch.group === "Mobile Wallets (MFS)"
                            ? "indigo"
                            : ch.group === "Cash-in-Transit"
                              ? "amber"
                              : "secondary"
                      }
                      className="text-[10px]"
                    >
                      {ch.group}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {ch.projectScope}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {ch.institution}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop/Tablet Table View (>= 768px) — Zero Clipping */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200/70 bg-slate-50/70 hover:bg-slate-50/70">
                  <TableHead className="px-4">Channel &amp; Account</TableHead>
                  <TableHead className="px-3">Institution</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">Scope</TableHead>
                  <TableHead className="px-4 text-right whitespace-nowrap">
                    Balance
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {liquidityChannels.map((ch) => (
                  <TableRow key={ch.id} className="border-slate-200/60">
                    <TableCell className="px-4 max-w-0 w-full">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {ch.accountName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {ch.accountNo}
                      </p>
                    </TableCell>
                    <TableCell className="px-3 whitespace-nowrap">
                      <p className="text-xs text-slate-700">{ch.institution}</p>
                      <Badge
                        variant={
                          ch.group === "Bank Accounts"
                            ? "emerald"
                            : ch.group === "Mobile Wallets (MFS)"
                              ? "indigo"
                              : ch.group === "Cash-in-Transit"
                                ? "amber"
                                : "secondary"
                        }
                        className="mt-1 py-0 text-[10px]"
                      >
                        {ch.group}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 whitespace-nowrap">
                      <Badge variant="outline" className="text-[11px]">
                        {ch.projectScope}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
                      {formatBDT(ch.balance)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </GlassSpotlightCard>
      </div>
    </div>
  );
}
