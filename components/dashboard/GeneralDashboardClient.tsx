"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Clock,
  Landmark,
  Receipt,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { DemoBanner } from "@/components/shared/DemoBanner";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { GeneralVarianceCard } from "@/components/dashboard/GeneralVarianceCard";
import { ProjectComparisonChart } from "@/components/dashboard/ProjectComparisonChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBDT } from "@/lib/money";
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
    name: p.code.replace("_", " "),
    income: p.totalIncome,
    expenditure: p.totalExpenditure,
    variance: p.projectBalance,
  }));

  const overdueChequesCount = pendingCheques.filter(
    (c) => c.daysPending > 3
  ).length;

  return (
    <div className="space-y-6">
      <DemoBanner />

      <PageHeader
        title="GENERAL Consolidated Mother Dashboard"
        description="Executive consolidation across NPF, DANISH TV & DFAT plus Head Office Administrative Expenses and multi-channel treasury alerts."
        badge="Mother Workspace"
        badgeVariant="amber"
        actions={
          <Button variant="outline" asChild>
            <Link href="/general/expenses">
              <Receipt className="h-4 w-4" />
              View Part B Admin Expenses
            </Link>
          </Button>
        }
      />

      {/* PART A — Consolidated KPI Row */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
            Part A — Consolidated Project Performance (NPF + DANISH TV + DFAT)
          </h2>
          <Badge variant="outline">FY 2026–27 YTD</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <KpiCard
            title="Total Consolidated Income"
            value={formatBDT(metrics.totalIncome)}
            subtitle="Foreign Grants + Local Donors (Loans Excluded)"
            badge="3 Active Projects"
            badgeVariant="emerald"
            accent="emerald"
            icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
          />
          <KpiCard
            title="Total Project Expenditure"
            value={formatBDT(metrics.totalProjectExpenditure)}
            subtitle="Direct program delivery & center costs"
            badge={`${Math.round(
              (metrics.totalProjectExpenditure / metrics.totalIncome) * 100
            )}% Utilization`}
            badgeVariant="secondary"
            accent="slate"
            icon={<TrendingDown className="h-4 w-4 text-slate-700" />}
          />
          <KpiCard
            title="Project Variance (Income − Expenditure)"
            value={formatBDT(metrics.projectVariance)}
            subtitle="Before Part B Head Office Admin Costs"
            badge="Positive Variance"
            badgeVariant="emerald"
            accent="emerald"
            icon={<Wallet className="h-4 w-4 text-emerald-600" />}
          />
        </div>
      </section>

      {/* FINAL CALCULATION HIGHLIGHT CARD */}
      <GeneralVarianceCard
        totalIncome={metrics.totalIncome}
        totalProjectExpenditure={metrics.totalProjectExpenditure}
        generalAdminExpenses={metrics.generalAdminExpenses}
        combinedOutflow={metrics.combinedOutflow}
        generalVariance={metrics.generalVariance}
      />

      {/* Chart + Clickable Project Breakdown Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Project-Wise Income vs Expenditure</CardTitle>
            <CardDescription>
              Comparative BDT performance across CIS donor programs
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProjectComparisonChart data={chartData} />
          </CardContent>
        </Card>

        <Card className="xl:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Project Breakdown Matrix</CardTitle>
              <CardDescription>
                Click any authorized project row to open its isolated workspace
              </CardDescription>
            </div>
            <Badge variant="secondary">1-Click Drilldown</Badge>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Income</TableHead>
                  <TableHead className="text-right">Expenditure</TableHead>
                  <TableHead className="text-right">Variance</TableHead>
                  <TableHead className="text-right">Loan (Liab.)</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((proj) => {
                  const canOpen = allowedSet.has(proj.slug);
                  return (
                    <TableRow
                      key={proj.slug}
                      onClick={() => {
                        if (canOpen) router.push(`/projects/${proj.slug}`);
                      }}
                      className={
                        canOpen
                          ? "cursor-pointer hover:bg-emerald-50/40"
                          : "opacity-75"
                      }
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {proj.code.replace("_", " ")}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {proj.activeCenters} Centers
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[200px]">
                          {proj.donor}
                        </p>
                      </TableCell>
                      <TableCell className="text-right font-medium text-emerald-700 font-tabular">
                        {formatBDT(proj.totalIncome)}
                      </TableCell>
                      <TableCell className="text-right font-medium text-slate-800 font-tabular">
                        {formatBDT(proj.totalExpenditure)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-slate-900 font-tabular">
                        {formatBDT(proj.projectBalance)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-indigo-700 font-medium font-tabular">
                        {formatBDT(proj.bankLoanLiability)}
                      </TableCell>
                      <TableCell className="text-right">
                        {canOpen && (
                          <ArrowUpRight className="h-4 w-4 text-slate-400" />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Consolidated Part A Total</TableCell>
                  <TableCell className="text-right text-emerald-700 font-tabular">
                    {formatBDT(metrics.totalIncome)}
                  </TableCell>
                  <TableCell className="text-right font-tabular">
                    {formatBDT(metrics.totalProjectExpenditure)}
                  </TableCell>
                  <TableCell className="text-right font-tabular">
                    {formatBDT(metrics.projectVariance)}
                  </TableCell>
                  <TableCell className="text-right text-xs text-indigo-700 font-tabular">
                    {formatBDT(
                      projects.reduce((s, p) => s + p.bankLoanLiability, 0)
                    )}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* PART B — General Administrative Expenses + Pending Cheque Clearance Widget */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Part B — General Administrative Expenses</CardTitle>
                <Badge variant="amber">
                  {formatBDT(metrics.generalAdminExpenses)}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Head Office overheads: Refreshments/Khawadawa, Tea-Sugar,
                Tissue, Stationery, Utilities &amp; Admin Payroll
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link href="/general/expenses">
                Full Register
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Category &amp; Particulars</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentAdminExpenses.slice(0, 6).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900 text-xs">
                        {item.category}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[280px]">
                        {item.particulars}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {item.paymentMode}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900 font-tabular">
                      {formatBDT(item.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Pending Cheque Clearance / In-Transit Alert Card */}
        <Card
          id="pending-cheques"
          className="xl:col-span-5 border-amber-200/90 scroll-mt-20"
        >
          <CardHeader className="bg-amber-50/50 border-b border-amber-100 rounded-t-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <CardTitle>Pending Cheque / In-Transit Alerts</CardTitle>
              </div>
              <Badge variant="red">{overdueChequesCount} Overdue &gt;3d</Badge>
            </div>
            <CardDescription className="mt-1">
              Delayed encashment control — cheques issued &gt; 3 days awaiting
              bank clearance
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {pendingCheques.map((chq) => {
              const isOverdue = chq.daysPending > 3;
              return (
                <div
                  key={chq.id}
                  className={`rounded-xl border p-3.5 ${
                    isOverdue
                      ? "border-red-200 bg-red-50/40"
                      : "border-amber-200 bg-amber-50/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {chq.chequeNo}
                        </span>
                        <Badge variant="outline" className="text-[10px] py-0">
                          {chq.projectCode}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-800">
                        {chq.payee}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {chq.bankName} · Issued {chq.issueDate}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900 font-tabular">
                        {formatBDT(chq.amount)}
                      </p>
                      <div className="mt-1">
                        <StatusBadge status={chq.status} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px]">
                    <span className="font-mono text-slate-500">
                      {chq.voucherNo}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isOverdue ? "text-red-700" : "text-amber-700"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {chq.daysPending} days pending
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Multi-Channel Liquidity Strip & Detailed Bank/MFS Summary */}
      <section id="liquidity-summary" className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
              Multi-Channel Treasury &amp; Liquidity Control
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Real-time split across Cash in Hand, Multiple Bank Accounts, MFS
              Wallets (bKash / Nagad / Rocket), and Cash-in-Transit
            </p>
          </div>
          <Badge variant="default" className="text-xs font-tabular">
            Total Treasury Pool:{" "}
            {formatBDT(metrics.liquidityTotals.grandTotalLiquidity)}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Cash in Hand"
            value={formatBDT(metrics.liquidityTotals.cashInHand)}
            subtitle="Head Office + 8 Center Vaults"
            accent="slate"
            icon={<Banknote className="h-4 w-4 text-slate-700" />}
          />
          <KpiCard
            title="Bank Accounts (4 Banks)"
            value={formatBDT(metrics.liquidityTotals.bankAccounts)}
            subtitle="Sonali, DBBL, BRAC, Islami Bank"
            accent="emerald"
            icon={<Landmark className="h-4 w-4 text-emerald-600" />}
          />
          <KpiCard
            title="Mobile Wallets (MFS)"
            value={formatBDT(metrics.liquidityTotals.mobileWallets)}
            subtitle="bKash · Nagad · DBBL Rocket"
            accent="indigo"
            icon={<Smartphone className="h-4 w-4 text-indigo-600" />}
          />
          <KpiCard
            title="Cash-in-Transit"
            value={formatBDT(metrics.liquidityTotals.cashInTransit)}
            subtitle="Pending clearing & MFS batches"
            badge="Monitoring"
            badgeVariant="amber"
            accent="amber"
            icon={<Clock className="h-4 w-4 text-amber-600" />}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Treasury Channel Register</CardTitle>
            <CardDescription>
              Bank accounts and MFS wallets reconciled under CIS financial
              control
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Channel Group</TableHead>
                  <TableHead>Account / Wallet Name</TableHead>
                  <TableHead>Institution</TableHead>
                  <TableHead>Account / Wallet No.</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead className="text-right">Closing Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {liquidityChannels.map((ch) => (
                  <TableRow key={ch.id}>
                    <TableCell>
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
                      >
                        {ch.group}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {ch.accountName}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {ch.institution}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-600">
                      {ch.accountNo}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {ch.projectScope}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900 font-tabular">
                      {formatBDT(ch.balance)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
