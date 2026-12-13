import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Building,
  FileCheck2,
  FileSpreadsheet,
  HandCoins,
  MapPin,
  Scale,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { hasPermission, requirePermission, requireProjectAccess } from "@/lib/rbac";
import { getProjectSummary } from "@/lib/dummy-data";
import { formatBDT } from "@/lib/money";
import { DemoBanner } from "@/components/shared/DemoBanner";
import { PageHeader } from "@/components/shared/PageHeader";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { ProjectTrendChart } from "@/components/dashboard/ProjectComparisonChart";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

interface ProjectPageProps {
  params: Promise<{ projectSlug: string }>;
}

export default async function ProjectOverviewPage({ params }: ProjectPageProps) {
  const { projectSlug } = await params;
  const { auth, workspace } = await requireProjectAccess(projectSlug);
  await requirePermission("dashboard.view");

  const [centers, summary] = await Promise.all([
    prisma.center.findMany({
      where: { projectId: workspace.id, isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, location: true },
    }),
    Promise.resolve(getProjectSummary(workspace.slug)),
  ]);

  const moduleShortcuts = [
    {
      title: "Cashbook",
      desc: "Cash, Bank & MFS daily register",
      href: `/projects/${workspace.slug}/cashbook`,
      icon: BookOpen,
      perm: "cashbook.view",
    },
    {
      title: "Trial Balance",
      desc: "Balanced Debit / Credit schedule",
      href: `/projects/${workspace.slug}/trial-balance`,
      icon: Scale,
      perm: "trial_balance.view",
    },
    {
      title: "General Ledger",
      desc: "Head-wise transaction history",
      href: `/projects/${workspace.slug}/ledger`,
      icon: FileSpreadsheet,
      perm: "ledger.view",
    },
    {
      title: "Voucher",
      desc: "Draft / Approved + Cheque & TrxID",
      href: `/projects/${workspace.slug}/voucher`,
      icon: FileCheck2,
      perm: "voucher.view",
    },
    {
      title: "Advance",
      desc: "Staff & vendor advance aging",
      href: `/projects/${workspace.slug}/advance`,
      icon: Wallet,
      perm: "advance.view",
    },
    {
      title: "Loan (Liability)",
      desc: "Excluded from Income · Balance Sheet",
      href: `/projects/${workspace.slug}/loan`,
      icon: HandCoins,
      perm: "loan.view",
    },
    {
      title: "Staff & Payroll",
      desc: "Center staff & monthly payroll",
      href: `/projects/${workspace.slug}/staff-payroll`,
      icon: Users,
      perm: "staff_payroll.view",
    },
  ].filter((m) => hasPermission(auth, m.perm));

  return (
    <div className="space-y-6">
      <DemoBanner />

      <PageHeader
        title={`${workspace.name} Workspace`}
        description={
          workspace.description ??
          `Isolated fund accounting workspace for ${summary.donor}.`
        }
        badge={`Isolated Scope · ${workspace.code}`}
        badgeVariant="emerald"
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Fund Received (Total Income)"
          value={formatBDT(summary.totalIncome)}
          subtitle={`Foreign Grant ${formatBDT(summary.foreignGrant)} + Donors ${formatBDT(summary.localDonorIncome)}`}
          badge="Excludes Bank Loans"
          badgeVariant="emerald"
          accent="emerald"
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
        />

        <KpiCard
          title="Total Project Expenditure"
          value={formatBDT(summary.totalExpenditure)}
          subtitle={`${Math.round(
            (summary.totalExpenditure / summary.totalIncome) * 100
          )}% budget execution YTD`}
          accent="slate"
          icon={<TrendingDown className="h-4 w-4 text-slate-700" />}
        />

        <KpiCard
          title="Project Balance (Fund Variance)"
          value={formatBDT(summary.projectBalance)}
          subtitle={`Bank ${formatBDT(summary.bankBalance)} · MFS ${formatBDT(summary.mfsBalance)} · Cash ${formatBDT(summary.cashInHand)}`}
          badge="Positive Surplus"
          badgeVariant="emerald"
          accent="emerald"
          icon={<Wallet className="h-4 w-4 text-emerald-600" />}
        />

        <KpiCard
          title="Active Health / Field Centers"
          value={String(centers.length || summary.activeCenters)}
          subtitle="Live centers registered in MySQL"
          badge="Live DB"
          badgeVariant="blue"
          accent="slate"
          icon={<Building className="h-4 w-4 text-slate-700" />}
        />

        <KpiCard
          title="Outstanding Advances"
          value={formatBDT(summary.outstandingAdvances)}
          subtitle="Pending staff & vendor settlement bills"
          badge="Track Aging"
          badgeVariant="amber"
          accent="amber"
          icon={<FileCheck2 className="h-4 w-4 text-amber-600" />}
        />

        <KpiCard
          title="Bank Loan Liability"
          value={formatBDT(summary.bankLoanLiability)}
          subtitle="Working capital bridge & revolving loan"
          badge="Liability — Excluded from Income"
          badgeVariant="indigo"
          accent="indigo"
          icon={<HandCoins className="h-4 w-4 text-indigo-600" />}
        />
      </div>

      {/* Charts + Expense Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>6-Month Fund Receipt vs Expenditure Trend</CardTitle>
            <CardDescription>
              Monthly inflow &amp; disbursement trajectory for {workspace.code}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProjectTrendChart data={summary.monthlyTrend} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Expenditure by Budget Head</CardTitle>
            <CardDescription>
              Cumulative FY 2026–27 utilization breakdown
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary.expenseBreakdown.map((item) => {
              const pct = Math.round(
                (item.amount / summary.totalExpenditure) * 100
              );
              return (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {item.category}
                    </span>
                    <span className="font-semibold text-slate-900 font-tabular">
                      {formatBDT(item.amount)}{" "}
                      <span className="text-slate-400 font-normal">
                        ({pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#0F172A]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Live Centers Directory + Quick Module Launcher */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Assigned Field Centers</CardTitle>
              <Badge variant="emerald">Live MySQL</Badge>
            </div>
            <CardDescription>
              Centers mapped under {workspace.name} for cost-center accounting
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {centers.length > 0 ? (
              centers.map((center) => (
                <div
                  key={center.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-[11px]">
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
                No field centers seeded for this project yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>Project Accounting &amp; Payroll Modules</CardTitle>
            <CardDescription>
              Jump directly to any authorized module inside {workspace.code}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {moduleShortcuts.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-all hover:border-[#0F172A] hover:shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-[#0F172A] group-hover:text-white transition-colors">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {mod.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {mod.desc}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-900 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
