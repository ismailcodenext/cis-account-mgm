import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building,
  FileCheck2,
  FileSpreadsheet,
  Landmark,
  ListTree,
  MapPin,
  Scale,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  hasAnyPermission,
  requirePermission,
  requireProjectAccess,
} from "@/lib/rbac";
import { getProjectLiveDashboardData } from "@/lib/accounting-reports";
import { formatBDT, toDecimal } from "@/lib/money";
import { GlassSpotlightCard } from "@/components/dashboard/GlassSpotlightCard";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { ProjectTrendChart } from "@/components/dashboard/ProjectComparisonChart";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

interface ProjectPageProps {
  params: Promise<{ projectSlug: string }>;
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

export default async function ProjectOverviewPage({ params }: ProjectPageProps) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("dashboard.view");

  const [centers, accountHeadsCount, treasuryAccountsCount] = await Promise.all([
    prisma.center.findMany({
      where: { projectId: workspace.id, isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, location: true },
    }),
    prisma.accountHead.count({
      where: { projectId: workspace.id, isActive: true },
    }),
    prisma.treasuryAccount.count({
      where: { projectId: workspace.id, isActive: true },
    }),
  ]);

  const activeCenterCount = Math.max(centers.length, workspace.centersCount);
  const summary = await getProjectLiveDashboardData({
    ...workspace,
    centersCount: activeCenterCount,
    centerCount: activeCenterCount,
  });

  const executionPct = safePercent(
    summary.totalExpenditure,
    summary.totalIncome
  );

  const moduleShortcuts = [
    {
      title: "Voucher",
      desc: "Double-entry RV, PV, CV & JV",
      href: `/projects/${workspace.slug}/voucher`,
      icon: FileCheck2,
      perms: [
        "voucher.view",
        "accounts.voucher.create",
        "accounts.voucher.approve",
      ],
      heroQuick: true,
    },
    {
      title: "Cashbook",
      desc: "Cash, Bank & MFS daily register",
      href: `/projects/${workspace.slug}/cashbook`,
      icon: BookOpen,
      perms: ["cashbook.view"],
      heroQuick: true,
    },
    {
      title: "Ledger",
      desc: "Head-wise transaction history",
      href: `/projects/${workspace.slug}/ledger`,
      icon: FileSpreadsheet,
      perms: ["ledger.view"],
      heroQuick: false,
    },
    {
      title: "Trial Balance",
      desc: "Balanced Debit / Credit schedule",
      href: `/projects/${workspace.slug}/trial-balance`,
      icon: Scale,
      perms: ["trial_balance.view"],
      heroQuick: true,
    },
    {
      title: "Staff & Payroll",
      desc: "Center staff & monthly payroll",
      href: `/projects/${workspace.slug}/staff-payroll`,
      icon: Users,
      perms: ["staff_payroll.view", "payroll.manage"],
      heroQuick: false,
    },
    {
      title: "Chart of Accounts",
      desc: `${accountHeadsCount} active ledger account heads`,
      href: `/projects/${workspace.slug}/chart-of-accounts`,
      icon: ListTree,
      perms: ["accounts.coa.manage", "ledger.view"],
      heroQuick: true,
    },
    {
      title: "Treasury Accounts",
      desc: `${treasuryAccountsCount} active Cash, Bank & MFS channels`,
      href: `/projects/${workspace.slug}/treasury`,
      icon: Landmark,
      perms: ["accounts.treasury.manage", "bank_mfs.view"],
      heroQuick: false,
    },
  ].filter((m) => hasAnyPermission(auth, m.perms));

