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

export function ProjectComparisonChart({ data }: { data: ComparisonItem[] }) {
  return (
    <div className="h-[290px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 16, left: 6, bottom: 5 }}
          barGap={8}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 12, fill: "#475569", fontWeight: 500 }}
            axisLine={{ stroke: "#CBD5E1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatBDTCompact(Number(v))}
            tick={{ fontSize: 11, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={74}
          />
          <Tooltip
            formatter={(value) => formatBDT(Number(value ?? 0))}
            contentStyle={{
              backgroundColor: "#0F172A",
              borderColor: "#1E293B",
              borderRadius: "10px",
              color: "#F8FAFC",
              fontSize: "12px",
            }}
            labelStyle={{ color: "#CBD5E1", fontWeight: 600, marginBottom: 4 }}
          />
          <Legend
            wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
          />
          <Bar
            dataKey="income"
            name="Total Income"
            fill="#059669"
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
          />
          <Bar
            dataKey="expenditure"
            name="Total Expenditure"
            fill="#0F172A"
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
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
    <div className="h-[270px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
          barGap={6}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 12, fill: "#475569" }}
            axisLine={{ stroke: "#CBD5E1" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v) => formatBDTCompact(Number(v))}
            tick={{ fontSize: 11, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            width={72}
          />
          <Tooltip
            formatter={(value) => formatBDT(Number(value ?? 0))}
            contentStyle={{
              backgroundColor: "#0F172A",
              borderColor: "#1E293B",
              borderRadius: "10px",
              color: "#F8FAFC",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
          <Bar
            dataKey="income"
            name="Grant & Donor Receipts"
            fill="#059669"
            radius={[5, 5, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="expenditure"
            name="Project Expenditure"
            fill="#D97706"
            radius={[5, 5, 0, 0]}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
