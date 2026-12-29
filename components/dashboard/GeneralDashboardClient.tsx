"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Building2,
  Clock,
  FileCheck2,
  FolderKanban,
  HandCoins,
  Landmark,
  Layers,
  PiggyBank,
  Receipt,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { GeneralVarianceCard } from "@/components/dashboard/GeneralVarianceCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBDT, toDecimal } from "@/lib/money";
import type {
  CisCentralDashboardSummary,
  GeneralAdminExpenseRow,
  LiquidityChannel,
  PendingChequeAlert,
} from "@/types";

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
  cisCentralSummary: CisCentralDashboardSummary;
  recentAdminExpenses: GeneralAdminExpenseRow[];
  cisCentralLiquidityChannels: LiquidityChannel[];
  liquidityChannelCounts: {
    cash: number;
    bank: number;
    mfs: number;
  };
  pendingCheques: PendingChequeAlert[];
  canOpenProjects: boolean;
  canViewPayroll: boolean;
  canViewVouchers: boolean;
  canViewCashbook: boolean;
  canViewAdvance: boolean;
  canViewLoan: boolean;
}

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
  cisCentralSummary,
  recentAdminExpenses,
  cisCentralLiquidityChannels,
  liquidityChannelCounts,
  pendingCheques,
  canOpenProjects,
  canViewPayroll,
  canViewVouchers,
  canViewCashbook,
  canViewAdvance,
  canViewLoan,
}: GeneralDashboardClientProps) {
  const overdueChequesCount = pendingCheques.filter(
    (c) => c.daysPending > 3
  ).length;

  const overallUtilizationPct = safePercent(
    metrics.totalProjectExpenditure,
    metrics.totalIncome
  );

  const poolTotal = metrics.liquidityTotals.grandTotalLiquidity;

  const walletChannels = [
    {
      label: "Cash in Hand",
      subtitle: `${liquidityChannelCounts.cash} active cash vault${liquidityChannelCounts.cash === 1 ? "" : "s"}`,
      amount: metrics.liquidityTotals.cashInHand,
      sharePct: safePercent(metrics.liquidityTotals.cashInHand, poolTotal),
      icon: Banknote,
      iconTone: "bg-slate-900/[0.06] text-slate-700 ring-1 ring-slate-300/60",
      barTone: "bg-slate-600",
    },
    {
      label: "Bank Accounts",
      subtitle: `${liquidityChannelCounts.bank} active bank account${liquidityChannelCounts.bank === 1 ? "" : "s"}`,
      amount: metrics.liquidityTotals.bankAccounts,
      sharePct: safePercent(metrics.liquidityTotals.bankAccounts, poolTotal),
      icon: Landmark,
      iconTone: "bg-[#1668E8]/10 text-[#1668E8] ring-1 ring-[#1668E8]/20",
      barTone: "bg-gradient-to-r from-[#1668E8] to-[#38BDF8]",
    },
    {
      label: "Mobile Wallets (MFS)",
      subtitle: `${liquidityChannelCounts.mfs} active MFS wallet${liquidityChannelCounts.mfs === 1 ? "" : "s"} (bKash / Nagad / Rocket)`,
      amount: metrics.liquidityTotals.mobileWallets,
      sharePct: safePercent(metrics.liquidityTotals.mobileWallets, poolTotal),
      icon: Smartphone,
      iconTone: "bg-indigo-500/12 text-indigo-600 ring-1 ring-indigo-500/20",
      barTone: "bg-indigo-500",
    },
    {
      label: "Cash-in-Transit",
      subtitle: `${pendingCheques.length} cheque${pendingCheques.length === 1 ? "" : "s"} awaiting bank clearance`,
      amount: metrics.liquidityTotals.cashInTransit,
      sharePct: safePercent(metrics.liquidityTotals.cashInTransit, poolTotal),
      icon: Clock,
      iconTone: "bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/20",
      barTone: "bg-amber-500",
    },
  ];

  const centralQuickLinks = [
    canViewVouchers
      ? {
          label: "Voucher",
          href: "/general/voucher",
          icon: FileCheck2,
        }
      : null,
    canViewCashbook
      ? {
          label: "Cashbook",
          href: "/general/cashbook",
          icon: BookOpen,
        }
      : null,
    canViewAdvance
      ? {
          label: "Advance",
          href: "/general/advance",
          icon: Wallet,
        }
      : null,
    canViewLoan
      ? {
          label: "Loan",
          href: "/general/loan",
          icon: HandCoins,
        }
      : null,
    {
      label: "Admin Expenses",
      href: "/general/expenses",
      icon: Receipt,
    },
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Container-Aware Executive Header Strip */}
      <div className="flex flex-col gap-3 @[960px]/main:flex-row @[960px]/main:items-center @[960px]/main:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-slate-950">
              CIS Central Overview
            </h1>
            <Badge variant="blue" className="font-semibold shrink-0">
              CIS Central
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Unified financial control across CIS Central administration,
            staff payroll, provident fund, and consolidated project portfolios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canOpenProjects && (
            <Button
              variant="outline"
              asChild
              className="rounded-xl whitespace-nowrap"
            >
              <Link href="/projects">
                <Layers className="h-4 w-4 text-[#1668E8]" />
                Projects ({cisCentralSummary.activeProjectsCount})
              </Link>
            </Button>
          )}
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
        activeProjectsCount={cisCentralSummary.activeProjectsCount}
      />

      {/* SEGMENT 1: CIS Central (Placed BEFORE Projects — Salary, PF & Central Operations) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-[#0B46B8]">
              CIS Central
            </h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">
              Head Office Salary, Provident Fund &amp; Operations
            </span>
          </div>
          <Badge variant="blue" className="text-[11px] whitespace-nowrap">
            Head Office Control
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 @[820px]/main:grid-cols-2">
          {/* CIS Central Salary Card */}
          <GlassSpotlightCard className="p-5 sm:p-6 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1668E8]/12 text-[#0B46B8] ring-1 ring-[#1668E8]/20">
                  <Users className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-base font-bold text-slate-950">
                      Salary
                    </h3>
                    <Badge variant="blue" className="text-[10px]">
                      {cisCentralSummary.centralActiveStaffCount} Active Staff
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    CIS Central Staff &amp; Monthly Payroll Roster
                  </p>
                </div>
              </div>
              {canViewPayroll && (
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                  className="rounded-xl shrink-0 whitespace-nowrap"
                >
                  <Link href="/general/staff-payroll">
                    Manage
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/75 bg-slate-50/70 p-3.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Monthly Baseline Net
                </p>
                <p className="mt-1 font-heading text-lg font-bold text-slate-950 font-tabular whitespace-nowrap">
                  {formatBDT(cisCentralSummary.centralMonthlyBaselineNet)}
                </p>
              </div>
              <div className="min-w-0 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                  Paid Payroll YTD
                </p>
                <p className="mt-1 font-heading text-lg font-bold text-emerald-700 font-tabular whitespace-nowrap">
                  {formatBDT(cisCentralSummary.centralPaidPayrollTotal)}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Open payroll runs:{" "}
                <strong className="font-semibold text-slate-900 font-tabular">
                  {cisCentralSummary.centralDraftOrApprovedRuns}
                </strong>
              </span>
              {canViewPayroll && (
                <Link
                  href="/general/staff-payroll"
                  className="inline-flex items-center gap-1 font-semibold text-[#0B46B8] hover:underline"
                >
                  Open Staff &amp; Payroll
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </GlassSpotlightCard>

          {/* CIS Central PF (Provident Fund) Card */}
          <GlassSpotlightCard className="p-5 sm:p-6 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-700 ring-1 ring-indigo-500/20">
                  <PiggyBank className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading text-base font-bold text-slate-950">
                      PF (Provident Fund)
                    </h3>
                    <Badge variant="indigo" className="text-[10px]">
                      {cisCentralSummary.pfEnrolledStaffCount} Enrolled Staff
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Consolidated Employee-Only PF Liability (GL 2020)
                  </p>
                </div>
              </div>
              {canViewPayroll && (
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                  className="rounded-xl shrink-0 whitespace-nowrap"
                >
                  <Link href="/general/pf">
                    PF Ledger
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/45 p-3.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
                  Consolidated PF Balance
                </p>
                <p className="mt-1 font-heading text-lg font-bold text-indigo-900 font-tabular whitespace-nowrap">
                  {formatBDT(cisCentralSummary.consolidatedPfBalance)}
                </p>
              </div>
              <div className="min-w-0 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  CIS Central / All Projects
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-800 font-tabular">
                  {formatBDT(cisCentralSummary.centralPfBalance)} ·{" "}
                  {formatBDT(cisCentralSummary.projectsPfBalance)}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>Employee contribution only · Zero employer match</span>
              {canViewPayroll && (
                <Link
                  href="/general/pf"
                  className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                >
                  Open Consolidated PF
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </GlassSpotlightCard>
        </div>

        {/* Compact CIS Central Module Quick-Access Chips */}
        {centralQuickLinks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {centralQuickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group inline-flex items-center gap-1.5 rounded-xl border border-white/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/75 shadow-xs backdrop-blur-md transition-all duration-150 hover:border-[#1668E8]/40 hover:bg-[#1668E8]/[0.06] hover:text-[#0B46B8] whitespace-nowrap"
                >
                  <Icon className="h-3.5 w-3.5 text-[#1668E8]" />
                  <span>{item.label}</span>
                  <ArrowUpRight className="h-3 w-3 text-slate-400 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#1668E8]" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* SEGMENT 2: Projects (Placed AFTER CIS Central — Aggregate Only, Clicks Through to /projects) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              Projects
            </h2>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">
              Consolidated Portfolio Summary
            </span>
          </div>
          <span className="rounded-lg border border-white/80 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70 backdrop-blur-sm whitespace-nowrap">
            FY 2026–27 YTD
          </span>
        </div>

        <GlassSpotlightCard className="p-5 sm:p-6 min-w-0">
          <div className="flex flex-col gap-4 @[860px]/main:flex-row @[860px]/main:items-center @[860px]/main:justify-between">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1668E8] to-[#06B6D4] text-white shadow-sm">
                <FolderKanban className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-lg font-bold tracking-tight text-slate-950">
                    Active Projects Portfolio
                  </h3>
                  <Badge variant="emerald" className="text-[11px]">
                    {cisCentralSummary.activeProjectsCount} Active Project
                    {cisCentralSummary.activeProjectsCount === 1 ? "" : "s"}
                  </Badge>
                  <Badge variant="secondary" className="text-[11px]">
                    {cisCentralSummary.totalProjectCenters} Field Center
                    {cisCentralSummary.totalProjectCenters === 1 ? "" : "s"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Open the Projects Directory to view individual project
                  comparison charts, breakdown matrices, and enter isolated
                  project workspaces.
                </p>
              </div>
            </div>

            {canOpenProjects && (
              <Button asChild className="rounded-xl shrink-0 whitespace-nowrap">
                <Link href="/projects">
                  Open Projects Directory
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/75 pt-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/70 bg-white/75 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Combined Project Income
              </p>
              <p className="mt-1 font-heading text-lg font-bold text-emerald-700 font-tabular whitespace-nowrap">
                {formatBDT(metrics.totalIncome)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/70 bg-white/75 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Combined Project Expenditure
              </p>
              <p className="mt-1 font-heading text-lg font-bold text-slate-900 font-tabular whitespace-nowrap">
                {formatBDT(metrics.totalProjectExpenditure)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/70 bg-white/75 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Net Project Variance
              </p>
              <p className="mt-1 font-heading text-lg font-bold text-slate-950 font-tabular whitespace-nowrap">
                {formatBDT(metrics.projectVariance)}
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1668E8] to-[#06B6D4] transition-all duration-500"
                style={{ width: `${overallUtilizationPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-600 font-tabular whitespace-nowrap">
              {overallUtilizationPct}% Budget Utilized
            </span>
          </div>
        </GlassSpotlightCard>
      </section>

      {/* Container-Aware KPI Bento Row (1 -> 2x2 -> 4x1 cleanly when sidebar toggles) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            Consolidated Financial Performance
          </h2>
          <span className="rounded-lg border border-white/80 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70 backdrop-blur-sm whitespace-nowrap">
            Live GL Balances
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1120px]/main:grid-cols-4">
          <KpiCard
            title="Total Project Income"
            value={formatBDT(metrics.totalIncome)}
            subtitle="Grants & Donors (Loans excluded)"
            badge={`${cisCentralSummary.activeProjectsCount} Active Projects`}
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
            subtitle="CIS Central head office overheads"
            badge="CIS Central"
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
                Consolidated pool across Cash in Hand, Banks, Mobile Wallets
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
                      style={{
                        width: `${ch.sharePct > 0 ? Math.max(4, ch.sharePct) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassSpotlightCard>

        {/* Pending Cheque Clearance / In-Transit Alert Card (Zero Project Name Leaks) */}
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
            {pendingCheques.length > 0 ? (
              pendingCheques.map((chq) => {
                const isOverdue = chq.daysPending > 3;
                const genericScope =
                  chq.projectSlug === "general" ? "CIS Central" : "Project";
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
                            {genericScope}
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
              })
            ) : (
              <div className="rounded-xl border border-amber-200/70 bg-white/80 p-5 text-center text-xs text-slate-600">
                No issued bank cheques are currently pending encashment.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Stack until @[1380px]/main so AMOUNT & BALANCE NEVER clip */}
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
                CIS Central overheads, utilities, stationery &amp; central admin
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

          {/* Mobile Card View (< 768px) */}
          <div className="block md:hidden space-y-2.5 p-4">
            {recentAdminExpenses.length > 0 ? (
              recentAdminExpenses.slice(0, 6).map((item) => (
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
              ))
            ) : (
              <div className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
                No approved CIS Central administrative expenses recorded yet.
              </div>
            )}
          </div>

          {/* Desktop/Tablet Table View (>= 768px) */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200/70 bg-slate-50/70 hover:bg-slate-50/70">
                  <TableHead className="px-4">
                    Category &amp; Particulars
                  </TableHead>
                  <TableHead className="px-3 whitespace-nowrap">Mode</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">
                    Status
                  </TableHead>
                  <TableHead className="px-4 text-right whitespace-nowrap">
                    Amount
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentAdminExpenses.length > 0 ? (
                  recentAdminExpenses.slice(0, 6).map((item) => (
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
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center text-xs text-slate-500"
                    >
                      No approved CIS Central administrative expenses recorded
                      yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </GlassSpotlightCard>

        {/* CIS Central Treasury Register (CIS Central Accounts Only — Zero Project Name Leaks) */}
        <GlassSpotlightCard className="min-w-0" hoverLift={false}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <h3 className="font-heading text-base font-bold tracking-tight text-slate-950">
                CIS Central Treasury Register
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Head Office cash vaults, bank accounts, and MFS wallets
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              asChild
              className="rounded-xl whitespace-nowrap shrink-0"
            >
              <Link href="/general/treasury">
                All Accounts
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>

          {/* Mobile Card View (< 768px) */}
          <div className="block md:hidden space-y-2.5 p-4">
            {cisCentralLiquidityChannels.length > 0 ? (
              cisCentralLiquidityChannels.map((ch) => (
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
                        CIS Central
                      </Badge>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {ch.institution}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
                No active CIS Central treasury accounts configured yet.
              </div>
            )}
          </div>

          {/* Desktop/Tablet Table View (>= 768px) */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="border-slate-200/70 bg-slate-50/70 hover:bg-slate-50/70">
                  <TableHead className="px-4">Channel &amp; Account</TableHead>
                  <TableHead className="px-3">Institution</TableHead>
                  <TableHead className="px-3 whitespace-nowrap">
                    Scope
                  </TableHead>
                  <TableHead className="px-4 text-right whitespace-nowrap">
                    Balance
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cisCentralLiquidityChannels.length > 0 ? (
                  cisCentralLiquidityChannels.map((ch) => (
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
                        <p className="text-xs text-slate-700">
                          {ch.institution}
                        </p>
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
                          CIS Central
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 text-right font-semibold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(ch.balance)}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center text-xs text-slate-500"
                    >
                      No active CIS Central treasury accounts configured yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </GlassSpotlightCard>
      </div>
    </div>
  );
}