  const heroQuickLinks = moduleShortcuts.filter((m) => m.heroQuick);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* CodeNext Blue Gradient Project Hero Strip (Unified Login Orbital DNA) */}
      <section className="relative overflow-hidden rounded-3xl border border-white/25 bg-gradient-to-br from-[#1668E8] via-[#0F52CC] to-[#083696] p-6 sm:p-7 text-white shadow-[0_24px_60px_-16px_rgba(11,70,184,0.42)]">
        {/* Specular Sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.12]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
        />

        {/* Subtle Orbital Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-[320px] w-[320px] opacity-[0.14]"
        >
          <svg
            viewBox="0 0 320 320"
            className="h-full w-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <g
              className="animate-orbit-slow"
              style={{ transformOrigin: "160px 160px" }}
            >
              <circle cx="160" cy="160" r="144" stroke="#FFFFFF" strokeWidth="1" />
              <circle cx="261.8" cy="261.8" r="3" fill="#E0F2FE" />
            </g>
            <g
              className="animate-orbit-reverse"
              style={{ transformOrigin: "160px 160px" }}
            >
              <circle
                cx="160"
                cy="160"
                r="108"
                stroke="#BAE6FD"
                strokeWidth="1"
                strokeDasharray="4 7"
              />
            </g>
          </svg>
        </div>

        <div className="relative z-10 flex flex-col gap-5 @[960px]/main:flex-row @[960px]/main:items-center @[960px]/main:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
                Isolated Scope · {workspace.code.replace(/_/g, " ")}
              </span>
              <span className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-100">
                {activeCenterCount} Active Centers
              </span>
            </div>
            <h1 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {workspace.name}
            </h1>
            <p className="max-w-2xl text-sm text-sky-100/85">
              {workspace.description ??
                `Dedicated fund accounting and payroll workspace for ${summary.donor}.`}
            </p>
          </div>

          <div className="shrink-0 rounded-2xl border border-white/30 bg-white/[0.15] px-5 py-4 ring-1 ring-inset ring-white/20 backdrop-blur-md">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-100">
              Net Project Balance
            </p>
            <p className="mt-1 font-heading text-2xl sm:text-[26px] font-extrabold tracking-tight text-white font-tabular whitespace-nowrap">
              {formatBDT(summary.projectBalance)}
            </p>
            <p className="mt-1 text-[11px] text-sky-100/85 font-tabular">
              Bank {formatBDT(summary.bankBalance)} · MFS{" "}
              {formatBDT(summary.mfsBalance)}
            </p>
          </div>
        </div>

        {/* Quick Module Action Bar */}
        {heroQuickLinks.length > 0 && (
          <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
            {heroQuickLinks.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link
                  key={mod.href}
                  href={mod.href}
                  className="group inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md transition-all duration-150 hover:border-white/45 hover:bg-white/[0.22]"
                >
                  <Icon className="h-3.5 w-3.5 text-sky-100" />
                  <span>{mod.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-sky-200 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Container-Aware Elevated KPI Bento Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 @[1080px]/main:grid-cols-3">
        <KpiCard
          title="Fund Received (Total Income)"
          value={formatBDT(summary.totalIncome)}
          subtitle={`Foreign Grant ${formatBDT(summary.foreignGrant)} + Donors ${formatBDT(summary.localDonorIncome)}`}
          badge="Excludes Bank Loans"
          badgeVariant="emerald"
          accent="emerald"
          icon={<TrendingUp className="h-4 w-4" />}
        />

        <KpiCard
          title="Total Project Expenditure"
          value={formatBDT(summary.totalExpenditure)}
          subtitle={`${executionPct}% budget execution YTD`}
          badge={`${executionPct}% Executed`}
          badgeVariant="blue"
          accent="blue"
          progressPercent={executionPct}
          icon={<TrendingDown className="h-4 w-4" />}
        />

        <KpiCard
          title="Project Balance (Fund Variance)"
          value={formatBDT(summary.projectBalance)}
          subtitle={`Bank ${formatBDT(summary.bankBalance)} · MFS ${formatBDT(summary.mfsBalance)} · Cash ${formatBDT(summary.cashInHand)}`}
          badge={
            summary.projectBalance > 0
              ? "Positive Surplus"
              : summary.projectBalance < 0
                ? "Deficit Alert"
                : "Balanced"
          }
          badgeVariant={
            summary.projectBalance < 0 ? "red" : "emerald"
          }
          accent={summary.projectBalance < 0 ? "red" : "emerald"}
          icon={<Wallet className="h-4 w-4" />}
        />

        <KpiCard
          title="Active Health / Field Centers"
          value={String(activeCenterCount)}
          subtitle="Registered active cost centers"
          badge="Active Centers"
          badgeVariant="blue"
          accent="blue"
          icon={<Building className="h-4 w-4" />}
        />

        <KpiCard
          title="Chart of Accounts"
          value={String(accountHeadsCount)}
          subtitle="Active project ledger account heads"
          badge="Isolated COA"
          badgeVariant="blue"
          accent="blue"
          icon={<ListTree className="h-4 w-4" />}
        />

        <KpiCard
          title="Treasury Accounts"
          value={String(treasuryAccountsCount)}
          subtitle="Active Cash, Bank & MFS channels"
          badge="Multi-Channel"
          badgeVariant="emerald"
          accent="emerald"
          icon={<Landmark className="h-4 w-4" />}
        />
      </div>

      {/* Charts + Expense Breakdown */}
      <div className="grid grid-cols-1 gap-5 @[1080px]/main:grid-cols-12">
        <GlassSpotlightCard className="@[1080px]/main:col-span-7 p-5 sm:p-6 min-w-0" hoverLift={false}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
                6-Month Fund Receipt vs Expenditure Trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Monthly inflow &amp; disbursement trajectory for{" "}
                {workspace.code.replace(/_/g, " ")}
              </p>
            </div>
            <Badge variant="blue" className="shrink-0">
              BDT (৳)
            </Badge>
          </div>
          <ProjectTrendChart data={summary.monthlyTrend} />
        </GlassSpotlightCard>

        <GlassSpotlightCard className="@[1080px]/main:col-span-5 p-5 sm:p-6 min-w-0" hoverLift={false}>
          <div className="mb-5">
            <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
              Expenditure by Budget Head
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Cumulative FY 2026–27 utilization breakdown
            </p>
          </div>
          <div className="space-y-4">
            {summary.expenseBreakdown.length > 0 ? (
              summary.expenseBreakdown.map((item) => {
                const pct = safePercent(item.amount, summary.totalExpenditure);
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {item.category}
                      </span>
                      <span className="font-semibold text-slate-950 font-tabular">
                        {formatBDT(item.amount)}{" "}
                        <span className="font-normal text-slate-400">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/75">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#1668E8] to-[#06B6D4]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-4 text-xs text-slate-500">
                No expenditure entries recorded for this workspace yet.
              </p>
            )}
          </div>
        </GlassSpotlightCard>
      </div>

      {/* Field Centers Directory + Module Launcher */}
      <div className="grid grid-cols-1 gap-5 @[1080px]/main:grid-cols-12">
        <GlassSpotlightCard className="@[1080px]/main:col-span-5 p-5 sm:p-6 min-w-0" hoverLift={false}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
                Assigned Field Centers
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Cost centers mapped under {workspace.name}
              </p>
            </div>
            <Badge variant="emerald">Active Directory</Badge>
          </div>

          <div className="space-y-2.5">
            {centers.length > 0 ? (
              centers.map((center) => (
                <div
                  key={center.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/75 bg-white/75 p-3.5 transition-colors hover:border-[#1668E8]/35 hover:bg-white"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="font-mono text-[11px]"
                      >
                        {center.code}
                      </Badge>
                      <span className="text-sm font-semibold text-slate-900">
                        {center.name}
                      </span>
                    </div>
                    {center.location && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" />
                        {center.location}
                      </p>
                    )}
                  </div>
                  <Badge variant="emerald" className="text-[10px]">
                    Active
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">
                No field centers assigned to this project yet.
              </p>
            )}
          </div>
        </GlassSpotlightCard>

        <GlassSpotlightCard className="@[1080px]/main:col-span-7 p-5 sm:p-6 min-w-0" hoverLift={false}>
          <div className="mb-4">
            <h2 className="font-heading text-base font-bold tracking-tight text-slate-950">
              Project Accounting &amp; Payroll Modules
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Jump directly to any authorized module inside{" "}
              {workspace.code.replace(/_/g, " ")}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {moduleShortcuts.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link
                  key={mod.href}
                  href={mod.href}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 p-3.5 transition-all duration-150 hover:border-[#1668E8]/45 hover:bg-white hover:shadow-md"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1668E8]/[0.09] text-[#1668E8] transition-all group-hover:bg-brand-gradient group-hover:text-white">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {mod.title}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {mod.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1668E8]" />
                </Link>
              );
            })}
          </div>
        </GlassSpotlightCard>
      </div>
    </div>
  );
}
