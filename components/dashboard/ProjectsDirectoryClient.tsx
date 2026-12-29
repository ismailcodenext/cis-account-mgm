"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  FileCheck2,
  FolderKanban,
  Layers,
  Settings,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { KpiCard } from "@/components/dashboard/KpiCard";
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
import type { ProjectFinancialSummary } from "@/types";

interface ProjectsDirectoryClientProps {
  projects: ProjectFinancialSummary[];
  totals: {
    totalIncome: number;
    totalExpenditure: number;
    totalBalance: number;
    totalLoanLiability: number;
    totalCenters: number;
  };
  hasGeneralAccess: boolean;
  canManageProjects: boolean;
  canViewVoucher: boolean;
  canViewCashbook: boolean;
  canViewPayroll: boolean;
}

const PROJECT_EMBLEM_PALETTE = [
  "bg-[#1668E8]/12 text-[#0B46B8] ring-1 ring-[#1668E8]/20",
  "bg-cyan-500/12 text-cyan-700 ring-1 ring-cyan-500/20",
  "bg-indigo-500/12 text-indigo-700 ring-1 ring-indigo-500/20",
  "bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/20",
  "bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/20",
];

function getProjectEmblemTone(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) % PROJECT_EMBLEM_PALETTE.length;
  }
  return PROJECT_EMBLEM_PALETTE[Math.abs(hash)] ?? PROJECT_EMBLEM_PALETTE[0];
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

