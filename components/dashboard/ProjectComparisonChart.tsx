"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBDT, formatBDTCompact } from "@/lib/money";

interface ComparisonItem {
  name: string;
  income: number;
  expenditure: number;
  variance: number;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  dataKey?: string;
}

interface FrostedChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: CustomTooltipPayloadItem[];
}

function FrostedChartTooltip({
  active,
  label,
  payload,
}: FrostedChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const incomeEntry = payload.find((p) => p.dataKey === "income");
  const expenseEntry = payload.find((p) => p.dataKey === "expenditure");
  const netDelta =
    typeof incomeEntry?.value === "number" &&
    typeof expenseEntry?.value === "number"
      ? incomeEntry.value - expenseEntry.value
      : null;

  return (
    <div className="min-w-[188px] rounded-xl border border-white/15 bg-slate-900/92 px-3 py-2.5 text-white shadow-xl backdrop-blur-md">
      <p className="mb-1.5 border-b border-white/10 pb-1 font-heading text-xs font-semibold tracking-wide text-sky-200">
        {label}
      </p>
      <div className="space-y-1.5 text-xs">
        {payload.map((entry) => {
          const isIncome = entry.dataKey === "income";
          return (
            <div
              key={entry.dataKey ?? entry.name}
              className="flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isIncome ? "bg-[#38BDF8]" : "bg-[#06B6D4]"
                  }`}
                />
                {entry.name}
              </span>
              <span className="font-semibold text-white font-tabular whitespace-nowrap">
                {formatBDT(Number(entry.value ?? 0))}
              </span>
            </div>
          );
        })}

        {netDelta !== null && (
          <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-white/10 pt-1.5">
            <span className="text-slate-400">Net Variance</span>
            <span
              className={`font-semibold font-tabular whitespace-nowrap ${
                netDelta >= 0 ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {formatBDT(netDelta)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProjectComparisonChart({ data }: { data: ComparisonItem[] }) {
  return (
    <div className="h-[250px] sm:h-[295px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
          barGap={8}
        >
          <defs>
            <linearGradient id="cisCompareIncome" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1668E8" stopOpacity={1} />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.85} />
            </linearGradient>
            <linearGradient id="cisCompareExpense" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0891B2" stopOpacity={0.92} />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity={0.72} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 4"
            stroke="#E2E8F0"
            vertical={false}
          />
          <XAxis
            dataKey="name"
            interval={0}
            tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
            axisLine={{ stroke: "#CBD5E1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatBDTCompact(Number(v))}
            tick={{ fontSize: 10.5, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={60}
          />
          <Tooltip
            cursor={{ fill: "rgba(22, 104, 232, 0.05)", radius: 8 }}
            content={<FrostedChartTooltip />}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: "11.5px", paddingTop: "8px" }}
          />
          <Bar
            dataKey="income"
            name="Total Income"
            fill="url(#cisCompareIncome)"
            radius={[8, 8, 2, 2]}
            maxBarSize={42}
          />
          <Bar
            dataKey="expenditure"
            name="Total Expenditure"
            fill="url(#cisCompareExpense)"
            radius={[8, 8, 2, 2]}
            maxBarSize={42}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProjectTrendChart({
  data,
}: {
  data: Array<{ month: string; income: number; expenditure: number }>;
}) {
  return (
    <div className="h-[245px] sm:h-[280px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
          barGap={6}
        >
          <defs>
            <linearGradient id="cisTrendIncome" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1668E8" stopOpacity={1} />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.85} />
            </linearGradient>
            <linearGradient id="cisTrendExpense" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0891B2" stopOpacity={0.92} />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity={0.72} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 4"
            stroke="#E2E8F0"
            vertical={false}
          />
          <XAxis
            dataKey="month"
            interval={0}
            tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }}
            axisLine={{ stroke: "#CBD5E1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatBDTCompact(Number(v))}
            tick={{ fontSize: 10.5, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={60}
          />
          <Tooltip
            cursor={{ fill: "rgba(22, 104, 232, 0.05)", radius: 8 }}
            content={<FrostedChartTooltip />}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: "11.5px", paddingTop: "8px" }}
          />
          <Bar
            dataKey="income"
            name="Grant & Donor Receipts"
            fill="url(#cisTrendIncome)"
            radius={[8, 8, 2, 2]}
            maxBarSize={26}
          />
          <Bar
            dataKey="expenditure"
            name="Project Expenditure"
            fill="url(#cisTrendExpense)"
            radius={[8, 8, 2, 2]}
            maxBarSize={26}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