export function ProjectsDirectoryClient({
  projects,
  totals,
  hasGeneralAccess,
  canManageProjects,
  canViewVoucher,
  canViewCashbook,
  canViewPayroll,
}: ProjectsDirectoryClientProps) {
  const router = useRouter();

  const chartData = projects.map((p) => ({
    name: p.code.replace(/_/g, " "),
    income: p.totalIncome,
    expenditure: p.totalExpenditure,
    variance: p.projectBalance,
  }));

  const overallUtilizationPct = safePercent(
    totals.totalExpenditure,
    totals.totalIncome
  );

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Header */}
      <div className="flex flex-col gap-3 @[960px]/main:flex-row @[960px]/main:items-center @[960px]/main:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-slate-950">
              Projects Directory
            </h1>
            <Badge variant="blue" className="font-semibold shrink-0">
              {projects.length} Active Project{projects.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Compare project income and expenditure, monitor center budgets, and
            enter any authorized isolated project workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasGeneralAccess && (
            <Button
              variant="outline"
              asChild
              className="rounded-xl whitespace-nowrap"
            >
              <Link href="/general">
                <ArrowLeft className="h-4 w-4" />
                CIS Central
              </Link>
            </Button>
          )}
          {canManageProjects && (
            <Button asChild className="rounded-xl whitespace-nowrap">
              <Link href="/admin/projects">
                <Settings className="h-4 w-4" />
                Manage Projects
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* 4-KPI Portfolio Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1120px]/main:grid-cols-4">
        <KpiCard
          title="Authorized Projects"
          value={`${projects.length}`}
          subtitle={`${totals.totalCenters} active field center${totals.totalCenters === 1 ? "" : "s"}`}
          badge="Active Portfolio"
          badgeVariant="blue"
          accent="blue"
          icon={<Layers className="h-4 w-4" />}
        />
        <KpiCard
          title="Combined Project Income"
          value={formatBDT(totals.totalIncome)}
          subtitle="Grants & Donor receipts"
          badge="Loans Excluded"
          badgeVariant="emerald"
          accent="emerald"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          title="Combined Expenditure"
          value={formatBDT(totals.totalExpenditure)}
          subtitle="Direct program & field costs"
          badge={`${overallUtilizationPct}% Utilized`}
          badgeVariant="blue"
          accent="blue"
          progressPercent={overallUtilizationPct}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <KpiCard
          title="Combined Net Variance"
          value={formatBDT(totals.totalBalance)}
          subtitle="Available across project ledgers"
          badge={
            totals.totalBalance >= 0 ? "Positive Balance" : "Deficit Alert"
          }
          badgeVariant={totals.totalBalance >= 0 ? "emerald" : "red"}
          accent={totals.totalBalance >= 0 ? "emerald" : "red"}
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      {projects.length === 0 ? (
        <GlassSpotlightCard className="p-8 text-center" hoverLift={false}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <FolderKanban className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-heading text-base font-bold text-slate-900">
            No Authorized Active Projects Found
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            You do not currently have access to any active project workspaces.
          </p>
        </GlassSpotlightCard>
      ) : (
        <>
          {/* Analytics Chart + Interactive Project Breakdown Matrix */}
          <div className="grid grid-cols-1 gap-5 @[1220px]/main:grid-cols-12">
            {/* Comparison Chart */}
            <GlassSpotlightCard
              className="@[1220px]/main:col-span-5 p-5 sm:p-6 min-w-0"
              hoverLift={false}
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
                    Project-Wise Income vs Expenditure
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Comparative BDT performance across authorized CIS programs
                  </p>
                </div>
                <Badge variant="blue" className="shrink-0 whitespace-nowrap">
                  BDT (৳)
                </Badge>
              </div>
              <ProjectComparisonChart data={chartData} />
            </GlassSpotlightCard>

            {/* Project Breakdown Matrix */}
            <GlassSpotlightCard
              className="@container/matrix @[1220px]/main:col-span-7 flex flex-col min-w-0"
              hoverLift={false}
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-200/70 px-5 py-4 sm:px-6 sm:py-5">
                <div className="min-w-0">
                  <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
                    Project Breakdown Matrix
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select any project to enter its isolated accounts and
                    payroll workspace
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className="shrink-0 whitespace-nowrap"
                >
                  Active Workspaces
                </Badge>
              </div>

              {/* Narrow-Container Card View (< 640px) */}
              <div className="block @[640px]/matrix:hidden space-y-3 p-4">
                {projects.map((proj) => {
                  const utilPct = safePercent(
                    proj.totalExpenditure,
                    proj.totalIncome
                  );
                  const shortCode = proj.name || proj.code.replace(/_/g, " ");
                  const emblemTone = getProjectEmblemTone(proj.slug);

                  return (
                    <div
                      key={proj.slug}
                      onClick={() => router.push(`/projects/${proj.slug}`)}
                      className="cursor-pointer rounded-2xl border border-slate-200/80 bg-white/85 p-4 transition-all hover:border-[#1668E8]/45 hover:bg-blue-50/40 active:scale-[0.995]"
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
                                {proj.activeCenters} Center
                                {proj.activeCenters === 1 ? "" : "s"}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {proj.donor}
                            </p>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#1668E8]" />
                      </div>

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

                <div className="rounded-2xl border border-[#1668E8]/20 bg-[#1668E8]/[0.05] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0B46B8]">
                    Consolidated Project Total
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">
                        Income
                      </p>
                      <p className="text-sm font-bold text-emerald-700 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalIncome)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">
                        Expenditure
                      </p>
                      <p className="text-sm font-bold text-slate-900 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalExpenditure)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">
                        Variance
                      </p>
                      <p className="text-sm font-bold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalBalance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-indigo-600">
                        Total Loans
                      </p>
                      <p className="text-sm font-bold text-indigo-700 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalLoanLiability)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop Table View (>= 640px) */}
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
                      const utilPct = safePercent(
                        proj.totalExpenditure,
                        proj.totalIncome
                      );
                      const shortCode =
                        proj.name || proj.code.replace(/_/g, " ");
                      const emblemTone = getProjectEmblemTone(proj.slug);

                      return (
                        <TableRow
                          key={proj.slug}
                          onClick={() => router.push(`/projects/${proj.slug}`)}
                          className="group/row cursor-pointer border-slate-200/60 transition-colors hover:bg-blue-50/60"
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
                                    {proj.activeCenters} Center
                                    {proj.activeCenters === 1 ? "" : "s"}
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
                            <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover/row:-translate-y-0.5 group-hover/row:translate-x-0.5 group-hover/row:text-[#1668E8]" />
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
                        {formatBDT(totals.totalIncome)}
                      </TableCell>
                      <TableCell className="px-3 text-right font-bold text-slate-900 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalExpenditure)}
                      </TableCell>
                      <TableCell className="px-3 text-right font-bold text-slate-950 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalBalance)}
                      </TableCell>
                      <TableCell className="px-3 text-right text-xs font-bold text-indigo-700 font-tabular whitespace-nowrap">
                        {formatBDT(totals.totalLoanLiability)}
                      </TableCell>
                      <TableCell className="px-2" />
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </GlassSpotlightCard>
          </div>

          {/* Direct Workspace Quick-Launch Cards */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                Project Workspaces Quick Access
              </h2>
              <span className="text-xs text-slate-500">
                Direct entry into isolated ledgers and payroll sheets
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1120px]/main:grid-cols-3">
              {projects.map((proj) => {
                const emblemTone = getProjectEmblemTone(proj.slug);
                const liquidityTotal = toDecimal(proj.cashInHand)
                  .plus(proj.bankBalance)
                  .plus(proj.mfsBalance)
                  .toNumber();

                return (
                  <GlassSpotlightCard
                    key={proj.slug}
                    className="p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-heading text-xs font-bold ${emblemTone}`}
                          >
                            {proj.code.slice(0, 3)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-heading text-sm font-bold text-slate-950 truncate">
                              {proj.name}
                            </h3>
                            <p className="text-[11px] text-slate-500 truncate">
                              {proj.donor}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant="secondary"
                          className="text-[10px] shrink-0"
                        >
                          {proj.activeCenters} Center
                          {proj.activeCenters === 1 ? "" : "s"}
                        </Badge>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/75 bg-slate-50/70 p-3 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-slate-500">
                            Net Variance
                          </p>
                          <p className="mt-0.5 font-bold text-slate-950 font-tabular whitespace-nowrap">
                            {formatBDT(proj.projectBalance)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase text-slate-500">
                            Cash &amp; Bank Pool
                          </p>
                          <p className="mt-0.5 font-bold text-[#0B46B8] font-tabular whitespace-nowrap">
                            {formatBDT(liquidityTotal)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                      <Button
                        size="sm"
                        asChild
                        className="h-8 rounded-lg px-2.5 text-xs"
                      >
                        <Link href={`/projects/${proj.slug}`}>
                          Overview
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      {canViewVoucher && (
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="h-8 rounded-lg px-2.5 text-xs"
                        >
                          <Link href={`/projects/${proj.slug}/voucher`}>
                            <FileCheck2 className="h-3.5 w-3.5" />
                            Voucher
                          </Link>
                        </Button>
                      )}
                      {canViewCashbook && (
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="h-8 rounded-lg px-2.5 text-xs"
                        >
                          <Link href={`/projects/${proj.slug}/cashbook`}>
                            <BookOpen className="h-3.5 w-3.5" />
                            Cashbook
                          </Link>
                        </Button>
                      )}
                      {canViewPayroll && (
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="h-8 rounded-lg px-2.5 text-xs"
                        >
                          <Link href={`/projects/${proj.slug}/staff-payroll`}>
                            <Users className="h-3.5 w-3.5" />
                            Salary
                          </Link>
                        </Button>
                      )}
                    </div>
                  </GlassSpotlightCard>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
